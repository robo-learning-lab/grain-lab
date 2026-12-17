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
function okMsg() { if (mine) $("msg").innerHTML = '<span class="ok">Running your rules on the ' + (still ? "saved picture" : "live camera") + ".</span>"; }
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
function findBoxes(rules, img, h) {
  const d = img.data, n = W * h, picked = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    const r = d[i*4], g = d[i*4+1], b = d[i*4+2];
    if (rules.isGrain({r, g, b, bright: Math.round((r + g + b) / 3)})) picked[i] = 1;
  }
  const seen = new Uint8Array(n), boxes = [], stack = [];
  for (let i = 0; i < n; i++) {
    if (!picked[i] || seen[i]) continue;
    let x0 = W, y0 = h, x1 = 0, y1 = 0, size = 0, sr = 0, sg = 0, sb = 0;
    stack.push(i); seen[i] = 1;
    while (stack.length) {
      const j = stack.pop(), x = j % W, y = (j / W) | 0;
      size++; sr += d[j*4]; sg += d[j*4+1]; sb += d[j*4+2];
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
      for (const k of [j-1, j+1, j-W, j+W])
        if (k >= 0 && k < n && !seen[k] && picked[k] && Math.abs((k % W) - x) <= 1) { seen[k] = 1; stack.push(k); }
    }
    if (boxes.length > 5000) break; // safety cap; tiny specks can make many groups
    boxes.push({x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1, size,
      avg: {r: Math.round(sr/size), g: Math.round(sg/size), b: Math.round(sb/size)}});
  }
  const kept = boxes.filter(b => rules.keepBox(b));
  kept.forEach(b => { const l = rules.labelBox(b); b.label = l === "good" || l === "bad" ? l : "?"; });
  let dots = 0; for (let i = 0; i < n; i++) dots += picked[i];
  return {boxes: kept, picked, dots, groups: boxes.length};
}

const COL = {good: "#2fbf55", bad: "#f42324", "?": "#f5b301"};
const NAME = {good: "good", bad: "bad", "?": "not sure"};
function foundList(boxes) {
  const tb = $("fList");
  $("fCount").textContent = boxes.length ? boxes.length + (boxes.length === 1 ? " grain" : " grains") : "";
  if (!boxes.length) { tb.innerHTML = '<tr><td colspan="4" class="sub">Nothing found. Check Rule 1 with "Show the pixels Rule 1 picks".</td></tr>'; return; }
  tb.innerHTML = boxes.slice(0, 60).map((b, i) => `<tr><td><b>${i + 1}</b></td><td><span class="pill" style="background:${COL[b.label]}">${NAME[b.label]}</span></td>` +
    `<td>${b.size}</td><td><span class="chip" style="background:rgb(${b.avg.r},${b.avg.g},${b.avg.b})"></span>${b.avg.r}, ${b.avg.g}, ${b.avg.b}</td></tr>`).join("") +
    (boxes.length > 60 ? `<tr><td colspan="4" class="sub">…and ${boxes.length - 60} more</td></tr>` : "");
}
function tick() {
  requestAnimationFrame(tick);
  if (!labOn || !cam.naturalWidth || !cam.getAttribute("src")) return;
  if (!still) Snap.refresh();
  const src = still ? cam : (Snap.ready() ? Snap.img : null); // read pixels from a still frame, never the stream
  if (!src) return;
  const now = performance.now(); if (now - (tick.last || 0) < 200) return; tick.last = now; // 5 times a second
  const h = Math.round(W * cam.naturalHeight / cam.naturalWidth);
  work.width = W; work.height = h; wctx.drawImage(src, 0, 0, W, h);
  const img = wctx.getImageData(0, 0, W, h); last = {img, h};
  layer.width = layer.clientWidth * devicePixelRatio; layer.height = layer.clientHeight * devicePixelRatio;
  const g = layer.getContext("2d"), sx = layer.width / W, sy = layer.height / h;
  g.clearRect(0, 0, layer.width, layer.height);
  const counts = {good: 0, bad: 0, "?": 0};
  if (mine) {
    try {
      const res = findBoxes(mine, img, h);
      $("what").textContent = !res.dots ? "Rule 1 picked 0 dots, so there is nothing to box yet. Change Rule 1."
        : `Rule 1 picked ${res.dots} dots → ${res.groups} groups → Rule 2 kept ${res.boxes.length} → Rule 3 labelled them.`;
      if ($("showMask").checked) {
        g.fillStyle = "rgba(255,230,0,.55)";
        for (let i = 0; i < res.picked.length; i++) if (res.picked[i]) g.fillRect((i % W) * sx, ((i / W) | 0) * sy, sx + .5, sy + .5);
      }
      res.boxes.sort((a, b) => (a.y - b.y) || (a.x - b.x));
      res.boxes.forEach((b, i) => {
        counts[b.label]++;
        if (!$("showBoxes").checked || i >= 60) return;
        const d = devicePixelRatio;
        g.strokeStyle = COL[b.label]; g.lineWidth = 3 * d; g.setLineDash([]);
        g.strokeRect(b.x * sx, b.y * sy, b.w * sx, b.h * sy);
        g.font = `800 ${12 * d}px ui-rounded, system-ui, sans-serif`;
        const t = String(i + 1), tw = g.measureText(t).width + 8 * d;
        g.fillStyle = COL[b.label]; g.fillRect(b.x * sx, b.y * sy - 16 * d, tw, 16 * d);
        g.fillStyle = "#fff"; g.fillText(t, b.x * sx + 4 * d, b.y * sy - 4 * d);
      });
      foundList(res.boxes);
    } catch (e) { mine = null; $("msg").innerHTML = '<span class="err">' + friendly(e) + "</span>"; }
  }
  if (theirs) {
    try {
      const r2 = findBoxes(theirs, img, h);
      g.strokeStyle = "#1e78d7"; g.lineWidth = 2 * devicePixelRatio; g.setLineDash([6 * devicePixelRatio, 4 * devicePixelRatio]);
      r2.boxes.forEach(b => g.strokeRect(b.x * sx - 3, b.y * sy - 3, b.w * sx + 6, b.h * sy + 6));
      $("cmpCount").textContent = "Comparing with " + theirName + ": their layer finds " + r2.boxes.length + " grains, yours finds " + (counts.good + counts.bad + counts["?"]) + ".";
    } catch (e) { theirs = null; $("cmpCount").textContent = theirName + "'s layer has an error, so it is hidden."; }
  }
  $("cGood").textContent = counts.good; $("cBad").textContent = counts.bad; $("cQ").textContent = counts["?"];
  frames++; if (now - t0 > 2000) { $("fps").textContent = (frames * 1000 / (now - t0)).toFixed(1) + (still ? " checks a second (on the picture)" : " checks a second"); frames = 0; t0 = now; }
}

