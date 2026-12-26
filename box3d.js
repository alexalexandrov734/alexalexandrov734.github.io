/* Draws the CAD models, with no library: the puzzle box here, the pulley and the lander from turn.js.
   site.js loads this file when a model is near, and keeps the pictures if anything here fails. */

/* Colors and light were fitted to the rendered pictures, so the live box and the pictures match. */
export const LOOK = {
  albedo: { steel: [0.2738, 0.2735, 0.2897], slate: [0.0949, 0.1002, 0.1225], black: [0.0414, 0.0439, 0.0496], white: [0.41, 0.397, 0.402], grey: [0.1116, 0.1182, 0.1355], mdf: [0.0971, 0.0555, 0.0441], cream: [0.41, 0.315, 0.245], cap: [0.0557, 0.0607, 0.0734] },
  light: [[1.2431, 1.3445, 1.3378], [0.2268, 0.2446, 0.2565], [0.2245, 0.2435, 0.2203], [0.1067, 0.103, 0.0845], [0.3579, 0.4012, 0.4033], [0.1488, 0.1858, 0.1911], [-0.3014, -0.2956, -0.2531], [0.0584, 0.0775, 0.0961], [-0.0836, -0.0921, -0.0691]],
  shade: 1.5,
  reach: 0.2, fall: 0.45, gain: 3.2,      // how far, how softly and how strongly corners darken
};

const HEAD = '#version 300 es\nprecision highp float;precision highp int;\n';
const FLAT = HEAD + 'out vec2 uv;void main(){uv=vec2(gl_VertexID&1,gl_VertexID>>1)*2.;gl_Position=vec4(uv*2.-1.,0,1);}';
const PART = HEAD + `layout(location=0)in vec3 p;layout(location=1)in vec3 n;
uniform mat3 view;uniform vec3 move;uniform vec4 fit;out vec3 N;
void main(){N=n;vec3 q=view*(p+move);gl_Position=vec4(q.xy*fit.xy+fit.zw,-q.z*2.,1);}`;
/* first pass: which way each surface faces, and how deep it is */
const FACING = HEAD + 'in vec3 N;uniform mat3 view;out vec4 c;void main(){c=vec4(normalize(view*N)*.5+.5,1);}';
/* second pass: how much nearby surfaces close each point in, which gives the soft shadows in the corners */
const CLOSED = look => HEAD + `in vec2 uv;uniform sampler2D facing,depth;uniform vec2 metres;out vec4 c;
void main(){float d=texture(depth,uv).r;if(d==1.){c=vec4(1);return;}
vec3 n=normalize(texture(facing,uv).xyz*2.-1.);float turn=6.283*fract(52.98*fract(dot(gl_FragCoord.xy,vec2(.0671,.00584)))),sum=0.;
for(int i=0;i<24;i++){float k=(float(i)+.5)/24.,r=${look.reach.toFixed(4)}*k*k+.0008,a=turn+float(i)*2.4;vec2 o=vec2(cos(a),sin(a))*r,at=uv+o/metres;
float e=texture(depth,at).r;if(e==1.)continue;vec3 v=vec3(o,d-e);float l=length(v);sum+=max(0.,dot(n,v)/l-.06)*smoothstep(${look.fall.toFixed(4)},.0,l);}
c=vec4(clamp(1.-sum/24.*${look.gain.toFixed(4)},0.,1.));}`;
const SMOOTH = HEAD + `in vec2 uv;uniform sampler2D facing,depth;uniform vec2 metres;out vec4 c;
void main(){ivec2 at=ivec2(gl_FragCoord.xy);float d=texelFetch(depth,at,0).r,s=0.,w=0.;ivec2 m=textureSize(depth,0)-1;
for(int y=-3;y<=3;y++)for(int x=-3;x<=3;x++){ivec2 q=clamp(at+ivec2(x,y),ivec2(0),m);float k=exp(-abs(texelFetch(depth,q,0).r-d)*500.);s+=k*texelFetch(facing,q,0).r;w+=k;}
c=vec4(s/w);}`;
const PAINT = HEAD + `in vec3 N;uniform mat3 view;uniform vec3 color,L[9];uniform sampler2D facing,depth;uniform vec2 size;uniform float shade,mode;uniform vec2 yaw;out vec4 c;
void main(){vec3 n=normalize(N);vec2 at=gl_FragCoord.xy/size;ivec2 m=textureSize(depth,0);vec2 g=at*vec2(m)-.5;ivec2 b=ivec2(floor(g));vec2 f=fract(g);float s=0.,w=0.;
for(int i=0;i<4;i++){ivec2 o=ivec2(i&1,i>>1),q=clamp(b+o,ivec2(0),m-1);float k=(o.x==1?f.x:1.-f.x)*(o.y==1?f.y:1.-f.y)*exp(-abs(texelFetch(depth,q,0).r-gl_FragCoord.z)*400.)+1e-5;s+=k*texelFetch(facing,q,0).r;w+=k;}
float open=s/w;vec3 l=vec3(n.x*yaw.x+n.z*yaw.y,n.y,n.z*yaw.x-n.x*yaw.y);
if(mode>1.5){c=vec4(open,color.r,0,1);return;}if(mode>.5){c=vec4(l*.5+.5,1);return;}
vec3 e=L[0]+L[1]*l.y+L[2]*l.z+L[3]*l.x+L[4]*l.x*l.y+L[5]*l.y*l.z+L[6]*(3.*l.z*l.z-1.)+L[7]*l.x*l.z+L[8]*(l.x*l.x-l.y*l.y);
float o=pow(open,shade);vec3 a=min(color*1.7,vec3(.9)),k=color*max(e,vec3(.02))*max(vec3(o),((o*(2.0404*a-.3324)-4.7951*a+.6417)*o+2.7552*a+.6903)*o);c=vec4(mix(12.92*k,1.055*pow(max(k,vec3(1e-5)),vec3(1./2.4))-.055,step(.0031308,k)),1);}`;

