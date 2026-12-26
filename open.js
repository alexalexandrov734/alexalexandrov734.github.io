/* The first screen: only the name. Scrolling opens the site out of its two x's.
   The page stays put underneath (CSS holds it with position:sticky) while the x's grow into windows onto it.
   Everything follows the scroll position, so scrolling back up closes it again.
   The head of index.html decides whether there is an opening, with the class `opens`. */
(() => {
  const root = document.documentElement, stage = document.querySelector('.opening');
  if (!stage || !root.classList.contains('opens')) return;

  // the x of Mona Sans at this weight and width, in ems from its center
  const X = [[-.34, -.268], [-.114, -.268], [.001, -.105], [.115, -.268], [.336, -.268], [.129, -.011],
    [.347, .272], [.119, .272], [-.007, .101], [-.132, .272], [-.351, .272], [-.126, -.008]];
  const CENTER = [.344, .818], HALF = .345;       // from the top left of the letter's box

  const page = document.querySelector('.page'), under = stage.querySelector('i'), canvas = stage.querySelector('canvas');
  const name = stage.querySelector('.opening-name'), label = name.querySelector('p'), xs = [...stage.querySelectorAll('b')], sides = [...stage.querySelectorAll('span')];
  const g = canvas.getContext('2d');
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const clamp = n => Math.min(1, Math.max(0, n));
  let m, queued = false, drawn = 0;      // drawn: the scroll position last shown

  /* How far the x reaches from its center in one direction, at size 1. */
  function reach(dx, dy) {
    for (let i = 0; i < X.length; i++) {
      const [ax, ay] = X[i], [bx, by] = X[(i + 1) % X.length], ex = bx - ax, ey = by - ay, d = dx * ey - dy * ex;
      if (!d) continue;
      const t = (ax * ey - ay * ex) / d, u = (ax * dy - ay * dx) / d;
      if (t > 0 && u >= -1e-6 && u <= 1 + 1e-6) return t;
    }
    return .1;
  }

  function measure() {
    const w = stage.clientWidth, h = stage.clientHeight, sharp = Math.min(devicePixelRatio || 1, 2);
    const em = parseFloat(getComputedStyle(name).fontSize);
    if (canvas.width !== Math.round(w * sharp) || canvas.height !== Math.round(h * sharp)) {
      canvas.width = Math.round(w * sharp);
      canvas.height = Math.round(h * sharp);
    }
    const spots = xs.map(x => { const r = x.getBoundingClientRect(); return [r.left + CENTER[0] * em, r.top + CENTER[1] * em]; });
    const mid = [0, 1].map(i => (spots[0][i] + spots[1][i]) / 2);
    // the size at which the x covers the whole window from the middle of the two
    const edge = [];
    for (let i = 0; i <= 60; i++) edge.push([w * i / 60, 0], [w * i / 60, h], [0, h * i / 60], [w, h * i / 60]);
    const full = Math.max(...edge.map(([a, b]) => {
      const dx = a - mid[0], dy = b - mid[1], far = Math.hypot(dx, dy) || 1;
      return far / (reach(dx / far, dy / far) * em);
    }));
    m = { w, h, sharp, em, spots, mid, full: full * 1.03, run: document.body.offsetHeight - page.offsetHeight, color: getComputedStyle(stage).getPropertyValue('--cover') };
    draw();
  }

  function draw() {
    queued = false;
    if (!root.classList.contains('opens')) return;
    drawn = scrollY;
    const p = clamp(drawn / m.run);
    stage.style.visibility = p === 1 ? 'hidden' : '';
    stage.classList.toggle('going', p > 0);
    label.style.opacity = 1 - clamp(p / .1);      // the lines under the name step aside before the x's reach them
    if (p === 0 || p === 1) { for (const el of sides) el.style.transform = ''; return; }
    const size = m.full ** clamp(p / .97), push = (size - 1) * HALF * m.em;
    // the two x's slide together into one while they grow
    const near = clamp((p - .1) / .45), apart = 1 - near * near * (3 - 2 * near);
    under.style.opacity = 1 - clamp((p - .12) / .2);
    for (const el of sides) el.style.transform = `translateX(${el.nextElementSibling ? -push : push}px)`;
    g.setTransform(m.sharp, 0, 0, m.sharp, 0, 0);
    g.globalCompositeOperation = 'source-over';
    g.clearRect(0, 0, m.w, m.h);
    g.fillStyle = m.color;
    g.fillRect(0, 0, m.w, m.h);
    g.globalCompositeOperation = 'destination-out';
    for (const spot of m.spots) {
      const [x, y] = spot.map((n, i) => m.mid[i] + (n - m.mid[i]) * apart);
      g.beginPath();
      for (const [a, b] of X) g.lineTo(x + a * size * m.em, y + b * size * m.em);
      g.fill();
    }
  }
  const queue = () => { if (!queued) { queued = true; requestAnimationFrame(draw); } };
  const open = behavior => { if (root.classList.contains('opens') && scrollY < m.run) scrollTo({ top: m.run, behavior }); };

  try { measure(); } catch { root.classList.remove('opens'); return; }
  document.fonts.ready.then(measure);
  addEventListener('resize', measure);
  addEventListener('themechange', measure);
  addEventListener('scroll', queue, { passive: true });

  // a click opens it too, and so does tabbing to anything on the page or following a link within it
  stage.addEventListener('click', () => open('smooth'));
  page.addEventListener('focusin', e => {
    if (drawn >= m.run || !root.classList.contains('opens')) return;
    open('instant');
    // the browser aims for where this was before the page moved, so aim again
    setTimeout(() => e.target.scrollIntoView({ block: 'nearest', behavior: 'instant' }), 60);
  });
  addEventListener('click', e => { if (e.target.closest?.('a[href^="#"]')) open('instant'); }, true);
  calm.addEventListener('change', () => {
    if (!calm.matches || !root.classList.contains('opens')) return;
    const y = Math.max(0, scrollY - m.run);
    root.classList.remove('opens');
    scrollTo({ top: y, behavior: 'instant' });
  });
})();
