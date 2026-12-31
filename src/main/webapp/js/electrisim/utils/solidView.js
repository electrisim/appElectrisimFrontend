/**
 * A view of a model in three dimensions, drawn with WebGL 2 and no library: many simple solids (see owfDesign/onshore/solids.js), surfaces on the ground, fences and
 * houses, with sun, shadows, labels, picking, turning, zooming and walking. Axes: x to the right, y to the back, z up, in metres.
 */

const TAU = Math.PI * 2;
const FOV = 38 * Math.PI / 180;
const SHADOW = 4096;
const STRIDE = 18;              // numbers of a solid: axes x, y, z, foot, taper, colour with gloss, owner

// ---- small matrices, column by column ---------------------------------------------------------------------------------------------------

const mul = (a, b) => { const o = new Float32Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3]; return o; };
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const unit = (a) => { const l = Math.hypot(...a) || 1; return a.map((v) => v / l); };
function lookAt(eye, to, up) {
    const z = unit(sub(eye, to));
    const x = unit(cross(up, z));
    const y = cross(z, x);
    return new Float32Array([x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -dot(x, eye), -dot(y, eye), -dot(z, eye), 1]);
}
function perspective(fov, aspect, near, far) {
    const f = 1 / Math.tan(fov / 2);
    return new Float32Array([f / aspect, 0, 0, 0, 0, f, 0, 0, 0, 0, (far + near) / (near - far), -1, 0, 0, 2 * far * near / (near - far), 0]);
}
const ortho = (r, near, far) => new Float32Array([1 / r, 0, 0, 0, 0, 1 / r, 0, 0, 0, 0, -2 / (far - near), 0, 0, 0, -(far + near) / (far - near), 1]);

// ---- unit shapes: positions and normals --------------------------------------------------------------------------------------------------

function unitBox() {
    const [pos, idx] = [[], []];
    [[[1, 0, 0], [0, 1, 0], [0, 0, 1]], [[-1, 0, 0], [0, -1, 0], [0, 0, 1]], [[0, 1, 0], [-1, 0, 0], [0, 0, 1]], [[0, -1, 0], [1, 0, 0], [0, 0, 1]], [[0, 0, 1], [1, 0, 0], [0, 1, 0]], [[0, 0, -1], [0, 1, 0], [1, 0, 0]]].forEach(([n, a, b], k) => {
        [[-1, -1], [1, -1], [1, 1], [-1, 1]].forEach(([i, j]) => { const p = [0, 1, 2].map((q) => (n[q] + a[q] * i + b[q] * j) / 2); pos.push(p[0], p[1], p[2] + 0.5, ...n); });
        idx.push(k * 4, k * 4 + 1, k * 4 + 2, k * 4, k * 4 + 2, k * 4 + 3);
    });
    return { pos, idx };
}
/** Body of rotation: profile of [radius, height]; caps close its ends. */
function lathe(profile, sides, caps) {
    const [pos, idx] = [[], []];
    for (let i = 1; i < profile.length; i++) {
        const [[r0, z0], [r1, z1]] = [profile[i - 1], profile[i]];
        const l = Math.hypot(z1 - z0, r1 - r0) || 1;
        const [nr, nz] = [(z1 - z0) / l, (r0 - r1) / l];
        const base = pos.length / 6;
        for (let s = 0; s <= sides; s++) { const [c, d] = [Math.cos(s * TAU / sides), Math.sin(s * TAU / sides)]; pos.push(r0 * c, r0 * d, z0, nr * c, nr * d, nz, r1 * c, r1 * d, z1, nr * c, nr * d, nz); }
        for (let s = 0; s < sides; s++) idx.push(base + 2 * s, base + 2 * s + 2, base + 2 * s + 3, base + 2 * s, base + 2 * s + 3, base + 2 * s + 1);
    }
    if (caps) {
        [[profile[profile.length - 1], 1], [profile[0], -1]].forEach(([[r, z], n]) => {
            const base = pos.length / 6;
            pos.push(0, 0, z, 0, 0, n);
            for (let s = 0; s <= sides; s++) pos.push(r * Math.cos(s * TAU / sides), r * Math.sin(s * TAU / sides), z, 0, 0, n);
            for (let s = 0; s < sides; s++) idx.push(base, n > 0 ? base + 1 + s : base + 2 + s, n > 0 ? base + 2 + s : base + 1 + s);
        });
    }
    return { pos, idx };
}
function torus(thick, sides, around) {
    const [pos, idx] = [[], []];
    for (let i = 0; i <= around; i++) for (let j = 0; j <= sides; j++) { const [a, b] = [i * TAU / around, j * TAU / sides]; pos.push((1 + thick * Math.cos(b)) * Math.cos(a), (1 + thick * Math.cos(b)) * Math.sin(a), thick * Math.sin(b), Math.cos(b) * Math.cos(a), Math.cos(b) * Math.sin(a), Math.sin(b)); }
    for (let i = 0; i < around; i++) for (let j = 0; j < sides; j++) { const a = i * (sides + 1) + j; const b = a + sides + 1; idx.push(a, b, b + 1, a, b + 1, a + 1); }
    return { pos, idx };
}
/** sheds: how fine the insulators are; fewer for an export. */
export function unitShapes(sheds = 10, sides = 12) {
    const profile = [[0.6, 0]];
    for (let i = 0; i < sheds; i++) profile.push([1, (i + 0.42) / sheds], [0.6, (i + 1) / sheds]);
    return { box: unitBox(), tube: lathe([[1, 0], [1, 1]], sides, true), insulator: lathe(profile, Math.max(6, sides - 2), false), ring: torus(0.11, 6, 20), ball: lathe(Array.from({ length: 7 }, (_, i) => [Math.max(0.001, Math.sin(i * Math.PI / 6)), -Math.cos(i * Math.PI / 6)]), sides, false) };
}

