(() => {
const STARTER = `// Your rules for finding lentils. Change them, then press Run.
// The camera looks down at grains on a plate or paper.
// Point at the picture to see the numbers of any dot.

// Rule 1: does this pixel belong to a grain?
// pixel has r, g, b (0 to 255) and bright (0 to 255).
function isGrain(pixel) {
  return false; // try: are grains darker or brighter than what is around them?
}

// Rule 2: is this group of pixels a real grain, or dust?
// box has x, y, w, h, size (pixels in it) and avg (its average r, g, b).
function keepBox(box) {
  return true;
}

// Rule 3: is this grain good or bad?
// Return "good", "bad" or "?" if you are not sure.
function labelBox(box) {
  return "?";
}
`;
const $ = id => document.getElementById(id);
const cam = $("cam"), layer = $("layer"), code = $("code");
const W = 320; // analyse a small copy of the frame: fast, and enough for grains
const work = document.createElement("canvas"), wctx = work.getContext("2d", {willReadFrequently: true});
let last = null, still = null; // still = name of the captured picture being analysed, or null for live
let mine = null, theirs = null, theirName = "", frames = 0, t0 = performance.now();

code.value = localStorage.getItem("grainlab-code") || STARTER;
$("who").value = localStorage.getItem("grainlab-who") || "";

function compile(src) {
  const f = new Function(src + "\nreturn {isGrain, keepBox, labelBox};");
  return f();
}
function friendly(e) {
  const m = /<anonymous>:(\d+)/.exec(e.stack || "");
  return (m ? "Line " + (Number(m[1]) - 2) + ": " : "") + e.message;
}
// A saved picture is checked once, and again only when something changes. Live video is checked 5 times a second.
let dirty = true; const redo = () => { dirty = true; };
function okMsg() { redo(); if (mine) $("msg").innerHTML = '<span class="ok">✓ Ran</span>'; }
function run() {
  try { mine = compile(code.value); localStorage.setItem("grainlab-code", code.value);
    okMsg(); }
  catch (e) { mine = null; $("msg").innerHTML = '<span class="err">' + friendly(e) + "</span>"; }
}
$("run").onclick = run;
$("reset").onclick = () => {
  const b = $("reset");
  if (code.value !== STARTER && b.dataset.armed !== "1") {
    b.dataset.armed = "1"; b.textContent = "Sure? Click again";
    setTimeout(() => { b.dataset.armed = ""; b.textContent = "Start over"; }, 3000);
    return;
  }
  b.dataset.armed = ""; b.textContent = "Start over"; code.value = STARTER; run();
};
code.addEventListener("keydown", e => {
  if (e.key === "Tab") { e.preventDefault(); const s = code.selectionStart; code.setRangeText("  ", s, code.selectionEnd, "end"); }
  if ((e.metaKey || e.ctrlKey) && e.key === "Enter") run();
});

// Group the picked pixels into boxes (the hard part is done for you).
let area = null; // {x0,y0,x1,y1} in 0..1 of the picture; null = whole picture
function findBoxes(rules, img, h) {
  const d = img.data, n = W * h, picked = new Uint8Array(n);
  const ax0 = area ? area.x0 * W : 0, ax1 = area ? area.x1 * W : W, ay0 = area ? area.y0 * h : 0, ay1 = area ? area.y1 * h : h;
  for (let i = 0; i < n; i++) {
    const px = i % W, py = (i / W) | 0;
    if (px < ax0 || px >= ax1 || py < ay0 || py >= ay1) continue;
    const r = d[i*4], g = d[i*4+1], b = d[i*4+2];
    if (rules.isGrain({r, g, b, bright: Math.round((r + g + b) / 3)})) picked[i] = 1;
  }
  const seen = new Uint8Array(n), boxes = [], stack = [];
  for (let i = 0; i < n; i++) {
    if (!picked[i] || seen[i]) continue;
    let x0 = W, y0 = h, x1 = 0, y1 = 0, size = 0, sr = 0, sg = 0, sb = 0; const pix = [];
    stack.push(i); seen[i] = 1;
    while (stack.length) {
      const j = stack.pop(), x = j % W, y = (j / W) | 0;
      size++; pix.push(j); sr += d[j*4]; sg += d[j*4+1]; sb += d[j*4+2];
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
      for (const k of [j-1, j+1, j-W, j+W])
        if (k >= 0 && k < n && !seen[k] && picked[k] && Math.abs((k % W) - x) <= 1) { seen[k] = 1; stack.push(k); }
    }
    if (boxes.length > 5000) break; // safety cap; tiny specks can make many groups
    boxes.push({x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1, size, pix,
      avg: {r: Math.round(sr/size), g: Math.round(sg/size), b: Math.round(sb/size)}});
  }
  const kept = boxes.filter(b => rules.keepBox(b));
  kept.forEach(b => { const l = rules.labelBox(b); b.label = l === "good" || l === "bad" ? l : "?"; });
  let dots = 0; for (let i = 0; i < n; i++) dots += picked[i];
  return {boxes: kept, picked, dots, groups: boxes.length};
}

// Touching grains make one big group. Split it into k grains: put k centres far apart,
// then move each centre to the middle of its nearest dots, a few times (k-means).
function splitGroup(b, k) {
  const P = b.pix.map(j => [j % W, (j / W) | 0]);
  const c = [P[0]];
  while (c.length < k) { let best = null, bd = -1; for (const p of P) { const dd = Math.min(...c.map(q => (p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2)); if (dd > bd) { bd = dd; best = p; } } c.push(best); }
  let who = new Array(P.length).fill(0);
  for (let it = 0; it < 8; it++) {
    who = P.map(p => { let m = 0, md = 1e9; c.forEach((q, i) => { const dd = (p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2; if (dd < md) { md = dd; m = i; } }); return m; });
    c.forEach((q, i) => { let sx = 0, sy = 0, n = 0; P.forEach((p, t) => { if (who[t] === i) { sx += p[0]; sy += p[1]; n++; } }); if (n) c[i] = [sx / n, sy / n]; });
  }
  return c.map((_, i) => {
    let x0 = W, y0 = 1e9, x1 = 0, y1 = 0, n = 0;
    P.forEach((p, t) => { if (who[t] !== i) return; n++; if (p[0] < x0) x0 = p[0]; if (p[0] > x1) x1 = p[0]; if (p[1] < y0) y0 = p[1]; if (p[1] > y1) y1 = p[1]; });
    return n ? {x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1, size: n, avg: b.avg, label: b.label, est: 1, split: true} : null;
  }).filter(Boolean);
}

// B: group grains that look alike (k-means on colour + size). The team names each group.
const CLC = ["#7d70bf", "#e08a1e", "#1597b0", "#d14f9c", "#3f9b4f", "#8a6d3b"];
let K = 2, cNames = [], lastCl = null;
function cluster(boxes, k) {
  if (boxes.length < k) return boxes.map((_, i) => i);
  const raw = boxes.map(b => [b.avg.r - b.avg.g, (b.avg.r + b.avg.g + b.avg.b) / 3, Math.log(b.size)]);
  const f = raw.map(v => v.slice()), ms = [], sds = [];
  for (let q = 0; q < 3; q++) {
    const m = raw.reduce((s, v) => s + v[q], 0) / raw.length, sd = Math.sqrt(raw.reduce((s, v) => s + (v[q] - m) ** 2, 0) / raw.length) || 1;
    ms.push(m); sds.push(sd); f.forEach(v => { v[q] = (v[q] - m) / sd; });
  }
  const d2 = (a, c) => a.reduce((s, v, i) => s + (v - c[i]) ** 2, 0);
  const cs = [f.reduce((m, v) => (v[2] < m[2] ? v : m)).slice()]; // start from the smallest grain
  while (cs.length < k) { let bi = 0, bd = -1; f.forEach((v, i) => { const dd = Math.min(...cs.map(c => d2(v, c))); if (dd > bd) { bd = dd; bi = i; } }); cs.push(f[bi].slice()); }
  let who = [];
  for (let it = 0; it < 12; it++) {
    who = f.map(v => { let m = 0; cs.forEach((c, i) => { if (d2(v, c) < d2(v, cs[m])) m = i; }); return m; });
    cs.forEach((c, i) => { const mem = f.filter((_, t) => who[t] === i); if (mem.length) for (let q = 0; q < 3; q++) c[q] = mem.reduce((s, v) => s + v[q], 0) / mem.length; });
  }
  // stable order: smallest grains first
  const order = cs.map((c, i) => [c[2], i]).sort((a, b) => a[0] - b[0]).map(p => p[1]);
  lastFit = {m: ms, sd: sds, cs: order.map(i => cs[i].slice())};
  return who.map(w => order.indexOf(w));
}
// Put each grain in the nearest group from the picture where the team named the groups.
let lastFit = null, namedFit = null;
// The group names stay for every picture, also after a reload.
try { const g = JSON.parse(localStorage.getItem("grainGroups") || "null"); if (g) { namedFit = g.fit; cNames = g.names; K = g.fit.cs.length; } } catch (e) {}
const saveGroups = () => localStorage.setItem("grainGroups", JSON.stringify({fit: namedFit, names: cNames}));
function assignFit(boxes, fit) {
  return boxes.map(b => {
    const v = [b.avg.r - b.avg.g, (b.avg.r + b.avg.g + b.avg.b) / 3, Math.log(b.size)].map((x, q) => (x - fit.m[q]) / fit.sd[q]);
    let m = 0, md = 1e9; fit.cs.forEach((c, i) => { const d = c.reduce((s, cv, q) => s + (v[q] - cv) ** 2, 0); if (d < md) { md = d; m = i; } });
    return m;
  });
}
// Leave out anything touching the picture's edge (table edges, half-seen grains).
const inner = (boxes, h) => boxes.filter(b => b.x > 1 && b.y > 1 && b.x + b.w < W - 2 && b.y + b.h < h - 2);
function groupAndSplit(boxes, fit) {
  const cl0 = fit ? assignFit(boxes, fit) : cluster(boxes, K); boxes.forEach((b, i) => { b.cl = cl0[i]; });
  const typ = {};
  for (let k = 0; k < K; k++) { const z = boxes.filter(b => b.cl === k && b.size >= 10).map(b => b.size).sort((a, b) => a - b); typ[k] = z[Math.floor(z.length / 2)] || 10; }
  boxes.forEach(b => { b.est = b.size > 2.5 * typ[b.cl] ? Math.round(b.size / typ[b.cl]) : 1; });
  return boxes.flatMap(b => b.est > 1 && b.est <= 60 ? splitGroup(b, b.est).map(x => Object.assign(x, {cl: b.cl})) : [b]);
}
function showClusters(boxes, src, h) {
  const n = Array(K).fill(0); boxes.forEach(b => n[b.cl]++);
  const key = K + ":" + n.join(",");
  if (lastCl !== key) {
    lastCl = key;
    $("clList").innerHTML = n.map((cnt, i) => `<div class="grp" style="--c:${CLC[i]}"><div class="top"><span class="sw"></span>Group ${i + 1}<span class="mut">${cnt} grain${cnt === 1 ? "" : "s"}</span></div>
      <div class="thumbs" id="th${i}"></div>
      <div class="chips" data-i="${i}">${[...LNAME, "Not a grain"].map((nm, j) => `<button data-n="${nm}" style="--c:${LCOL[j] || "var(--ink)"}">${nm}</button>`).join("")}</div></div>`).join("");
    $("clList").querySelectorAll(".chips").forEach(ch => {
      const i = +ch.dataset.i, mark = () => ch.querySelectorAll("button").forEach(b => b.classList.toggle("on", b.dataset.n === cNames[i]));
      mark(); ch.querySelectorAll("button").forEach(b => b.onclick = () => { cNames[i] = b.dataset.n; namedFit = lastFit; saveGroups(); mark(); redo(); });
    });
    for (let i = 0; i < K; i++) {
      const th = $("th" + i);
      boxes.filter(b => b.cl === i).sort((a, b) => b.size - a.size).slice(0, 5).forEach(b => {
        const cv = document.createElement("canvas"); cv.width = 44; cv.height = 44;
        const s = src.naturalWidth / W, pad = 3, side = Math.max(b.w, b.h) + pad * 2;
        cv.getContext("2d").drawImage(src, (b.x + b.w / 2 - side / 2) * s, (b.y + b.h / 2 - side / 2) * s, side * s, side * s, 0, 0, 44, 44);
        th.appendChild(cv);
      });
    }
  }
}
document.querySelectorAll("#kSeg button").forEach(b => b.classList.toggle("on", +b.dataset.k === K));
document.querySelectorAll("#kSeg button").forEach(b => b.onclick = () => {
  K = +b.dataset.k; cNames = []; namedFit = null; localStorage.removeItem("grainGroups"); lastCl = null; document.querySelectorAll("#kSeg button").forEach(x => x.classList.toggle("on", x === b)); redo();
});

const COL = {good: "#2fbf55", bad: "#f42324", "?": "#f5b301"};
const NAME = {good: "good", bad: "bad", "?": "not sure"};
function groups(boxes, typical, nClusters) {
  const inCl = boxes.filter(b => b.split).length;
  $("gList").innerHTML = nClusters
    ? `<li><span class="pill" style="background:#7d70bf">split</span><span><b>${inCl}</b> touching lentils split apart (dashed boxes)</span></li>`
    : "";
}
function foundList(boxes) {
  const tb = $("fList");
  $("fCount").textContent = boxes.length ? boxes.length + (boxes.length === 1 ? " grain" : " grains") : "";
  if (!boxes.length) { $("gList").innerHTML = ""; tb.innerHTML = '<tr><td colspan="4" class="sub">Nothing found. Check Rule 1 with "Show the pixels Rule 1 picks".</td></tr>'; return; }
  tb.innerHTML = boxes.slice(0, 60).map((b, i) => `<tr><td><b>${i + 1}</b></td><td><span class="pill" style="background:${COL[b.label]}">${NAME[b.label]}</span></td>` +
    `<td>${b.size}${b.split ? ' <span class="pill" style="background:#7b3fbf">split</span>' : ""}</td><td><span class="chip" style="background:rgb(${b.avg.r},${b.avg.g},${b.avg.b})"></span>${b.avg.r}, ${b.avg.g}, ${b.avg.b}</td></tr>`).join("") +
    (boxes.length > 60 ? `<tr><td colspan="4" class="sub">…and ${boxes.length - 60} more</td></tr>` : "");
}
// Step A: what a trained model (YOLO) sees. Step B: our own rules.
let view = "yolo", yAns = null, yBusy = false, yFor = null;
["showBoxes", "showMask"].forEach(id => $(id).addEventListener("change", redo));
$("team").addEventListener("click", () => setTimeout(redo, 300)); // compare on/off
cam.addEventListener("load", redo);
function setView(v) {
  redo();
  if (v === "label" && !still) {
    $("abHint").textContent = "Take a picture or add a photo below first, then label it.";
    $("capMsg").textContent = "Take one first.";
    setTimeout(() => { if ($("capMsg").textContent === "Take one first.") $("capMsg").textContent = ""; }, 3000);
    return false;
  }
  view = v; $("wsLab").classList.toggle("yolo", v === "yolo"); $("wsLab").classList.toggle("label", v === "label"); $("wsLab").classList.toggle("train", v === "train");
  $("viewTrain").classList.toggle("on", v === "train"); if (v === "train") { trainPoll(); gallery(); }
  $("viewLabel").classList.toggle("on", v === "label");
  if (v === "label") lLoad = loadLabels();
  $("viewYolo").classList.toggle("on", v === "yolo"); $("viewRules").classList.toggle("on", v === "rules");
  $("abHint").textContent = v === "yolo" ? "A ready-made AI looks at the picture." : v === "rules" ? "Find the grains, then name each group." : v === "train" ? "Teach the AI from our labelled pictures." : "Check each box, fix mistakes, then Save.";
  yAns = null; yFor = null;
  return true;
}
async function openLabelStep(autoFill) {
  if (!still) {
    try {
      const list = await (await fetch("/captures")).json();
      if (list.length) {
        const n = lastPic && list.includes(lastPic) ? lastPic : list[0];
        still = n; lastPic = n; cam.src = "/captures/" + n;
        $("modeLive").classList.remove("on");
        camState("", "Saved picture · " + n.replace(/^(\d{4})(\d\d)(\d\d)-(\d\d)(\d\d)(\d\d).*/, "$2/$3 $4:$5:$6"));
        $("camSel").disabled = true; okMsg(); caps();
      }
    } catch (e) {}
  }
  if (!setView("label")) return;
  await lLoad;
  if (autoFill && !labels.length) $("lFill").click();
}
$("viewYolo").onclick = () => setView("yolo");
$("viewRules").onclick = $("toRules").onclick = async () => {
  setView("rules");
  if (code.value === STARTER) {
    const r = await fetch("/layers/plate-rules"); if (r.ok) { code.value = await r.text(); run(); $("msg").textContent = ""; }
  }
};
$("viewLabel").onclick = () => openLabelStep(false);
$("viewTrain").onclick = () => setView("train");
// D: train our own model (train.py on this Mac), then A can use it.
let useOurs = false, tTimer = null;
document.querySelectorAll("#mSeg button").forEach(b => b.onclick = () => {
  useOurs = b.dataset.m === "ours"; document.querySelectorAll("#mSeg button").forEach(x => x.classList.toggle("on", x === b)); yAns = null; yFor = null; redo();
});
async function trainPoll() {
  const [st, lab] = await Promise.all([(await fetch("/train")).json(), (await fetch("/labels")).json()]);
  $("mOurs").disabled = !st.model;
  const run = st.state === "running" || st.state === "starting";
  $("tHave").textContent = `${lab.pictures} picture${lab.pictures === 1 ? "" : "s"} with labels (${lab.boxes} grains). ` + (lab.pictures < 10 ? "Aim for 20 pictures." : run ? "" : "Ready to train.");
  $("tGo").textContent = run ? `🧠 Training… ${st.of ? Math.round(100 * st.epoch / st.of) : 0}% done` : st.model ? "🧠 Train again" : "🧠 Start training";
  $("tBarW").hidden = !run;
  $("tGo").disabled = run || !lab.pictures;
  $("tBar").style.width = st.of ? Math.round(100 * st.epoch / st.of) + "%" : (st.state === "done" ? "100%" : "0");
  $("labTrainMsg").textContent = run ? `Training… round ${st.epoch || 0} of ${st.of || "?"}. It looks at every picture each round.`
    : st.state === "done" ? `Done! Our AI learned from ${st.pictures} picture${st.pictures === 1 ? "" : "s"}.`
    : st.state === "error" ? "Training stopped: " + (st.msg || "see data/train.log")
    : "Training runs on this Mac. Nothing is uploaded.";
  $("tTry").hidden = !st.model || run;
  clearTimeout(tTimer); if (run && view === "train") tTimer = setTimeout(trainPoll, 2000);
}
// One project: how far along it is (pictures, labels, our AI).
async function project() {
  const [caps, lab, tr] = await Promise.all([fetch("/captures").then(r => r.json()), fetch("/labels").then(r => r.json()), fetch("/train").then(r => r.json())]);
  $("pPics").textContent = `📸 ${caps.length} pictures`;
  $("pLab").textContent = `🏷 ${lab.pictures} labelled`; $("pLab").className = lab.pictures && lab.pictures >= caps.length ? "ok" : "";
  const run = tr.state === "running" || tr.state === "starting";
  $("pAI").textContent = run ? `🧠 training ${tr.of ? Math.round(100 * tr.epoch / tr.of) : 0}%` : tr.model ? "🧠 our AI is trained" : "🧠 not trained yet";
  $("pAI").className = run ? "run" : tr.model ? "ok" : "";
}
setInterval(() => { if (labOn) project(); }, 5000);

// D: every picture with its labels drawn on it, side by side. Click one to fix it in C.
async function gallery() {
  const g = $("gallery"), names = await (await fetch("/captures")).json();
  g.innerHTML = names.length ? "" : '<p class="mut">No pictures yet. Press Take picture or Add a photo.</p>';
  for (const n of names) {
    const card = document.createElement("div"); card.className = "gal";
    const cv = document.createElement("canvas"); cv.width = 480; cv.height = 270;
    const cap = document.createElement("div"); cap.className = "cap";
    card.append(cv, cap); g.appendChild(card);
    const [txt, im] = await Promise.all([fetch("/labels/" + n).then(r => r.text()), new Promise(ok => { const i = new Image(); i.onload = () => ok(i); i.src = "/captures/" + n; })]);
    const c = cv.getContext("2d"); c.drawImage(im, 0, 0, 480, 270);
    const k = LNAME.map(() => 0); c.lineWidth = 2;
    txt.split("\n").filter(Boolean).forEach(r => { const [ci, cx, cy, w, h] = r.split(" ").map(Number); k[ci]++;
      c.strokeStyle = LCOL[ci]; c.strokeRect((cx - w / 2) * 480, (cy - h / 2) * 270, w * 480, h * 270); });
    const when = n.slice(9, 11) + ":" + n.slice(11, 13) + ":" + n.slice(13, 15);
    if (!txt.trim()) { card.classList.add("none"); cap.innerHTML = `<span>${when}</span><span class="mut">no labels yet</span>`; }
    else cap.innerHTML = `<span>${when}</span>` + LNAME.map((nm, i) => k[i] ? `<span class="pill" style="background:${LCOL[i]}">${k[i]} ${nm.toLowerCase()}${k[i] > 1 && i !== 2 ? "s" : ""}</span>` : "").join("");
    card.onclick = () => { usePicture(n, when); setTimeout(() => setView("label"), 50); };
  }
}

// Label every picture that has no labels yet, with our rules + the group names from step B.
$("tAuto").onclick = async () => {
  const map = kindMap();
  if (!mine || !namedFit || !cNames.some(n => map[n] !== undefined)) { $("labTrainMsg").textContent = "First open a picture in step 2 and name the groups (Lentil, Peanut)."; return; }
  const names = await (await fetch("/captures")).json(); let done = 0, skipped = 0;
  for (const n of names) {
    if ((await (await fetch("/labels/" + n)).text()).trim()) { skipped++; continue; }
    const im = new Image(); im.src = "/captures/" + n; await im.decode();
    const h = Math.round(W * im.naturalHeight / im.naturalWidth);
    work.width = W; work.height = h; wctx.drawImage(im, 0, 0, W, h);
    const boxes = groupAndSplit(inner(findBoxes(mine, wctx.getImageData(0, 0, W, h), h).boxes, h), namedFit);
    const f = v => Math.min(1, Math.max(0, v)).toFixed(5);
    // skip anything touching the picture's edge (table edges, half-seen grains)
    const rows = boxes.filter(b => map[cNames[b.cl]] !== undefined).map(b => {
      const x0 = (b.x - 1) / W, y0 = (b.y - 1) / h, x1 = (b.x + b.w + 1) / W, y1 = (b.y + b.h + 1) / h;
      return `${map[cNames[b.cl]]} ${f((x0 + x1) / 2)} ${f((y0 + y1) / 2)} ${f(x1 - x0)} ${f(y1 - y0)}`;
    });
    await fetch("/labels/" + n, {method: "PUT", body: rows.join("\n")});
    done++; $("labTrainMsg").textContent = `Labelling… ${done} done`;
  }
  $("labTrainMsg").textContent = `Labelled ${done} new picture${done === 1 ? "" : "s"} (${skipped} already had labels). Check a few in step 3, then train.`;
  redo(); trainPoll(); gallery();
};
$("tGo").onclick = async () => { await fetch("/train", {method: "POST"}); setTimeout(trainPoll, 800); };
$("tTry").onclick = () => { setView("yolo"); $("mOurs").disabled = false; $("mOurs").click(); };
$("toLabel").onclick = () => openLabelStep(true);

// Step C: labels. Each box {c, x0, y0, x1, y1} in 0..1 of the picture. c: the kind's place in data/classes.json
// (0 lentil, 1 peanut, 2 bad lentil, then any kinds the team added). Kinds are only added at the end, so old labels stay right.
const PAL = ["#2fbf55", "#a0522d", "#f42324", "#1e78d7", "#7d70bf", "#e08a1e", "#1597b0", "#d14f9c"];
let LNAME = ["Lentil", "Peanut", "Bad lentil"], LCOL = PAL.slice(0, 3);
const kindMap = () => Object.fromEntries(LNAME.map((n, i) => [n, i]));
let lLoad = Promise.resolve(), labels = [], lClass = 0, lastRule = [], lDirty = false;
function setKinds(list) {
  LNAME = list; LCOL = PAL.slice(0, list.length); lastCl = null;
  $("lClass").innerHTML = LNAME.map((nm, i) => `<button data-c="${i}" style="--c:${LCOL[i]}">${nm}</button>`).join("");
  document.querySelectorAll("#lClass button").forEach(b => {
    b.classList.toggle("on", +b.dataset.c === lClass);
    b.onclick = () => { lClass = +b.dataset.c; document.querySelectorAll("#lClass button").forEach(x => x.classList.toggle("on", x === b)); };
  });
  $("lNew").hidden = LNAME.length >= PAL.length; lShow(); redo();
}
fetch("/classes").then(r => r.json()).then(setKinds);
$("lNew").onclick = async () => {
  const name = (prompt("Name of the new kind (for example Bean):") || "").trim();
  if (!name) return;
  const r = await fetch("/classes", {method: "POST", body: name}), j = await r.json();
  if (!r.ok) { $("lNewMsg").textContent = j.error; return; }
  lClass = j.length - 1; setKinds(j); $("lNewMsg").textContent = "Added " + name + ".";
};
function lShow() {
  const n = LNAME.map(() => 0); labels.forEach(l => n[l.c]++);
  $("lCounts").innerHTML = LNAME.map((nm, i) => `<li><span class="pill" style="background:${LCOL[i]}">${nm}</span><b>${n[i]}</b> boxes</li>`).join("");
}
function lChanged(msg) { redo(); lDirty = true; lShow(); $("lMsg").textContent = msg || "Not saved yet."; }
async function lTotal() {
  const t = await (await fetch("/labels")).json();
  $("lTotal").textContent = `${t.pictures} picture${t.pictures === 1 ? "" : "s"} labelled, ${t.boxes} boxes in all. A first model needs about 20 pictures.`;
}
async function loadLabels() {
  redo(); labels = []; lDirty = false;
  const txt = await (await fetch("/labels/" + still)).text();
  txt.split("\n").filter(Boolean).forEach(r => { const [c, cx, cy, w, h] = r.split(" ").map(Number); labels.push({c, x0: cx - w / 2, y0: cy - h / 2, x1: cx + w / 2, y1: cy + h / 2}); });
  lShow(); lTotal(); redo(); $("lMsg").textContent = labels.length ? "Loaded the saved labels for this picture." : "No labels yet. Draw boxes, or press Fill from the groups.";
}
$("lFill").onclick = () => {
  if (!lastRule.length) { $("lMsg").textContent = "Name the groups in step 2 first, then come back."; return; }
  const map = kindMap();
  const named = cNames.some(Boolean);
  labels = lastRule.filter(b => !named || map[cNames[b.cl]] !== undefined)
    .map(b => ({c: named ? map[cNames[b.cl]] : (b.label === "bad" ? 1 : 0), x0: b.x0, y0: b.y0, x1: b.x1, y1: b.y1}));
  lChanged("Filled " + labels.length + " boxes from the groups. Check each one: fix the wrong kinds, remove the mistakes, add the missed grains.");
};
$("lUndo").onclick = () => { labels.pop(); lChanged(); };
$("lClear").onclick = () => { labels = []; lChanged(); };
$("lSave").onclick = async () => {
  const f = v => Math.min(1, Math.max(0, v)).toFixed(5);
  const body = labels.map(l => `${l.c} ${f((l.x0 + l.x1) / 2)} ${f((l.y0 + l.y1) / 2)} ${f(l.x1 - l.x0)} ${f(l.y1 - l.y0)}`).join("\n");
  const r = await fetch("/labels/" + still, {method: "PUT", body});
  $("lMsg").textContent = r.ok ? `Saved ${labels.length} labels on this Mac.` : "Could not save the labels.";
  if (r.ok) { lDirty = false; lTotal(); }
};
function drawLabels(g) {
  const d = devicePixelRatio, Wd = layer.width, Hd = layer.height;
  labels.forEach(l => {
    g.strokeStyle = LCOL[l.c]; g.lineWidth = 3 * d; g.strokeRect(l.x0 * Wd, l.y0 * Hd, (l.x1 - l.x0) * Wd, (l.y1 - l.y0) * Hd);
  });
  if (drag) { g.strokeStyle = LCOL[lClass]; g.setLineDash([5 * d, 4 * d]); g.lineWidth = 2 * d; g.strokeRect(drag.x0 * Wd, drag.y0 * Hd, (drag.x1 - drag.x0) * Wd, (drag.y1 - drag.y0) * Hd); g.setLineDash([]); }
}
async function askYolo() {
  if (yBusy) return; const key = still || "live";
  if (still && yFor === key) return; // a picture only needs one look
  if (useOurs && !still && Date.now() - (askYolo.t || 0) < 400) return; askYolo.t = Date.now();
  yBusy = true;
  try {
    const qs = new URLSearchParams(); if (still) qs.set("pic", still); if (useOurs) qs.set("model", "ours");
    const r = await (await fetch("/objects?" + qs)).json();
    yAns = r; yFor = key; redo();
    const seen = (r.objects || []).filter(o => o.conf >= minConf());
    if (r.off) { $("yList").innerHTML = '<li class="sub">The AI helper is not running on this Mac yet. Ask the coach to start Grain Lab with ./start.sh.</li>'; }
    else {
      const byName = {}; seen.forEach(o => byName[o.name] = (byName[o.name] || 0) + 1);
      $("yList").innerHTML = seen.length ? Object.entries(byName).sort((a, b) => b[1] - a[1]).map(([n, k]) => `<li><span class="pill" style="background:#3d63c4">${n}</span><b>${k}</b></li>`).join("")
        : '<li class="sub">Nothing it knows.</li>';
      $("yModel").textContent = `Model: ${String(r.model || "yolo").replace(/^yolo/i, "YOLO")} · knows ${r.classes || 80} things · ${r.ms} ms a look`;
      $("what").textContent = "";
      $("yNote").textContent = useOurs ? "This is the AI we trained on our own labelled pictures. It knows lentils and peanuts because we showed it." : "This AI was trained on 80 everyday things (cup, bowl, donut…). It has never seen a lentil, so it names the closest thing it knows. A peanut becomes a “donut”.";
    }
  } catch (e) { $("yList").innerHTML = '<li class="sub">The AI helper did not answer.</li>'; }
  yBusy = false;
}
// Our AI: only answers it is fairly sure of, coloured like the labels, no text (too many small grains).
const minConf = () => (useOurs ? 0.3 : 0.25);
function drawYolo(g) {
  if (!yAns || !yAns.w) return; const d = devicePixelRatio, sx = layer.width / yAns.w, sy = layer.height / yAns.h;
  (yAns.objects || []).filter(o => o.conf >= minConf()).forEach(o => {
    const col = useOurs ? (LCOL[LNAME.findIndex(n => n.toLowerCase() === o.name)] || "#1e78d7") : "#1e78d7";
    g.strokeStyle = col; g.lineWidth = 3 * d; g.strokeRect(o.x * sx, o.y * sy, o.w * sx, o.h * sy);
    g.font = `800 ${(useOurs ? 11 : 14) * d}px ui-rounded, system-ui, sans-serif`;
    const t = useOurs ? `${o.name} ${Math.round(o.conf * 100)}` : `${o.name} ${Math.round(o.conf * 100)}%`, tw = g.measureText(t).width + 10 * d;
    g.fillStyle = col; g.fillRect(o.x * sx, Math.max(0, o.y * sy - 20 * d), tw, 20 * d);
    g.fillStyle = "#fff"; g.fillText(t, o.x * sx + 5 * d, Math.max(0, o.y * sy - 20 * d) + 15 * d);
  });
}
function tick() {
  requestAnimationFrame(tick);
  if (!labOn || !cam.naturalWidth || !cam.getAttribute("src")) return;
  if (!still) Snap.refresh();
  const src = still ? cam : (Snap.ready() ? Snap.img : null); // read pixels from a still frame, never the stream
  if (!src) return;
  const now = performance.now(); if (now - (tick.last || 0) < 200) return; tick.last = now; // 5 times a second
  if (still && !dirty && !drag && !(view === "yolo" && !yAns)) return; // saved picture: nothing changed, keep the answer
  dirty = false;
  const h = Math.round(W * cam.naturalHeight / cam.naturalWidth);
  work.width = W; work.height = h; wctx.drawImage(src, 0, 0, W, h);
  const img = wctx.getImageData(0, 0, W, h); last = {img, h};
  layer.width = layer.clientWidth * devicePixelRatio; layer.height = layer.clientHeight * devicePixelRatio;
  const g = layer.getContext("2d"), sx = layer.width / W, sy = layer.height / h;
  g.clearRect(0, 0, layer.width, layer.height);
  if (view === "rules" && (area || drag)) {
    const a = drag || area, d = devicePixelRatio;
    g.fillStyle = "rgba(0,0,0,.45)"; // dim everything outside the area
    g.fillRect(0, 0, layer.width, a.y0 * layer.height); g.fillRect(0, a.y1 * layer.height, layer.width, layer.height);
    g.fillRect(0, a.y0 * layer.height, a.x0 * layer.width, (a.y1 - a.y0) * layer.height);
    g.fillRect(a.x1 * layer.width, a.y0 * layer.height, layer.width, (a.y1 - a.y0) * layer.height);
    g.strokeStyle = "#fff"; g.lineWidth = 2 * d; g.setLineDash([8 * d, 5 * d]);
    g.strokeRect(a.x0 * layer.width, a.y0 * layer.height, (a.x1 - a.x0) * layer.width, (a.y1 - a.y0) * layer.height); g.setLineDash([]);
  }
  const counts = {good: 0, bad: 0, "?": 0};
  if (view === "yolo") { askYolo(); drawYolo(g); }
  else if (view === "label") { drawLabels(g); }
  else if (mine) {
    try {
      const res = findBoxes(mine, img, h);
      $("what").textContent = !res.dots ? "No dark dots found. Check the code."
        : `Found ${res.dots} dark dots → ${res.boxes.length} grains.`;
      if ($("showMask").checked) {
        g.fillStyle = "rgba(255,230,0,.55)";
        for (let i = 0; i < res.picked.length; i++) if (res.picked[i]) g.fillRect((i % W) * sx, ((i / W) | 0) * sy, sx + .5, sy + .5);
      }
      res.boxes = inner(res.boxes, h).sort((a, b) => (a.y - b.y) || (a.x - b.x));
      // 1. group look-alikes; 2. split touching grains using their own group's typical size
      const cl0 = namedFit ? (lastFit = namedFit, assignFit(res.boxes, namedFit)) : cluster(res.boxes, K);
      res.boxes.forEach((b, i) => { b.cl = cl0[i]; });
      const typ = {};
      for (let k = 0; k < K; k++) { const z = res.boxes.filter(b => b.cl === k && b.size >= 10).map(b => b.size).sort((a, b) => a - b); typ[k] = z[Math.floor(z.length / 2)] || 10; }
      const typical = typ[0];
      res.boxes.forEach(b => { b.est = b.size > 2.5 * typ[b.cl] ? Math.round(b.size / typ[b.cl]) : 1; });
      let nClusters = 0;
      res.boxes = res.boxes.flatMap(b => b.est > 1 && b.est <= 60 ? (nClusters++, splitGroup(b, b.est).map(x => Object.assign(x, {cl: b.cl}))) : [b]);
      res.boxes.sort((a, b) => (a.y - b.y) || (a.x - b.x)); res.nClusters = nClusters;
      showClusters(res.boxes, src, h);
      res.boxes.forEach((b, i) => {
        counts[b.label]++;
        if (!$("showBoxes").checked || i >= 60) return;
        const d = devicePixelRatio;
        g.strokeStyle = CLC[b.cl] || COL[b.label]; g.lineWidth = 3 * d; g.setLineDash([]);
        if (b.split) { g.setLineDash([4 * d, 3 * d]); g.lineWidth = 2 * d; }
        g.strokeRect(b.x * sx, b.y * sy, b.w * sx, b.h * sy); g.setLineDash([]);
        // boxes only; no numbers (KISS)
      });
      foundList(res.boxes); groups(res.boxes, typical, res.nClusters);
      lastRule = res.boxes.map(b => ({label: b.label, cl: b.cl, x0: (b.x - 1) / W, y0: (b.y - 1) / h, x1: (b.x + b.w + 1) / W, y1: (b.y + b.h + 1) / h}));
    } catch (e) { mine = null; $("msg").innerHTML = '<span class="err">' + friendly(e) + "</span>"; }
  }
  if (theirs && view === "rules") {
    try {
      const r2 = findBoxes(theirs, img, h);
      g.strokeStyle = "#1e78d7"; g.lineWidth = 2 * devicePixelRatio; g.setLineDash([6 * devicePixelRatio, 4 * devicePixelRatio]);
      r2.boxes.forEach(b => g.strokeRect(b.x * sx - 3, b.y * sy - 3, b.w * sx + 6, b.h * sy + 6));
      $("cmpCount").textContent = "Comparing with " + theirName + ": their layer finds " + r2.boxes.length + " grains, yours finds " + (counts.good + counts.bad + counts["?"]) + ".";
    } catch (e) { theirs = null; $("cmpCount").textContent = theirName + "'s layer has an error, so it is hidden."; }
  }
  $("cGood").textContent = counts.good; $("cBad").textContent = counts.bad; $("cQ").textContent = counts["?"];
  if (still) $("fps").textContent = "saved picture · checked once";
  else { frames++; if (now - t0 > 2000) { $("fps").textContent = (frames * 1000 / (now - t0)).toFixed(1) + " checks a second"; frames = 0; t0 = now; } }
}

cam.onload = () => { $("wait").style.display = "none"; if (!still) camState("live", "● Live"); };
cam.onerror = () => { if (!labOn || still) return; $("wait").style.display = "grid"; $("wait").textContent = "Camera not answering. Retrying…"; camState("off", "Not connected"); setTimeout(() => cam.src = "/stream.mjpg?" + Date.now(), 3000); };

function slug(s) { return s.trim().toLowerCase().replace(/[^a-z0-9-]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 24); }
$("save").onclick = async () => {
  const name = slug($("who").value);
  if (!name) { $("saveMsg").innerHTML = '<span class="err">Type your name first.</span>'; return; }
  try { compile(code.value); } catch (e) { $("saveMsg").innerHTML = '<span class="err">Fix this first: ' + friendly(e) + "</span>"; return; }
  localStorage.setItem("grainlab-who", name);
  const r = await fetch("/layers/" + name, {method: "PUT", body: code.value});
  $("saveMsg").innerHTML = r.ok ? '<span class="ok">Saved as ' + name + ".</span>" : '<span class="err">Could not save.</span>';
  team();
};
async function team() {
  const list = await (await fetch("/layers")).json(), me = slug($("who").value);
  $("team").innerHTML = list.length ? "" : '<li class="sub">No saved layers yet. Save yours first.</li>';
  list.forEach(l => {
    const li = document.createElement("li");
    const name = document.createElement("span"); name.textContent = l.name + (l.name === me ? " (you)" : ""); li.appendChild(name);
    const ld = document.createElement("button"); ld.textContent = "Load";
    ld.title = "Put these rules in the editor and run them";
    ld.onclick = async () => { code.value = await (await fetch("/layers/" + l.name)).text(); run(); };
    li.appendChild(ld);
    if (l.name !== me) {
      const b = document.createElement("button");
      b.textContent = theirName === l.name ? "Stop" : "Compare";
      b.onclick = async () => {
        if (theirName === l.name) { theirs = null; theirName = ""; $("cmpCount").textContent = ""; return team(); }
        try { theirs = compile(await (await fetch("/layers/" + l.name)).text()); theirName = l.name; }
        catch (e) { theirs = null; $("cmpCount").textContent = l.name + "'s layer has an error."; }
        team();
      };
      li.appendChild(b);
    }
    $("team").appendChild(li);
  });
}
function camState(k, t) { const e = $("camName"); e.textContent = t; e.className = "camstate " + k; }
async function camList() {
  const r = await (await fetch("/cameras")).json(), s = $("camSel");
  s.innerHTML = ""; r.cameras.forEach(c => { const o = document.createElement("option"); o.value = c.id; o.textContent = c.name; o.selected = c.id === r.current; s.appendChild(o); });
  const cur = r.cameras.find(c => c.id === r.current); if (!still && !cur) camState("off", "No camera found");
}
$("camSel").onchange = async e => {
  $("wait").style.display = "grid"; $("wait").textContent = "Switching camera…"; camState("", "Connecting…");
  await fetch("/camera", {method: "PUT", body: e.target.value});
  setTimeout(() => { cam.src = "/stream.mjpg?" + Date.now(); }, 1500);
};
// Captures: saved on this Mac only when someone presses the button; delete removes the file.
async function caps() {
  const list = await (await fetch("/captures")).json(), ul = $("capList");
  ul.innerHTML = list.length ? "" : '<li class="sub">No pictures yet.</li>';
  list.forEach(async n => {
    const li = document.createElement("li"), a = document.createElement("a"), im = document.createElement("img");
    a.href = "#lab"; im.src = "/captures/" + n; im.alt = "Capture"; im.loading = "lazy"; a.appendChild(im);
    a.title = "Run my rules on this picture"; if (n === still) li.className = "sel";
    const when = document.createElement("span"); when.textContent = n.replace(/^(\d{4})(\d\d)(\d\d)-(\d\d)(\d\d)(\d\d).*/, "$2/$3 $4:$5:$6"); a.appendChild(when);
    const del = document.createElement("button"); del.className = "x"; del.textContent = "×"; del.title = "Delete this picture";
    const cnt = document.createElement("i"); cnt.className = "cnt"; a.appendChild(cnt);
    fetch("/labels/" + n).then(r => r.text()).then(t => { const k = t.split("\n").filter(Boolean).length; cnt.textContent = k || ""; cnt.hidden = !k; });
    a.onclick = e => { e.preventDefault(); usePicture(n, when.textContent); };
    del.onclick = async () => { await fetch("/captures/" + n, {method: "DELETE"}); if (n === still) live(); else caps(); };
    li.append(a, del); ul.appendChild(li);
  });
}
function live() {
  still = null; cam.src = "/stream.mjpg?" + Date.now();
  $("modeLive").classList.add("on"); $("camSel").disabled = false; okMsg(); camList(); caps();
}
let lastPic = null;
function usePicture(n, when) {
  yAns = null; yFor = null; setTimeout(() => { if (view === "label") loadLabels(); }, 0);
  if (view !== "label") setTimeout(() => setView("yolo"), 0);
  still = n; lastPic = n; cam.src = "/captures/" + n;
  $("modeLive").classList.remove("on"); camState("", "Saved picture · " + when);
  $("camSel").disabled = true; okMsg(); caps();
}
$("modeLive").onclick = () => { if (still) live(); };
$("modePic").onclick = async () => {
  if (still) return;
  const list = await (await fetch("/captures")).json();
  if (!list.length) { $("capMsg").textContent = "Capture a picture first."; setTimeout(() => $("capMsg").textContent = "", 2500); return; }
  const n = lastPic && list.includes(lastPic) ? lastPic : list[0];
  usePicture(n, n.replace(/^(\d{4})(\d\d)(\d\d)-(\d\d)(\d\d)(\d\d).*/, "$2/$3 $4:$5:$6"));
};
// Point at the picture: show the numbers of the dot under the pointer (the same numbers your rules see).
layer.addEventListener("pointermove", e => {
  if (!last) return;
  const r = layer.getBoundingClientRect(), x = Math.floor((e.clientX - r.left) / r.width * W), y = Math.floor((e.clientY - r.top) / r.height * last.h);
  if (x < 0 || y < 0 || x >= W || y >= last.h) return;
  const i = (y * W + x) * 4, d = last.img.data, R = d[i], G = d[i+1], B = d[i+2];
  $("probe").innerHTML = `<span class="chip" style="background:rgb(${R},${G},${B})"></span>r <b>${R}</b> g <b>${G}</b> b <b>${B}</b> · bright <b>${Math.round((R+G+B)/3)}</b>`;
});
// Drag on the picture to choose the area to check.
let drag = null, start = null;
function rel(e) { const r = layer.getBoundingClientRect(); return [Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)), Math.min(1, Math.max(0, (e.clientY - r.top) / r.height))]; }
layer.addEventListener("pointerdown", e => { start = rel(e); drag = null; layer.setPointerCapture(e.pointerId); });
layer.addEventListener("pointermove", e => { if (!start) return; const p = rel(e); drag = {x0: Math.min(start[0], p[0]), y0: Math.min(start[1], p[1]), x1: Math.max(start[0], p[0]), y1: Math.max(start[1], p[1])}; });
layer.addEventListener("pointerup", () => {
  redo();
  if (view === "label") {
    if (drag && drag.x1 - drag.x0 > .006 && drag.y1 - drag.y0 > .006) { labels.push({c: lClass, ...drag}); lChanged(); }
    else if (start) {
      const [x, y] = start, hit = labels.findIndex(l => x >= l.x0 && x <= l.x1 && y >= l.y0 && y <= l.y1);
      if (hit >= 0) { if (labels[hit].c === lClass) labels.splice(hit, 1); else labels[hit].c = lClass; lChanged(); }
    }
    start = null; drag = null; return;
  }
  if (view === "yolo") { start = null; drag = null; return; }
  if (drag && drag.x1 - drag.x0 > .03 && drag.y1 - drag.y0 > .03) { area = drag; $("areaMsg").textContent = "Checking only inside the box."; $("clearArea").hidden = false; }
  start = null; drag = null;
});
$("clearArea").onclick = () => { redo(); area = null; $("areaMsg").textContent = "Drag on the picture to check only part of it."; $("clearArea").hidden = true; };
layer.addEventListener("pointerleave", () => { $("probe").textContent = "Point at the picture to see its numbers"; });
// Add a photo from this laptop or phone. Made smaller (1280 wide) here, then saved on the Mac like Take picture.
$("addBtn").onclick = () => $("addFile").click();
$("addFile").onchange = async e => {
  const file = e.target.files[0]; e.target.value = ""; if (!file) return;
  const say = t => { $("addMsg").textContent = t; setTimeout(() => $("addMsg").textContent = "", 2500); };
  try {
    const im = await createImageBitmap(file), s = Math.min(1, 1280 / im.width);
    const c = document.createElement("canvas"); c.width = Math.round(im.width * s); c.height = Math.round(im.height * s);
    c.getContext("2d").drawImage(im, 0, 0, c.width, c.height);
    const jpg = await new Promise(ok => c.toBlob(ok, "image/jpeg", 0.88));
    const r = await fetch("/upload", {method: "POST", body: jpg});
    if (!r.ok) return say((await r.json()).error);
    const n = (await r.json()).saved; say("Saved.");
    usePicture(n, n.replace(/^(\d{4})(\d\d)(\d\d)-(\d\d)(\d\d)(\d\d).*/, "$2/$3 $4:$5:$6"));
  } catch (err) { say("Could not read that picture."); }
};
$("capBtn").onclick = async () => {
  const r = await fetch("/capture", {method: "POST"});
  $("capMsg").textContent = r.ok ? "Saved." : "No picture yet.";
  setTimeout(() => $("capMsg").textContent = "", 2500); caps();
};
run();
let labOn = false, teamTimer = null;
window.Lab = {
  enter() { labOn = true; project(); trainPoll(); if (still) cam.src = "/captures/" + still; else cam.src = "/stream.mjpg?" + Date.now(); team(); camList(); caps(); teamTimer = setInterval(team, 15000); },
  leave() { labOn = false; cam.removeAttribute("src"); clearInterval(teamTimer); }
};
tick();
})();

// Teacher tips (Do / Ask under each step) and the "How to label" panel: collapsed by default, remember state on this laptop.
(() => {
  const lab = document.getElementById("wsLab"), on = document.getElementById("tipsOn"), how = document.getElementById("howLabel");
  on.checked = localStorage.getItem("grainlab-tips") === "on";
  const apply = () => { lab.classList.toggle("notips", !on.checked); localStorage.setItem("grainlab-tips", on.checked ? "on" : "off"); };
  on.addEventListener("change", apply); apply();
  how.open = localStorage.getItem("grainlab-howlabel") === "open";
  how.addEventListener("toggle", () => localStorage.setItem("grainlab-howlabel", how.open ? "open" : "closed"));
})();
