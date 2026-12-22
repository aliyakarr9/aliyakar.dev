import * as THREE from "three";

const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches, coarse = matchMedia("(pointer: coarse)").matches;
const darkMQ = matchMedia("(prefers-color-scheme: dark)");
let dark = darkMQ.matches;
// Everything that depends on the theme either reads `dark` each frame or registers here, so an OS theme switch
// while the page is open (macOS at sunset) recolours the scene instead of leaving light text on a light stage.
const themed = [], onTheme = [];
function tmat(light, darkHex) { const m = new THREE.MeshBasicMaterial({ color: dark ? darkHex : light }); themed.push([m, light, darkHex]); return m; }
const lang = () => (document.documentElement.lang === "tr" ? "tr" : "en");
function bi(node, obj, key) { obj = obj || {}; node.dataset.en = obj[key + "_en"] || ""; node.dataset.tr = obj[key + "_tr"] || node.dataset.en; node.textContent = node.dataset[lang()]; return node; }
const BASE = new THREE.Color(dark ? "#0b0b0f" : "#ffffff");
function tintOf(hex) {            // mix in sRGB so dark backgrounds stay dark
  const a = dark ? [11, 11, 15] : [255, 255, 255], k = dark ? 0.2 : 0.11, n = parseInt(hex.slice(1), 16);
  const b = [(n >> 16) & 255, (n >> 8) & 255, n & 255], m = a.map((v, i) => (v + (b[i] - v) * k) / 255);
  return new THREE.Color().setRGB(m[0], m[1], m[2], THREE.SRGBColorSpace);
}
const S = 16;          // distance between stations
const AHEAD = 11;     // how far in front of the camera a station's content sits

const canvas = document.getElementById("gl");
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
const scene = new THREE.Scene();
scene.background = BASE.clone();
scene.fog = new THREE.Fog(BASE.clone(), 12.5, 25.5);
const camera = new THREE.PerspectiveCamera(38, 1, 0.1, 80);
const loader = new THREE.TextureLoader();
const maxAniso = renderer.capabilities.getMaxAnisotropy();