/** Triangles of a simple polygon, as indices (ear clipping). */
export function triangles(pts) {
    const n = pts.length;
    const area = pts.reduce((s, p, i) => { const q = pts[(i + 1) % n]; return s + p[0] * q[1] - q[0] * p[1]; }, 0);
    const order = Array.from({ length: n }, (_, i) => (area > 0 ? i : n - 1 - i));
    const out = [];
    const turn = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
    let guard = 0;
    while (order.length > 3 && guard++ < 4000) {
        let cut = -1;
        for (let i = 0; i < order.length; i++) {
            const [a, b, c] = [-1, 0, 1].map((k) => pts[order[(i + k + order.length) % order.length]]);
            if (turn(a, b, c) <= 1e-9) continue;
            if (order.some((k) => { const p = pts[k]; return p !== a && p !== b && p !== c && turn(a, b, p) >= 0 && turn(b, c, p) >= 0 && turn(c, a, p) >= 0; })) continue;
            cut = i;
            break;
        }
        if (cut < 0) cut = 0;
        out.push(...[-1, 0, 1].map((k) => order[(cut + k + order.length) % order.length]));
        order.splice(cut, 1);
    }
    if (order.length === 3) out.push(...order);
    return out;
}

// ---- shaders --------------------------------------------------------------------------------------------------------------------------------

const LIGHT = `
uniform highp sampler2DShadow uShadow;
uniform mat4 uSunVP;
uniform vec3 uSun, uEye;
float lit(vec3 p, vec3 n) {
    vec4 q = uSunVP * vec4(p + n * 0.09, 1.0);
    vec3 s = q.xyz * 0.5 + 0.5;
    if (s.x <= 0.0 || s.x >= 1.0 || s.y <= 0.0 || s.y >= 1.0 || s.z >= 1.0) return 1.0;
    float sum = 0.0;
    float d = 1.0 / ${SHADOW}.0;
    for (int i = -1; i <= 1; i++) for (int j = -1; j <= 1; j++) sum += texture(uShadow, vec3(s.xy + vec2(i, j) * d, s.z - 0.0006));
    return sum / 9.0;
}
vec3 shade(vec3 base, vec3 n, vec3 p, float gloss, float open) {
    float sun = max(dot(n, uSun), 0.0) * open;
    vec3 sky = mix(vec3(0.36, 0.35, 0.33), vec3(0.62, 0.70, 0.80), n.z * 0.5 + 0.5);
    vec3 h = normalize(uSun + normalize(uEye - p));
    float spot = pow(max(dot(n, h), 0.0), 36.0) * gloss * open;
    return base * (sky * 0.78 + vec3(1.0, 0.95, 0.86) * sun * 1.18) + vec3(spot * 0.55);
}
vec3 haze(vec3 c, vec3 p) {
    float d = length(p - uEye) * 0.00030;
    return mix(vec3(0.74, 0.81, 0.87), c, exp(-d * d));
}
vec3 toScreen(vec3 c) { return pow(clamp(c, 0.0, 1.0), vec3(1.0 / 2.2)); }
vec3 linear(vec3 c) { return pow(c, vec3(2.2)); }
`;

const INSTANCE = `
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aNormal;
layout(location = 2) in vec3 iX;
layout(location = 3) in vec3 iY;
layout(location = 4) in vec3 iZ;
layout(location = 5) in vec3 iT;
layout(location = 6) in float iTaper;
layout(location = 7) in vec4 iColor;
layout(location = 8) in float iOwner;
uniform float uHalf, uPixel;
uniform vec3 uFrom;
vec3 place() {
    float k = mix(1.0, iTaper, aPos.z);
    float need = uPixel * distance(uFrom, iT + iZ * aPos.z) * 0.6;
    float lx = length(iX) * uHalf, ly = length(iY) * uHalf;             // thin parts stay visible from afar
    return iT + iX * (aPos.x * k * max(1.0, need / lx)) + iY * (aPos.y * k * max(1.0, need / ly)) + iZ * aPos.z;
}
`;

