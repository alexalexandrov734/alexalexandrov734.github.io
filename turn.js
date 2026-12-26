/* The pulley and the lander as live 3D that visitors can turn.
   Each one lies exactly over its picture, and stays invisible until someone turns it.
   site.js loads this file when one of them is near. If anything here fails, the pictures stay as they are. */
import { clamp, createScene, ease, hold, mix, motion, pixels, rest, short } from './box3d.js';

/* Reads models/NAME.bin, packed from the CAD */
export const loadModel = name => async gl => {
  const r = await fetch(`models/${name}.bin`);
  if (!r.ok) throw new Error(name);
  const b = await new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  const head = new DataView(b).getUint32(0, true), g = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, head)));
  let at = 4 + head;
  const take = n => new Uint8Array(b, (at += n) - n, n);
  const colors = take(g.rows * g.side * g.side * 3), P = take(g.verts * 6), O = take(g.verts * 2), C = take(g.corners * 4);
  const n = g.verts, data = new ArrayBuffer(n * 16), pos = new Float32Array(data), dir = new Int8Array(data), corners = new Uint32Array(g.corners);
  const last = [0, 0, 0]; let u = 0, v = 0, since = performance.now();
  for (let i = 0; i < n; i++) {
    if (!(i & 4095) && performance.now() - since > 8) { await rest(); since = performance.now(); }     // never hold up scrolling
    for (let k = 0; k < 3; k++) { const z = P[k * n + i] | P[(k + 3) * n + i] << 8; last[k] += z >> 1 ^ -(z & 1); pos[i * 4 + k] = last[k] / g.q; }
    u = u + O[i] << 24 >> 24; v = v + O[n + i] << 24 >> 24;
    let x = u / 127, y = v / 127; const z = 1 - Math.abs(x) - Math.abs(y);
    if (z < 0) [x, y] = [(1 - Math.abs(y)) * (x < 0 ? -1 : 1), (1 - Math.abs(x)) * (y < 0 ? -1 : 1)];
    const l = Math.hypot(x, y, z);
    dir[i * 16 + 12] = x / l * 127; dir[i * 16 + 13] = y / l * 127; dir[i * 16 + 14] = z / l * 127;
  }
  for (let i = 0, high = 0, m = g.corners; i < m; i++) {
    if (!(i & 16383) && performance.now() - since > 8) { await rest(); since = performance.now(); }
    const c = high - (C[i] | C[m + i] << 8 | C[2 * m + i] << 16 | C[3 * m + i] << 24);
    corners[i] = c; if (c === high) high++;
  }
  const vao = gl.createVertexArray();
  gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 16, 0);
  gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.BYTE, true, 16, 12);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, corners, gl.STATIC_DRAW);
  gl.bindVertexArray(null);
  const texture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, texture); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB8, g.side, g.side * g.rows, 0, gl.RGB, gl.UNSIGNED_BYTE, colors);
  for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.LINEAR);
  for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE);
  return { cap: { texture, rows: g.rows }, parts: g.parts.map(p => ({ ...p, vao, type: gl.UNSIGNED_INT, from: p.from * 4, move: [0, 0, 0] })) };
};

/* The camera each picture was rendered with. scale, x and y are fractions of the picture's width.
   `unit` is how many of the page's 100 mm units one unit of the model is. */
const CAMERA = {
  pulley: { yaw: 35, pitch: 24.004, scale: 1.691986, x: .358040, y: .403172, unit: 12 },
  lander: { yaw: 29.969, pitch: 24, scale: 2.081458, x: .491895, y: .799656, unit: 24 },
};

const OUT = [-.724, .69];                                // the set screw's direction, seen from above

/* Lays a live model over `pic`, inside `host`.
   room() gives the part of the host it may fill once turned, so it never covers the text.
   pose, if the scroll animation has moved the parts, comes from place() below. */
