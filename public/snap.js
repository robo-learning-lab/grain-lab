// Safari can show a live MJPEG stream but cannot read its pixels, so the rules would see nothing.
// Snap keeps the newest *finished* still frame (from /frame.jpg) that every browser can read.
// A new frame loads in the background and is swapped in only once it has fully loaded.
window.Snap = (() => {
  let current = null, loading = false;
  return {
    refresh() {
      if (loading) return; loading = true;
      const im = new Image();
      im.onload = () => { current = im; loading = false; };
      im.onerror = () => { loading = false; };
      im.src = "/frame.jpg?" + Date.now();
    },
    ready: () => !!current,
    get img() { return current; }
  };
})();