const SHADERS = {
    solid: [`#version 300 es
precision highp float;
${INSTANCE}
uniform mat4 uVP;
out vec3 vPos, vNormal, vColor;
out float vGloss;
flat out float vOwner;
void main() {
    vPos = place();
    vNormal = iX * (aNormal.x / dot(iX, iX)) + iY * (aNormal.y / dot(iY, iY)) + iZ * (aNormal.z / dot(iZ, iZ));
    vColor = iColor.rgb / 255.0;
    vGloss = iColor.a / 255.0;
    vOwner = iOwner;
    gl_Position = uVP * vec4(vPos, 1.0);
}`, `#version 300 es
precision highp float;
${LIGHT}
uniform float uMark, uHover;
in vec3 vPos, vNormal, vColor;
in float vGloss;
flat in float vOwner;
out vec4 color;
void main() {
    vec3 n = normalize(vNormal);
    vec3 base = linear(vColor);
    float near = smoothstep(0.0, 2.5, vPos.z) * 0.22 + 0.78;                                             // darker towards the ground
    vec3 c = shade(base, n, vPos, vGloss, lit(vPos, n)) * near;
    if (abs(vOwner - uMark) < 0.5) c = mix(c, vec3(1.0, 0.56, 0.05), 0.5);
    else if (abs(vOwner - uHover) < 0.5) c = mix(c, vec3(1.0, 0.86, 0.45), 0.28);
    color = vec4(toScreen(haze(c, vPos)), 1.0);
}`],
    shadow: [`#version 300 es
precision highp float;
${INSTANCE}
uniform mat4 uVP;
void main() { gl_Position = uVP * vec4(place(), 1.0); }`, `#version 300 es
precision highp float;
void main() {}`],
    // houses and fences: triangles of their own
    mesh: [`#version 300 es
precision highp float;
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aNormal;
layout(location = 2) in vec3 aColor;
layout(location = 3) in vec2 aUv;
uniform mat4 uVP;
out vec3 vPos, vNormal, vColor;
out vec2 vUv;
void main() { vPos = aPos; vNormal = aNormal; vColor = aColor / 255.0; vUv = aUv; gl_Position = uVP * vec4(aPos, 1.0); }`, `#version 300 es
precision highp float;
${LIGHT}
uniform float uWire, uDepthOnly;
in vec3 vPos, vNormal, vColor;
in vec2 vUv;
out vec4 color;
void main() {
    vec3 n = normalize(vNormal);
    if (uWire > 0.5) {
        vec2 q = vec2(vUv.x + vUv.y, vUv.x - vUv.y) * 7.0;
        vec2 w = fwidth(q);
        vec2 e = abs(fract(q) - 0.5);
        vec2 l = smoothstep(vec2(0.5) - w - 0.05, vec2(0.5) - 0.02, e);
        float a = mix(max(l.x, l.y), 0.34, smoothstep(0.25, 0.7, max(w.x, w.y)));
        color = vec4(toScreen(haze(vec3(0.22, 0.25, 0.25), vPos)), a * 0.85);
        return;
    }
    if (!gl_FrontFacing) n = -n;
    color = vec4(toScreen(haze(shade(linear(vColor), n, vPos, 0.05, lit(vPos, n)), vPos)), 1.0);
}`],
    ground: [`#version 300 es
precision highp float;
layout(location = 0) in vec2 aPos;
layout(location = 1) in vec3 aColor;
uniform mat4 uVP;
out vec3 vPos, vColor;
void main() { vPos = vec3(aPos, 0.0); vColor = aColor / 255.0; gl_Position = uVP * vec4(vPos, 1.0); }`, `#version 300 es
precision highp float;
${LIGHT}
uniform sampler2D uNear, uFar;
uniform mat3 uNearUv, uFarUv;
uniform vec2 uHas;
uniform float uPlain;
in vec3 vPos, vColor;
out vec4 color;
float grain(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
float noise(vec2 p) {
    vec2 i = floor(p), f = p - i;
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(grain(i), grain(i + vec2(1.0, 0.0)), f.x), mix(grain(i + vec2(0.0, 1.0)), grain(i + vec2(1.0, 1.0)), f.x), f.y);
}
void main() {
    vec3 base = linear(vColor);
    float d = length(vPos - uEye);
    if (uPlain < 0.5) {
        vec2 a = (uFarUv * vec3(vPos.xy, 1.0)).xy, b = (uNearUv * vec3(vPos.xy, 1.0)).xy;
        base *= 0.86 + 0.16 * noise(vPos.xy * 0.03) + 0.12 * noise(vPos.xy * 0.4) * (1.0 - smoothstep(60.0, 400.0, d));
        if (uHas.y > 0.5 && all(greaterThan(a, vec2(0.0))) && all(lessThan(a, vec2(1.0)))) base = linear(texture(uFar, a).rgb);
        vec2 e = smoothstep(vec2(0.0), vec2(0.04), b) * smoothstep(vec2(0.0), vec2(0.04), 1.0 - b);
        if (uHas.x > 0.5) base = mix(base, linear(texture(uNear, clamp(b, 0.0, 1.0)).rgb), e.x * e.y);
        if (uHas.x + uHas.y > 0.5) base = base * 1.05 + 0.004;
    } else base *= mix(0.9 + 0.2 * noise(vPos.xy * 5.0), 1.0, smoothstep(30.0, 140.0, d));
    color = vec4(toScreen(haze(shade(base, vec3(0.0, 0.0, 1.0), vPos, 0.0, lit(vPos, vec3(0.0, 0.0, 1.0))), vPos)), 1.0);
}`],
    sky: [`#version 300 es
precision highp float;
out vec2 vAt;
void main() { vAt = vec2(gl_VertexID == 1 ? 3.0 : -1.0, gl_VertexID == 2 ? 3.0 : -1.0); gl_Position = vec4(vAt, 1.0, 1.0); }`, `#version 300 es
precision highp float;
uniform vec3 uRight, uUp, uAhead, uSun;
uniform vec2 uLens;
in vec2 vAt;
out vec4 color;
void main() {
    vec3 d = normalize(uAhead + uRight * vAt.x * uLens.x + uUp * vAt.y * uLens.y);
    vec3 c = mix(vec3(0.74, 0.81, 0.87), vec3(0.25, 0.46, 0.72), pow(clamp(d.z * 1.5, 0.0, 1.0), 0.62));
    c += vec3(1.0, 0.85, 0.6) * pow(max(dot(d, uSun), 0.0), 220.0) * 0.6;
    color = vec4(pow(c, vec3(1.0 / 2.2)), 1.0);
}`]
};