/* The pulley and the lander take their color from their own picture: for each metal, `cap` holds its color facing every way. */
const CAPPED = HEAD + `in vec3 N;uniform mat3 view;uniform sampler2D facing,depth,cap;uniform vec2 size;uniform float shade,mode,row,rows;out vec4 c;
void main(){vec3 n=normalize(view*N);if(n.z<-.3)n=-n;n=normalize(vec3(n.xy,max(n.z,0.)));vec2 at=gl_FragCoord.xy/size;ivec2 m=textureSize(depth,0);vec2 g=at*vec2(m)-.5;ivec2 b=ivec2(floor(g));vec2 f=fract(g);float s=0.,w=0.;
for(int i=0;i<4;i++){ivec2 o=ivec2(i&1,i>>1),q=clamp(b+o,ivec2(0),m-1);float k=(o.x==1?f.x:1.-f.x)*(o.y==1?f.y:1.-f.y)*exp(-abs(texelFetch(depth,q,0).r-gl_FragCoord.z)*400.)+1e-5;s+=k*texelFetch(facing,q,0).r;w+=k;}
float open=s/w;if(mode>1.5){c=vec4(open,(row+1.)/16.,0,1);return;}if(mode>.5){c=vec4(n*.5+.5,1);return;}
vec3 k=texture(cap,vec2(n.x*.484+.5,(n.y*.484+.5+row)/rows)).rgb;k=pow(k,vec3(2.2))*pow(open,shade);c=vec4(pow(k,vec3(1./2.2)),1);}`;
const FACING_CAPPED = HEAD + 'in vec3 N;uniform mat3 view;out vec4 c;void main(){vec3 n=normalize(view*N);if(n.z<-.3)n=-n;c=vec4(n*.5+.5,1);}';

