// Comet pointer for mouse users. A dot with a fluid tail; when the hand rests the tail winds itself into a 9
// around the dot, over anything clickable it becomes an orbiting ring, and a click sends out a ripple.
export function start() {
  const root = document.documentElement;
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const css = document.createElement("style");
  css.textContent = "html.cur-on #stage,html.cur-on #stage *{cursor:none!important}.ctrail{position:fixed;left:0;top:0;width:640px;height:640px;z-index:1000;pointer-events:none;mix-blend-mode:difference;will-change:transform}";
  document.head.appendChild(css);
  const cv = document.createElement("canvas"); cv.className = "ctrail"; cv.setAttribute("aria-hidden", "true"); document.body.appendChild(cv);
  const ctx = cv.getContext("2d");
  root.classList.add("cur-on");

  const N = 20, TAU = Math.PI * 2;
  // the resting figure: a ring round the dot, then a tail that leaves its right side and sweeps down to the left
  const NINE = [];
  for (let i = 0; i < N; i++) {
    if (i <= 13) { const a = -0.25 * TAU + (i / 13) * TAU; NINE.push([Math.cos(a + TAU * 0.25) * 10, Math.sin(a + TAU * 0.25) * 10 - 0]); }
    else { const t = (i - 13) / (N - 1 - 13); NINE.push([10 - t * t * 13, t * 24]); }
  }
  const ARC = 0.86; // share of the circle the orbiting tail covers
  const nodes = Array.from({ length: N }, () => [-100, -100]);
  const sparks = [], ripples = [];
  let x = -100, y = -100, px = x, py = y, vx = 0, vy = 0, seen = false, over = false, down = false, zone = false;
  // only over the 3D scene; the header, the sections below and the classic page keep the system pointer
  const inZone = (t) => !!(t && t.closest && root.classList.contains("three") && t.closest("#stage"));
  let shape = 0, hov = 0, spin = 0, still = 0, last = 0, run = false, alpha = 0;
  const ink = "#fff", BOX = 640;

  function frame(now) {
    const dt = Math.min(0.05, Math.max(0.001, (now - last) / 1000)); last = now;
    // The canvas is a 640px window that travels with the pointer and is blended as a difference, so the comet is
    // light on dark surfaces and dark on light ones, and only that window is ever recomposited.
    const d = Math.min(2, devicePixelRatio || 1), W = BOX, H = BOX;
    if (cv.width !== Math.round(W * d)) { cv.width = cv.height = Math.round(W * d); }
    const k = (rate) => 1 - Math.exp(-rate * dt);
    vx += ((x - px) / dt - vx) * k(18); vy += ((y - py) / dt - vy) * k(18); px = x; py = y;
    const speed = Math.hypot(vx, vy);
    still = speed < 12 ? still + dt : 0;
    alpha += ((seen && zone ? 1 : 0) - alpha) * k(zone ? 10 : 18);
    hov += ((over ? 1 : 0) - hov) * k(over ? 12 : 9);
    shape += (((still > 0.35 && !over) ? 1 : 0) - shape) * k(still > 0.35 ? 5 : 16);
    spin += dt * (1.9 + (down ? 4 : 0));
    const R = 17 - (down ? 5 : 0);

    // the chain: each node follows the one before it; the resting 9 and the orbit pull it into shape
    nodes[0][0] = x; nodes[0][1] = y;
    let moving = alpha > 0.01 && alpha < 0.99;
    for (let i = 0; i < N; i++) {
      const n = nodes[i]; let tx, ty;
      if (i === 0) { tx = x; ty = y; } else { tx = nodes[i - 1][0]; ty = nodes[i - 1][1]; }
      const f = i === 0 ? 1 : 0.42;
      let fx = n[0] + (tx - n[0]) * f, fy = n[1] + (ty - n[1]) * f;
      const sx = x + NINE[i][0], sy = y + NINE[i][1];
      const a = spin + (i / (N - 1)) * TAU * ARC, ox = x + Math.cos(a) * R, oy = y + Math.sin(a) * R;
      const w9 = shape * (1 - hov), ease = k(9 - i * 0.22);
      const gx = fx * (1 - w9 - hov) + sx * w9 + ox * hov, gy = fy * (1 - w9 - hov) + sy * w9 + oy * hov;
      const m = w9 + hov > 0.02 ? ease + (1 - ease) * (1 - Math.min(1, w9 + hov)) : 1;
      const nx = n[0] + (gx - n[0]) * m, ny = n[1] + (gy - n[1]) * m;
      if (Math.abs(nx - n[0]) + Math.abs(ny - n[1]) > 0.03) moving = true;
      n[0] = nx; n[1] = ny;
    }
    // dust shed at speed
    if (speed > 900 && sparks.length < 46 && Math.random() < 0.55) { const s = nodes[4 + (Math.random() * 6 | 0)]; sparks.push({ x: s[0], y: s[1], vx: (Math.random() - 0.5) * 60 - vx * 0.03, vy: (Math.random() - 0.5) * 60 - vy * 0.03, t: 0, life: 0.45 + Math.random() * 0.3, r: 0.8 + Math.random() * 1.1 }); }

    const ox0 = Math.round(x - BOX / 2), oy0 = Math.round(y - BOX / 2);
    cv.style.transform = `translate3d(${ox0}px,${oy0}px,0)`;
    ctx.setTransform(d, 0, 0, d, 0, 0); ctx.clearRect(0, 0, W, H); ctx.translate(-ox0, -oy0);
    ctx.strokeStyle = ink; ctx.fillStyle = ink; ctx.lineCap = "round"; ctx.lineJoin = "round";
    // the tail as a ribbon through the nodes (Catmull-Rom), thick and fading when flying, an even hairline when shaped
    const shaped = Math.min(1, shape * (1 - hov) + hov);
    const P = (i) => nodes[Math.max(0, Math.min(N - 1, i))];
    let ax = nodes[0][0], ay = nodes[0][1];
    ctx.lineCap = "butt"; // round caps would overlap at every joint and bead the translucent tail
    for (let i = 0; i < N - 1; i++) {
      const p0 = P(i - 1), p1 = P(i), p2 = P(i + 1), p3 = P(i + 2);
      for (let s = 1; s <= 4; s++) {
        const t = s / 4, t2 = t * t, t3 = t2 * t;
        const bx = 0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3);
        const by = 0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3);
        const u = (i + t) / (N - 1), fly = 7.5 * Math.pow(1 - u, 1.35) + 0.5, rest = 1.9 - 0.7 * u;
        ctx.globalAlpha = alpha * ((1 - shaped) * 0.62 * (1 - u) + shaped * (0.92 - 0.35 * u * hov));
        ctx.lineWidth = fly * (1 - shaped) + rest * shaped;
        ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke(); ax = bx; ay = by;
      }
    }
    ctx.lineCap = "round";
    // the head: stretched along its motion when flying, a small steady dot inside the 9 and the orbit
    const st = Math.min(6.5, speed * 0.0045) * (1 - shaped), r0 = 4.6 * (1 - shaped) + 3 * shaped - (hov > 0.5 && down ? 1 : 0);
    ctx.globalAlpha = alpha; ctx.beginPath(); ctx.ellipse(x, y, r0 + st, Math.max(2.2, r0 - st * 0.28), Math.atan2(vy, vx), 0, TAU); ctx.fill();
    for (let i = sparks.length - 1; i >= 0; i--) { const s = sparks[i]; s.t += dt; if (s.t >= s.life) { sparks.splice(i, 1); continue; } s.x += s.vx * dt; s.y += s.vy * dt; s.vx *= 0.96; s.vy *= 0.96;
      ctx.globalAlpha = alpha * 0.7 * (1 - s.t / s.life); ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, TAU); ctx.fill(); moving = true; }
    for (let i = ripples.length - 1; i >= 0; i--) { const r = ripples[i]; r.t += dt; const u = r.t / 0.55; if (u >= 1) { ripples.splice(i, 1); continue; } const e = 1 - Math.pow(1 - u, 3);
      ctx.globalAlpha = alpha * 0.8 * (1 - u); ctx.lineWidth = 1.6 * (1 - u) + 0.4; ctx.beginPath(); ctx.arc(r.x, r.y, 10 + e * 34, 0, TAU); ctx.stroke(); moving = true; }
    ctx.globalAlpha = 1;
    if (moving || over || speed > 1 || (still > 0 && shape < 0.995 && !over) || shape > 0.005 && still === 0) requestAnimationFrame(frame); else run = false;
  }
  const kick = () => { if (!run) { run = true; last = performance.now(); requestAnimationFrame(frame); } };
  addEventListener("pointermove", (e) => {
    if (e.pointerType !== "mouse") return;
    x = e.clientX; y = e.clientY;
    const z = inZone(e.target); if (z && !zone && alpha < 0.05) seen = false; zone = z;   // re-entering: start fresh at the pointer
    if (!seen) { seen = true; px = x; py = y; vx = vy = 0; for (const n of nodes) { n[0] = x; n[1] = y; } }
    over = !!(e.target.closest && e.target.closest("a,button,[role=button],summary,label,input,select,textarea"));
    kick();
  }, { passive: true });
  addEventListener("pointerdown", (e) => { if (e.pointerType !== "mouse") return; down = true; kick(); });
  addEventListener("pointerup", (e) => { if (e.pointerType !== "mouse") return; down = false; ripples.push({ x, y, t: 0 });
    for (let i = 0; i < 9; i++) { const a = (i / 9) * TAU + Math.random() * 0.5, v = 120 + Math.random() * 140; sparks.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, t: 0, life: 0.4 + Math.random() * 0.25, r: 1 + Math.random() }); }
    kick(); });
  addEventListener("scroll", () => { if (seen) { const t = document.elementFromPoint(x, y); zone = inZone(t); over = !!(t && t.closest && t.closest("a,button,[role=button],summary,label,input,select,textarea")); kick(); } }, { passive: true });
  document.addEventListener("mouseleave", () => { seen = false; kick(); });
  addEventListener("blur", () => { seen = false; kick(); });
}