function program(gl, [vertex, fragment]) {
    const p = gl.createProgram();
    [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]].forEach(([type, source]) => {
        const s = gl.createShader(type);
        gl.shaderSource(s, source);
        gl.compileShader(s);
        if (!gl.getShaderParameter(s, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(s));
        gl.attachShader(p, s);
    });
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS) && !gl.isContextLost()) throw new Error(gl.getProgramInfoLog(p));
    const at = {};
    return { p, at: (name) => (at[name] ??= gl.getUniformLocation(p, name)) };
}

export class SolidView {
    /** on: { hover(id, event), pick(id), view() after every drawing }. Throws where the browser has no WebGL 2. */
    constructor(canvas, on = {}) {
        this.canvas = canvas;
        this.on = on;
        const gl = this.gl = canvas.getContext('webgl2', { antialias: true, alpha: false, powerPreference: 'high-performance' });
        if (!gl) throw new Error('this browser or graphics card has no WebGL 2');
        this.camera = { target: [0, 0, 3], yaw: 0.6, pitch: 0.6, dist: 300, walk: false };
        this.sun = unit([-0.55, -0.62, 0.72]);
        this.reach = 200;
        this.marked = -1;
        this.hovered = -1;
        this.owners = [];
        this.picks = [];
        this.pictures = { near: null, far: null };
        this.keys = new Set();
        this._setup();
        this._lost = (e) => { e.preventDefault(); this.gone = true; };
        this._back = () => { this.gone = false; this._setup(); if (this.model) this.setModel(this.model); Object.entries(this.pictures).forEach(([k, p]) => p && this.setPicture(k, p.image, p.uv)); };
        canvas.addEventListener('webglcontextlost', this._lost);
        canvas.addEventListener('webglcontextrestored', this._back);
        this._listen();
    }