/* Corners stay sharp and round surfaces stay round: average only the neighbours that face nearly the same way. */
function shape(pos, index) {
  const faces = index.length / 3, count = pos.length / 3, fn = new Float32Array(index.length), start = new Uint32Array(count + 1), near = new Uint32Array(index.length);
  for (let f = 0; f < faces; f++) {
    const [a, b, c] = [index[f * 3] * 3, index[f * 3 + 1] * 3, index[f * 3 + 2] * 3];
    const ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2], vx = pos[c] - pos[a], vy = pos[c + 1] - pos[a + 1], vz = pos[c + 2] - pos[a + 2];
    fn[f * 3] = uy * vz - uz * vy; fn[f * 3 + 1] = uz * vx - ux * vz; fn[f * 3 + 2] = ux * vy - uy * vx;
  }
  for (const v of index) start[v + 1]++;
  for (let i = 0; i < count; i++) start[i + 1] += start[i];
  const fill = start.slice();
  index.forEach((v, i) => { near[fill[v]++] = i / 3 | 0; });
  const size = new Float32Array(faces).map((_, f) => Math.hypot(fn[f * 3], fn[f * 3 + 1], fn[f * 3 + 2]) || 1e-20);
  const out = new ArrayBuffer(index.length * 16), P = new Float32Array(out), N = new Int8Array(out);
  for (let i = 0; i < index.length; i++) {
    const v = index[i], f = i / 3 | 0;
    let x = 0, y = 0, z = 0;
    for (let k = start[v]; k < start[v + 1]; k++) {
      const g = near[k], dot = (fn[f * 3] * fn[g * 3] + fn[f * 3 + 1] * fn[g * 3 + 1] + fn[f * 3 + 2] * fn[g * 3 + 2]) / size[f] / size[g];
      if (dot > .82) { x += fn[g * 3]; y += fn[g * 3 + 1]; z += fn[g * 3 + 2]; }
    }
    const l = Math.hypot(x, y, z) || 1;
    P.set([pos[v * 3], pos[v * 3 + 1], pos[v * 3 + 2]], i * 4);
    N.set([x / l * 127, y / l * 127, z / l * 127], i * 16 + 12);
  }
  return out;
}

export const rest = () => new Promise(done => setTimeout(done));

/* load(gl) uploads a model and gives back its parts. Each is { vao, count, move, color, min, max }, plus { type, from } when it has an index. */
export async function createScene(canvas, load, look) {
  const gl = canvas.getContext('webgl2', { antialias: true, alpha: true, powerPreference: 'high-performance' });
  if (!gl) throw new Error('no WebGL 2');
  const { parts, cap } = await load(gl), built = [];
  const program = (vs, fs) => {
    const p = gl.createProgram();
    for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); gl.attachShader(p, s); }
    gl.linkProgram(p); built.push(p);
    return new Proxy({ p }, { get: (o, k) => k in o ? o[k] : o[k] = gl.getUniformLocation(p, k) });
  };
  const facing = program(PART, cap ? FACING_CAPPED : FACING), closed = program(FLAT, CLOSED(look)), smooth = program(FLAT, SMOOTH), paint = program(PART, cap ? CAPPED : PAINT);

  // let the graphics driver finish in the background instead of holding up the page
  const done = gl.getExtension('KHR_parallel_shader_compile');
  while (done && !built.every(p => gl.getProgramParameter(p, done.COMPLETION_STATUS_KHR))) await new Promise(r => setTimeout(r, 30));
  const empty = gl.createVertexArray();
  for (const { p } of [facing, closed, smooth, paint]) if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error('shader: ' + gl.getProgramInfoLog(p));

  let w = 0, h = 0, small;
  const texture = (format, inside, type, tw, th) => {
    const t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, format, tw, th, 0, inside, type, null);
    for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.NEAREST);
    for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE);
    return t;
  };
  const target = (color, depth) => {
    const f = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, f);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, color, 0);
    if (depth) gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, depth, 0);
    return f;
  };
  function resize(width, height) {
    if (width === w && height === h) return;
    [w, h] = [canvas.width, canvas.height] = [width, height];
    if (small) { for (const t of small.textures) gl.deleteTexture(t); for (const f of small.frames) gl.deleteFramebuffer(f); }
    const sw = Math.ceil(w / 2), sh = Math.ceil(h / 2);
    const n = texture(gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, sw, sh), d = texture(gl.DEPTH_COMPONENT24, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, sw, sh);
    const a = texture(gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, sw, sh), b = texture(gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, sw, sh);
    small = { w: sw, h: sh, n, d, a, b, textures: [n, d, a, b], frames: [target(n, d), target(a), target(b)] };
  }

  /* cam: yaw and pitch in degrees, scale in canvas pixels per metre, x and y where the box's origin lands */
  function draw(t, cam, mode = 0) {
    const a = cam.yaw * Math.PI / 180, b = cam.pitch * Math.PI / 180, [sa, ca, sb, cb] = [Math.sin(a), Math.cos(a), Math.sin(b), Math.cos(b)];
    const view = [ca, sa * sb, -sa * cb, 0, cb, sb, sa, -ca * sb, ca * cb];
    const fit = [2 * cam.scale / w, 2 * cam.scale / h, 2 * cam.x / w - 1, 1 - 2 * cam.y / h];
    const bind = (slot, tex, name, p) => { gl.activeTexture(gl.TEXTURE0 + slot); gl.bindTexture(gl.TEXTURE_2D, tex); gl.uniform1i(p[name], slot); };
    const all = (p, each) => {
      gl.uniformMatrix3fv(p.view, false, view); gl.uniform4fv(p.fit, fit);
      for (const part of parts) { gl.uniform3f(p.move, part.move[0] * t, part.move[1] * t, part.move[2] * t); each?.(part); gl.bindVertexArray(part.vao); part.type ? gl.drawElements(gl.TRIANGLES, part.count, part.type, part.from) : gl.drawArrays(gl.TRIANGLES, 0, part.count); }
    };
    const solid = () => { gl.enable(gl.DEPTH_TEST); if (!cap) gl.enable(gl.CULL_FACE); };
    solid(); gl.clearColor(0, 0, 0, 0);
    gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, null); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, null);
    gl.bindFramebuffer(gl.FRAMEBUFFER, small.frames[0]); gl.viewport(0, 0, small.w, small.h); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.useProgram(facing.p); all(facing);
    gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE); gl.bindVertexArray(empty);
    [[closed, 1, small.n], [smooth, 2, small.a]].forEach(([p, frame, tex]) => {
      gl.bindFramebuffer(gl.FRAMEBUFFER, small.frames[frame]); gl.useProgram(p.p);
      bind(0, tex, 'facing', p); bind(1, small.d, 'depth', p); gl.uniform2f(p.metres, w / cam.scale, h / cam.scale);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    });
    solid();
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, w, h); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.useProgram(paint.p); bind(0, small.b, 'facing', paint); bind(1, small.d, 'depth', paint);
    gl.uniform2f(paint.size, w, h); gl.uniform1f(paint.shade, look.shade); gl.uniform1f(paint.mode, mode);
    if (cap) { bind(2, cap.texture, 'cap', paint); gl.uniform1f(paint.rows, cap.rows); all(paint, part => gl.uniform1f(paint.row, part.color)); return; }
    gl.uniform2f(paint.yaw, ca, sa); gl.uniform3fv(paint.L, LOOK.light.flat());
    const names = Object.keys(LOOK.albedo);
    all(paint, part => mode > 1.5 ? gl.uniform3f(paint.color, (names.indexOf(part.color) + 1) / 16, 0, 0) : gl.uniform3fv(paint.color, LOOK.albedo[part.color]));
  }
  return { gl, parts, resize, draw };
}

