const get = id => document.getElementById(id);
const preferredMotion = matchMedia('(prefers-reduced-motion: reduce)');
const storage = {
  read(key) {
    try { return JSON.parse(localStorage.getItem(key)); }
    catch { return null; }
  },
  write(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); }
    catch { /* The effects also work without browser storage. */ }
  }
};

export { get, preferredMotion, storage };