    _setup() {
        const { gl } = this;
        this.programs = Object.fromEntries(Object.entries(SHADERS).map(([k, s]) => [k, program(gl, s)]));
        this.shapes = Object.fromEntries(Object.entries(unitShapes()).map(([k, { pos, idx }]) => {
            const vao = gl.createVertexArray();
            gl.bindVertexArray(vao);
            gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
            gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(pos), gl.STATIC_DRAW);
            [0, 1].forEach((i) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 3, gl.FLOAT, false, 24, i * 12); });
            gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
            gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(idx), gl.STATIC_DRAW);
            const buffer = gl.createBuffer();
            gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
            [[2, 3, 0], [3, 3, 3], [4, 3, 6], [5, 3, 9], [6, 1, 12], [7, 4, 13], [8, 1, 17]].forEach(([i, size, off]) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, size, gl.FLOAT, false, STRIDE * 4, off * 4); gl.vertexAttribDivisor(i, 1); });
            return [k, { vao, buffer, n: idx.length, count: 0, half: k === 'box' ? 0.5 : 1 }];
        }));
        const own = (sizes) => {
            const vao = gl.createVertexArray();
            const buffer = gl.createBuffer();
            const total = sizes.reduce((a, b) => a + b, 0);
            gl.bindVertexArray(vao);
            gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
            sizes.reduce((off, size, i) => { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, size, gl.FLOAT, false, total * 4, off * 4); return off + size; }, 0);
            return { vao, buffer, count: 0, total };
        };
        this.meshes = own([3, 3, 3, 2]);
        this.fences = own([3, 3, 3, 2]);
        this.surfaces = own([2, 3]);
        this.plane = own([2, 3]);
        this.none = gl.createVertexArray();
        gl.bindVertexArray(null);
        this.shadowMap = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, this.shadowMap);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.DEPTH_COMPONENT24, SHADOW, SHADOW, 0, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null);
        [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE], [gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL]].forEach(([k, v]) => gl.texParameteri(gl.TEXTURE_2D, k, v));
        this.shadowBuffer = gl.createFramebuffer();
        gl.bindFramebuffer(gl.FRAMEBUFFER, this.shadowBuffer);
        gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, this.shadowMap, 0);
        gl.drawBuffers([gl.NONE]);
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        this.blank = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, this.blank);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([126, 150, 92, 255]));
        this.textures = { near: null, far: null };
    }

    /** model: Solids with picks [{ id, box, z }], labels [{ id, text, at }], border and ground colours; reach: half the size of the scene for the shadows. */
    setModel(model) {
        const { gl } = this;
        this.model = model;
        this.owners = model.solids.owners;
        this.picks = model.picks || [];
        this.reach = model.reach || 200;
        Object.entries(this.shapes).forEach(([k, s]) => {
            const data = model.solids.shapes[k];
            s.count = data.length / STRIDE;
            gl.bindBuffer(gl.ARRAY_BUFFER, s.buffer);
            gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.STATIC_DRAW);
        });
        const load = (store, data) => { store.count = data.length / store.total; gl.bindBuffer(gl.ARRAY_BUFFER, store.buffer); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.STATIC_DRAW); };
        load(this.meshes, prismMesh(model.solids.prisms));
        load(this.fences, model.solids.panels.flatMap(({ p, q, z0, z1 }) => {
            const l = Math.hypot(q[0] - p[0], q[1] - p[1]);
            const n = [(q[1] - p[1]) / l, (p[0] - q[0]) / l, 0];
            const at = (s, z) => [...(s ? q : p), z, ...n, 0, 0, 0, s * l, z];
            return [at(0, z0), at(1, z0), at(1, z1), at(0, z0), at(1, z1), at(0, z1)].flat();
        }));
        load(this.surfaces, surfaceMesh(model.solids.flats));
        const g = model.grass || [126, 150, 92];
        const R = 7000;
        load(this.plane, [[-R, -R], [R, -R], [R, R], [-R, -R], [R, R], [-R, R]].flatMap((p) => [...p, ...g]));
        this.fresh = true;
        this.draw();
    }

    /** A picture on the ground. which: 'near' or 'far'; uv: matrix (columns) from the ground to the picture. */
    setPicture(which, image, uv) {
        const { gl } = this;
        if (this.textures[which]) gl.deleteTexture(this.textures[which]);
        this.textures[which] = null;
        this.pictures[which] = image ? { image, uv } : null;
        if (image) {
            const t = this.textures[which] = gl.createTexture();
            gl.bindTexture(gl.TEXTURE_2D, t);
            gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
            gl.generateMipmap(gl.TEXTURE_2D);
            gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
            const more = gl.getExtension('EXT_texture_filter_anisotropic');
            if (more) gl.texParameterf(gl.TEXTURE_2D, more.TEXTURE_MAX_ANISOTROPY_EXT, 8);
            [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T].forEach((k) => gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE));
        }
        this.draw();
    }

    setSun(direction) { this.sun = unit(direction); this.fresh = true; this.draw(); }

    mark(id) { this.marked = this.owners.indexOf(id); this.draw(); }

    // ---- camera ------------------------------------------------------------------------------------------------------------------------------

    /** Where the eye is, and the directions of the view. */
    eye(c = this.camera) {
        const ahead = [Math.sin(c.yaw) * Math.cos(c.pitch), Math.cos(c.yaw) * Math.cos(c.pitch), -Math.sin(c.pitch)];
        const at = c.walk ? c.target : [0, 1, 2].map((k) => c.target[k] - ahead[k] * c.dist);
        const right = [Math.cos(c.yaw), -Math.sin(c.yaw), 0];
        return { at, ahead, right, up: cross(right, ahead) };
    }

    /** Moves the camera to a view, smoothly. */
    look(to, time = 700) {
        cancelAnimationFrame(this.moving);
        const from = JSON.parse(JSON.stringify(this.camera));
        const goal = { ...from, walk: false, ...to };
        let turn = (goal.yaw - from.yaw) % TAU;
        if (turn > Math.PI) turn -= TAU;
        if (turn < -Math.PI) turn += TAU;
        if (!time || from.walk !== goal.walk || globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches) { this.camera = goal; this.draw(); return; }
        const start = performance.now();
        const step = (now) => {
            const t = Math.min(1, (now - start) / time);
            const k = t * t * (3 - 2 * t);
            const mix = (a, b) => a + (b - a) * k;
            this.camera = { ...goal, target: from.target.map((v, i) => mix(v, goal.target[i])), yaw: from.yaw + turn * k, pitch: mix(from.pitch, goal.pitch), dist: Math.exp(mix(Math.log(from.dist), Math.log(goal.dist))) };
            this.draw();
            if (t < 1) this.moving = requestAnimationFrame(step);
        };
        this.moving = requestAnimationFrame(step);
    }

    /** The ray of a point on the canvas (in CSS pixels). */
    ray(x, y) {
        const { at, ahead, right, up } = this.eye();
        const [w, h] = [this.canvas.clientWidth || this.canvas.width, this.canvas.clientHeight || this.canvas.height];
        const t = Math.tan(FOV / 2);
        const [p, q] = [(2 * x / w - 1) * t * w / h, (1 - 2 * y / h) * t];
        return { at, d: unit([0, 1, 2].map((k) => ahead[k] + right[k] * p + up[k] * q)) };
    }

    /** The place on the ground under a point of the canvas, or null. */
    groundAt(x, y) {
        const { at, d } = this.ray(x, y);
        if (d[2] > -0.002) return null;
        const t = -at[2] / d[2];
        return [at[0] + d[0] * t, at[1] + d[1] * t];
    }

    /** What is under a point of the canvas: the nearest box of the model. */
    hit(x, y) {
        const { at, d } = this.ray(x, y);
        let best = null;
        this.picks.forEach((p) => {
            let [near, far] = [0.1, Infinity];
            const [lo, hi] = [[p.box[0], p.box[1], 0], [p.box[2], p.box[3], p.z]];
            for (let k = 0; k < 3; k++) {
                if (Math.abs(d[k]) < 1e-9) { if (at[k] < lo[k] || at[k] > hi[k]) return; continue; }
                const [a, b] = [(lo[k] - at[k]) / d[k], (hi[k] - at[k]) / d[k]];
                near = Math.max(near, Math.min(a, b));
                far = Math.min(far, Math.max(a, b));
            }
            if (near <= far && (!best || near < best.t)) best = { t: near, ...p };
        });
        return best;
    }

    /** The point of the canvas a place of the model is seen at: [x, y] in CSS pixels, or null behind the eye. */
    project([x, y, z]) {
        const m = this.vp;
        if (!m) return null;
        const w = m[3] * x + m[7] * y + m[11] * z + m[15];
        if (w <= 0.05) return null;
        return [((m[0] * x + m[4] * y + m[8] * z + m[12]) / w * 0.5 + 0.5) * this.canvas.clientWidth, (0.5 - (m[1] * x + m[5] * y + m[9] * z + m[13]) / w * 0.5) * this.canvas.clientHeight, w];
    }

    _listen() {
        const c = this.canvas;
        const fingers = new Map();
        let last = null;
        let travelled = 0;
        const point = (e) => { const r = c.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
        const drag = (dx, dy, pan) => {
            const cam = this.camera;
            cancelAnimationFrame(this.moving);
            if (cam.walk) { cam.yaw -= dx * 0.0032; cam.pitch = Math.max(-1.2, Math.min(1.3, cam.pitch - dy * 0.0032)); } else if (pan) {
                const k = 2 * Math.tan(FOV / 2) * cam.dist / (c.clientHeight || 1);
                const lift = k / Math.max(0.35, Math.sin(cam.pitch));
                const [s, o] = [Math.sin(cam.yaw), Math.cos(cam.yaw)];
                cam.target[0] += -dx * k * o + dy * lift * s;
                cam.target[1] += dx * k * s + dy * lift * o;
            } else { cam.yaw += dx * 0.0055; cam.pitch = Math.max(0.03, Math.min(1.5706, cam.pitch + dy * 0.0055)); }
            this.draw();
        };
        this.handlers = {
            pointerdown: (e) => { c.setPointerCapture(e.pointerId); fingers.set(e.pointerId, point(e)); last = point(e); travelled = 0; c.focus?.({ preventScroll: true }); },
            pointermove: (e) => {
                const p = point(e);
                if (!fingers.has(e.pointerId)) {
                    if (e.pointerType === 'touch') return;
                    const h = this.hit(...p);
                    const id = h ? this.owners.indexOf(h.id) : -1;
                    if (id !== this.hovered) { this.hovered = id; this.draw(); }
                    this.on.hover?.(h, p);
                    return;
                }
                const before = fingers.get(e.pointerId);
                if (fingers.size === 2) {
                    const other = [...fingers.entries()].find(([id]) => id !== e.pointerId)[1];
                    const [a, b] = [Math.hypot(before[0] - other[0], before[1] - other[1]), Math.hypot(p[0] - other[0], p[1] - other[1])];
                    this._zoom(a / Math.max(1, b), [(p[0] + other[0]) / 2, (p[1] + other[1]) / 2]);
                    drag((p[0] - before[0]) / 2, (p[1] - before[1]) / 2, true);
                } else drag(p[0] - last[0], p[1] - last[1], e.buttons === 2 || e.buttons === 4 || e.shiftKey || e.ctrlKey);
                travelled += Math.hypot(p[0] - before[0], p[1] - before[1]);
                fingers.set(e.pointerId, p);
                last = p;
            },
            pointerup: (e) => { const was = fingers.delete(e.pointerId); if (was && travelled < 5 && !fingers.size && e.button === 0) { const h = this.hit(...point(e)); this.mark(h ? h.id : null); this.on.pick?.(h); } },
            pointercancel: (e) => fingers.delete(e.pointerId),
            pointerleave: () => { if (this.hovered >= 0) { this.hovered = -1; this.draw(); } this.on.hover?.(null); },
            wheel: (e) => { e.preventDefault(); this._zoom(Math.exp(Math.max(-0.5, Math.min(0.5, e.deltaY * (e.deltaMode ? 0.05 : 0.0012)))), point(e)); },
            contextmenu: (e) => e.preventDefault(),
            dblclick: (e) => { const g = this.groundAt(...point(e)); if (g && !this.camera.walk) this.look({ target: [g[0], g[1], 3], dist: Math.max(25, this.camera.dist * 0.45) }); },
            keydown: (e) => {
                const k = e.key.toLowerCase();
                if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', 'w', 'a', 's', 'd'].includes(k) && !e.ctrlKey && !e.metaKey && !e.altKey) { e.preventDefault(); e.stopPropagation(); this.keys.add(k); this._go(); } else if (k === '+' || k === '=' || k === '-') { e.preventDefault(); e.stopPropagation(); this._zoom(k === '-' ? 1.2 : 1 / 1.2); }
            },
            keyup: (e) => this.keys.delete(e.key.toLowerCase()),
            blur: () => this.keys.clear()
        };
        Object.entries(this.handlers).forEach(([k, f]) => c.addEventListener(k, f, k === 'wheel' ? { passive: false } : undefined));
    }

    _zoom(factor, at = null) {
        const cam = this.camera;
        cancelAnimationFrame(this.moving);
        if (cam.walk) {
            const s = Math.log(1 / factor) * 14;
            cam.target[0] += Math.sin(cam.yaw) * s;
            cam.target[1] += Math.cos(cam.yaw) * s;
        } else {
            const before = at && this.groundAt(...at);
            const dist = Math.max(4, Math.min(4000, cam.dist * factor));
            const real = dist / cam.dist;
            cam.dist = dist;
            if (before && cam.pitch > 0.12) { cam.target[0] = before[0] + (cam.target[0] - before[0]) * real; cam.target[1] = before[1] + (cam.target[1] - before[1]) * real; }
        }
        this.draw();
    }

    /** Moves on while keys are held. */
    _go() {
        if (this.going) return;
        let then = performance.now();
        const step = (now) => {
            const dt = Math.min(0.1, (now - then) / 1000);
            then = now;
            const has = (...k) => k.some((x) => this.keys.has(x));
            const [f, r] = [(has('w', 'arrowup') ? 1 : 0) - (has('s', 'arrowdown') ? 1 : 0), (has('d', 'arrowright') ? 1 : 0) - (has('a', 'arrowleft') ? 1 : 0)];
            if (!f && !r) { this.going = null; return; }
            const cam = this.camera;
            const v = (cam.walk ? 7 : cam.dist * 0.6) * dt;
            const [s, c] = [Math.sin(cam.yaw), Math.cos(cam.yaw)];
            cam.target[0] += (s * f + c * r) * v;
            cam.target[1] += (c * f - s * r) * v;
            this.draw();
            this.going = requestAnimationFrame(step);
        };
        this.going = requestAnimationFrame(step);
    }

    // ---- drawing -------------------------------------------------------------------------------------------------------------------------------

    /** Draws at the next opportunity. */
    draw() {
        if (this.waiting || this.ended) return;
        this.waiting = requestAnimationFrame(() => { this.waiting = null; this.paint(); });
    }

    _solids(p, from, pixel) {
        const { gl } = this;
        gl.uniform3fv(p.at('uFrom'), from);
        gl.uniform1f(p.at('uPixel'), pixel);
        Object.values(this.shapes).forEach((s) => {
            if (!s.count) return;
            gl.uniform1f(p.at('uHalf'), s.half);
            gl.bindVertexArray(s.vao);
            gl.drawElementsInstanced(gl.TRIANGLES, s.n, gl.UNSIGNED_SHORT, 0, s.count);
        });
    }

    _shadows() {
        const { gl } = this;
        const R = this.reach * 1.25;
        const at = this.sun.map((v) => v * R * 3);
        this.sunVP = mul(ortho(R, R, R * 5), lookAt(at, [0, 0, 0], Math.abs(this.sun[2]) > 0.98 ? [0, 1, 0] : [0, 0, 1]));
        gl.bindFramebuffer(gl.FRAMEBUFFER, this.shadowBuffer);
        gl.viewport(0, 0, SHADOW, SHADOW);
        gl.clear(gl.DEPTH_BUFFER_BIT);
        gl.enable(gl.POLYGON_OFFSET_FILL);
        gl.polygonOffset(1.6, 3);
        let p = this.programs.shadow;
        gl.useProgram(p.p);
        gl.uniformMatrix4fv(p.at('uVP'), false, this.sunVP);
        this._solids(p, [0, 0, 0], 0);
        if (this.meshes.count) {
            p = this.programs.mesh;
            gl.useProgram(p.p);
            gl.uniformMatrix4fv(p.at('uVP'), false, this.sunVP);
            gl.activeTexture(gl.TEXTURE0);
            gl.bindTexture(gl.TEXTURE_2D, null);
            gl.bindVertexArray(this.meshes.vao);
            gl.colorMask(false, false, false, false);
            gl.drawArrays(gl.TRIANGLES, 0, this.meshes.count);
            gl.colorMask(true, true, true, true);
        }
        gl.disable(gl.POLYGON_OFFSET_FILL);
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        this.fresh = false;
    }

    /** Draws now. size: [width, height] in pixels, for a picture; otherwise the size of the canvas on the page. */
    paint(size = null) {
        const { gl, canvas, camera: cam } = this;
        if (this.gone || this.ended || !this.model) return;
        const k = size ? 1 : Math.min(2, globalThis.devicePixelRatio || 1);
        const [w, h] = size || [Math.max(1, Math.round((canvas.clientWidth || canvas.width) * k)), Math.max(1, Math.round((canvas.clientHeight || canvas.height) * k))];
        if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
        gl.enable(gl.DEPTH_TEST);
        gl.disable(gl.CULL_FACE);
        gl.disable(gl.BLEND);
        if (this.fresh) this._shadows();
        const { at, ahead, right, up } = this.eye();
        const far = Math.max(3000, cam.dist * 6);
        const near = cam.walk ? 0.25 : Math.max(0.4, cam.dist * 0.015);
        this.vp = mul(perspective(FOV, w / h, near, far), lookAt(at, [0, 1, 2].map((i) => at[i] + ahead[i]), cam.pitch > 1.55 ? [Math.sin(cam.yaw), Math.cos(cam.yaw), 0] : [0, 0, 1]));
        gl.viewport(0, 0, w, h);
        gl.clearColor(0.86, 0.9, 0.93, 1);
        gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
        const use = (name) => {
            const p = this.programs[name];
            gl.useProgram(p.p);
            gl.uniformMatrix4fv(p.at('uVP'), false, this.vp);
            gl.uniformMatrix4fv(p.at('uSunVP'), false, this.sunVP);
            gl.uniform3fv(p.at('uSun'), this.sun);
            gl.uniform3fv(p.at('uEye'), at);
            gl.activeTexture(gl.TEXTURE0);
            gl.bindTexture(gl.TEXTURE_2D, this.shadowMap);
            gl.uniform1i(p.at('uShadow'), 0);
            return p;
        };
        // sky
        gl.depthMask(false);
        gl.disable(gl.DEPTH_TEST);
        let p = this.programs.sky;
        gl.useProgram(p.p);
        gl.uniform3fv(p.at('uRight'), right);
        gl.uniform3fv(p.at('uUp'), up);
        gl.uniform3fv(p.at('uAhead'), ahead);
        gl.uniform3fv(p.at('uSun'), this.sun);
        gl.uniform2f(p.at('uLens'), Math.tan(FOV / 2) * w / h, Math.tan(FOV / 2));
        gl.bindVertexArray(this.none);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        // the ground and what is painted on it, one over the other
        p = use('ground');
        ['near', 'far'].forEach((name, i) => {
            gl.activeTexture(gl.TEXTURE1 + i);
            gl.bindTexture(gl.TEXTURE_2D, this.textures[name] || this.blank);
            gl.uniform1i(p.at(name === 'near' ? 'uNear' : 'uFar'), 1 + i);
            gl.uniformMatrix3fv(p.at(name === 'near' ? 'uNearUv' : 'uFarUv'), false, this.pictures[name]?.uv || [0, 0, 0, 0, 0, 0, -1, -1, 1]);
        });
        gl.uniform2f(p.at('uHas'), this.textures.near ? 1 : 0, this.textures.far ? 1 : 0);
        gl.uniform1f(p.at('uPlain'), 0);
        gl.bindVertexArray(this.plane.vao);
        gl.drawArrays(gl.TRIANGLES, 0, this.plane.count);
        gl.uniform1f(p.at('uPlain'), 1);
        gl.bindVertexArray(this.surfaces.vao);
        gl.drawArrays(gl.TRIANGLES, 0, this.surfaces.count);
        // everything that stands on it
        gl.depthMask(true);
        gl.enable(gl.DEPTH_TEST);
        p = use('solid');
        gl.uniform1f(p.at('uMark'), this.marked < 0 ? -9 : this.marked);
        gl.uniform1f(p.at('uHover'), this.hovered < 0 ? -9 : this.hovered);
        this._solids(p, at, 2 * Math.tan(FOV / 2) / h);
        p = use('mesh');
        gl.uniform1f(p.at('uWire'), 0);
        if (this.meshes.count) { gl.bindVertexArray(this.meshes.vao); gl.drawArrays(gl.TRIANGLES, 0, this.meshes.count); }
        if (this.fences.count) {
            gl.enable(gl.BLEND);
            gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
            gl.depthMask(false);
            gl.uniform1f(p.at('uWire'), 1);
            gl.bindVertexArray(this.fences.vao);
            gl.drawArrays(gl.TRIANGLES, 0, this.fences.count);
            gl.depthMask(true);
            gl.disable(gl.BLEND);
        }
        gl.bindVertexArray(null);
        this.on.view?.(this);
    }

    /** A picture of the present view as a canvas. */
    picture(width, height) {
        const [w, h] = [this.canvas.width, this.canvas.height];
        const [m, o] = [this.marked, this.hovered];
        const { view } = this.on;
        this.marked = this.hovered = -1;
        this.on.view = null;
        this.paint([width, height]);
        const out = document.createElement('canvas');
        out.width = width;
        out.height = height;
        out.getContext('2d').drawImage(this.canvas, 0, 0);
        this.on.view = view;
        this.marked = m;
        this.hovered = o;
        this.canvas.width = w;
        this.canvas.height = h;
        this.paint();
        return out;
    }

    end() {
        this.ended = true;
        cancelAnimationFrame(this.waiting);
        cancelAnimationFrame(this.moving);
        cancelAnimationFrame(this.going);
        Object.entries(this.handlers).forEach(([k, f]) => this.canvas.removeEventListener(k, f));
        this.canvas.removeEventListener('webglcontextlost', this._lost);
        this.canvas.removeEventListener('webglcontextrestored', this._back);
        this.gl.getExtension('WEBGL_lose_context')?.loseContext();
    }
}

