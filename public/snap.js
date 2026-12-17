// Safari can show a live MJPEG stream but cannot read its pixels, so the rules would see nothing.
// Snap keeps a still copy of the newest frame (from /frame.jpg) that every browser can read.
window.Snap = (() => {
  const img = new Image(); let busy = false, ok = false;
  img.onload = () => { busy = false; ok = true; };
  img.onerror = () => { busy = false; };
  return {
    refresh() { if (!busy) { busy = true; img.src = "/frame.jpg?" + Date.now(); } },
    ready: () => ok && img.naturalWidth > 0,
    img
  };
})();
