(() => {
// Objects tab: the trained model (YOLO on this Mac) names what the camera sees.
const $ = id => document.getElementById(id);
const cam = $("oCam"), layer = $("oLayer");
const PAL = ["#f42324", "#1e78d7", "#1f8a3b", "#f5b301", "#8e44ad", "#e67e22", "#16a085", "#c0392b"];
const colour = {}; let nextC = 0;
const col = n => colour[n] || (colour[n] = PAL[nextC++ % PAL.length]);
const tap = document.createElement("canvas").getContext("2d");
let on = false, timer = null, frames = 0, t0 = performance.now(), last = 0;

$("oConf").oninput = () => { $("oConfV").textContent = $("oConf").value + "%"; };

async function poll() {
  if (!on) return;
  try {
    const r = await (await fetch("/objects")).json();
    if (r.off) { $("oModel").textContent = "Model: not running"; $("oList").innerHTML = '<li class="sub">The model is not running on the Mac. Ask the grown-up to start it.</li>'; draw([] , 1, 1); }
    else if (r.t !== last) {
      last = r.t;
      if (cam.naturalWidth) tap.drawImage(cam, 0, 0, 2, 2);
      const min = $("oConf").value / 100, objs = r.objects.filter(o => o.conf >= min);
      draw(objs, r.w, r.h); list(objs);
      $("oModel").textContent = `Model: ${r.model.replace(/^yolo/i, "YOLO")} · knows ${r.classes || 80} things · ${r.device === "mps" ? "Mac GPU" : r.device} · ${r.ms} ms a look`;
      frames++; const now = performance.now();
      if (now - t0 > 2000) { $("oFps").textContent = (frames * 1000 / (now - t0)).toFixed(1) + " looks a second · " + r.ms + " ms each"; frames = 0; t0 = now; }
    }
  } catch (e) { /* Mac busy: try again next time */ }
  timer = setTimeout(poll, 150);
}

function draw(objs, w, h) {
  const d = devicePixelRatio;
  layer.width = layer.clientWidth * d; layer.height = layer.clientHeight * d;
  const g = layer.getContext("2d"), sx = layer.width / w, sy = layer.height / h;
  g.clearRect(0, 0, layer.width, layer.height);
  g.font = `700 ${15 * d}px ui-rounded, system-ui, sans-serif`; g.lineWidth = 3 * d;
  objs.forEach(o => {
    const c = col(o.name), x = o.x * sx, y = o.y * sy, label = o.name + " " + Math.round(o.conf * 100) + "%";
    g.strokeStyle = c; g.strokeRect(x, y, o.w * sx, o.h * sy);
    const tw = g.measureText(label).width + 10 * d, th = 22 * d, ty = y > th ? y - th : y;
    g.fillStyle = c; g.fillRect(x - 1.5 * d, ty, tw, th);
    g.fillStyle = "#fff"; g.fillText(label, x + 4 * d, ty + 16 * d);
  });
}

function list(objs) {
  const n = {};
  objs.forEach(o => { n[o.name] = (n[o.name] || 0) + 1; });
  const names = Object.keys(n).sort((a, b) => n[b] - n[a]);
  $("oList").innerHTML = names.length ? "" : '<li class="sub">Nothing it knows. Try a cup, a phone, a book or a person.</li>';
  names.forEach(k => {
    const li = document.createElement("li");
    const s = document.createElement("span"); s.innerHTML = '<span class="sw"></span>'; s.firstChild.style.background = col(k);
    s.append(k); const b = document.createElement("b"); b.textContent = n[k];
    li.append(s, b); $("oList").appendChild(li);
  });
}

cam.onload = () => { $("oWait").style.display = "none"; };
cam.onerror = () => { if (!on) return; $("oWait").style.display = "grid"; $("oWait").textContent = "Camera not answering. Retrying…"; setTimeout(() => cam.src = "/stream.mjpg?" + Date.now(), 3000); };

window.Objects = {
  enter() { on = true; cam.src = "/stream.mjpg?" + Date.now(); poll(); },
  leave() { on = false; clearTimeout(timer); cam.removeAttribute("src"); }
};
})();
