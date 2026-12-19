(() => {
// Teach tab: kids train a tiny model in this page's memory.
// Each example is 16 coloured squares (4 x 4) from the square in the middle of the picture.
// Guess = the 5 closest stored examples vote. Nothing is saved or sent anywhere.
const $ = id => document.getElementById(id);
const cam = $("tCam"), layer = $("tLayer");
const G = 4, K = 5, MIN = 10, MAXEX = 200;
const work = document.createElement("canvas"), wctx = work.getContext("2d", {willReadFrequently: true});
work.width = work.height = 32;
let ex = {A: [], B: []}, model = null, on = false, adding = null, timer = null, step = 1;

// The square: middle of the picture, 45% of its height.
function square() { const w = cam.naturalWidth, h = cam.naturalHeight, s = Math.round(h * 0.45); return [(w - s) / 2, (h - s) / 2, s]; }

function features() {
  const [x, y, s] = square();
  Snap.refresh(); const src = Snap.ready() ? Snap.img : cam;
  wctx.drawImage(src, x, y, s, s, 0, 0, 32, 32);
  const d = wctx.getImageData(0, 0, 32, 32).data, f = new Float32Array(G * G * 3), n = 32 / G;
  for (let gy = 0; gy < G; gy++) for (let gx = 0; gx < G; gx++) {
    let r = 0, g = 0, b = 0;
    for (let yy = 0; yy < n; yy++) for (let xx = 0; xx < n; xx++) {
      const i = ((gy * n + yy) * 32 + gx * n + xx) * 4; r += d[i]; g += d[i + 1]; b += d[i + 2];
    }
    const k = (gy * G + gx) * 3, m = n * n * 255; f[k] = r / m; f[k + 1] = g / m; f[k + 2] = b / m;
  }
  return f;
}

function swatch(f) {
  const c = document.createElement("canvas"); c.width = c.height = G; const g = c.getContext("2d");
  for (let i = 0; i < G * G; i++) { g.fillStyle = `rgb(${f[i*3]*255|0},${f[i*3+1]*255|0},${f[i*3+2]*255|0})`; g.fillRect(i % G, (i / G) | 0, 1, 1); }
  c.title = "What the model remembers: 16 squares"; return c;
}

function name(k) { return ($("tName" + k).value.trim() || "Thing " + k); }

function guess(f) {
  const all = [];
  for (const k of ["A", "B"]) for (const e of model[k]) {
    let d = 0; for (let i = 0; i < f.length; i++) { const t = f[i] - e[i]; d += t * t; }
    all.push([d, k]);
  }
  all.sort((a, b) => a[0] - b[0]);
  const top = all.slice(0, K), votes = {A: 0, B: 0}; top.forEach(([, k]) => votes[k]++);
  const k = votes.A >= votes.B ? "A" : "B";
  return {k, sure: Math.round(votes[k] / top.length * 100)};
}

function setStep(n) {
  step = n;
  document.querySelectorAll("#tSteps li").forEach(li => { const s = +li.dataset.s; li.className = s < n ? "done" : s === n ? "now" : ""; });
}
function refresh() {
  for (const k of ["A", "B"]) $("tCnt" + k).textContent = ex[k].length + (ex[k].length === 1 ? " example" : " examples") + (ex[k].length < MIN ? ` (need ${MIN})` : "");
  const ready = ex.A.length >= MIN && ex.B.length >= MIN;
  $("tTrain").disabled = !ready;
  if (model) setStep(Math.max(step, 4)); else if (ready) setStep(3); else if (ex.A.length || ex.B.length) setStep(2); else setStep(name("A") !== "Thing A" || name("B") !== "Thing B" ? 2 : 1);
}

function draw() {
  if (!on) return;
  timer = setTimeout(draw, 200); // 5 times a second
  if (!cam.naturalWidth) return;
  const d = devicePixelRatio; layer.width = layer.clientWidth * d; layer.height = layer.clientHeight * d;
  const g = layer.getContext("2d"), sx = layer.width / cam.naturalWidth, sy = layer.height / cam.naturalHeight, [x, y, s] = square();
  g.clearRect(0, 0, layer.width, layer.height);
  g.lineWidth = 4 * d; g.strokeStyle = adding ? "#f42324" : "#fff"; g.setLineDash(adding ? [] : [10 * d, 6 * d]);
  g.strokeRect(x * sx, y * sy, s * sx, s * sy);
  const f = features();
  if (adding && ex[adding].length < MAXEX) {
    ex[adding].push(f);
    const mem = $("tMem" + adding); mem.prepend(swatch(f)); while (mem.children.length > 24) mem.lastChild.remove();
    if (model) $("tMsg").textContent = "New examples added. Press Train again to use them.";
    refresh();
  }
  if (model) {
    const r = guess(f);
    $("tGuess").innerHTML = `I think: ${name(r.k).replace(/[<&]/g, "")} <small>${r.sure}% of the 5 closest examples agree</small>`;
  }
}

function hold(k) {
  const b = $("tAdd" + k);
  const start = e => {
    e.preventDefault();
    if (!cam.naturalWidth) { $("tMsg").textContent = "Waiting for the camera…"; return; }
    adding = k; b.classList.add("on");
  };
  const stop = () => { if (adding === k) adding = null; b.classList.remove("on"); };
  b.addEventListener("pointerdown", start); b.addEventListener("pointerup", stop);
  b.addEventListener("pointerleave", stop); b.addEventListener("pointercancel", stop);
}
hold("A"); hold("B");
$("tNameA").oninput = $("tNameB").oninput = refresh;
$("tTrain").onclick = () => {
  model = {A: ex.A.slice(), B: ex.B.slice()};
  $("tMsg").textContent = `Trained on ${model.A.length + model.B.length} examples.`;
  setStep(4); refresh();
};
$("tForget").onclick = () => {
  const b = $("tForget");
  if (!b.dataset.sure) { b.dataset.sure = 1; b.textContent = "Tap again to delete all examples"; setTimeout(() => { delete b.dataset.sure; b.textContent = "Forget everything"; }, 4000); return; }
  delete b.dataset.sure; b.textContent = "Forget everything";
  ex = {A: [], B: []}; model = null; $("tMemA").innerHTML = $("tMemB").innerHTML = "";
  $("tGuess").textContent = "Not trained yet."; $("tMsg").textContent = "Forgotten. Nothing was saved."; refresh();
};
// After the first test, a wrong guess is fixed by adding examples: show step 5 once they add again.
["A", "B"].forEach(k => $("tAdd" + k).addEventListener("pointerdown", () => { if (model) setStep(5); }));

cam.onload = () => { $("tWait").style.display = "none"; };
cam.onerror = () => { if (!on) return; $("tWait").style.display = "grid"; $("tWait").textContent = "Camera not answering. Retrying…"; setTimeout(() => cam.src = "/stream.mjpg?" + Date.now(), 3000); };

window.Teach = {
  enter() { on = true; cam.src = "/stream.mjpg?" + Date.now(); refresh(); draw(); },
  leave() { on = false; adding = null; clearTimeout(timer); cam.removeAttribute("src"); }
};
refresh();
})();