async function loadBox(gl) {
  const get = async (url, as) => { const r = await fetch(url); if (!r.ok) throw new Error(url); return r[as](); };
  const [glb, { explode }] = await Promise.all([get('models/puzzle_box.glb', 'arrayBuffer'), get('models/puzzle_box_explode.json', 'json')]);
  // read the model: a JSON header, then one block of numbers
  const head = new DataView(glb).getUint32(12, true), g = JSON.parse(new TextDecoder().decode(new Uint8Array(glb, 20, head)));
  const read = (i, Type, n) => { const a = g.accessors[i], v = g.bufferViews[a.bufferView]; return new Type(glb, 28 + head + (v.byteOffset || 0) + (a.byteOffset || 0), a.count * n); };
  const seen = new Set(), parts = [];
  let since = performance.now();
  for (const node of g.nodes) {
    if (performance.now() - since > 8) { await rest(); since = performance.now(); }     // never hold up scrolling
    const prim = g.meshes[node.mesh].primitives[0], a = g.accessors[prim.attributes.POSITION], same = a.min + '|' + a.max + '|' + a.count;
    if (seen.has(same)) continue;                       // the CAD has one keycap twice in the same spot
    seen.add(same);
    const wide = g.accessors[prim.indices].componentType === 5125;
    const data = shape(read(prim.attributes.POSITION, Float32Array, 3), read(prim.indices, wide ? Uint32Array : Uint16Array, 1));
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 16, 0);
    gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.BYTE, true, 16, 12);
    parts.push({ name: node.name, vao, count: data.byteLength / 16, move: explode[node.name], color: g.materials[prim.material].name, min: a.min, max: a.max });
  }
  gl.bindVertexArray(null);
  return { parts };
}
export const createBox = canvas => createScene(canvas, loadBox, LOOK);

