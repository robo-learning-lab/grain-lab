// One page, four tabs. The address (#flow, #lab, ...) picks the tab, so tabs can be bookmarked.
const Setup = {
  async enter() {
    const info = await (await fetch("/info")).json();
    document.getElementById("addr").textContent = info.address || "This Mac is not on Wi-Fi";
    const r = await (await fetch("/cameras")).json(), ul = document.getElementById("camList");
    ul.innerHTML = "";
    r.cameras.forEach(c => { const li = document.createElement("li"); li.textContent = c.name + (c.id === r.current ? " (in use)" : ""); ul.appendChild(li); });
  }
};
const VIEWS = {flow: window.Flow, objects: window.Objects, teach: window.Teach, lab: window.Lab, worksheet: window.Worksheet, setup: Setup};
let current = null;
function show() {
  const name = (location.hash || "#flow").slice(1);
  const v = VIEWS[name] ? name : "flow";
  if (v === current) return;
  if (current && VIEWS[current].leave) VIEWS[current].leave();
  document.querySelectorAll(".view").forEach(s => s.classList.toggle("on", s.id === "v-" + v));
  document.querySelectorAll(".tabs a").forEach(a => a.classList.toggle("on", a.dataset.v === v));
  current = v;
  if (VIEWS[v].enter) VIEWS[v].enter();
  window.scrollTo(0, 0);
}
addEventListener("hashchange", show);
show();
