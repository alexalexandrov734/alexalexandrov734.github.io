const $ = s => document.querySelector(s);
const root = document.documentElement;

/* ---------- theme: follow the system until the visitor picks one ---------- */
const themeSwitch = $('.theme');
const systemDark = matchMedia('(prefers-color-scheme: dark)');
const calm = matchMedia('(prefers-reduced-motion: reduce)');

function setTheme(theme) {
  root.dataset.theme = theme;
  themeSwitch.setAttribute('aria-checked', theme === 'dark');
  $('meta[name=theme-color]').content = theme === 'dark' ? '#0B0D0E' : '#F3F5F2';
  dispatchEvent(new Event('themechange'));
}
function savedTheme() {
  try { return localStorage.getItem('theme'); } catch { return null; }
}
setTheme(root.dataset.theme);
themeSwitch.addEventListener('click', () => {
  const next = root.dataset.theme === 'dark' ? 'light' : 'dark';
  try { localStorage.setItem('theme', next); } catch {}
  if (!document.startViewTransition || calm.matches) return setTheme(next);
  const fade = document.startViewTransition(() => setTheme(next));
  fade.ready.catch(() => {});   // a second click cuts the first fade short, which is fine
});
systemDark.addEventListener('change', e => {
  if (!savedTheme()) setTheme(e.matches ? 'dark' : 'light');
});

/* ---------- the pulley on its shaft: loaded only for visitors who allow motion ---------- */
if ($('.hero-pulley')) {
  const shaft = () => import('./shaft.js');
  const run = async () => {
    root.classList.toggle('moves', !calm.matches);
    try { await (calm.matches ? (await shaft()).stop() : (await shaft()).start()); }
    catch { root.classList.remove('moves'); }      // the finished pictures are still there
  };
  if (!calm.matches) run();
  calm.addEventListener('change', run);
}

/* ---------- puzzle box apart: live 3D, loaded when the section is near. Without it, 25 pictures ---------- */
const stage = $('#stage');
if (stage) {
  const slider = $('#apart');
  const labels = $('.labels');
  const frames = [];
  frames[24] = stage.querySelector('img');

  function showFrame() {
    const k = +slider.value;
    if (!frames[k]) return;
    frames.forEach((img, n) => img.toggleAttribute('data-off', n !== k));
    labels.classList.toggle('hide', k <= 22);
  }
  function loadFrames() {
    slider.addEventListener('input', showFrame);
    for (let n = 23; n >= 0; n--) {
      const img = new Image(1440, 1080);
      img.src = `img/pzf${String(n).padStart(2, '0')}.webp`;
      img.alt = '';
      img.setAttribute('data-off', '');
      frames[n] = img;
      frames[24].after(img);
    }
    showFrame();
  }
  new IntersectionObserver((entries, io) => {
    if (entries.some(e => e.isIntersecting)) {
      io.disconnect();
      if (navigator.connection?.saveData) return loadFrames();
      import('./box3d.js')
        .then(m => m.liveBox({ stage, slider, labels, back: $('.turn-back'), calm, fail: loadFrames }))
        .catch(loadFrames);
    }
  }, { rootMargin: '800px' }).observe(stage);
}

/* ---------- the pulley and the lander can be turned: live 3D, loaded once the page has settled and they are near ---------- */
if ($('.hero-pulley') && window.DecompressionStream && !navigator.connection?.saveData) {
  const settled = new Promise(done => {
    const soon = () => (window.requestIdleCallback || setTimeout)(done, { timeout: 2000 });
    document.readyState === 'complete' ? soon() : addEventListener('load', soon, { once: true });
  });
  let turn = settled;                                    // one at a time
  for (const [which, seen, near] of [['top', '.hero', 0], ['lander', '.lander-pic', 200], ['end', '.contact', 600]]) {
    new IntersectionObserver((entries, io) => {
      if (!entries.some(e => e.isIntersecting)) return;
      io.disconnect();
      turn = turn.then(async () => {
        const place = await (await import('./turn.js')).placeModel(which, calm);
        if (which === 'lander') return;
        const link = async () => { if (!calm.matches) (await import('./shaft.js')).follow(which, place); };
        calm.addEventListener('change', link);
        link();
      }).catch(() => {});                              // the picture is still there
    }, { rootMargin: near + 'px' }).observe($(seen));
  }
}

/* ---------- pulley page: the row of parts scrolls sideways on phones, so let the keyboard reach it there ---------- */
const row = $('.fw-row');
if (row) {
  new ResizeObserver(() => { row.tabIndex = row.scrollWidth > row.clientWidth + 1 ? 0 : -1; }).observe(row);
}