export async function turnable({ name, label, host, pic, room, back, calm, onturn }) {
  const look = CAMERA[name], canvas = document.createElement('canvas');
  const model = await createScene(canvas, loadModel(name), { reach: .06, fall: .15, gain: 2.2, shade: .4, ...(name === 'lander' && { reach: .2, fall: .45, gain: 2.6, shade: 1.4 }) });
  const { gl, parts } = model, goal = { yaw: 0, pitch: 0 }, now = { ...goal };
  let pose = null, on = false, hiding, wide, tall, base, space, view;

  const size = sharp => model.resize(...pixels(canvas.clientWidth, canvas.clientHeight, sharp));
  const axes = (yaw, pitch) => { const a = yaw * Math.PI / 180, b = pitch * Math.PI / 180, [sa, ca, sb, cb] = [Math.sin(a), Math.cos(a), Math.sin(b), Math.cos(b)]; return { sa, ca, sb, cb }; };
  const reach = ({ sa, ca, sb, cb }, some = parts) => {                // left, right, bottom and top edges
    const e = [9, -9, 9, -9];
    for (const { edge, move } of some) for (let i = 0; i < edge.length; i += 3) {       // `edge` holds the part's outermost points
      const x = edge[i] + move[0], y = edge[i + 1] + move[1], z = edge[i + 2] + move[2], sx = ca * x + sa * z, sy = sa * sb * x + cb * y - ca * sb * z;
      e[0] = Math.min(e[0], sx); e[1] = Math.max(e[1], sx); e[2] = Math.min(e[2], sy); e[3] = Math.max(e[3], sy);
    }
    return e;
  };
  wide = tall = 0;                                      // the most room it takes from any side
  for (let yaw = 0; yaw < 360; yaw += 15) { const e = reach(axes(yaw, look.pitch)); wide = Math.max(wide, e[1] - e[0]); tall = Math.max(tall, e[3] - e[2]); }

  const measure = () => {
    const p = pic.getBoundingClientRect(), h = host.getBoundingClientRect();
    base = { x: p.left - h.left + p.width * look.x, y: p.top - h.top + p.width * look.y, scale: p.width * look.scale };
    space = room(h);
  };
  /* Up close it matches the picture. Turned further, it backs off until it fits the room it has. */
  const camera = () => {
    const keep = pose ? pose.keep : 1, yaw = now.yaw * keep, pitch = now.pitch * keep, far = ease(clamp(Math.hypot(yaw, pitch) / 50, 0, 1));
    const from = pose ? { x: pose.x, y: pose.y, scale: pose.s * look.unit } : base, cam = { ...from, yaw: look.yaw + yaw, pitch: look.pitch + pitch };
    if (far) {
      const e = reach(axes(cam.yaw, cam.pitch)), s = Math.min(from.scale, (space.right - space.left) / wide, (space.bottom - space.top) / tall);
      const fit = (at, lo, hi) => lo > hi ? (lo + hi) / 2 : clamp(at, lo, hi);
      cam.scale = mix(from.scale, s, far);
      cam.x = mix(from.x, fit(from.x, space.left - e[0] * s, space.right - e[1] * s), far);
      cam.y = mix(from.y, fit(space.middle ? (space.top + space.bottom + (e[2] + e[3]) * s) / 2 : from.y, space.top + e[3] * s, space.bottom + e[2] * s), far);
    }
    return cam;
  };
  const paint = () => {
    if (pose) {
      const s = axes(look.yaw, look.pitch);
      for (const p of parts) p.move = [0, (pose.off[p.name] || pose.off.wheel)[1] / s.cb / look.unit, 0];
      // the set screw rides with the wheel and backs straight out of the hub
      const screw = parts.find(p => p.name === 'setscrew'), out = pose.off.setscrew[0] / look.unit / (s.ca * OUT[0] + s.sa * OUT[1]);
      screw.move = [OUT[0] * out, pose.off.wheel[1] / s.cb / look.unit, OUT[1] * out];
    }
    view = camera();
    const k = canvas.width / host.clientWidth;
    model.draw(1, { ...view, scale: view.scale * k, x: view.x * k, y: view.y * k });
    onturn?.(on ? view.x - (pose ? pose.x : base.x) : 0);
    if (on && !hiding && !canvas.classList.contains('held') && !goal.yaw && !goal.pitch && !now.yaw && !now.pitch) hide();
  };
  const { queue, check, stop } = motion({ gl, goal, now, calm, size, paint });

  // the live model fades in over the picture, which then steps aside, and the other way round
  const show = () => { clearTimeout(hiding); hiding = 0; if (on) return; on = true; host.classList.add('turned'); };
  const hide = () => { hiding = setTimeout(() => { hiding = 0; on = false; onturn?.(0); }, 200); host.classList.remove('turned'); };
  const over = (x, y) => {
    if (pose && pose.keep < 1) return false;
    const cam = on ? view : camera(), s = axes(cam.yaw, cam.pitch);
    return parts.some(p => { const e = reach(s, [p]); return x > cam.x + e[0] * cam.scale && x < cam.x + e[1] * cam.scale && y > cam.y - e[3] * cam.scale && y < cam.y - e[2] * cam.scale; });
  };
  const turn = (yaw, pitch, direct) => {
    if (pose && pose.keep < 1) return;
    goal.yaw = yaw; goal.pitch = clamp(pitch, -30, 50);
    if (direct) { now.yaw = goal.yaw; now.pitch = goal.pitch; }
    if (yaw || pitch) show();
    back.hidden = !say(); queue();
  };
  const reset = () => { now.yaw = short(now.yaw); turn(0, 0); };
  const say = hold(canvas, { label, span: () => Math.min(900, host.clientWidth), now, goal, turn, reset, over });
  const place = next => {
    pose = next;
    if (!next) for (const p of parts) p.move = [0, 0, 0];
    if (!on) return;
    if (next && !next.keep && !hiding) { goal.yaw = goal.pitch = now.yaw = now.pitch = 0; back.hidden = !say(); }       // scrolling away puts it back
    queue();
  };

  canvas.className = 'turnable';
  pic.after(canvas);
  measure();
  try { await check(); } catch (e) { canvas.remove(); throw e; }
  const watch = new ResizeObserver(() => { measure(); size(1); if (on) paint(); });
  const again = () => { measure(); if (on) queue(); };
  addEventListener('themechange', again);
  back.addEventListener('click', () => { reset(); canvas.focus({ preventScroll: true }); });
  canvas.addEventListener('webglcontextlost', () => { watch.disconnect(); stop(); clearTimeout(hiding); removeEventListener('themechange', again); canvas.remove(); back.hidden = true; host.classList.remove('turned', 'live'); onturn?.(0); }, { once: true });
  host.classList.add('live');
  watch.observe(host); watch.observe(pic);
  say();
  return place;
}
/* ---------- where each one sits on the homepage ---------- */
const $ = s => document.querySelector(s), wide = matchMedia('(min-width:960px)');
const past = () => document.documentElement.dataset.theme === 'dark' ? 1.1 : 1;      // in dark, parts may run off the edge
const edges = (el, h) => { const r = document.createRange(); r.selectNodeContents(el); const b = r.getBoundingClientRect(); return { left: b.left - h.left, right: b.right - h.left, top: b.top - h.top, bottom: b.bottom - h.top }; };
const PLACES = {
  top: {
    name: 'pulley', label: 'Turn the pulley', host: '.hero', pic: '.hero-pulley', line: '.hero .shaft',
    room: h => wide.matches ? { left: Math.max(...['.hero h1', '.hero .beside'].map(s => edges($(s), h).right)) + 24, right: h.width * past() - 24, top: edges($('.nav'), h).bottom + 24, bottom: h.height * past() - 24 }
      : { middle: true, left: 14, right: h.width - 14, top: edges($('.nav'), h).bottom + 54, bottom: edges($('.hero h1'), h).top - 14 },
  },
  lander: { name: 'lander', label: 'Turn the lander', host: '.lander-pic', pic: '.lander-pic img', room: h => ({ left: 0, right: h.width, top: 0, bottom: h.height }) },
  end: {
    name: 'pulley', label: 'Turn the pulley', host: '.contact', pic: '.contact-pulley', line: '.contact .shaft',
    room: h => wide.matches ? { left: edges($('.contact-text'), h).right + 24, right: h.width - 24, top: 24, bottom: h.height - 24 }
      : { middle: true, left: 14, right: h.width - 14, top: 60, bottom: edges($('.contact-text'), h).top - 14 },
  },
};
export function placeModel(which, calm) {
  const { line, host, pic, ...rest } = PLACES[which], el = $(host);
  return turnable({ ...rest, host: el, pic: $(pic), back: el.querySelector('.turn-back'), calm, onturn: line && (x => { $(line).style.translate = x ? x + 'px' : ''; }) });
}
