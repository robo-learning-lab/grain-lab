// Camera bar for the Objects and Teach views: pick the camera right above the picture, and see if it is live.
(() => {
  const ICON = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 8a2 2 0 0 1 2-2h2l2-2h6l2 2h2a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><circle cx="12" cy="13" r="3.5"/></svg>';
  const bars = [...document.querySelectorAll("[data-cambar]")];
  const state = (b, k, t) => { const s = b.querySelector(".camstate"); s.textContent = t; s.className = "camstate " + k; };
  async function fill() {
    let r; try { r = await (await fetch("/cameras")).json(); } catch { return; }
    bars.forEach(b => {
      const s = b.querySelector("select"); s.innerHTML = "";
      r.cameras.forEach(c => { const o = document.createElement("option"); o.value = c.id; o.textContent = c.name; o.selected = c.id === r.current; s.appendChild(o); });
      if (!r.cameras.some(c => c.id === r.current)) state(b, "off", "No camera found");
    });
  }
  bars.forEach(b => {
    b.className = "cambar";
    b.innerHTML = `<label class="camlbl">${ICON}Camera<select aria-label="Pick a camera"></select></label><b class="camstate">Connecting…</b>`;
    const img = document.getElementById(b.dataset.cambar);
    img.addEventListener("load", () => state(b, "live", "● Live"));
    img.addEventListener("error", () => state(b, "off", "Not connected"));
    b.querySelector("select").onchange = async e => {
      state(b, "", "Connecting…");
      await fetch("/camera", {method: "PUT", body: e.target.value});
      setTimeout(() => { img.src = "/stream.mjpg?" + Date.now(); }, 1500);
    };
  });
  fill(); addEventListener("hashchange", fill);
})();
