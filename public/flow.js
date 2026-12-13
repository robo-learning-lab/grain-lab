(() => {
const NS = "http://www.w3.org/2000/svg", sc = document.getElementById("sc");
const el = (t, a, p = sc) => { const e = document.createElementNS(NS, t); for (const k in a) e.setAttribute(k, a[k]); p.appendChild(e); return e; };
const txt = (x, y, s, a = {}, p) => { const e = el("text", {x, y, "font-size": 14, "font-family": "ui-rounded,system-ui,sans-serif", ...a}, p); e.textContent = s; return e; };
const STEPS = [
 ["Camera takes a picture", "The Wyze camera points down at lentils on black paper and takes 10 pictures every second.", "Snap! The camera takes a picture of the grains on the black paper."],
 ["Over Wi-Fi to the Mac", "The picture flies over our home Wi-Fi to the Mac.", "The picture travels over our Wi-Fi to the Mac. No internet: it never leaves the house."],
 ["The Mac shares it", "The Mac sends a copy to every laptop. The camera password stays on the Mac.", "The Mac sends the same picture to every teammate's laptop, so everyone works on the same view."],
 ["Shrink it to dots", "Your laptop shrinks the picture to 320 × 180 tiny dots (pixels).", "Your laptop shrinks the picture to a grid of tiny coloured dots. Fewer dots means it can check faster."],
 ["Rule 1: is this dot a grain?", "Your isGrain rule checks every dot, one by one.", "Your Rule 1 asks every single dot: are you part of a grain? That's 57,600 dots, five times a second!"],
 ["Group neighbours into boxes", "Picked dots that touch become one group. Each group gets a box.", "Picked dots that touch each other join into a group, and each group gets a box. This part is done for you."],
 ["Rule 2: real grain or dust?", "Your keepBox rule throws away boxes that are too small.", "Your Rule 2 looks at each box. That tiny one is only 1 dot big: it's dust, so it's thrown away."],
 ["Rule 3: good or bad?", "Your labelBox rule looks at each box's colour and says good or bad.", "Your Rule 3 checks each grain's colour. Green lentils are good, yellow ones are bad. Then it counts them."],
 ["Draw it, again and again", "Boxes and counts are drawn on a see-through layer over the video, 5 times a second.", "The boxes are drawn on a see-through layer on top of the video. Then it all starts again, 5 times every second."]
];
const ol = document.getElementById("steps");
STEPS.forEach((s, i) => { const li = document.createElement("li"); li.innerHTML = `<span class="k">${i + 1}</span><span><b>${s[0]}</b><br>${s[1]}</span>`; ol.appendChild(li); });

const GW = 32, GH = 18, G = {x: 330, y: 70, s: 12};
const grains = [
 [6, 5, 2.2, 1.6, "good"], [14, 4, 1.8, 2.2, "good"], [24, 6, 2.3, 1.5, "bad"],
 [8, 12, 2.0, 1.7, "bad"], [18, 12, 2.2, 1.8, "good"], [27, 13, 1.7, 2.1, "good"]];
const dust = [21, 9];
const COL = {good: "#7f9a3c", bad: "#e0b43a"};
function cellKind(x, y) {
  if (x === dust[0] && y === dust[1]) return "dust";
  for (const [cx, cy, rx, ry, k] of grains) if (((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 <= 1) return k;
  return null;
}

let slow = 1, step = -1, busy = false;
function anim(ms, f) { return new Promise(r => { const t0 = performance.now(), d = ms * slow;
  (function fr(t) { const k = Math.min(1, Math.max(0, (t - t0) / d)); f(k); k < 1 ? requestAnimationFrame(fr) : r(); })(t0); }); }
const ease = k => k < .5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2;

function base() { sc.innerHTML = ""; el("rect", {x: 0, y: 0, width: 760, height: 430, rx: 14, fill: "#fbf7ee"}); }
function drawNetwork() {
  base();
  el("rect", {x: 30, y: 300, width: 170, height: 22, rx: 5, fill: "#111"});
  [0, 1, 2, 3].forEach(i => el("ellipse", {cx: 60 + i * 34, cy: 296, rx: 9, ry: 6, fill: i === 2 ? COL.bad : COL.good}));
  el("rect", {x: 85, y: 120, width: 60, height: 60, rx: 12, fill: "#fdfcfa", stroke: "#242722", "stroke-width": 3});
  el("circle", {cx: 115, cy: 150, r: 16, fill: "#141414"}); el("circle", {cx: 109, cy: 144, r: 5, fill: "#666"});
  el("rect", {x: 111, y: 180, width: 8, height: 110, fill: "#888"});
  el("path", {id: "cone", d: "M115 166 L60 290 L170 290 Z", fill: "#8bc8fa", opacity: 0});
  txt(70, 110, "Wyze camera", {"font-weight": 700});
  el("rect", {x: 330, y: 150, width: 120, height: 80, rx: 8, fill: "#fdfcfa", stroke: "#242722", "stroke-width": 3});
  el("rect", {x: 375, y: 230, width: 30, height: 14, fill: "#888"}); el("rect", {x: 355, y: 244, width: 70, height: 6, rx: 3, fill: "#888"});
  txt(357, 140, "The Mac", {"font-weight": 700}); txt(352, 222, "🔒 password", {"font-size": 12});
  [[600, 70, "Your laptop"], [600, 185, "Teammate"], [600, 300, "Teammate"]].forEach(([x, y, n]) => {
    el("rect", {x, y, width: 110, height: 66, rx: 6, fill: "#fdfcfa", stroke: "#242722", "stroke-width": 3});
    el("path", {d: `M${x - 8} ${y + 66} h126 l-8 10 h-110 z`, fill: "#bbb", stroke: "#242722", "stroke-width": 2});
    txt(x + 26, y + 94, n, {"font-size": 12});
  });
  el("path", {d: "M150 150 C230 100 270 150 330 180", fill: "none", stroke: "#1e78d7", "stroke-width": 3, "stroke-dasharray": "6 6"});
  txt(205, 105, "Wi-Fi", {fill: "#1e78d7", "font-weight": 700});
  [103, 218, 333].forEach(y => el("path", {d: `M450 190 C520 190 530 ${y} 600 ${y}`, fill: "none", stroke: "#bbb", "stroke-width": 3, "stroke-dasharray": "6 6"}));
}
function photo(x, y) {
  const g = el("g", {transform: `translate(${x},${y})`});
  el("rect", {x: -16, y: -12, width: 32, height: 24, rx: 3, fill: "#111", stroke: "#fff", "stroke-width": 2}, g);
  el("ellipse", {cx: -6, cy: 0, rx: 4, ry: 3, fill: COL.good}, g); el("ellipse", {cx: 6, cy: 2, rx: 4, ry: 3, fill: COL.bad}, g);
  return g;
}
function along(d, k) { const p = el("path", {d, fill: "none"}); const L = p.getTotalLength(), pt = p.getPointAtLength(L * k); p.remove(); return pt; }

let cells = [];
function drawGrid() {
  base(); cells = [];
  txt(30, 46, "What your laptop works with: a grid of coloured dots", {"font-weight": 700, "font-size": 16});
  el("rect", {x: G.x - 4, y: G.y - 4, width: GW * G.s + 8, height: GH * G.s + 8, rx: 6, fill: "#000"});
  for (let y = 0; y < GH; y++) for (let x = 0; x < GW; x++) {
    const k = cellKind(x, y), fill = k === "good" ? COL.good : k === "bad" ? COL.bad : k === "dust" ? "#9c9c9c" : "#0b0b0b";
    cells.push({x, y, k, r: el("rect", {x: G.x + x * G.s, y: G.y + y * G.s, width: G.s - 1, height: G.s - 1, fill})});
  }
  el("circle", {cx: 150, cy: 210, r: 95, fill: "#fdfcfa", stroke: "#242722", "stroke-width": 3});
  for (let y = 0; y < 5; y++) for (let x = 0; x < 5; x++) {
    const k = cellKind(4 + x, 3 + y);
    el("rect", {x: 95 + x * 22, y: 155 + y * 22, width: 21, height: 21, fill: k === "good" ? COL.good : "#0b0b0b"});
  }
  txt(68, 330, "Zoomed in: 1 square = 1 dot", {"font-size": 13});
  el("path", {d: `M245 205 L${G.x + 4 * G.s} ${G.y + 3 * G.s}`, stroke: "#242722", "stroke-dasharray": "3 5", "stroke-width": 2, fill: "none"});
}
function counter() {
  const g = el("g");
  el("rect", {x: 330, y: 300, width: 392, height: 56, rx: 12, fill: "#fdfcfa", stroke: "#242722", "stroke-width": 2}, g);
  return {good: txt(352, 336, "Good 0", {"font-size": 22, "font-weight": 800, fill: "#1f8a3b"}, g), bad: txt(522, 336, "Bad 0", {"font-size": 22, "font-weight": 800, fill: "#c1121f"}, g)};
}
function boxesFor() {
  const out = grains.map(([cx, cy, rx, ry, k]) => ({x0: Math.ceil(cx - rx), x1: Math.floor(cx + rx), y0: Math.ceil(cy - ry), y1: Math.floor(cy + ry), k}));
  out.push({x0: dust[0], x1: dust[0], y0: dust[1], y1: dust[1], k: "dust"});
  return out;
}
function boxRect(b, col) {
  return el("rect", {x: G.x + b.x0 * G.s - 3, y: G.y + b.y0 * G.s - 3, width: (b.x1 - b.x0 + 1) * G.s + 5, height: (b.y1 - b.y0 + 1) * G.s + 5,
    fill: "none", stroke: col, "stroke-width": 3, rx: 3});
}
function pill(x, y, s) { const g = el("g"); const t = txt(x + 12, y + 21, s, {"font-weight": 800, fill: "#fff"}, g);
  const w = t.getComputedTextLength() + 24; g.insertBefore(el("rect", {x, y, width: w, height: 32, rx: 16, fill: "#f42324"}, g), t); return g; }
const yellow = () => cells.forEach(c => c.k && c.r.setAttribute("fill", "#ffe600"));

const RUN = [
 async () => { drawNetwork(); const c = document.getElementById("cone");
   await anim(900, k => c.setAttribute("opacity", (Math.sin(k * Math.PI * 3) ** 2 * .5).toFixed(2))); photo(115, 240); },
 async () => { drawNetwork(); const p = photo(150, 150), d = "M150 150 C230 100 270 150 330 180";
   await anim(1600, k => { const pt = along(d, ease(k)); p.setAttribute("transform", `translate(${pt.x},${pt.y})`); }); },
 async () => { drawNetwork(); photo(390, 182);
   const ps = [103, 218, 333].map(y => [photo(450, 190), `M450 190 C520 190 530 ${y} 600 ${y}`]);
   await anim(1600, k => ps.forEach(([p, d]) => { const pt = along(d, ease(k)); p.setAttribute("transform", `translate(${pt.x},${pt.y})`); }));
   ps.forEach(([p]) => p.remove()); [103, 218, 333].forEach(y => photo(655, y)); },
 async () => { drawGrid(); const blk = el("rect", {x: G.x - 4, y: G.y - 4, width: GW * G.s + 8, height: GH * G.s + 8, fill: "#111", rx: 6});
   const im = el("g"); grains.forEach(([cx, cy, rx, ry, k]) => el("ellipse", {cx: G.x + (cx + .5) * G.s, cy: G.y + (cy + .5) * G.s, rx: rx * G.s, ry: ry * G.s, fill: COL[k]}, im));
   await anim(1800, k => { blk.setAttribute("opacity", 1 - k); im.setAttribute("opacity", 1 - k); }); blk.remove(); im.remove(); },
 async () => { drawGrid(); cells.forEach(c => c.r.setAttribute("opacity", .4));
   const scan = el("rect", {x: G.x, y: G.y, width: G.s, height: GH * G.s, fill: "#1e78d7", opacity: .4});
   const p = pill(G.x + 20, 300, "57,600 dots checked, 5 times a second!"); p.setAttribute("opacity", 0);
   await anim(3200, k => { const col = Math.floor(k * GW); scan.setAttribute("x", G.x + Math.min(col, GW - 1) * G.s);
     cells.forEach(c => { if (c.x <= col) { c.r.setAttribute("opacity", 1); if (c.k) c.r.setAttribute("fill", "#ffe600"); } });
     p.setAttribute("opacity", k > .45 ? 1 : 0); }); scan.remove(); },
 async () => { drawGrid(); yellow(); const bs = boxesFor().map(b => boxRect(b, "#1e78d7"));
   bs.forEach(r => r.setAttribute("opacity", 0));
   await anim(1600, k => bs.forEach((r, i) => r.setAttribute("opacity", k * bs.length > i ? 1 : 0))); },
 async () => { drawGrid(); yellow(); const bs = boxesFor(); bs.forEach(b => b.k !== "dust" && boxRect(b, "#1e78d7"));
   const d = boxRect(bs[bs.length - 1], "#f42324"); const dx = G.x + dust[0] * G.s, dy = G.y + dust[1] * G.s;
   const lab = txt(dx - 36, dy - 12, "1 dot: dust!", {"font-weight": 800, fill: "#c1121f"});
   await anim(2000, k => { const f = Math.max(0, (k - .55) / .45); d.setAttribute("opacity", 1 - f); lab.setAttribute("opacity", 1 - f);
     if (k > .55) cells.forEach(c => c.k === "dust" && c.r.setAttribute("fill", "#0b0b0b")); }); },
 async () => { drawGrid(); yellow(); cells.forEach(c => c.k === "dust" && c.r.setAttribute("fill", "#0b0b0b"));
   const n = counter(), bs = boxesFor().filter(b => b.k !== "dust"); let g = 0, b = 0;
   const show = bx => { bx.drawn = 1; boxRect(bx, bx.k === "good" ? "#2fbf55" : "#f42324");
     cells.forEach(c => c.k === bx.k && c.x >= bx.x0 - 1 && c.x <= bx.x1 + 1 && c.y >= bx.y0 - 1 && c.y <= bx.y1 + 1 && c.r.setAttribute("fill", COL[bx.k]));
     bx.k === "good" ? g++ : b++; n.good.textContent = "Good " + g; n.bad.textContent = "Bad " + b; };
   await anim(2400, k => { const upto = Math.floor(k * bs.length + .001); bs.forEach((bx, i) => { if (i < upto && !bx.drawn) show(bx); }); });
   bs.forEach(bx => !bx.drawn && show(bx)); },
 async () => { drawGrid(); cells.forEach(c => c.k === "dust" && c.r.setAttribute("fill", "#0b0b0b"));
   const n = counter(); n.good.textContent = "Good 4"; n.bad.textContent = "Bad 2";
   const layer = el("g"); boxesFor().filter(b => b.k !== "dust").forEach(bx => layer.appendChild(boxRect(bx, bx.k === "good" ? "#2fbf55" : "#f42324")));
   pill(G.x + 50, 368, "…and again, 5 times every second");
   await anim(2600, k => layer.setAttribute("opacity", (Math.sin(k * Math.PI * 5) ** 2 * .7 + .3).toFixed(2))); layer.setAttribute("opacity", 1); }
];

const nextB = document.getElementById("next"), say = document.getElementById("say");
function mark() { [...ol.children].forEach((li, i) => li.className = i < step ? "done" : i === step ? "now" : ""); }
async function go() {
  if (busy || step >= STEPS.length - 1) return;
  busy = true; nextB.disabled = true; step++; mark(); say.textContent = STEPS[step][2];
  await RUN[step](); busy = false;
  nextB.disabled = step >= STEPS.length - 1; nextB.textContent = step >= STEPS.length - 1 ? "Done ✓" : "Next step ▶";
}
nextB.onclick = go;
document.getElementById("slow").onclick = e => { slow = slow === 1 ? 2.5 : 1; e.target.textContent = "🐢 Slow motion: " + (slow > 1 ? "on" : "off"); };
document.getElementById("again").onclick = () => { if (busy) return; step = -1; mark(); drawNetwork(); say.innerHTML = "Press <b>Next step</b> to start."; nextB.disabled = false; nextB.textContent = "Next step ▶"; };
window.Flow = { enter() { document.getElementById("again").onclick(); } };
drawNetwork(); mark();
})();
