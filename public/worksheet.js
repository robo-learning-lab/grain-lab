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

  async function load() {
    const data = await (await fetch("/worksheet")).json();
    fields().forEach(f => { const v = data[f.dataset.k]; if (f.type === "checkbox") f.checked = !!v; else f.value = v || ""; });
    loaded = true;
  }
  async function save() {
    const data = {};
    fields().forEach(f => { data[f.dataset.k] = f.type === "checkbox" ? f.checked : f.value; });
    const r = await fetch("/worksheet", {method: "PUT", body: JSON.stringify(data)});
    saved.textContent = r.ok ? "Saved ✓" : "Not saved: is the Mac on?";
  }
  document.getElementById("v-worksheet").addEventListener("input", () => {
    if (!loaded) return;
    saved.textContent = "Saving…"; clearTimeout(timer); timer = setTimeout(save, 800);
  });
  window.Worksheet = { enter: load };
})();
