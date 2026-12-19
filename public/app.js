// One page, four tabs. The address (#flow, #lab, ...) picks the tab, so tabs can be bookmarked.
const Setup = {
  async enter() {
    try {
      const info = await (await fetch("/info")).json();
      document.getElementById("addr").textContent = info.address || "This Mac is not on Wi-Fi";
    } catch {
      document.getElementById("addr").textContent = "Could not reach this Mac.";
    }
    const ul = document.getElementById("camList");
    ul.innerHTML = "";
    try {
      const r = await (await fetch("/cameras")).json();
      if (!r.cameras || !r.cameras.length) {
        const li = document.createElement("li"); li.textContent = "No external cameras plugged in yet."; ul.appendChild(li);
      } else {
        r.cameras.forEach(c => { const li = document.createElement("li"); li.textContent = c.name + (c.id === r.current ? " (in use)" : ""); ul.appendChild(li); });
      }
    } catch {
      const li = document.createElement("li"); li.textContent = "Could not load cameras."; ul.appendChild(li);
    }
  }
};
const VIEWS = {lab: window.Lab, worksheet: window.Worksheet, objects: window.Objects, teach: window.Teach, flow: window.Flow, setup: Setup};
const ALIAS = {notebook: "worksheet", coach: "setup"};
let current = null;
function show() {
  const raw = (location.hash || "#lab").slice(1);
  const name = ALIAS[raw] || raw;
  const v = VIEWS[name] ? name : "lab";
  if (v === current) return;
  if (current && VIEWS[current].leave) VIEWS[current].leave();
  document.querySelectorAll(".view").forEach(s => s.classList.toggle("on", s.id === "v-" + v));
  document.querySelectorAll("[data-v]").forEach(a => a.classList.toggle("on", a.dataset.v === v));
  current = v;
  if (VIEWS[v].enter) VIEWS[v].enter();
  window.scrollTo(0, 0);
}
addEventListener("hashchange", show);
show();
// Stop the camera when the page is hidden or closed; start it again when the page comes back.
// The Mac turns the camera off about 10 seconds after the last page stops watching.
document.addEventListener("visibilitychange", () => {
  const v = current && VIEWS[current];
  if (!v) return;
  if (document.hidden) { if (v.leave) v.leave(); }
  else if (v.enter) v.enter();
});
addEventListener("pagehide", () => { const v = current && VIEWS[current]; if (v && v.leave) v.leave(); });