export const ease = n => n * n * (3 - 2 * n);
export const mix = (a, b, n) => a + (b - a) * n;
export const clamp = (n, a, b) => Math.min(b, Math.max(a, n));

/* The camera the pictures were rendered with, for a canvas k times 1440 wide */
function pictured(t, k) {
  const scale = 1000 / mix(.215225, .347403, t);
  return { yaw: mix(32, 44, t), pitch: mix(20, 28, t), scale: scale * k, x: (720 + .02101 * t * scale) * k, y: (540 + .006 * (1 - t) * scale) * k };
}

/* The same camera after the visitor turns the box, pulled back when needed so nothing leaves the frame */
function turned(parts, t, k, yaw, pitch) {
  const cam = pictured(t, k), far = ease(clamp(Math.hypot(yaw, pitch) / 25, 0, 1));
  cam.yaw += yaw; cam.pitch += pitch;
  if (!far) return cam;
  const a = cam.yaw * Math.PI / 180, b = cam.pitch * Math.PI / 180, [sa, ca, sb, cb] = [Math.sin(a), Math.cos(a), Math.sin(b), Math.cos(b)];
  let x0 = 9, x1 = -9, y0 = 9, y1 = -9;
  for (const { min, max, move } of parts) for (let i = 0; i < 8; i++) {
    const [x, y, z] = [0, 1, 2].map(n => (i >> n & 1 ? max : min)[n] + move[n] * t), sx = ca * x + sa * z, sy = sa * sb * x + cb * y - ca * sb * z;
    x0 = Math.min(x0, sx); x1 = Math.max(x1, sx); y0 = Math.min(y0, sy); y1 = Math.max(y1, sy);
  }
  const scale = Math.min(cam.scale, 1300 * k / (x1 - x0), 1040 * k / (y1 - y0));
  cam.scale = mix(cam.scale, scale, far);
  cam.x = mix(cam.x, 720 * k - (x0 + x1) / 2 * cam.scale, far);
  cam.y = mix(cam.y, 540 * k + (y0 + y1) / 2 * cam.scale, far);
  return cam;
}

/* Moves `now` towards `goal` and paints until it gets there. size(sharpness) sets how many pixels are drawn. */
export function motion({ gl, goal, now, small = {}, calm, size, paint }) {
  let queued = false, quick = 1, last = 0, settle;
  const frame = time => {
    queued = false;
    const step = calm.matches ? 1 : 1 - Math.exp(-Math.min(50, last ? time - last : 16) / 55);
    let moving = false;
    for (const key in goal) {
      const left = goal[key] - now[key], done = Math.abs(left) < (small[key] ?? .05);
      now[key] = done ? goal[key] : now[key] + left * step;
      moving ||= !done && step < 1;
    }
    // on a slower device it is drawn smaller while it moves, and sharp again once it stops
    if (quick < 1) {
      size(quick);
      clearTimeout(settle);
      settle = setTimeout(() => { size(1); paint(); }, 140);
    }
    paint();
    last = moving ? time : 0;
    if (moving) queue();
  };
  const queue = () => { if (!queued) { queued = true; requestAnimationFrame(frame); } };
  // time a few real frames, and give up on a device that can't keep up
  const cost = async () => {
    const one = new Uint8Array(4), times = [];
    for (let i = 0; i < 4; i++) {
      const from = performance.now();
      paint(); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, one);
      times.push(performance.now() - from);
      await rest();
    }
    return Math.min(...times.slice(1));                 // the first one includes setting up
  };
  const check = async () => {
    size(1);
    const full = await cost();
    if (full > 14) { quick = clamp(Math.sqrt(14 / full), .5, .85); size(quick); if (await cost() > 45) throw new Error('too slow'); size(1); }
  };
  return { queue, check, stop: () => clearTimeout(settle) };
}

/* How many pixels to draw for a w by h box on the page */
export const pixels = (w, h, sharp) => {
  const d = Math.min(devicePixelRatio, 2) * sharp, k = d * Math.min(1, Math.sqrt(3e6 / (w * h * d * d)));
  return [Math.max(2, Math.round(w * k)), Math.max(2, Math.round(h * k))];
};

