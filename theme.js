(() => {
  const root = document.documentElement;
  const key = 'yorunote-theme';
  const colors = { night: '#0b101d', day: '#fff3e5', dusk: '#38242f' };
  const normalize = value => Object.hasOwn(colors, value) ? value : 'day';

  function savedTheme() {
    try { return normalize(localStorage.getItem(key)); }
    catch { return 'day'; }
  }

  root.dataset.theme = savedTheme();

  document.addEventListener('readystatechange', () => {
    const picker = document.getElementById('theme-toggle');
    const color = document.querySelector('meta[name="theme-color"]');

    function reflect() {
      const mode = root.dataset.theme;
      color?.setAttribute('content', colors[mode]);
      if (picker) picker.value = mode;
    }

    function change(mode) {
      if (root.dataset.theme === mode) return;
      root.dataset.theme = mode;
      reflect();
      document.dispatchEvent(new Event('yorunote:theme'));
    }

    reflect();
    picker?.addEventListener('change', () => {
      const mode = normalize(picker.value);
      try { localStorage.setItem(key, mode); }
      catch { /* The theme can still change in the current page. */ }
      change(mode);
    });
    addEventListener('storage', event => {
      if (event.key === key && event.storageArea === localStorage) change(normalize(event.newValue));
    });
    addEventListener('pageshow', event => {
      if (event.persisted) change(savedTheme());
    });
  }, { once: true });
})();