/** Walls and hipped roofs of houses: position, normal, colour and an unused place for every corner. */
export function prismMesh(prisms) {
    const out = [];
    prisms.forEach(({ pts, z, roof, wall, top }) => {
        const mid = [0, 1].map((k) => pts.reduce((s, p) => s + p[k], 0) / pts.length);
        const area = pts.reduce((s, p, i) => { const q = pts[(i + 1) % pts.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0);
        const ring = area > 0 ? pts : [...pts].reverse();
        ring.forEach((p, i) => {
            const q = ring[(i + 1) % ring.length];
            const n = unit([q[1] - p[1], p[0] - q[0], 0]);
            [[...p, 0], [...q, 0], [...q, z], [...p, 0], [...q, z], [...p, z]].forEach((c) => out.push(...c, ...n, wall[0], wall[1], wall[2], 0, 0));
            const r = unit(cross(sub([...q, z], [...p, z]), sub([...mid, z + roof], [...p, z])));
            [[...p, z], [...q, z], [...mid, z + roof]].forEach((c) => out.push(...c, ...r, top[0], top[1], top[2], 0, 0));
        });
    });
    return out;
}

/** Surfaces on the ground as triangles: position and colour, in the order of painting. */
export function surfaceMesh(flats) {
    const out = [];
    flats.forEach(({ pts, hole, color }) => {
        const put = (p) => out.push(p[0], p[1], color[0], color[1], color[2]);
        if (hole) pts.forEach((p, i) => { const k = (i + 1) % pts.length; [p, pts[k], hole[k], p, hole[k], hole[i]].forEach(put); });
        else if (pts.length === 4) [0, 1, 2, 0, 2, 3].forEach((i) => put(pts[i]));
        else triangles(pts).forEach((i) => put(pts[i]));
    });
    return out;
}