function roundedRect(w, h, r) {
  const s = new THREE.Shape(), x = -w / 2, y = -h / 2;
  s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r);
  s.lineTo(x + w, y + h - r); s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  s.lineTo(x + r, y + h); s.quadraticCurveTo(x, y + h, x, y + h - r);
  s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y);
  const g = new THREE.ShapeGeometry(s, 10), p = g.attributes.position, uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) uv.setXY(i, (p.getX(i) + w / 2) / w, (p.getY(i) + h / 2) / h);
  return g;
}
let pending = 0, loaded = 0;
// Light loading: only the opening scene and the first project load up front (they drive the loading bar). Every
// other project's images wait until the visitor comes within reach of it, so a phone does not download the whole
// scene before showing anything. Desktops fetch the rest in the background once the scene is up.
let buildK = 0, warmed = false; const lazy = [];
function load(src, ok) {
  if (!src) return;
  if (buildK <= 1) { pending++; loader.load(src, (t) => { ok(t); done(); }, undefined, done); return; }
  (lazy[buildK] = lazy[buildK] || []).push(() => loader.load(src, (t) => { ok(t); dirty = true; }, undefined, () => {}));
}
function wake(k) { const q = lazy[k]; if (q) { lazy[k] = null; q.forEach((f) => f()); } }
// A security monitor for game projects: pixel-art screens with scanlines, a scan beam, a CRT switch-on, and a
// pixel-mosaic cut between shots (the main screen) or a desaturated camera feed (the side screens).
const crtVert = "varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }";
const crtFrag = `
uniform sampler2D map; uniform sampler2D map2; uniform float mixv; uniform float time; uniform float cam; uniform float on; uniform float beam; uniform vec2 grid0;
varying vec2 vUv;
float h(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
void main(){
  vec2 uv = vUv;
  float k = 1.0 - abs(mixv * 2.0 - 1.0);
  float b = mix(grid0.x, 9.0, pow(k, 1.4));
  vec2 g = vec2(b, b * grid0.y / grid0.x);
  vec2 q = k > 0.002 ? (floor(uv * g) + 0.5) / g : uv;
  vec3 c = mixv < 0.5 ? texture2D(map, q).rgb : texture2D(map2, q).rgb;
  if (cam > 0.5) {
    float l = dot(c, vec3(0.299, 0.587, 0.114));
    c = vec3(l) * vec3(0.62, 0.96, 1.0) * 0.95 + (h(floor(uv * vec2(160.0, 90.0)) + floor(time * 14.0)) - 0.5) * 0.07;
    c *= 0.93 + 0.07 * step(0.5, fract(uv.y * 3.0 - time * 0.35));
  }
  c *= 0.9 + 0.1 * sin(uv.y * 3.14159 * (cam > 0.5 ? 180.0 : 300.0));
  float by = 1.0 - fract(time * 0.21);
  c += beam * vec3(0.30, 0.86, 1.0) * (exp(-abs(uv.y - by) * 120.0) * 0.32 + smoothstep(by, by + 0.18, uv.y) * step(uv.y, by + 0.18) * 0.035);
  vec2 v = (uv - 0.5) * vec2(1.0, 1.12);
  c *= 1.0 - 0.42 * pow(length(v) * 1.32, 3.0);
  float o = clamp(on, 0.0, 1.0), half_ = abs(uv.y - 0.5) * 2.0;
  float open = smoothstep(half_ - 0.04, half_, o * 1.06);
  vec3 line = vec3(0.65, 0.97, 1.0) * exp(-abs(uv.y - 0.5) * 140.0) * (1.0 - smoothstep(0.55, 1.0, o)) * step(0.01, o);
  c = c * open + line;
  gl_FragColor = vec4(c, 1.0);
#include <colorspace_fragment>
}`;
function crt(srcs, w, h, opts = {}) {
  const g = new THREE.Group(), bz = opts.bezel ?? 0.09, chin = opts.chin ?? 0.18;
  const body = new THREE.Mesh(roundedRect(w + bz * 2, h + bz + chin, 0.1), new THREE.MeshBasicMaterial({ color: 0x14171c }));
  body.position.set(0, -(chin - bz) / 2, -0.014); g.add(body);
  const lip = new THREE.Mesh(roundedRect(w + bz * 0.9, h + bz * 0.9, 0.07), new THREE.MeshBasicMaterial({ color: 0x07080a }));
  lip.position.z = -0.006; g.add(lip);
  const led = new THREE.Mesh(roundedRect(0.16, 0.035, 0.017), new THREE.MeshBasicMaterial({ color: opts.led || 0x46d6ee, toneMapped: false }));
  led.position.set(w / 2 - 0.18, -h / 2 - chin / 2 - 0.005, 0.002); g.add(led);
  const sh = new THREE.Mesh(new THREE.PlaneGeometry(w * 1.55, h * 1.45), shadowMat); sh.position.set(0, -h * 0.08, -0.07); sh.renderOrder = -1; g.add(sh);
  const u = { map: { value: null }, map2: { value: null }, mixv: { value: 0 }, time: { value: 0 }, cam: { value: opts.cam ? 1 : 0 }, on: { value: 0 }, beam: { value: opts.cam ? 0 : 1 }, grid0: { value: new THREE.Vector2(320, 180) } };
  const mat = new THREE.ShaderMaterial({ uniforms: u, vertexShader: crtVert, fragmentShader: crtFrag, toneMapped: false });
  const face = new THREE.Mesh(roundedRect(w, h, 0.05), mat); g.add(face);
  const tex = [];
  srcs.forEach((src, i) => { load(src, (t) => { t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = maxAniso; tex[i] = t; if (!u.map.value) { u.map.value = t; u.map2.value = t; } }); });
  g.userData.crt = { u, tex, at: 0, next: 0, cut: -1, led };
  return g;
}
/** Advances one monitor: switch-on with the station's arrival, a mosaic cut every few seconds while it is in view. */
function crtTick(m, t, clk, delay, cycle) {
  const c = m.userData.crt; if (!c) return;
  c.u.time.value = clk; c.u.on.value = reduce ? 1 : Math.max(0, Math.min(1, (t + 0.62 - delay) / 0.28));
  c.led.material.color.setHex(Math.sin(clk * 3.1 + delay * 9) > 0.15 ? 0x46d6ee : 0x1b5964);
  const n = c.tex.filter(Boolean).length;
  if (!cycle || n < 2 || reduce) return;
  if (c.cut < 0 && Math.abs(t) < 0.32 && clk > c.next) { c.cut = clk; c.from = c.at; c.at = (c.at + 1) % n; c.u.map2.value = c.tex[c.at]; }
  if (c.cut >= 0) { const p = Math.min(1, (clk - c.cut) / 0.75); c.u.mixv.value = p;
    if (p >= 1) { c.u.map.value = c.tex[c.at]; c.u.mixv.value = 0; c.cut = -1; c.next = clk + 3.2; } }
  else if (c.next === 0) c.next = clk + 2.2;
}
/** A canvas-drawn texture, sized w×h, painted by fn(ctx). */
function paintTex(w, h, fn) { const c = document.createElement("canvas"); c.width = w; c.height = h; fn(c.getContext("2d"), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = maxAniso; return t; }
// ---------- A Bond Beyond Death: the witch's four trials ----------
const asciiFrag = `
uniform sampler2D map; uniform sampler2D atlas; uniform float clear; uniform float dim; uniform vec2 grid; uniform vec3 tint;
varying vec2 vUv;
float h(vec2 p){ return fract(sin(dot(p, vec2(41.31, 289.17))) * 15731.743); }
void main(){
  vec2 cell = floor(vUv * grid), f = fract(vUv * grid), cc = (cell + 0.5) / grid;
  vec3 src = texture2D(map, cc).rgb;
  float l = dot(src, vec3(0.299, 0.587, 0.114));
  float gi = floor(clamp(pow(l, 0.7) * 1.25, 0.0, 0.999) * 10.0);
  float m = texture2D(atlas, vec2((gi + f.x) / 10.0, f.y)).r;
  vec3 asc = mix(tint * l * 2.2, src * 1.9, 0.55) * m + tint * 0.025;
  vec3 img = texture2D(map, vUv).rgb;
  float r = h(cell), k = smoothstep(r - 0.12, r + 0.12, clear * 1.24 - 0.12);
  gl_FragColor = vec4(mix(asc, img, k) * dim, 1.0);
#include <colorspace_fragment>
}`;
let glyphAtlas = null;
function getAtlas() {
  if (glyphAtlas) return glyphAtlas;
  const c = document.createElement("canvas"); c.width = 320; c.height = 32; const x = c.getContext("2d");
  x.fillStyle = "#000"; x.fillRect(0, 0, 320, 32); x.fillStyle = "#fff"; x.font = "bold 28px ui-monospace, Menlo, Consolas, monospace"; x.textAlign = "center"; x.textBaseline = "middle";
  " .:-=+*#%@".split("").forEach((ch, i) => x.fillText(ch, i * 32 + 16, 17));
  glyphAtlas = new THREE.CanvasTexture(c); glyphAtlas.minFilter = THREE.LinearFilter; glyphAtlas.generateMipmaps = false; return glyphAtlas;
}
const TRIALS = [["Race for Life", "Hayat Koşusu"], ["Dance of Death", "Ölüm Dansı"], ["Duel", "Düello"], ["Vice City Holiday", "Vice City Tatili"]];
// One large screen playing the game itself: a looping reel of four clips, one per trial, cut together with the
// game's own ASCII look, and the four trials named underneath with the one playing lit.
function buildTrials(g, side, p, shots) {
  const W = 4.7, H = W * 9 / 16, SEG = 4.5, N4 = TRIALS.length;
  const tint = new THREE.Color(p.color1 || "#7a5cd6"), ember = p.color2 || "#d0703c";
  const scr = new THREE.Group();
  const body = new THREE.Mesh(roundedRect(W + 0.14, H + 0.14, 0.12), new THREE.MeshBasicMaterial({ color: 0x0c0a10 })); body.position.z = -0.012; scr.add(body);
  const rim = new THREE.Mesh(roundedRect(W + 0.18, H + 0.18, 0.13), new THREE.MeshBasicMaterial({ color: new THREE.Color(ember).multiplyScalar(0.5) })); rim.position.z = -0.018; scr.add(rim);
  const sh = new THREE.Mesh(new THREE.PlaneGeometry(W * 1.45, H * 1.45), shadowMat); sh.position.set(0, -H * 0.07, -0.09); sh.renderOrder = -1; scr.add(sh);
  const u = { map: { value: null }, atlas: { value: getAtlas() }, clear: { value: 1 }, dim: { value: 1 }, grid: { value: new THREE.Vector2(120, 67) }, tint: { value: tint } };
  scr.add(new THREE.Mesh(roundedRect(W, H, 0.06), new THREE.ShaderMaterial({ uniforms: u, vertexShader: crtVert, fragmentShader: asciiFrag, toneMapped: false })));
  // stills stand in until the video can play, and for anyone who prefers less motion
  const stills = [];
  [0, 2, 1, 3].forEach((si, k) => { load(shots[si] || shots[0], (t) => { t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = maxAniso; stills[k] = t; if (!u.map.value) u.map.value = t; }); });
  // the names of the four trials, the one playing lit
  const sc2 = document.createElement("canvas"); sc2.width = 1600; sc2.height = 96; const sx = sc2.getContext("2d");
  const stex = new THREE.CanvasTexture(sc2); stex.colorSpace = THREE.SRGBColorSpace; stex.anisotropy = maxAniso;
  const roman = ["I", "II", "III", "IV"]; let drawnKey = "";
  function strip(active, frac, lang) {
    const key = active + lang + Math.round(frac * 60); if (key === drawnKey) return; drawnKey = key;
    sx.clearRect(0, 0, 1600, 96); const cw = 1600 / N4;
    for (let k = 0; k < N4; k++) {
      const x0 = k * cw, on = k === active;
      sx.fillStyle = on ? "rgba(14,11,18,.96)" : "rgba(14,11,18,.72)"; sx.beginPath(); sx.roundRect(x0 + 8, 6, cw - 16, 84, 16); sx.fill();
      sx.fillStyle = "rgba(255,255,255,.12)"; sx.fillRect(x0 + 26, 78, cw - 52, 4);
      if (on) { sx.fillStyle = ember; sx.fillRect(x0 + 26, 78, (cw - 52) * frac, 4); }
      sx.font = "600 27px ui-monospace, Menlo, Consolas, monospace"; sx.textBaseline = "middle";
      sx.fillStyle = on ? ember : "rgba(208,112,60,.55)"; sx.fillText(roman[k], x0 + 28, 42); const rw = sx.measureText(roman[k]).width;
      sx.fillStyle = on ? "#f1e8dd" : "rgba(241,232,221,.5)"; sx.fillText(TRIALS[k][lang === "tr" ? 1 : 0].toLocaleUpperCase(lang === "tr" ? "tr-TR" : "en-US").replace("VİCE CİTY", "VICE CITY"), x0 + 28 + rw + 14, 42);
    }
    stex.needsUpdate = true;
  }
  const bar = new THREE.Mesh(new THREE.PlaneGeometry(W + 0.18, (W + 0.18) * 96 / 1600), new THREE.MeshBasicMaterial({ map: stex, transparent: true, toneMapped: false, depthWrite: false }));
  g.add(scr, bar);

  // The reel is downloaded whole before it plays, so a slow connection never freezes it mid-clip: until then, or if it
  // never arrives, the stills play the same sequence. Phones and slow links get a lighter copy; Save-Data and 2G/3G
  // links get no video at all.
  let video = null, vtex = null, ready = false, playing = false, asked = false, stalled = false;
  function makeVideo() {
    if (asked || !p.video || reduce) return; asked = true;
    const cn = navigator.connection || {}, slow = cn.saveData || /(^|-)(2g|3g)$/.test(cn.effectiveType || "");
    if (slow) return;
    const light = coarse || (cn.downlink && cn.downlink < 3), src = light ? p.video.replace(/\.mp4$/, "-sm.mp4") : p.video;
    fetch(src).then((r) => (r.ok ? r.blob() : Promise.reject(r.status))).then((blob) => {
      video = document.createElement("video"); video.muted = true; video.defaultMuted = true; video.loop = true; video.playsInline = true; video.setAttribute("playsinline", ""); video.preload = "auto";
      video.addEventListener("canplaythrough", () => { ready = true; }, { once: true });
      video.addEventListener("waiting", () => { stalled = true; });
      video.addEventListener("playing", () => { stalled = false; });
      video.src = URL.createObjectURL(blob);
      vtex = new THREE.VideoTexture(video); vtex.colorSpace = THREE.SRGBColorSpace; vtex.minFilter = THREE.LinearFilter; vtex.generateMipmaps = false;
      playing = false;
    }).catch(() => {});
  }
  g.userData.layoutBooth = (pt) => {
    const sc = pt ? 1.3 : 1.34, x0 = pt ? 0 : -side * 0.42, y0 = pt ? 0.5 : 0.2;
    const L = [[x0, y0, 0], [x0, y0 - (H / 2 + 0.36), 0.12]];
    g.userData.items.forEach((it, j) => { it.p.set(L[j][0] * sc, L[j][1] * sc, L[j][2]); it.r.set(0, pt ? 0 : -side * 0.12, 0); it.s = sc; });
  };
  let lastStill = -1, tStart = -1;
  g.userData.sleep = () => { if (playing) { playing = false; video.pause(); } };
  g.userData.tickBooth = (t, clk) => {
    const lang = document.documentElement.lang === "tr" ? "tr" : "en", near = Math.abs(t) < 1.2, on = Math.abs(t) < 0.6;
    if (near) makeVideo();
    if (video) {
      if (on && !playing && ready) { playing = true; if (tStart >= 0 && video.currentTime === 0) video.currentTime = (clk - tStart) % (SEG * N4); // carry on where the stills are
        const pr = video.play(); if (pr && pr.catch) pr.catch(() => { playing = false; }); }
      if (!on && playing) { playing = false; video.pause(); }
    }
    let ct;
    const live = video && ready && !stalled && video.currentTime > 0;
    if (live) { ct = video.currentTime; if (u.map.value !== vtex) { u.map.value = vtex; lastStill = -1; } }
    else { if (on && tStart < 0) tStart = clk; if (!on) tStart = -1; ct = reduce || tStart < 0 ? 0 : (clk - tStart) % (SEG * N4); }
    const seg = Math.floor(ct / SEG) % N4, inSeg = ct - Math.floor(ct / SEG) * SEG;
    if (!live && stills[seg] && seg !== lastStill) { lastStill = seg; u.map.value = stills[seg]; }
    // the cut between trials passes through the game's ASCII look
    const edge = Math.min(inSeg, SEG - inSeg);
    u.clear.value = reduce ? 1 : smooth(edge / 0.45) * smooth((t + 0.42) / 0.3);
    strip(seg, reduce ? 1 : inSeg / SEG, lang);
  };
  g.userData.sweep = 0.85; g.userData.wide = true;
}

// ---------- TDAPP: a task list that does itself ----------
const TASKS = [
  { en: "Finish the database assignment", tr: "Veritabanı ödevini bitir", cat: ["General", "Genel"], c: "#9a8f86", due: ["2 days late", "2 gün gecikti"], late: true },
  { en: "Return the book to the library", tr: "Kitabı kütüphaneye iade et", cat: ["University", "Üniversite"], c: "#5b8def", due: ["in 3 days", "3 gün sonra"] },
  { en: "Draft the report", tr: "Rapor taslağını yaz", cat: ["University", "Üniversite"], c: "#5b8def", due: ["tomorrow", "yarın"] },
  { en: "Study for the physics exam", tr: "Fizik sınavına çalış", cat: ["University", "Üniversite"], c: "#5b8def", due: ["Friday", "Cuma"] },
  { en: "30-minute run", tr: "30 dakika koşu", cat: ["Sport", "Spor"], c: "#f0883e", due: ["every day", "her gün"] },
  { en: "Practise SwiftUI animations", tr: "SwiftUI animasyon çalış", cat: ["Code", "Yazılım"], c: "#3aa7a0", due: ["today", "bugün"] },
  { en: "Update the portfolio site", tr: "Portfolyo sitesini güncelle", cat: ["Code", "Yazılım"], c: "#3aa7a0", due: ["done", "bitti"], pre: true },
];
const TORDER = [2, 0, 4, 1, 5, 3];   // the order the list ticks itself off
function buildTasks(g, side, p) {
  const ACC = /^#[0-9a-f]{6}$/i.test(p.color1 || "") ? p.color1 : "#ff7a45";
  const CW = 1280, CH = 800, W = 4.3, H = W * CH / CW;
  const PAL = { dark: { bg: "#1d1916", side: "#171310", line: "#2c2622", text: "#efe6dd", mute: "#9c9087", soft: "#2a2420", chip: "#26201c" },
                light: { bg: "#fbf8f4", side: "#f3eee8", line: "#e8e0d7", text: "#2b231d", mute: "#8d8077", soft: "#f0e9e1", chip: "#f3ede6" } };
  const pal = Object.assign({}, dark ? PAL.dark : PAL.light);
  const font = (w, px) => `${w} ${px}px Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif`;
  const cv = document.createElement("canvas"); cv.width = CW; cv.height = CH; const x = cv.getContext("2d");
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = maxAniso;
  const rr = (X, Y, w, h, r) => { x.beginPath(); x.roundRect(X, Y, w, h, r); };
  const ROW0 = 214, RH = 70, LX = 300;
  function draw(st) {
    const tr = st.lang === "tr" ? 1 : 0;
    x.fillStyle = pal.bg; x.fillRect(0, 0, CW, CH);
    // sidebar
    x.fillStyle = pal.side; x.fillRect(0, 0, 252, CH); x.fillStyle = pal.line; x.fillRect(252, 0, 2, CH);
    x.fillStyle = pal.text; x.font = font(700, 26); x.fillText("TDAPP", 30, 58);
    const nav = tr ? ["Bugün", "Haftalık", "Pomodoro", "Alışkanlıklar", "Analiz", "Ders Programı"] : ["Today", "Weekly", "Pomodoro", "Habits", "Insights", "Timetable"];
    nav.forEach((n, i) => { const y = 108 + i * 46; if (!i) { x.fillStyle = pal.soft; rr(16, y - 28, 220, 40, 10); x.fill(); }
      x.fillStyle = i ? pal.mute : pal.text; x.font = font(i ? 500 : 600, 19); x.fillText(n, 50, y);
      x.fillStyle = i ? pal.line : ACC; rr(28, y - 14, 12, 12, 3); x.fill(); });
    // level and streak, bottom of the sidebar
    const lvl = st.level, frac = st.bar;
    x.fillStyle = pal.text; x.font = font(600, 18); x.fillText(tr ? `Seviye ${lvl} · ${lvl > 5 ? "Odaklı" : "Çalışkan"}` : `Level ${lvl} · ${lvl > 5 ? "Focused" : "Diligent"}`, 28, CH - 134);
    x.fillStyle = pal.mute; x.font = font(500, 16); x.fillText(`${Math.round(st.xp)} XP`, 28, CH - 110);
    x.fillStyle = pal.line; rr(28, CH - 96, 200, 8, 4); x.fill();
    x.fillStyle = ACC; rr(28, CH - 96, Math.max(8, 200 * frac), 8, 4); x.fill();
    if (st.flash > 0) { x.globalAlpha = st.flash; x.fillStyle = "#fff"; rr(28, CH - 96, 200, 8, 4); x.fill(); x.globalAlpha = 1; }
    x.fillStyle = pal.mute; x.font = font(500, 16); x.fillText(tr ? "4 günlük seri" : "4-day streak", 50, CH - 58);
    x.fillStyle = ACC; x.beginPath(); x.arc(36, CH - 63, 6, 0, 7); x.fill();
    // header
    x.fillStyle = pal.text; x.font = font(700, 44); x.fillText(tr ? "Bugün" : "Today", LX, 96);
    const done = st.p.filter((v, i) => v >= 1 || TASKS[i].pre).length;
    x.fillStyle = pal.mute; x.font = font(500, 19); const today = new Date().toLocaleDateString(tr ? "tr-TR" : "en-GB", { weekday: "long", day: "numeric", month: "long" }); x.fillText(tr ? `${today} · ${TASKS.length} görev` : `${today} · ${TASKS.length} tasks`, LX, 134);
    x.textAlign = "right"; x.fillStyle = pal.text; x.font = font(700, 30); x.fillText(`${done}/${TASKS.length}`, CW - 52, 96);
    x.fillStyle = pal.line; rr(CW - 252, 118, 200, 8, 4); x.fill(); x.fillStyle = ACC; rr(CW - 252, 118, Math.max(8, 200 * st.prog), 8, 4); x.fill(); x.textAlign = "left";
    // rows
    TASKS.forEach((t, i) => {
      const y = ROW0 + i * RH, v = t.pre ? 1 : st.p[i], fill = Math.min(1, v / 0.35), tick = Math.max(0, Math.min(1, (v - 0.25) / 0.3)), strike = Math.max(0, Math.min(1, (v - 0.45) / 0.55));
      if (st.hi[i] > 0) { x.globalAlpha = st.hi[i] * 0.9; x.fillStyle = pal.soft; rr(LX - 20, y - 34, CW - LX - 32, RH - 6, 12); x.fill(); x.globalAlpha = 1; }
      x.fillStyle = pal.line; x.fillRect(LX - 6, y + 32, CW - LX - 46, 1.5);
      const cx = LX + 14, cy = y;
      x.lineWidth = 2.5; x.strokeStyle = fill > 0 ? ACC : pal.mute; x.beginPath(); x.arc(cx, cy, 13, 0, 7); x.stroke();
      if (fill > 0) { x.fillStyle = ACC; x.beginPath(); x.arc(cx, cy, 13 * fill, 0, 7); x.fill(); }
      if (tick > 0) { x.strokeStyle = "#fff"; x.lineWidth = 3.2; x.lineCap = "round"; x.lineJoin = "round"; x.beginPath();
        const pts = [[cx - 6, cy + 0.5], [cx - 1.5, cy + 5], [cx + 7, cy - 5]], L1 = 0.4;
        x.moveTo(pts[0][0], pts[0][1]); if (tick < L1) x.lineTo(pts[0][0] + (pts[1][0] - pts[0][0]) * tick / L1, pts[0][1] + (pts[1][1] - pts[0][1]) * tick / L1);
        else { x.lineTo(pts[1][0], pts[1][1]); const k = (tick - L1) / (1 - L1); x.lineTo(pts[1][0] + (pts[2][0] - pts[1][0]) * k, pts[1][1] + (pts[2][1] - pts[1][1]) * k); } x.stroke(); }
      const label = tr ? t.tr : t.en; x.font = font(500, 22); x.fillStyle = strike > 0.98 ? pal.mute : pal.text; x.globalAlpha = 1 - strike * 0.35; x.fillText(label, LX + 46, y + 8); x.globalAlpha = 1;
      if (strike > 0) { const w = x.measureText(label).width; x.strokeStyle = pal.mute; x.lineWidth = 2; x.beginPath(); x.moveTo(LX + 44, y); x.lineTo(LX + 44 + (w + 4) * strike, y); x.stroke(); }
      // category and due date, right side
      x.textAlign = "right"; x.font = font(500, 17);
      const due = t.due[tr], cat = t.cat[tr], dw = x.measureText(due).width;
      x.fillStyle = t.late && v < 1 ? ACC : pal.mute; x.fillText(due, CW - 52, y + 6);
      const cw = x.measureText(cat).width + 34, cxp = CW - 52 - dw - 22 - cw;
      x.fillStyle = pal.chip; rr(cxp, y - 18, cw, 34, 17); x.fill(); x.fillStyle = t.c; x.beginPath(); x.arc(cxp + 15, y - 1, 5, 0, 7); x.fill();
      x.fillStyle = pal.mute; x.textAlign = "left"; x.fillText(cat, cxp + 26, y + 5);
    });
    if (st.cheer > 0) { x.globalAlpha = Math.min(1, st.cheer * 2); x.fillStyle = ACC; x.font = font(600, 20); x.fillText(tr ? "Hepsi tamam. Küçük adımlar büyük sonuçlar doğurur." : "All done. Small steps add up.", LX, CH - 52); x.globalAlpha = 1; }
    tex.needsUpdate = true;
  }
  // the window: bezel, shadow, live face
  const win = new THREE.Group();
  const bz = new THREE.Mesh(roundedRect(W + 0.1, H + 0.1, 0.13), tmat(0xd8d0c7, 0x0d0b0a)); bz.position.z = -0.012; win.add(bz);
  const sh = new THREE.Mesh(new THREE.PlaneGeometry(W * 1.5, H * 1.45), shadowMat); sh.position.set(0, -H * 0.07, -0.08); sh.renderOrder = -1; win.add(sh);
  win.add(new THREE.Mesh(roundedRect(W, H, 0.09), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false })));
  // a pomodoro card floating in front of the corner, counting down for real
  const pcv = document.createElement("canvas"); pcv.width = 420; pcv.height = 300; const px = pcv.getContext("2d");
  const ptex = new THREE.CanvasTexture(pcv); ptex.colorSpace = THREE.SRGBColorSpace; ptex.anisotropy = maxAniso;
  let lastSec = -1;
  onTheme.push(() => { Object.assign(pal, dark ? PAL.dark : PAL.light); lastKey = ""; lastSec = -1; });
  function drawPomo(sec, lang) {
    if (sec === lastSec) return; lastSec = sec; const left = 1500 - (sec % 1500), m = Math.floor(left / 60), s2 = left % 60;
    px.fillStyle = pal.bg; px.fillRect(0, 0, 420, 300);
    px.fillStyle = pal.mute; px.font = font(600, 22); px.fillText("Pomodoro", 28, 46);
    px.textAlign = "right"; px.fillText(lang === "tr" ? "Odak" : "Focus", 392, 46); px.textAlign = "left";
    px.strokeStyle = pal.line; px.lineWidth = 12; px.beginPath(); px.arc(210, 172, 86, 0, 7); px.stroke();
    px.strokeStyle = ACC; px.lineCap = "round"; px.beginPath(); px.arc(210, 172, 86, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (left / 1500)); px.stroke();
    px.fillStyle = pal.text; px.font = font(700, 50); px.textAlign = "center"; px.fillText(`${m}:${String(s2).padStart(2, "0")}`, 210, 190); px.textAlign = "left";
    ptex.needsUpdate = true;
  }
  const pomo = new THREE.Group(), PW = 1.18, PH = PW * 300 / 420;
  const pb = new THREE.Mesh(roundedRect(PW + 0.06, PH + 0.06, 0.1), tmat(0xd8d0c7, 0x0d0b0a)); pb.position.z = -0.01; pomo.add(pb);
  const psh = new THREE.Mesh(new THREE.PlaneGeometry(PW * 1.6, PH * 1.6), shadowMat); psh.position.set(0, -PH * 0.1, -0.06); psh.renderOrder = -1; pomo.add(psh);
  pomo.add(new THREE.Mesh(roundedRect(PW, PH, 0.08), new THREE.MeshBasicMaterial({ map: ptex, toneMapped: false })));
  // "+40 XP" chips that leave the row and float toward the viewer; a bigger one for the level-up
  const chipTex = (label, big) => paintTex(big ? 360 : 220, 88, (c, w, h) => { c.fillStyle = ACC; c.beginPath(); c.roundRect(2, 2, w - 4, h - 4, (h - 4) / 2); c.fill();
    c.fillStyle = "#fff"; c.font = font(700, big ? 40 : 38); c.textAlign = "center"; c.textBaseline = "middle"; c.fillText(label, w / 2, h / 2 + 2); });
  const chips = [0, 1, 2].map(() => { const m = new THREE.Mesh(roundedRect(0.62, 0.248, 0.124), new THREE.MeshBasicMaterial({ map: chipTex("+40 XP"), transparent: true, toneMapped: false, depthWrite: false })); m.visible = false; return m; });
  const lvlTex = { en: chipTex("Level 6", true), tr: chipTex("Seviye 6", true) };
  const lvChip = new THREE.Mesh(roundedRect(1.02, 0.25, 0.125), new THREE.MeshBasicMaterial({ map: lvlTex.en, transparent: true, toneMapped: false, depthWrite: false })); lvChip.visible = false;
  g.add(win, pomo, ...chips, lvChip);

  const LOOP = 12.4, T0 = 0.9, STEP = 1.25, DUR = 0.75;
  let tStart = -1, lastKey = "";
  const st = { p: TASKS.map(() => 0), hi: TASKS.map(() => 0), xp: 1340, level: 5, bar: 0.35, flash: 0, prog: 0, cheer: 0, lang: "tr" };
  const toLocal = (cxp, cyp) => [(cxp / CW - 0.5) * W, (0.5 - cyp / CH) * H];
  g.userData.layoutBooth = (pt) => {
    const sc = pt ? 1.5 : 1.14, x0 = pt ? 0 : -side * 0.05;
    const L = pt ? [[0, 0.5, 0, 0], [W / 2 - 0.55, -H / 2 + 0.05, 0.55, 0]] : [[x0, 0.12, 0, -side * 0.16], [x0 + side * (W / 2 - 0.15), -H / 2 + 0.25, 0.7, -side * 0.34]];
    g.userData.items.forEach((it, j) => { if (j > 1) return; it.p.set(L[j][0] * sc, L[j][1] * sc, L[j][2]); it.r.set(0, L[j][3], 0); it.s = sc; });
  };
  g.userData.tickBooth = (t, clk) => {
    const lang = document.documentElement.lang === "tr" ? "tr" : "en";
    if (Math.abs(t) < 0.3 && tStart < 0) tStart = clk;
    if (Math.abs(t) > 0.7) tStart = -1;
    const tau = reduce ? 3.4 : tStart < 0 ? 0 : (clk - tStart) % LOOP;
    // reset the whole list at the end of a loop with a short fade
    const back = tau > LOOP - 0.8 ? 1 - (tau - (LOOP - 0.8)) / 0.5 : 1;
    let xp = 1340, lv = 5, flash = 0, cheer = 0, n = 0;
    TORDER.forEach((ti, k) => { const v = Math.max(0, Math.min(1, (tau - T0 - k * STEP) / DUR)); st.p[ti] = Math.max(0, back < 1 ? Math.min(v, back) : v); st.hi[ti] = Math.max(0, 1 - Math.abs(tau - T0 - k * STEP - DUR * 0.4) / 0.6) * (v > 0 ? 1 : 0); if (v >= 0.45) { xp += 40; n++; } });
    if (back < 1) { xp = 1340 + (xp - 1340) * Math.max(0, back); }
    if (xp >= 1500) { lv = 6; flash = Math.max(0, 1 - (tau - (T0 + 3 * STEP + 0.35)) / 0.5); }
    st.level = lv; st.xp = xp; st.bar = lv > 5 ? (xp - 1500) / 400 : (xp - 1200) / 300; st.flash = Math.min(1, Math.max(0, flash));
    st.prog = (n + 1) / TASKS.length; const end = T0 + TORDER.length * STEP; cheer = tau > end && back >= 1 ? Math.min(1, (tau - end) / 0.4) : 0; st.cheer = cheer; st.lang = lang;
    const key = st.p.map((v) => v.toFixed(2)).join() + st.hi.map((v) => v.toFixed(1)).join() + st.xp.toFixed(0) + st.flash.toFixed(2) + st.cheer.toFixed(2) + lang;
    if (key !== lastKey) { lastKey = key; draw(st); }
    drawPomo(Math.floor(clk), lang);
    // chips: one per completion, from the row's right end toward the viewer
    const its = g.userData.items, w = its[0].o;
    chips.forEach((c) => (c.visible = false));
    TORDER.forEach((ti, k) => {
      const a = (tau - T0 - k * STEP - 0.3) / 1.15; if (a < 0 || a > 1 || reduce || back < 1) return;
      const c = chips[k % chips.length], [lx, ly] = toLocal(CW - 260, ROW0 + ti * RH);
      c.visible = true; c.position.set(lx, ly + a * 0.55, 0.06 + a * 1.1).applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(), w.quaternion, w.scale)).add(w.position);
      c.quaternion.copy(w.quaternion); c.scale.setScalar(w.scale.x * outBack(Math.min(1, a / 0.3)) * 1);
      c.material.opacity = a < 0.65 ? 1 : 1 - (a - 0.65) / 0.35;
    });
    const la = (tau - (T0 + 3 * STEP + 0.3)) / 1.6; lvChip.visible = la > 0 && la < 1 && !reduce && back >= 1;
    if (lvChip.visible) { lvChip.material.map = lvlTex[lang]; const [lx, ly] = toLocal(140, CH - 150);
      lvChip.position.set(lx, ly + la * 0.5, 0.08 + la * 1.3).applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(), w.quaternion, w.scale)).add(w.position);
      lvChip.quaternion.copy(w.quaternion); lvChip.scale.setScalar(w.scale.x * outBack(Math.min(1, la / 0.25)) * 1.1); lvChip.material.opacity = la < 0.7 ? 1 : 1 - (la - 0.7) / 0.3; }
  };
  g.userData.sweep = 0.8; g.userData.wide = true;
}
/** A strip of pixel lettering under the main screen, drawn small and scaled up without smoothing. */
function pixelStrip(text, right, w, h) {
  const cv = document.createElement("canvas"); cv.width = 320; cv.height = 20; const x = cv.getContext("2d");
  x.fillStyle = "#0b0d11"; x.fillRect(0, 0, 320, 20); x.font = "bold 10px monospace"; x.textBaseline = "middle";
  x.fillStyle = "#46d6ee"; x.fillText(text, 8, 11); x.fillStyle = "#d65ab0"; x.textAlign = "right"; x.fillText(right, 312, 11);
  const t = new THREE.CanvasTexture(cv); t.magFilter = THREE.NearestFilter; t.minFilter = THREE.LinearFilter; t.colorSpace = THREE.SRGBColorSpace;
  const m = new THREE.Mesh(roundedRect(w, h, 0.03), new THREE.MeshBasicMaterial({ map: t, toneMapped: false }));
  return m;
}
const shadowTex = (() => {
  const c = document.createElement("canvas"); c.width = c.height = 128; const x = c.getContext("2d");
  const g = x.createRadialGradient(64, 64, 8, 64, 64, 64); g.addColorStop(0, "rgba(0,0,0,1)"); g.addColorStop(0.55, "rgba(0,0,0,.35)"); g.addColorStop(1, "rgba(0,0,0,0)");
  x.fillStyle = g; x.fillRect(0, 0, 128, 128); return new THREE.CanvasTexture(c);
})();
const shadowMat = new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, opacity: dark ? 0.5 : 0.2, depthWrite: false, color: 0x000000 });
function panel(src, w, h, opts = {}) {
  const g = new THREE.Group(), bez = opts.bezel ?? 0.05, rad = opts.radius ?? 0.12;
  const frame = new THREE.Mesh(roundedRect(w + bez * 2, h + bez * 2, rad + bez), new THREE.MeshBasicMaterial({ color: 0x0e0e10 }));
  frame.position.z = -0.012; g.add(frame);
  const sh = new THREE.Mesh(new THREE.PlaneGeometry(w * 1.55, h * 1.4), shadowMat); sh.position.set(0, -h * 0.07, -0.06); sh.renderOrder = -1; g.add(sh);
  const mat = new THREE.MeshBasicMaterial({ color: 0x222226, toneMapped: false });
  const face = new THREE.Mesh(roundedRect(w, h, rad), mat); g.add(face);
  load(src, (tex) => {
    tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = maxAniso;
    mat.map = tex; mat.color.set(0xffffff); mat.needsUpdate = true;
  });
  return g;
}
function done() { loaded++; const bar = document.getElementById("bar"); if (bar) bar.style.transform = `scaleX(${loaded / Math.max(1, pending)})`;
  if (loaded >= pending) { document.documentElement.classList.add("three-loaded");
    if (!coarse && !warmed) { warmed = true; setTimeout(() => lazy.forEach((_, k) => wake(k)), 2500); } }
  dirty = true; }