cam.onload = () => { $("wait").style.display = "none"; };
cam.onerror = () => { if (!labOn || still) return; $("wait").style.display = "grid"; $("wait").textContent = "Camera not answering. Retrying…"; setTimeout(() => cam.src = "/stream.mjpg?" + Date.now(), 3000); };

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
async function camList() {
  const r = await (await fetch("/cameras")).json(), s = $("camSel");
  s.innerHTML = ""; r.cameras.forEach(c => { const o = document.createElement("option"); o.value = c.id; o.textContent = c.name; o.selected = c.id === r.current; s.appendChild(o); });
  const cur = r.cameras.find(c => c.id === r.current); if (!still) $("camName").textContent = cur ? cur.name : "camera";
}
$("camSel").onchange = async e => {
  $("wait").style.display = "grid"; $("wait").textContent = "Switching camera…";
  await fetch("/camera", {method: "PUT", body: e.target.value});
  setTimeout(() => { cam.src = "/stream.mjpg?" + Date.now(); }, 1500);
};
// Captures: saved on this Mac only when someone presses the button; delete removes the file.
async function caps() {
  const list = await (await fetch("/captures")).json(), ul = $("capList");
  ul.innerHTML = list.length ? "" : '<li class="sub">None yet.</li>';
  list.forEach(n => {
    const li = document.createElement("li"), a = document.createElement("a"), im = document.createElement("img");
    a.href = "#lab"; im.src = "/captures/" + n; im.alt = "Capture"; im.loading = "lazy"; a.appendChild(im);
    a.title = "Run my rules on this picture"; if (n === still) li.className = "sel";
    const when = document.createElement("span"); when.textContent = n.replace(/^(\d{4})(\d\d)(\d\d)-(\d\d)(\d\d)(\d\d).*/, "$2/$3 $4:$5:$6"); a.appendChild(when);
    const del = document.createElement("button"); del.textContent = "Delete";
    a.onclick = e => { e.preventDefault(); usePicture(n, when.textContent); };
    del.onclick = async () => { await fetch("/captures/" + n, {method: "DELETE"}); if (n === still) live(); else caps(); };
    li.append(a, del); ul.appendChild(li);
  });
}
function live() {
  still = null; cam.src = "/stream.mjpg?" + Date.now();
  $("modeLive").className = "on"; $("modePic").className = ""; $("camSel").disabled = false; okMsg(); camList(); caps();
}
let lastPic = null;
function usePicture(n, when) {
  still = n; lastPic = n; cam.src = "/captures/" + n;
  $("modeLive").className = ""; $("modePic").className = "on pic"; $("camName").textContent = "captured " + when;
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
layer.addEventListener("pointerleave", () => { $("probe").textContent = "Point at the picture to see its numbers"; });
$("capBtn").onclick = async () => {
  const r = await fetch("/capture", {method: "POST"});
  $("capMsg").textContent = r.ok ? "Saved." : "No picture yet.";
  setTimeout(() => $("capMsg").textContent = "", 2500); caps();
};
run();
let labOn = false, teamTimer = null;
window.Lab = {
  enter() { labOn = true; if (still) cam.src = "/captures/" + still; else cam.src = "/stream.mjpg?" + Date.now(); team(); camList(); caps(); teamTimer = setInterval(team, 15000); },
  leave() { labOn = false; cam.removeAttribute("src"); clearInterval(teamTimer); }
};
tick();
})();
