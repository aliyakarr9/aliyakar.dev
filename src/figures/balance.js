/**
 * Balance: a beam on a post with a pan at each end, a tall narrow weight on
 * one and a low wide one on the other. The pointer presses the side it is
 * over; the beam tips on a spring, one pan sinks as the other rises, and the
 * weight on the low side takes the bright stroke. At rest it leans to the
 * tall weight. The slider is the tilt, in degrees.
 *
 * The pattern: scrub. One spring for the angle; the pans stay level and ride
 * the beam's ends.
 */
const { Cam, clamp, facing, fillet, fit, hull, open, poly, proj, prism, rad, rings, spring, stepS, mk, place, pointer, put, register, disposer, solid } = HL;

const L = 60, T = 5, W = 10, PH = 48, PB = 5, PAN = 15, PT = 2, REST = 0.55;
const SIDES = [{ s: -1, half: 7, h: 34 }, { s: 1, half: 11.5, h: 15 }];

function mount({ stage, svg, read }, value) {
  const bag = disposer();
  const C = Cam(45, 0.5, 1.85);
  const up = PH + T + L * Math.sin(rad(20)) + PT;
  fit(C, [[-48, -24, -PB], [48, 24, -PB], [48, -24, -PB], [-48, 24, -PB], [-L - PAN, 0, up + 34], [L + PAN, 0, up + 15], [-L - PAN, PAN, 20], [L + PAN, PAN, 20]], 200, 166);
  const P = proj(C), front = facing(C);
  let max = rad(value), hand = false;

  const g = mk("g", {}, svg);
  const [br, bi] = rings(-48, -24, 48, 24, 10, 2.2);
  put(solid(g), prism(P, front, br, bi, -PB, 0));
  const [qr, qi] = rings(-6, -6, 6, 6, 3.5, 1);
  put(solid(g), prism(P, front, qr, qi, 0, PH));
  const beam = solid(g);
  const pivot = mk("circle", { r: 1.5, class: "dot m" }, g);
  const ends = SIDES.map((d) => ({ ...d, pan: solid(g), wt: solid(g) }));

  const sp = spring(REST * max);
  let drawn = NaN;
  function draw() {
    const a = sp.x;
    if (a === drawn) return;
    drawn = a;
    const ca = Math.cos(a), sa = Math.sin(a), z0 = PH + T / 2;
    const at = (s, t, y) => P(s * ca - t * sa, y, z0 + s * sa + t * ca);
    const pts = [];
    for (const s of [-L, L]) for (const t of [-T / 2, T / 2]) for (const y of [-W / 2, W / 2]) pts.push(at(s, t, y));
    const h = hull(pts);
    put(beam, { sil: poly(fillet(h, h.map(() => 1.6))), crease: open([at(-L + 3, T / 2, W / 2 - 1.3), at(L - 3, T / 2, W / 2 - 1.3)]) });
    place(pivot, at(0, 0, W / 2));
    for (const e of ends) {
      const s = e.s * (L - 9), x = s * ca - (T / 2) * sa, z = z0 + s * sa + (T / 2) * ca;
      const [r1, i1] = rings(x - PAN, -PAN, x + PAN, PAN, 5, 1.3);
      put(e.pan, prism(P, front, r1, i1, z, z + PT));
      const [r2, i2] = rings(x - e.half, -e.half, x + e.half, e.half, 3, 1.1);
      put(e.wt, prism(P, front, r2, i2, z + PT, z + PT + e.h));
    }
  }
  /** The bright stroke goes to the weight on the side the beam is heading down to: read from the target, never the pose. */
  function mark() {
    const low = sp.t >= 0 ? -1 : 1;
    for (const e of ends) e.wt.sil.classList.toggle("hi", e.s === low);
    const k = Math.round(50 + 50 * clamp(sp.t / max, -1, 1));
    read.textContent = hand ? `${k} : ${100 - k}` : "rest";
  }

  const B = register(stage, (dt) => { const m = stepS(sp, dt); draw(); return m; });
  bag.add(B.unregister);

  const o = P(0, 0, PH), a1 = P(1, 0, PH), ex = [a1[0] - o[0], a1[1] - o[1]], ee = ex[0] * ex[0] + ex[1] * ex[1];
  bag.add(pointer(stage, {
    move: (p) => {
      hand = true;
      const s = ((p[0] - o[0]) * ex[0] + (p[1] - o[1]) * ex[1]) / ee / L;
      sp.t = -max * clamp(s, -1, 1); mark(); B.wake();
    },
    leave: () => { hand = false; sp.t = REST * max; mark(); B.wake(); },
  }));
  bag.add(() => svg.replaceChildren());
  mark();

  return {
    set: (v) => { const k = sp.t / max; max = rad(v); sp.t = k * max; B.wake(); },
    destroy: bag.dispose,
  };
}

hairline({
  name: "balance",
  means: "A beam on a post with two unequal weights: the side under the pointer sinks, the other rises.",
  rules: [1, 3, 4, 8],
  range: [8, 14, 20],
  tour: [[300, 219], [120, 129], [250, 194], null],
  mount,
});
