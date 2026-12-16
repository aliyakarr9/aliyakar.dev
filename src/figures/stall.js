/**
 * Stall: a market stall. A counter under a sloping awning on two posts, and
 * four goods standing on the counter: a box, a jar, a crate, a carton. The
 * goods near the pointer lift off the counter, the nearest most, each on its
 * own spring; the nearest takes the bright stroke. At rest the jar is picked.
 * The slider is how high they lift.
 *
 * The pattern: a field. Distances are read against each good's resting top.
 */
const { Cam, circ, clamp, facing, fillet, fit, hull, open, poly, proj, prism, rings, spring, stepS, mk, pointer, put, register, disposer, solid } = HL;

const W = 92, D = 30, TOP = 22, POSTH = 82, DROP = 9, REACH = 21, PB = 5, HOME = 1, REACHPX = 95;
const GOODS = [
  { x: 6, w: 17, d: 16, h: 13 },
  { x: 30, w: 13, d: 13, h: 21, round: true },
  { x: 49, w: 20, d: 17, h: 9 },
  { x: 73, w: 14, d: 14, h: 16 },
];

function mount({ stage, svg, read }, value) {
  const bag = disposer();
  const C = Cam(45, 0.5, 1.72);
  fit(C, [[-12, -12, -PB], [W + 12, D + 18, -PB], [W + 12, -12, -PB], [-12, D + 18, -PB], [-4, 0, POSTH + 2], [W + 4, 0, POSTH + 2]], 200, 166);
  const P = proj(C), front = facing(C);
  let lift = value, near = -1;

  const g = mk("g", {}, svg);
  const [pr, pi] = rings(-12, -12, W + 12, D + 18, 9, 2.2);
  put(solid(g), prism(P, front, pr, pi, -PB, 0));
  for (const x of [0, W - 4]) { const [r, i] = rings(x, 0, x + 4, 4, 1.4, 0.7); put(solid(g), prism(P, front, r, i, 0, POSTH)); }
  const [cr, ci] = rings(0, 6, W, D + 6, 5, 1.4);
  put(solid(g), prism(P, front, cr, ci, 0, TOP));

  const goods = GOODS.map((d) => {
    const y0 = 6 + (D - d.d) / 2, cx = d.x + d.w / 2, cy = y0 + d.d / 2;
    const move = (ring) => ring.map((q) => ({ u: q.u + cx, v: q.v + cy, nu: q.nu, nv: q.nv }));
    const [ring, inner] = d.round ? [move(circ(d.w / 2, 28)), move(circ(d.w / 2 - 1.2, 28))] : rings(d.x, y0, d.x + d.w, y0 + d.d, 3, 1.1);
    return { ...d, ring, inner, el: solid(g), at: P(cx, cy, TOP + d.h), sp: spring(0, { eps: 0.03 }), drawn: NaN };
  });

  // the awning: a sloping plate from the posts' tops out over the counter, painted last because it is nearest and highest
  const roof = (x, y, t) => P(x, y, POSTH - (DROP * y) / REACH + t);
  const pts = [];
  for (const x of [-5, W + 5]) for (const y of [-3, REACH]) for (const t of [0, 2.4]) pts.push(roof(x, y, t));
  const h = hull(pts);
  mk("path", { class: "sil", d: poly(fillet(h, h.map(() => 2))) }, g);
  mk("path", { class: "nf lo", d: open([roof(-2, REACH - 1.6, 2.4), roof(W + 2, REACH - 1.6, 2.4)]) }, g);

  function target(p) {
    let best = -1, bd = Infinity;
    goods.forEach((q, i) => {
      const d = p ? Math.hypot(p[0] - q.at[0], p[1] - q.at[1]) : Infinity;
      q.sp.t = p ? lift * clamp(1 - d / REACHPX, 0, 1) ** 2 : i === HOME ? lift * 0.4 : 0;
      if (d < bd) { bd = d; best = i; }
    });
    near = p ? (bd < REACHPX ? best : -1) : HOME;
    goods.forEach((q, i) => q.el.sil.classList.toggle("hi", i === near));
    read.textContent = p ? (near < 0 ? "0" : `${near + 1}/${goods.length}`) : "rest";
  }

  const B = register(stage, (dt) => {
    let m = false;
    for (const q of goods) {
      if (stepS(q.sp, dt)) m = true;
      if (q.sp.x !== q.drawn) { q.drawn = q.sp.x; put(q.el, prism(P, front, q.ring, q.inner, TOP + q.sp.x, TOP + q.sp.x + q.h)); }
    }
    return m;
  });
  bag.add(B.unregister);
  target(null);
  goods.forEach((q) => { q.sp.x = q.sp.t; });

  bag.add(pointer(stage, { move: (p) => { target(p); B.wake(); }, leave: () => { target(null); B.wake(); } }));
  bag.add(() => svg.replaceChildren());
  B.wake();

  return {
    set: (v) => { const k = v / lift; lift = v; goods.forEach((q) => { q.sp.t *= k; }); B.wake(); },
    destroy: bag.dispose,
  };
}

hairline({
  name: "stall",
  means: "A market stall: the goods on the counter lift toward the pointer, the nearest most.",
  rules: [1, 3, 5, 9],
  range: [8, 13, 18],
  tour: [[157, 149], [238, 185], [196, 160], null],
  mount,
});