/* Dragging and arrow keys. turn(yaw, pitch, direct) is where they lead; over(x, y) says whether a point is on the model. */
export function hold(canvas, { label, span, now, goal, turn, reset, over }) {
  Object.entries({ tabindex: 0, role: 'slider', 'aria-label': label, 'aria-valuemin': -180, 'aria-valuemax': 180 }).forEach(a => canvas.setAttribute(...a));
  let from = null;
  const on = e => { const r = canvas.getBoundingClientRect(); return !over || over(e.clientX - r.left, e.clientY - r.top); };
  canvas.addEventListener('pointerdown', e => {
    if (e.button || !on(e)) return;
    from = { x: e.clientX, y: e.clientY, yaw: now.yaw, pitch: now.pitch };
    canvas.setPointerCapture(e.pointerId); canvas.classList.add('held');
  });
  canvas.addEventListener('pointermove', e => {
    if (from) turn(from.yaw - (e.clientX - from.x) * 220 / span(), from.pitch + (e.clientY - from.y) * 120 / span(), true);
    else if (over) canvas.classList.toggle('over', on(e));
  });
  for (const end of ['pointerup', 'pointercancel', 'lostpointercapture']) canvas.addEventListener(end, () => { from = null; canvas.classList.remove('held'); });
  canvas.addEventListener('keydown', e => {
    const by = { ArrowLeft: [15, 0], ArrowRight: [-15, 0], ArrowUp: [0, -10], ArrowDown: [0, 10] }[e.key];
    if (by) turn(goal.yaw + by[0], goal.pitch + by[1]); else if (e.key === 'Home') reset(); else return;
    e.preventDefault();
  });
  return () => {
    const d = Math.round(short(goal.yaw));
    canvas.setAttribute('aria-valuenow', d);
    canvas.setAttribute('aria-valuetext', d ? `turned ${Math.abs(d)} degrees ${d > 0 ? 'left' : 'right'}` : 'facing front');
    return Math.abs(goal.yaw) > 2 || Math.abs(goal.pitch) > 2;
  };
}
export const short = yaw => ((yaw % 360) + 540) % 360 - 180;       // the same way round, between -180 and 180

/* Puts the live box over the picture in `stage`. `fail` runs if it stops working later on. */
export async function liveBox({ stage, slider, labels, back, calm, fail }) {
  const canvas = document.createElement('canvas'), box = await createBox(canvas), { gl } = box;
  const goal = { t: slider.value / 24, yaw: 0, pitch: 0 }, now = { ...goal };
  const size = sharp => box.resize(...pixels(stage.clientWidth, stage.clientWidth * .75, sharp));
  const paint = () => { const t = ease(now.t); box.draw(t, turned(box.parts, t, canvas.width / 1440, now.yaw, now.pitch)); };
  const { queue, check, stop } = motion({ gl, goal, now, small: { t: .0005 }, calm, size, paint });
  await check();

  const turn = (yaw, pitch, direct) => {
    goal.yaw = yaw; goal.pitch = clamp(pitch, -35, 50);
    if (direct) { now.yaw = goal.yaw; now.pitch = goal.pitch; }
    tell(); queue();
  };
  const reset = () => { now.yaw = short(now.yaw); turn(0, 0); };
  const say = hold(canvas, { label: 'Turn the box', span: () => stage.clientWidth, now, goal, turn, reset });
  const tell = () => { const away = say(); labels.classList.toggle('hide', slider.value <= 22 || away); back.hidden = !away; };
  const slide = () => { goal.t = slider.value / 24; tell(); queue(); };
  slider.addEventListener('input', slide);
  back.addEventListener('click', () => { reset(); canvas.focus({ preventScroll: true }); });
  const watch = new ResizeObserver(() => { size(1); paint(); });
  canvas.addEventListener('webglcontextlost', () => { watch.disconnect(); stop(); slider.removeEventListener('input', slide); canvas.remove(); stage.classList.remove('live'); back.hidden = true; fail(); }, { once: true });

  goal.t = now.t = slider.value / 24;                   // it may have moved while this was loading
  paint();
  stage.querySelector('img').after(canvas);
  stage.classList.add('live');
  watch.observe(stage);
  tell();
}