const stations = [];   // {group, baseY, side, color, el}
function addStation(group, color, el, side, color2) {
  group.userData.side = side; scene.add(group);
  group.userData.items = group.children.map((o, j, all) => ({ o, j, jc: j - (all.length - 1) / 2, n: all.length,
    p: o.position.clone(), r: o.rotation.clone(), s: o.scale.x }));
  const ok = (c) => (/^#[0-9a-f]{6}$/i.test(c || "") ? c : null), a1 = ok(color) || "#888888", a2 = ok(color2) || a1;
  el.style.setProperty("--acc", `color-mix(in srgb, ${a1} 78%, var(--text))`);
  stations.push({ group, side, hex: a1, color: tintOf(a1), el, c1: new THREE.Color(a1), c2: new THREE.Color(a2) });
}

let N = 0, portrait = false, dirty = true, reduceLoop = false;
// "View project" button. With the app-specific effect on, each one behaves like its own app.
const KIND = { pandu: "pandu", breathnew: "breath", dynamicnotch: "notch", tdapp: "check" };
function projectButton(p, site, k) {
  const ok = (u) => /^https?:\/\//.test(u || ""), a = document.createElement("a"), kind = KIND[String(p.name || "").toLowerCase().replace(/\s+/g, "")] || "plain";
  a.className = "btn primary pb pb-" + kind + (ok(p.link) ? "" : " nolink"); a.href = ok(p.link) ? p.link : (ok((site.contact || {}).github) ? site.contact.github : "#projects");
  const lbl = document.createElement("span"); lbl.className = "lbl"; const itch = /itch\.io/.test(p.link || ""); const gh = /github\.com/.test(p.link || ""); lbl.dataset.ui = itch ? "itch" : gh ? "gh" : "more"; lbl.textContent = itch ? (lang() === "tr" ? "itch.io'dan indir" : "Download on itch.io") : gh ? (lang() === "tr" ? "GitHub'da incele" : "View on GitHub") : (lang() === "tr" ? "Projeyi incele" : "View project");
  const x = (tag, cls) => { const n = document.createElement(tag); n.className = "x " + cls; return n; };
  if (kind === "pandu") { const card = document.createElement("span"); card.className = "flip"; const f = x("span", "f"); f.setAttribute("aria-hidden", "true"); f.dataset.en = "Flip the card"; f.dataset.tr = "Kartı çevir"; f.textContent = f.dataset[lang()];
    const b = document.createElement("span"); b.className = "b"; b.append(lbl); card.append(f, b);
    const NS = "http://www.w3.org/2000/svg", ring = document.createElementNS(NS, "svg"); ring.setAttribute("class", "x ring"); ring.setAttribute("aria-hidden", "true");
    [0, 1].forEach((i) => { const r = document.createElementNS(NS, "rect"); r.setAttribute("rx", "19"); if (i) r.setAttribute("pathLength", "1"); ring.append(r); }); a.append(ring, card); }
  else if (kind === "notch") { const g = document.createElement("span"); g.className = "grow"; g.append(lbl); const w = x("span", "wave"); w.append(document.createElement("i"), document.createElement("i"), document.createElement("i")); a.append(x("span", "cam"), g, w); }
  else if (kind === "check") { const box = x("span", "box"), NS = "http://www.w3.org/2000/svg", sv = document.createElementNS(NS, "svg"), pa = document.createElementNS(NS, "path");
    sv.setAttribute("viewBox", "0 0 16 16"); pa.setAttribute("d", "M3.5 8.5l3 3 6-7"); sv.append(pa); box.append(sv); a.append(box, lbl); }
  else a.append(lbl);
  const set = (v) => { hovering = v; if (v) hoverK = k; };
  a.addEventListener("pointerenter", () => set(true)); a.addEventListener("pointerleave", () => set(false)); a.addEventListener("focus", () => set(true)); a.addEventListener("blur", () => set(false));
  return a;
}
let hovering = false, hoverK = -1, hov = 0, perfN = 0, perfT = 0, perfStep = 0;

let heroCx = 2.5, heroCy = 0, heroPlain = false, navOn = false, onScreen = true;
function layout() {
  const w = stage.clientWidth || innerWidth, h = viewH(); portrait = w / h < 0.85;
  // wider portrait screens (tablets) see more of the scene, so the devices grow to keep filling it
  const wide = portrait ? Math.min(1.5, Math.max(1, w / h / 0.5)) : 1;
  renderer.setSize(w, h, false); camera.aspect = w / h; camera.fov = portrait ? 56 : 38; camera.updateProjectionMatrix();
  const fit = 0.3443 * 7.5 * (w / h) - 2.5; // how far right the opening scene can sit before the phone leaves the frame
  stations.forEach((st, k) => {
    const g = st.group; g.userData.cx = portrait ? (k === 0 ? (heroPlain ? -0.12 : -0.32) : 0) : (k === 0 ? Math.min(heroCx, Math.max(1.5, fit)) : st.side * 2.85); g.userData.cy = portrait ? 2.25 - (wide - 1) * 0.9 : (k === 0 ? heroCy : 0);
    g.scale.setScalar(portrait ? (k === 0 ? (heroPlain ? 0.6 : 0.98) : 0.6) * wide : (k === 0 && fit < 1.5 ? Math.max(0.7, (fit + 2.5) / 4) : 1));
    if (k === 0 && heroPlain && g.userData.items) g.userData.items[0].r.x = portrait ? 0.3 : 0; /* seen from below on phones: tip the deck toward the viewer */ g.position.z = -k * S - AHEAD;
  });
  stations.forEach((st) => { if (st.group.userData.layoutBooth) st.group.userData.layoutBooth(portrait); });
  // phones: a shorter run per project
  track.style.height = `calc(${(N + TAIL) * (portrait ? 108 : 135)}vh + 100vh)`;
  document.documentElement.classList.toggle("three-portrait", portrait); dirty = true;
}
function viewH() { return stage.clientHeight || innerHeight; }

function build(site, projects) {
  buildK = 0;
  const H = site.hero || {};
  // hero: laptop with the desktop app and the notch panel, phone in front
  const hero = new THREE.Group();
  // MacBook: display lid with a camera notch, hinge, aluminium deck with keyboard and trackpad
  const SW = 4.6, SH = 2.875, BZ = 0.09, mac = new THREE.Group(), lidPivot = new THREE.Group();
  const alu = [0xd9dadf, 0x8d8f96], aluSide = [0xaeb0b7, 0x5f6168], flat = (c) => (Array.isArray(c) ? tmat(c[0], c[1]) : new THREE.MeshBasicMaterial({ color: c }));
  const lid = panel(H.desktop_image, SW, SH, { bezel: BZ, radius: 0.07 }); lid.position.y = SH / 2 + BZ; lid.children[1].visible = false;
  const back = new THREE.Mesh(roundedRect(SW + BZ * 2 + 0.03, SH + BZ * 2 + 0.03, 0.17), flat(aluSide)); back.position.z = -0.03; lid.add(back);
  const cam = new THREE.Mesh(roundedRect(0.62, 0.11, 0.05), flat(0x0e0e10)); cam.position.set(0, SH / 2 - 0.045, 0.012); lid.add(cam);
  if (H.notch_image) { const n = panel(H.notch_image, 2.1, 0.6825, { bezel: 0, radius: 0.08 }); n.position.set(0, SH / 2 - 0.34, 0.02); n.children[1].visible = false; lid.add(n); }
  lidPivot.add(lid); lidPivot.rotation.x = -0.13; mac.add(lidPivot);
  const DW = SW + BZ * 2 + 0.06, DD = 3.25, DT = 0.085;
  const deck = new THREE.Mesh(new THREE.BoxGeometry(DW, DT, DD), [flat(aluSide), flat(aluSide), flat(alu), flat(aluSide), flat(aluSide), flat(aluSide)]);
  deck.position.set(0, -DT / 2, DD / 2 - 0.02); mac.add(deck);
  const onDeck = (w, h, r, c, z) => { const m = new THREE.Mesh(roundedRect(w, h, r), flat(c)); m.rotation.x = -Math.PI / 2; m.position.set(0, 0.004, z); mac.add(m); return m; };
  onDeck(DW - 0.5, 0.07, 0.03, 0x1a1a1d, 0.1);                               // hinge
  onDeck(4.05, 1.42, 0.06, 0x17171a, 1.02);                                  // keyboard well
  for (let r = 0; r < 5; r++) for (let c = 0; c < 13; c++) {                 // keys
    const k = new THREE.Mesh(roundedRect(0.255, 0.215, 0.035), flat(0x2b2b30)); k.rotation.x = -Math.PI / 2;
    k.position.set((c - 6) * 0.3, 0.007, 0.5 + r * 0.262); mac.add(k);
  }
  onDeck(1.75, 1.05, 0.06, [0xcbccd2, 0x80828a], 2.52);                // trackpad
  const lip = new THREE.Mesh(roundedRect(0.75, 0.035, 0.015), flat([0x8f9198, 0x4a4c52])); lip.position.set(0, -0.02, DD - 0.018); mac.add(lip);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(DW * 1.5, DD * 1.7), shadowMat); floor.rotation.x = -Math.PI / 2; floor.position.set(0, -DT - 0.02, DD / 2); floor.renderOrder = -1; mac.add(floor);
  hero.add(mac);
  const ph = panel(H.phone_image, 1.02, 2.22, { bezel: 0.045, radius: 0.15 }); hero.add(ph);
  // opening compositions: ?v=1..6
  const V = [null,
    { mac: [0, -0.82, 0, 0.2, 0, 0, 0.66], ph: [1.85, -0.42, 1.15, 0, -0.3, 0, 0.62], cx: 2.5 },                    // 1 side by side
    { mac: [0, -1.5, 0, 0.16, 0, 0, 0.78], ph: [2.25, -1.05, 1.3, 0, -0.28, 0, 0.7], cx: 0, center: true },          // 2 centred stage
    { mac: [-0.2, -0.75, 0, 0.5, -0.62, 0.0, 0.7], ph: [1.75, 0.35, 1.2, -0.15, -0.5, 0.12, 0.62], cx: 2.6 },        // 3 isometric
    { float: true, cx: 2.7 },                                                                                         // 4 floating screens
    { mac: [-1.15, -0.25, -3.2, 0.2, 0.3, 0, 0.6], ph: [0.75, 0, 1.6, 0, -0.22, 0, 1.18], cx: 2.6 },                 // 5 phone first
    { mac: [0, -0.8, 0, 0.2, 0, 0, 0.6], ph: [1.75, -0.45, 1.0, 0, -0.34, 0, 0.6], cx: 2.55, trio: [-1.75, -0.45, 1.0, 0, 0.34, 0, 0.6] }, // 6 three devices
    { mac: [0, -1.38, 0, 0, 0, 0, 0.94], ph: [1.95, -0.95, 3.5, 0, 0, 0, 0.6], cx: 2.3, plain: true },           // 7 same composition as the live site
  ];
  const cfg = V[7];
  const put = (o, a) => { o.position.set(a[0], a[1], a[2]); o.rotation.set(a[3], a[4], a[5]); o.scale.setScalar(a[6]); };
  if (cfg.float) {
    mac.visible = false; ph.visible = false;
    const d = panel(H.desktop_image, 3.9, 2.4375, { bezel: 0.05, radius: 0.09 }); put(d, [-0.75, 0.35, -0.6, 0, 0.3, 0, 1]); hero.add(d);
    if (H.notch_image) { const n2 = panel(H.notch_image, 2.5, 0.8125, { bezel: 0, radius: 0.1 }); put(n2, [0.35, -1.25, 0.9, 0, 0.12, 0, 1]); hero.add(n2); }
    const p2 = panel(H.phone_image, 1.02, 2.22, { bezel: 0.045, radius: 0.15 }); put(p2, [1.85, 0.2, 1.3, 0, -0.34, 0.03, 0.95]); hero.add(p2);
  } else { put(mac, cfg.mac); put(ph, cfg.ph); }
  if (cfg.trio && projects[1] && (projects[1].screenshots || [])[0]) { const p3 = panel(projects[1].screenshots[0], 1.02, 2.22, { bezel: 0.045, radius: 0.15 }); put(p3, cfg.trio); hero.add(p3); }
  if (cfg.plain) { heroPlain = true; lidPivot.rotation.x = -0.025; }
  heroCx = cfg.cx; if (cfg.center) { document.documentElement.classList.add("hero-center"); heroCy = -0.35; }
  addStation(hero, "#0a66ff", document.getElementById("ov-0"), 1, "#7b61ff");
  if (heroPlain) stations[0].color = BASE.clone();

  const host = document.getElementById("overlays"), rail = document.getElementById("rail");
  projects.forEach((p, i) => {
    buildK = i + 1;
    const side = i % 2 ? 1 : -1, g = new THREE.Group(), shots = p.screenshots || [];
    const wide = p.device !== "phone", mid = (shots.length - 1) / 2;
    if (p.device === "suite") {      // TDAPP: a live task list; tasks tick off one by one, XP flies out, the level bar fills
      buildTasks(g, side, p);
    } else if (p.device === "trials") { // the witch's trials: a fan of cards drawn in ASCII, the one in front resolves into the game
      buildTrials(g, side, p, shots);
    } else if (p.device === "game") {       // a guard booth: one main monitor with two camera feeds and a status strip
      const main = crt([shots[0], ...shots.slice(1)], 3.3, 1.856, {}), cams = [crt([shots[2] || shots[1] || shots[0]], 1.44, 0.81, { cam: true, chin: 0.1, bezel: 0.07, led: 0xd65ab0 }), crt([shots[1] || shots[0]], 1.44, 0.81, { cam: true, chin: 0.1, bezel: 0.07, led: 0xd65ab0 })];
      const strip = pixelStrip("SAFECITY 2072 // GATE 01", "SCAN", 3.48, 0.2175);
      g.add(cams[0], main, cams[1], strip);
      g.userData.layoutBooth = (pt) => {   // phones: the feeds sit under the main screen; wide screens: they stack on the outer side
        // the main screen on top, its status strip, then the two camera feeds side by side, tipped slightly toward each other
        const x0 = pt ? 0 : -side * 0.15, L = [[x0 - 0.84, -1.3, -0.12, 0.12], [x0, 0.76, 0.25, 0], [x0 + 0.84, -1.3, -0.12, -0.12], [x0, -0.48, 0.25, 0]];
        const sc = pt ? 1.62 : 1; g.userData.items.forEach((it, j) => { it.p.set(L[j][0] * sc, (L[j][1] + (pt ? 0.25 : 0)) * sc, L[j][2]); it.r.set(0, L[j][3], 0); it.s = sc; });
      };
      g.userData.tickBooth = (t, clk) => { crtTick(cams[0], t, clk, 0.08, false); crtTick(main, t, clk, 0, true); crtTick(cams[1], t, clk, 0.14, false); };
      g.userData.sweep = 0.9; g.userData.wide = true;
    } else if (wide) {                      // landscape screens: a cascade receding into depth
      const pw = 3.1, phh = p.device === "mac" ? pw / 3.01 : p.device === "game" ? pw / (16 / 9) : pw / 1.6, dy = phh * 0.62 + 0.12;
      shots.forEach((src, j) => {
        const m = panel(src, pw, phh, { bezel: 0.06, radius: 0.07 });
        m.position.set((j - mid) * 0.95 * -side, (mid - j) * dy, -j * 1.25 + 1.2); m.rotation.y = -side * 0.2; g.add(m);
      });
      g.userData.sweep = 1.1; g.userData.wide = true;
    } else {                         // phone screens: an arc facing the camera
      const pw = 1.22, phh = 2.653, R = 5.4, step = (pw + 0.34) / R;
      shots.forEach((src, j) => {
        const a = (j - mid) * step, m = panel(src, pw, phh, { bezel: 0.045, radius: 0.17 });
        m.position.set(Math.sin(a) * R, 0, R - Math.cos(a) * R); m.rotation.y = -a; g.add(m);
      });
      g.userData.sweep = 1.6;
    }
    const el = document.createElement("section"); el.className = "ov " + (side < 0 ? "right" : "left"); el.id = "ov-" + (i + 1);
    const tag = bi(document.createElement("span"), p, "platform"); tag.className = "tag";
    const h = document.createElement("h2"); h.textContent = p.name || "";
    const tl = bi(document.createElement("p"), p, "tagline"); tl.className = "tagline"; tl.style.setProperty("--bc", `color-mix(in srgb, ${/^#[0-9a-f]{6}$/i.test(p.color1) ? p.color1 : "#888888"} 55%, var(--text))`); tl.style.color = `color-mix(in srgb, ${/^#[0-9a-f]{6}$/i.test(p.color1) ? p.color1 : "#888888"} 55%, var(--text))`;
    // The story in three short steps (problem, what was built, the decision and its cost). All three paragraphs
    // share one grid cell, so the panel keeps the height of the longest and nothing jumps when the reader switches.
    const steps = (p.steps || []).filter((s) => s && (s.text_en || s.text_tr)), st = document.createElement("div"); st.className = "steps";
    const tabs = document.createElement("div"); tabs.className = "steps-tabs"; tabs.setAttribute("role", "group"); h.id = "ov-h-" + (i + 1); tabs.setAttribute("aria-labelledby", h.id); st.style.setProperty("--bc", `color-mix(in srgb, ${/^#[0-9a-f]{6}$/i.test(p.color1) ? p.color1 : "#888888"} 55%, var(--text))`);
    const texts = document.createElement("div"); texts.className = "steps-text";
    const pick = (n) => { [...tabs.children].forEach((b, j) => b.setAttribute("aria-pressed", j === n ? "true" : "false")); [...texts.children].forEach((t, j) => { t.classList.toggle("on", j === n); t.setAttribute("aria-hidden", j === n ? "false" : "true"); }); };
    steps.forEach((s, j) => {
      const b = bi(document.createElement("button"), s, "label"); b.type = "button"; b.addEventListener("click", () => pick(j)); tabs.append(b);
      const t = bi(document.createElement("p"), s, "text"); t.className = "body"; texts.append(t);
    });
    if (steps.length > 1) st.append(tabs); st.append(texts); pick(steps.length > 1 ? 1 : 0);
    el.append(tag, h, tl, st);
    el.style.setProperty("--c1", /^#[0-9a-f]{6}$/i.test(p.color1 || "") ? p.color1 : "#0a66ff"); el.style.setProperty("--c2", /^#[0-9a-f]{6}$/i.test(p.color2 || "") ? p.color2 : "#7b61ff");
    el.append(projectButton(p, site, i + 1));
    host.append(el);
    el.addEventListener("focusin", () => { if (activeK !== i + 1) scrollTo({ top: stationTop(i + 1), behavior: "smooth" }); });
    addStation(g, p.color1 || "#888", el, side, p.color2);
  });
  N = stations.length - 1;
  ["Ali Yakar", ...projects.map((p) => p.name)].forEach((name, k) => {
    const b = document.createElement("button"); b.type = "button"; b.textContent = name;
    b.addEventListener("click", () => scrollTo({ top: stationTop(k), behavior: "smooth" }));
    rail.append(b);
  });
  stations[0].el.addEventListener("focusin", () => { if (activeK !== 0) scrollTo({ top: stationTop(0), behavior: "smooth" }); });
  layout(); onScroll(); cur = target; requestAnimationFrame(tick);
}

const track = document.getElementById("track"), stage = document.getElementById("stage"), navProjects = document.querySelector('.nav-links a[href="#projects"]');
const TAIL = 0.55;
function stationTop(k) { return track.getBoundingClientRect().top + scrollY + (k / (N + TAIL)) * (track.offsetHeight - viewH()); }
let railAt = -1, away = false, target = 0, cur = 0, mx = 0, my = 0, pmx = 0, pmy = 0, last = performance.now();
function onScroll() { const total = track.offsetHeight - viewH(); if (!(total > 0)) return; target = Math.min(1, Math.max(0, -track.getBoundingClientRect().top / total)) * (N + TAIL); }
addEventListener("scroll", onScroll, { passive: true });
// Settling: the scene never rests between two projects, where the panels are mid-flight and fill the screen.
// When scrolling stops in that gap it glides on to the next project once the visitor has gone past a quarter of
// the way, otherwise back to the one they came from. The last gap leads out of the scene the same way.
const REST = 0.08, GO = 0.25;
let settleT = 0, touching = false, lastY = scrollY, dir = 1;
function settle() {
  settleT = 0;
  if (touching || !document.documentElement.classList.contains("three") || !(N > 0)) return;
  onScroll(); const u = target, end = N + TAIL;
  if (u <= 0 || u >= end) return;
  const k = Math.min(N, Math.floor(u)), next = k === N ? end : k + 1, f = (u - k) / (next - k);
  if (f < REST || f > 1 - REST) return;               // close enough to a project: nothing is in flight yet
  const to = dir > 0 ? (f > GO ? next : k) : (f < 1 - GO ? k : next);
  scrollTo({ top: stationTop(to), behavior: "smooth" });
}
addEventListener("scroll", () => { const y = scrollY; if (y !== lastY) { dir = y > lastY ? 1 : -1; lastY = y; }
  clearTimeout(settleT); settleT = setTimeout(settle, 180); }, { passive: true });
addEventListener("touchstart", () => { touching = true; clearTimeout(settleT); }, { passive: true });
addEventListener("touchend", () => { touching = false; clearTimeout(settleT); settleT = setTimeout(settle, 180); }, { passive: true });
addEventListener("touchcancel", () => { touching = false; }, { passive: true });
// The stage is sized to the large viewport, so a phone's toolbar sliding in and out changes nothing here;
// only a real size change (rotation, window resize) lays the scene out again.
let lastW = 0, lastH = 0;
addEventListener("resize", () => { if (!document.documentElement.classList.contains("three")) return; const w = stage.clientWidth, h = stage.clientHeight; if (w !== lastW || h !== lastH) { lastW = w; lastH = h; layout(); } onScroll(); });
let px = -9999, py = -9999, moved = false;
addEventListener("pointermove", (e) => { if (e.pointerType === "mouse") { mx = (e.clientX / innerWidth) * 2 - 1; my = (e.clientY / innerHeight) * 2 - 1; px = e.clientX; py = e.clientY; moved = true; } });
const sleepAll = () => stations.forEach((st) => st.group.userData.sleep && st.group.userData.sleep());
document.addEventListener("visibilitychange", () => { last = performance.now(); if (document.hidden) sleepAll(); });

const damp = (a, b, l, dt) => a + (b - a) * (1 - Math.exp(-l * dt));
const c01 = (x) => Math.min(1, Math.max(0, x));
const smooth = (x) => { x = c01(x); return x * x * (3 - 2 * x); };
const outCubic = (x) => 1 - Math.pow(1 - c01(x), 3);
const inCubic = (x) => Math.pow(c01(x), 3);
const outBack = (x) => { x = c01(x); const c = 1.4; return 1 + (c + 1) * Math.pow(x - 1, 3) + c * Math.pow(x - 1, 2); };
let clock = 0, intro = reduce ? 1 : 0, introStart = 0;
const col = new THREE.Color();

function render(u) {
  if (!(u >= 0)) u = 0;
  camera.position.set((portrait ? 0 : 0) + pmx * 0.42, -pmy * 0.24, -u * S);
  camera.lookAt(pmx * 0.1, -pmy * 0.05, -u * S - AHEAD);
  const k0 = Math.min(N, Math.floor(u)), k1 = Math.min(N, k0 + 1);
  col.copy(stations[k0].color).lerp(stations[k1].color, smooth((u - k0 - 0.25) / 0.6));
  if (u > N) col.lerp(BASE, smooth((u - N - 0.08) / 0.4));
  scene.background.copy(col); scene.fog.color.copy(col);
  stage.style.setProperty("--bg", "#" + col.getHexString());
  let active = 0, best = 9;
  stations.forEach((st, k) => {
    const t = u - k, g = st.group, vis = t > -0.98 && t < 0.8; g.visible = vis;
    if (vis) {
      const hv = FX.bt.has(2) && k === hoverK ? hov : 0;
      const sweep = g.userData.sweep ? -st.side * t * g.userData.sweep : 0, wide = g.userData.wide, hero = k === 0;
      g.position.x = g.userData.cx + sweep; g.position.y = g.userData.cy;
      g.rotation.y = (portrait ? 0 : -st.side * 0.14) + t * st.side * 0.16 + pmx * 0.05; g.rotation.x = -pmy * 0.03;
      g.userData.items.forEach((it) => {
        const { o, j, jc, n, p, r } = it, order = Math.abs(jc) / Math.max(1, (n - 1) / 2);
        // 1. entrance: each panel rises out of the depth on its own beat and settles into place
        const tin = hero ? intro : (t + 0.92 - order * 0.14 - (wide ? j * 0.05 : 0)) / 0.56, e = 1 - outCubic(tin), spin = outBack(tin);
        // 2. focus: while the project is on screen, panels step forward one after another
        const f = ((t + 0.2) / 0.36) * (n - 1), bump = hero || wide ? 0 : Math.max(0, 1 - Math.abs(j - f)) * smooth((0.34 - Math.abs(t)) / 0.1);
        // 3. exit: panels peel off one by one and fly past the camera on diverging paths
        const x = inCubic((t - 0.1 - (hero ? j * 0.05 : (1 - order) * 0.05 + (wide ? j * 0.035 : 0))) / 0.56);
        const out = hero ? (j ? 1 : -1) : wide ? st.side : (jc === 0 ? st.side * 0.35 : Math.sign(jc));
        const fl = reduce ? 0 : Math.sin(clock * 0.9 + j * 1.7 + k) * 0.035 * (1 - x) * (1 - e);
        o.position.set(
          p.x + e * jc * (wide ? 0.4 : 1.25) + x * out * (wide ? 3.4 + j * 0.5 : 2.3 + Math.abs(jc) * 1.5),
          p.y - e * (3.2 + order * 1.4) + x * (wide ? 0.9 - j * 0.5 : 0.5 - order * 0.9) + fl + bump * 0.1,
          p.z - e * (5.5 + order * 3) + x * (AHEAD + 5 + (wide ? j * 1.25 : 0)) + bump * 0.95);
        o.rotation.set(r.x + e * 0.75 - x * 0.35, r.y + (1 - spin) * jc * 0.5 + x * out * 0.95, r.z + e * jc * 0.16 - x * out * 0.2);
        o.scale.setScalar(it.s * (0.82 + 0.18 * (1 - e)) * (1 + bump * 0.07));
        if (hv > 0.001) { const w = wide ? 0.55 : 1, near = 1 - order * 0.45;
          o.position.z += hv * (0.5 + near * 0.75) * w; o.position.y += hv * Math.sin(clock * 2.4 + j * 0.9) * 0.05;
          o.position.x -= hv * st.side * 0.16 * (1 + Math.abs(jc) * 0.5) * w; o.rotation.y -= hv * st.side * 0.3 * w; o.scale.multiplyScalar(1 + hv * 0.045 * near); }
      });
    }
    if (vis && g.userData.tickBooth) g.userData.tickBooth(t, clock); else if (g.userData.sleep) g.userData.sleep();
    const a = (1 - smooth((Math.abs(t + 0.03) - 0.2) / 0.22));
    st.el.style.opacity = a.toFixed(3);
    st.el.style.transform = (FX.tx.has(2) && !portrait ? `perspective(900px) rotateY(${(pmx * 5).toFixed(2)}deg) rotateX(${(-pmy * 3.5).toFixed(2)}deg) ` : "") + `translate3d(0,${(-t * 46).toFixed(1)}px,0)`;
    const on = a > 0.35; if (on !== st.on) { st.on = on; st.el.classList.toggle("on", on); }
    st.el.style.pointerEvents = a > 0.6 ? "auto" : "none"; st.el.style.visibility = "visible";
    if (Math.abs(t) < best) { best = Math.abs(t); active = k; }
  });
  document.querySelectorAll("#rail button").forEach((b, k) => { b.classList.toggle("on", k === active); if (k === active) b.setAttribute("aria-current", "true"); else b.removeAttribute("aria-current"); });
  if (active !== railAt) { // on narrow screens the rail scrolls sideways: keep the current station in view
    railAt = active; const r = document.getElementById("rail"), b = r && r.children[active];
    if (b && r.scrollWidth > r.clientWidth + 1) r.scrollTo({ left: b.offsetLeft - (r.clientWidth - b.offsetWidth) / 2, behavior: "smooth" });
  }
  if (navProjects) { const on = u > 0.5; if (on !== navOn) { navOn = on; if (on) document.querySelectorAll(".nav-links a.active").forEach((a) => a.classList.remove("active")); navProjects.classList.toggle("active", on); } }
  fxRender(u, k0, k1, smooth((u - k0 - 0.25) / 0.6), active);
  renderer.render(scene, camera);
}
function tick(now) {
  const dt = Math.max(0, Math.min(0.05, (now - last) / 1000)); last = now; // a frame's timestamp can predate the moment `last` was taken
  if (!reduce) { clock += dt; if (document.documentElement.classList.contains("three-loaded")) { if (!introStart) introStart = now; intro = Math.min(1, (now - introStart) / 1300); } }
  if (reduceLoop) return;
  const r = track.getBoundingClientRect(); onScreen = r.bottom > 0 && r.top < innerHeight;
  if (!onScreen) { if (!away) sleepAll(); away = true; if (navOn && navProjects) { navOn = false; navProjects.classList.remove("active"); } requestAnimationFrame(tick); return; }
  // back on screen after being scrolled away, or after a menu jump: start from where the page is, never rewind through the stations
  if (away) { away = false; cur = target; }
  hov = reduce ? 0 : damp(hov, hovering ? 1 : 0, 5, dt);
  if (!(target >= 0)) target = 0; if (!(cur >= 0)) cur = target; // a bad measurement must never stop the loop
  for (let k = 0; k <= N; k++) if (lazy[k] && (Math.abs(target - k) < 1.6 || Math.abs(cur - k) < 1.6)) wake(k);
  cur = reduce ? target : damp(cur, target, coarse ? 11 : 7, dt); pmx = damp(pmx, mx, 4, dt); pmy = damp(pmy, my, 4, dt);
  render(cur); fxPointer();
  if (perfN >= 0 && intro >= 1) { perfT += dt; if (++perfN === 80) { const avg = perfT / 80; perfN = 0; perfT = 0;
    if (avg > 0.036 && perfStep === 0) { perfStep = 1; renderer.setPixelRatio(1); layout(); }
    else if (avg > 0.036 && perfStep === 1) { perfStep = 2; FX.bg = new Set(); document.documentElement.classList.remove("fx-b2"); perfN = -1; }
    else if (avg <= 0.036) perfN = -1; } }
  if (!document.hidden) requestAnimationFrame(tick); else setTimeout(() => requestAnimationFrame(tick), 400);
}
window.__seek = (u, x = 0, y = 0, c = 0, i = 1) => { cur = target = u; pmx = mx = x; pmy = my = y; clock = c; intro = i; introStart = -1e9; reduceLoop = true; render(u); };
window.__n = () => N; window.__hov = (v, k) => { hov = v; hoverK = k; };
window.__fx = (st) => setFx(st); window.__ptr = (x, y) => { px = x; py = y; moved = true; fxPointer(); };

// ---------- optional effects: backgrounds in the scene, motion on the text ----------
const FX = { bg: new Set(), tx: new Set(), bt: new Set() };
const acc1 = new THREE.Color(), acc2 = new THREE.Color(), ink = new THREE.Color(dark ? "#f5f5f7" : "#1d1d1f");
let dust = null, grid = null, lines = null, activeK = 0; const blobs = [];
function applyTheme() {
  BASE.set(dark ? "#0b0b0f" : "#ffffff"); ink.set(dark ? "#f5f5f7" : "#1d1d1f"); shadowMat.opacity = dark ? 0.5 : 0.2;
  stations.forEach((st, k) => { st.color = k === 0 && heroPlain ? BASE.clone() : tintOf(st.hex); });
  themed.forEach(([m, l, d]) => m.color.setHex(dark ? d : l));
  if (dust) { dust.material.uniforms.uOp.value = dark ? 0.9 : 0.75; grid.material.opacity = dark ? 0.2 : 0.13; lines.material.opacity = dark ? 0.42 : 0.34; }
  onTheme.forEach((f) => f()); dirty = true;
}
darkMQ.addEventListener("change", (e) => { dark = e.matches; applyTheme(); });
function dot(soft) {
  const c = document.createElement("canvas"); c.width = c.height = 128; const g = c.getContext("2d"), r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  if (soft) { r.addColorStop(0, "rgba(255,255,255,1)"); r.addColorStop(0.45, "rgba(255,255,255,.38)"); r.addColorStop(1, "rgba(255,255,255,0)"); }
  else { r.addColorStop(0, "rgba(255,255,255,1)"); r.addColorStop(0.55, "rgba(255,255,255,.9)"); r.addColorStop(1, "rgba(255,255,255,0)"); }
  g.fillStyle = r; g.fillRect(0, 0, 128, 128); return new THREE.CanvasTexture(c);
}
function rnd(i) { const x = Math.sin(i * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); }
function buildFx() {
  const L = (N + 1) * S + AHEAD + 12;
  // 1. dust: small points filling the whole corridor, so scrolling reads as travelling through space
  const n = 1500, pos = new Float32Array(n * 3), sz = new Float32Array(n), al = new Float32Array(n);
  for (let i = 0; i < n; i++) { pos[i * 3] = (rnd(i) - 0.5) * 36; pos[i * 3 + 1] = (rnd(i + 0.31) - 0.5) * 20; pos[i * 3 + 2] = 8 - rnd(i + 0.77) * L;
    const big = Math.pow(rnd(i + 0.13), 4); sz[i] = 0.035 + big * 0.55; al[i] = big > 0.08 ? 0.07 + rnd(i + 0.5) * 0.09 : 0.35 + rnd(i + 0.5) * 0.5; }
  const dg = new THREE.BufferGeometry(); dg.setAttribute("position", new THREE.BufferAttribute(pos, 3)); dg.setAttribute("aSize", new THREE.BufferAttribute(sz, 1)); dg.setAttribute("aAlpha", new THREE.BufferAttribute(al, 1));
  dust = new THREE.Points(dg, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uColor: { value: new THREE.Color() }, uPx: { value: 800 }, uOp: { value: dark ? 0.9 : 0.75 } },
    vertexShader: "attribute float aSize; attribute float aAlpha; uniform float uPx; varying float vA; varying float vS; void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.0); float d = -mv.z; gl_PointSize = max(1.5, aSize * uPx / d); vS = gl_PointSize; vA = aAlpha * smoothstep(27.0, 13.0, d) * smoothstep(0.8, 4.0, d); gl_Position = projectionMatrix * mv; }",
    fragmentShader: "uniform vec3 uColor; uniform float uOp; varying float vA; varying float vS; void main(){ float r = length(gl_PointCoord - 0.5); float a = smoothstep(0.5, mix(0.3, 0.0, clamp(vS / 12.0, 0.0, 1.0)), r); gl_FragColor = vec4(uColor, a * vA * uOp);\n#include <colorspace_fragment>\n}" }));
  dust.frustumCulled = false; dust.visible = false; scene.add(dust);
  // 2. glow: three large soft lights behind everything, in the colours of the project on screen
  scene.add(camera); const soft = dot(true);
  for (let i = 0; i < 3; i++) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: soft, transparent: true, opacity: dark ? 0.26 : 0.3, depthWrite: false, fog: false, toneMapped: false }));
    m.renderOrder = -5; m.scale.setScalar(26 + i * 5); m.position.z = -42; m.visible = false; camera.add(m); blobs.push(m);
  }
  // 3. grid: a floor that runs under the whole trip and fades into the fog
  const gp = [], y = -3.5; for (let x = -26; x <= 26; x += 2) gp.push(x, y, 8, x, y, -L); for (let z = 8; z >= -L; z -= 2) gp.push(-26, y, z, 26, y, z);
  const gg = new THREE.BufferGeometry(); gg.setAttribute("position", new THREE.Float32BufferAttribute(gp, 3));
  grid = new THREE.LineSegments(gg, new THREE.LineBasicMaterial({ transparent: true, opacity: dark ? 0.2 : 0.13, depthWrite: false })); grid.visible = false; scene.add(grid);
  // 4. lines: thin strokes along the direction of travel, so speed is felt while scrolling
  const lp = []; for (let i = 0; i < 170; i++) { const a = rnd(i + 0.2) * 6.283, r = 4.6 + rnd(i + 0.9) * 9, z = 6 - rnd(i + 0.5) * L, len = 1.5 + Math.pow(rnd(i + 0.4), 2) * 9;
    lp.push(Math.cos(a) * r * 1.35, Math.sin(a) * r * 0.8, z, Math.cos(a) * r * 1.35, Math.sin(a) * r * 0.8, z - len); }
  const lg = new THREE.BufferGeometry(); lg.setAttribute("position", new THREE.Float32BufferAttribute(lp, 3));
  lines = new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ transparent: true, opacity: dark ? 0.42 : 0.34, depthWrite: false })); lines.visible = false; scene.add(lines);
}
function fxRender(u, k0, k1, b, active) {
  activeK = active; if (!dust) return;
  acc1.copy(stations[k0].c1).lerp(stations[k1].c1, b); acc2.copy(stations[k0].c2).lerp(stations[k1].c2, b);
  dust.visible = FX.bg.has(1); if (dust.visible) { dust.material.uniforms.uColor.value.copy(acc1).lerp(ink, dark ? 0.55 : 0.25); dust.material.uniforms.uPx.value = renderer.domElement.height / (2 * Math.tan((camera.fov * Math.PI) / 360)); dust.position.set(pmx * 0.35, Math.sin(clock * 0.12) * 0.25 - pmy * 0.2, 0); }
  let bx = 0, by = 0; const hv = FX.bt.has(2) && hoverK === active ? hov : 0;
  if (hv > 0.001) { const b = stations[active].el.querySelector(".pb"); if (b) { const r = b.getBoundingClientRect(), th = Math.tan((camera.fov * Math.PI) / 360) * 42;
    bx = ((r.left + r.width / 2) / innerWidth * 2 - 1) * th * camera.aspect; by = -((r.top + r.height / 2) / innerHeight * 2 - 1) * th; } }
  blobs.forEach((m, i) => { m.visible = FX.bg.has(2) || (i === 0 && hv > 0.001); if (!m.visible) return; m.material.opacity = (dark ? 0.26 : 0.3) * (FX.bg.has(2) ? 1 + (i === 0 ? hv * 0.9 : 0) : hv * 1.3);
    m.material.color.copy(i === 1 ? acc2 : acc1); if (i === 2) m.material.color.lerp(acc2, 0.5);
    m.position.x = Math.cos(clock * (0.1 + i * 0.03) + i * 2.1) * (portrait ? 5 : 15) + pmx * 4 + (i - 1) * (portrait ? 3 : 9);
    m.position.y = Math.sin(clock * (0.13 + i * 0.02) + i * 1.3) * 6 - pmy * 3 + (i === 1 ? 5 : -4);
    if (i === 0 && hv > 0.001) { m.position.x += (bx - m.position.x) * hv; m.position.y += (by - m.position.y) * hv; m.scale.setScalar(26 - hv * 9); } else if (i === 0) m.scale.setScalar(26); });
  grid.visible = FX.bg.has(3); if (grid.visible) grid.material.color.copy(acc1).lerp(ink, 0.35);
  lines.visible = FX.bg.has(4); if (lines.visible) { lines.material.color.copy(acc1).lerp(acc2, 0.35); lines.position.set(pmx * 0.5, -pmy * 0.3, 0); }
}
// text: every word is its own span, so words can arrive one by one and react to the pointer
function split() {
  document.querySelectorAll(".ov h1, .ov h2, .ov .tagline, .ov .body, #ov-0 p").forEach((el) => {
    const text = el.textContent; if (!text.trim() || el.querySelector(".w")) return;
    el.textContent = ""; let i = +(el.previousElementSibling && el.previousElementSibling.dataset.wn || 0);
    text.split(/(\s+)/).forEach((part) => { if (!part) return; if (/^\s+$/.test(part)) { el.append(" "); return; }
      const w = document.createElement("span"); w.className = "w"; const wi = document.createElement("span"); wi.className = "wi"; wi.textContent = part; w.append(wi); w.style.setProperty("--i", i++); el.append(w); });
    el.dataset.wn = i;
  });
}
function fxPointer() {
  if (reduce || !moved && !dirty) return; moved = false;
  const el = stations[activeK] && stations[activeK].el; if (!el) return;
  if (FX.tx.has(3)) el.querySelectorAll(".w").forEach((w) => { const r = w.getBoundingClientRect(), d = Math.hypot(px - (r.left + r.width / 2), py - (r.top + r.height / 2));
    const k = Math.max(0, 1 - d / 170), v = (k * k).toFixed(2); if (w._k !== v) { w._k = v; w.style.setProperty("--k", v); } });
  if (FX.tx.has(4)) el.querySelectorAll(".btn").forEach((b) => { const r = b.getBoundingClientRect(), dx = px - (r.left + r.width / 2) + (b._x || 0), dy = py - (r.top + r.height / 2) + (b._y || 0);
    const near = Math.abs(dx) < r.width / 2 + 46 && Math.abs(dy) < r.height / 2 + 40; b._x = near ? dx * 0.28 : 0; b._y = near ? dy * 0.34 : 0; b.style.translate = `${b._x.toFixed(1)}px ${b._y.toFixed(1)}px`; });
}
function setFx(state) {
  ["bg", "tx", "bt"].forEach((g) => { FX[g] = new Set(String(state[g] || "").split("").map(Number).filter(Boolean)); });
  for (let i = 1; i <= 4; i++) { document.documentElement.classList.toggle("fx-t" + i, FX.tx.has(i)); document.documentElement.classList.toggle("fx-b" + i, FX.bg.has(i)); document.documentElement.classList.toggle("fx-n" + i, FX.bt.has(i)); }
  if (!FX.tx.has(3)) document.querySelectorAll(".ov .w").forEach((w) => { w._k = null; w.style.removeProperty("--k"); });
  if (!FX.tx.has(4)) document.querySelectorAll(".ov .btn").forEach((b) => { b._x = b._y = 0; b.style.translate = ""; });
  dirty = true; moved = true;
}
const fxCss = document.createElement("style"); fxCss.textContent = `
.ov .w,.ov .wi{display:inline-block}
.ov h1,.ov h2{--bc:var(--text)}.ov p{--bc:var(--muted)}
html.fx-t1 .ov .w{overflow:hidden;vertical-align:top;padding:.08em 0 .2em;margin:-.08em 0 -.2em}
html.fx-t1 .ov .wi{transform:translateY(118%);transition:transform .2s ease}
html.fx-t1 .ov.on .wi{transform:none;transition:transform .85s cubic-bezier(.16,1,.3,1);transition-delay:calc(var(--i)*22ms)}
html.fx-t1 .ov .tag,html.fx-t1 .ov .actions,html.fx-t1 .ov > .btn{opacity:0;transition:opacity .25s ease}
html.fx-t1 .ov.on .tag{opacity:1;transition:opacity .5s ease}html.fx-t1 .ov.on .actions,html.fx-t1 .ov.on > .btn{opacity:1;transition:opacity .7s ease .5s}
html.fx-b2 #stage::after{content:"";position:absolute;inset:0;pointer-events:none;opacity:.07;background-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='180' height='180'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.9' numOctaves='2' stitchTiles='stitch'/%3E%3CfeColorMatrix values='0 0 0 0 .5 0 0 0 0 .5 0 0 0 0 .5 0 0 0 .9 0'/%3E%3C/filter%3E%3Crect width='180' height='180' filter='url(%23n)'/%3E%3C/svg%3E")}
html.fx-t2:not(.three-portrait) .ov{transform-style:preserve-3d}
html.fx-t2:not(.three-portrait) .ov h1,html.fx-t2:not(.three-portrait) .ov h2{transform:translateZ(40px)}
html.fx-t2:not(.three-portrait) .ov .tagline,html.fx-t2:not(.three-portrait) .ov .actions,html.fx-t2:not(.three-portrait) .ov > .btn{transform:translateZ(30px)}
html.fx-t2:not(.three-portrait) .ov .tag,html.fx-t2:not(.three-portrait) .ov .body,html.fx-t2:not(.three-portrait) #ov-0 p{transform:translateZ(10px)}
html.fx-t3 .ov .w{color:color-mix(in srgb,var(--acc) calc(var(--k,0)*100%),var(--bc));translate:0 calc(var(--k,0)*-3px);transition:color .35s ease,translate .35s ease}
html.fx-t4 .ov .btn{transition:translate .25s cubic-bezier(.2,.7,.2,1),filter .2s,border-color .2s}
.pb .x{display:none}.pb .grow,.pb .flip,.pb .b{display:contents}.ov > .btn.nolink{display:none}
html.fx-n1 .ov > .btn.nolink{display:inline-flex}
@keyframes pbt{to{stroke-dashoffset:0}}
html.fx-n1 .pb-pandu,html.fx-n1 .pb-pandu:hover{position:relative;padding:0;background:none;border-color:transparent;border-radius:16px;perspective:700px;filter:none}
html.fx-n1 .pb-pandu .ring{display:block;position:absolute;left:-7px;top:-7px;width:calc(100% + 14px);height:calc(100% + 14px);overflow:visible;pointer-events:none}
html.fx-n1 .pb-pandu .ring rect{x:1.5px;y:1.5px;width:calc(100% - 3px);height:calc(100% - 3px);fill:none;stroke-width:3px;stroke:color-mix(in srgb,var(--c1) 26%,transparent)}
html.fx-n1 .pb-pandu .ring rect + rect{stroke:var(--c2);stroke-linecap:round;stroke-dasharray:1;stroke-dashoffset:1;animation:pbt 9s linear infinite}
html.fx-n1 .pb-pandu .flip{display:grid;transform-style:preserve-3d;transition:transform .8s cubic-bezier(.3,1.4,.45,1)}
html.fx-n1 .pb-pandu .f,html.fx-n1 .pb-pandu .b{grid-area:1/1;display:flex;align-items:center;justify-content:center;padding:12px 24px;border-radius:14px;font-weight:700;backface-visibility:hidden;-webkit-backface-visibility:hidden;box-shadow:0 8px 20px rgba(0,0,0,.16)}
html.fx-n1 .pb-pandu .f{background:#fff;color:color-mix(in srgb,var(--c1) 70%,#000)}
html.fx-n1 .pb-pandu .b{background:var(--c2);color:#1d1d1f;transform:rotateX(180deg)}
html.fx-n1 .pb-pandu:hover .flip,html.fx-n1 .pb-pandu:focus-visible .flip{transform:rotateX(180deg)}
@keyframes pbb{0%,100%{scale:1}45%,55%{scale:1.09}}
@keyframes pbr{0%,45%{inset:0;opacity:0}50%{inset:0;opacity:.7}100%{inset:-16px;opacity:0}}
html.fx-n1 .pb-breath{position:relative;background:var(--c1);border-color:var(--c1);color:#05290e;animation:pbb 6.5s ease-in-out infinite;filter:none}
html.fx-n1 .pb-breath::before,html.fx-n1 .pb-breath::after{content:"";position:absolute;inset:0;border-radius:999px;border:2px solid var(--c1);opacity:0;animation:pbr 6.5s ease-out infinite;pointer-events:none}
html.fx-n1 .pb-breath::after{border-color:var(--c2);animation-delay:.5s}
html.fx-n1 .pb-breath:hover{animation-duration:3.2s}html.fx-n1 .pb-breath:hover::before,html.fx-n1 .pb-breath:hover::after{animation-duration:3.2s}
@keyframes pbw{0%,100%{height:4px}50%{height:13px}}
html.fx-n1 .pb-notch{background:#000;border-color:#000;color:#fff;border-radius:22px;padding:10px 14px;gap:0;box-shadow:0 10px 24px rgba(0,0,0,.3);filter:none}
html.fx-n1 .pb-notch .cam{display:block;width:9px;height:9px;border-radius:50%;background:radial-gradient(circle at 35% 35%,#3b4a7a,#11162a 70%);box-shadow:0 0 0 1.5px #1c1c1f}
html.fx-n1 .pb-notch .grow{display:grid;grid-template-columns:0fr;transition:grid-template-columns .6s cubic-bezier(.3,1.55,.45,1)}
html.fx-n1 .pb-notch .lbl{overflow:hidden;white-space:nowrap;min-width:0;padding:0;opacity:0;transition:opacity .25s ease,padding .6s cubic-bezier(.3,1.55,.45,1)}
html.fx-n1 .pb-notch .wave{display:flex;align-items:center;gap:2.5px;height:14px;margin-left:26px;transition:margin .6s cubic-bezier(.3,1.55,.45,1)}
html.fx-n1 .pb-notch .wave i{width:3px;height:4px;border-radius:2px;background:var(--c2);animation:pbw 1s ease-in-out infinite}
html.fx-n1 .pb-notch .wave i:nth-child(2){animation-delay:.2s}html.fx-n1 .pb-notch .wave i:nth-child(3){animation-delay:.4s}
html.fx-n1 .pb-notch:hover .grow,html.fx-n1 .pb-notch:focus-visible .grow{grid-template-columns:1fr}
html.fx-n1 .pb-notch:hover .lbl,html.fx-n1 .pb-notch:focus-visible .lbl{opacity:1;padding:0 12px;transition:opacity .35s ease .12s,padding .6s cubic-bezier(.3,1.55,.45,1)}
html.fx-n1 .pb-notch:hover .wave,html.fx-n1 .pb-notch:focus-visible .wave{margin-left:0}
html.fx-n1 .pb-check{background:var(--card,var(--bg));border-color:var(--line);color:var(--text);border-radius:14px;gap:10px;box-shadow:0 8px 20px rgba(0,0,0,.09);filter:none}
html.fx-n1 .pb-check .box{display:grid;place-items:center;width:19px;height:19px;border-radius:6px;border:2px solid var(--c1);transition:background .2s ease,scale .35s cubic-bezier(.3,1.8,.5,1)}
html.fx-n1 .pb-check svg{width:13px;height:13px;fill:none;stroke:#fff;stroke-width:2.4;stroke-linecap:round;stroke-linejoin:round;stroke-dasharray:14;stroke-dashoffset:14;transition:stroke-dashoffset .3s ease .1s}
html.fx-n1 .pb-check .lbl{position:relative;transition:opacity .3s ease .4s}
html.fx-n1 .pb-check .lbl::after{content:"";position:absolute;left:-2px;right:-2px;top:52%;height:2px;border-radius:1px;background:currentColor;transform:scaleX(0);transform-origin:0 50%;transition:transform .35s ease}
html.fx-n1 .pb-check:hover .box,html.fx-n1 .pb-check:focus-visible .box{background:var(--c1);scale:1.12}
html.fx-n1 .pb-check:hover svg,html.fx-n1 .pb-check:focus-visible svg{stroke-dashoffset:0}
html.fx-n1 .pb-check:hover .lbl,html.fx-n1 .pb-check:focus-visible .lbl{opacity:.55}
html.fx-n1 .pb-check:hover .lbl::after,html.fx-n1 .pb-check:focus-visible .lbl::after{transform:scaleX(1);transition:transform .4s ease .35s}
html.fx-n1 .ov.on .pb-pandu .flip{transform:rotateX(180deg);transition-delay:1.2s}
html.fx-n1 .ov.on .pb-notch .grow{grid-template-columns:1fr;transition-delay:1s}html.fx-n1 .ov.on .pb-notch .lbl{opacity:1;padding:0 12px;transition-delay:1s}html.fx-n1 .ov.on .pb-notch .wave{margin-left:0;transition-delay:1s}
@media (hover:none){
html.fx-n1 .ov.on .pb-check .box{background:var(--c1);transition-delay:1s}html.fx-n1 .ov.on .pb-check svg{stroke-dashoffset:0;transition-delay:1.1s}
}
#lab{position:fixed;right:16px;bottom:16px;z-index:9;width:214px;font-size:13px;line-height:1.35;color:var(--text);background:color-mix(in srgb,var(--bg) 84%,transparent);border:1px solid var(--line);border-radius:16px;padding:12px;backdrop-filter:blur(14px);-webkit-backdrop-filter:blur(14px);box-shadow:0 12px 34px rgba(0,0,0,.14)}
#lab b{display:block;font-size:12px;color:var(--muted);font-weight:600;margin:10px 0 6px}#lab b:first-of-type{margin-top:8px}
#lab .hd{display:flex;justify-content:space-between;align-items:center;font-weight:700;font-size:14px}
#lab button{font:inherit;font-weight:600;color:var(--text);background:none;border:1px solid var(--line);border-radius:999px;padding:5px 10px;cursor:pointer;touch-action:manipulation}
#lab .opts{display:flex;flex-wrap:wrap;gap:6px}
#lab .opts button[aria-pressed="true"]{background:var(--text);color:var(--bg);border-color:var(--text)}
#lab .row{display:flex;gap:6px;margin-top:12px}#lab .row button{flex:1}
#lab code{display:block;margin-top:10px;font-size:12px;color:var(--muted)}
@media (max-width:700px){#lab{top:66px;bottom:auto;right:10px}}
#lab.shut{width:auto;padding:6px}#lab.shut > :not(.hd){display:none}#lab.shut .hd span{display:none}
`; document.head.append(fxCss);
function lab(init) {
  const tr = lang() === "tr", q = new URLSearchParams(location.search), st = Object.assign({}, init);
  const L = tr ? { t: "Efektler", bg: "Arka plan", tx: "Yazı", bt: "Buton", none: "Hepsini kapat", rec: "Önerim", code: "Seçimin: ", hide: "Gizle", show: "Efektler",
      o: { bg: ["Toz", "Işık", "Izgara", "Çizgiler"], tx: ["Kelime kelime giriş", "İmlece eğilme", "İmleç ışığı", "Mıknatıs buton"], bt: ["Uygulamaya özel", "Sahne tepkisi"] } }
    : { t: "Effects", bg: "Background", tx: "Text", bt: "Button", none: "All off", rec: "My pick", code: "Your pick: ", hide: "Hide", show: "Effects",
      o: { bg: ["Dust", "Glow", "Grid", "Lines"], tx: ["Word-by-word entrance", "Tilt to pointer", "Pointer light", "Magnetic buttons"], bt: ["App-specific", "Scene reacts"] } };
  const box = document.createElement("div"); box.id = "lab"; const hd = document.createElement("div"); hd.className = "hd";
  const ttl = document.createElement("span"); ttl.textContent = L.t; const tog = document.createElement("button"); tog.type = "button"; hd.append(ttl, tog); box.append(hd);
  const code = document.createElement("code"), btns = [];
  const sync = () => { btns.forEach(([b, g, i]) => b.setAttribute("aria-pressed", st[g].includes(i) ? "true" : "false")); code.textContent = L.code + "bg=" + (st.bg || "0") + " tx=" + (st.tx || "0") + " bt=" + (st.bt || "0");
    ["bg", "tx", "bt"].forEach((g) => (st[g] ? q.set(g, st[g]) : q.delete(g))); try { history.replaceState(null, "", location.pathname + "?" + q + location.hash); } catch (e) {} setFx(st); };
  ["bg", "tx", "bt"].forEach((g) => { const h = document.createElement("b"); h.textContent = L[g]; const row = document.createElement("div"); row.className = "opts";
    L.o[g].forEach((name, n) => { const i = String(n + 1), b = document.createElement("button"); b.type = "button"; b.textContent = name; btns.push([b, g, i]);
      b.addEventListener("click", () => { st[g] = st[g].includes(i) ? st[g].replace(i, "") : (st[g] + i).split("").sort().join(""); sync(); }); row.append(b); });
    box.append(h, row); });
  const row = document.createElement("div"); row.className = "row";
  [[L.rec, { bg: "12", tx: "124", bt: "12" }], [L.none, { bg: "", tx: "", bt: "" }]].forEach(([name, v]) => { const b = document.createElement("button"); b.type = "button"; b.textContent = name; b.addEventListener("click", () => { Object.assign(st, v); sync(); }); row.append(b); });
  box.append(row, code);
  const shut = (v) => { box.classList.toggle("shut", v); tog.textContent = v ? L.show : L.hide; }; tog.addEventListener("click", () => shut(!box.classList.contains("shut"))); shut(innerWidth < 700);
  document.body.append(box); sync();
}
new MutationObserver(() => { split(); dirty = true; moved = true; }).observe(document.documentElement, { attributes: true, attributeFilter: ["lang"] });

export function start(site, projects) {
  build(site || {}, Array.isArray(projects) ? projects : []); buildFx(); split();
  const q = new URLSearchParams(location.search);
  // the chosen set; ?bg= ?tx= ?bt= override it and ?lab=1 opens the picker
  const DEF = { bg: "12", tx: "124", bt: "12" }; ["bg", "tx", "bt"].forEach((g) => { if (q.has(g)) DEF[g] = q.get(g).replace(/[^1-4]/g, ""); });
  if (q.get("lab") === "1") lab(DEF); else setFx(DEF);
  return { stationTop, snap(glide) { onScroll(); away = false; cur = Math.min(N + TAIL, Math.max(0, target + (glide || 0))); } };
}
