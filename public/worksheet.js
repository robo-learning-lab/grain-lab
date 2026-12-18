// Team worksheet: every field with data-k is saved to the Mac (one shared sheet for the team).
(() => {
  const body = document.getElementById("tlog");
  for (let r = 1; r <= 6; r++) {
    const tr = document.createElement("tr");
    tr.innerHTML = `<td>${r}</td>` + ["date", "guess", "right", "changed", "why"].map(c =>
      `<td><input type="text" data-k="log-${r}-${c}" aria-label="Round ${r} ${c}"${r === 1 && c === "changed" ? ' placeholder="first try"' : ""}></td>`).join("");
    body.appendChild(tr);
  }
  const fields = () => [...document.querySelectorAll("#v-worksheet [data-k]")];
  const saved = document.getElementById("wsSaved");
  let timer = null, loaded = false;

  function setStatus(state, text) {
    saved.dataset.state = state;
    saved.textContent = text;
  }
  async function load() {
    try {
      const data = await (await fetch("/worksheet")).json();
      fields().forEach(f => { const v = data[f.dataset.k]; if (f.type === "checkbox") f.checked = !!v; else f.value = v || ""; });
      loaded = true;
      setStatus("idle", "");
    } catch {
      setStatus("err", "Could not load notebook");
    }
  }
  async function save() {
    const data = {};
    fields().forEach(f => { data[f.dataset.k] = f.type === "checkbox" ? f.checked : f.value; });
    try {
      const r = await fetch("/worksheet", {method: "PUT", body: JSON.stringify(data)});
      setStatus(r.ok ? "saved" : "err", r.ok ? "Saved ✓" : "Not saved: is the Mac on?");
    } catch {
      setStatus("err", "Not saved: is the Mac on?");
    }
  }
  const sheet = document.getElementById("v-worksheet");
  sheet.addEventListener("input", e => {
    if (!loaded || !e.target.matches("[data-k]")) return;
    setStatus("saving", "Saving…"); clearTimeout(timer); timer = setTimeout(save, 400);
  });
  sheet.addEventListener("change", e => {
    if (!loaded || !e.target.matches("[data-k]")) return;
    clearTimeout(timer); setStatus("saving", "Saving…"); save();
  });
  window.Worksheet = { enter: load };
})();
