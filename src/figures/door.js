/**
 * Door: a door frame on a threshold, its door ajar. As the pointer comes
 * near, the door swings open on its hinge, on a spring; as it leaves, the
 * door falls back to ajar. The door carries the bright stroke and a knob.
 * The slider is how wide it opens, in degrees.
 *
 * The pattern: a field of one. The pointer's distance from the doorway, read
 * against the doorway's fixed middle, sets the angle.
 */
const { Cam, clamp, facing, fit, prism, proj, rad, rings, rrect, spring, stepS, mk, place, pointer, put, register, disposer, solid } = HL;

const W = 52, POST = 4, TALL = 70, HEAD = 5, LEAF = 43, THICK = 3, PB = 5, AJAR = 14, NEAR = 150;

/** A ring turned by a radians about the origin, then moved to (x, y). */
const turned = (ring, a, x, y) => {
  const c = Math.cos(a), s = Math.sin(a);
  return ring.map((q) => ({ u: x + q.u * c - q.v * s, v: y + q.u * s + q.v * c, nu: q.nu * c - q.nv * s, nv: q.nu * s + q.nv * c }));
};

function mount({ stage, svg, read }, value) {
  const bag = disposer();
  const C = Cam(45, 0.5, 2.05);
  fit(C, [[-12, -12, -PB], [W + 12, 50, -PB], [W + 12, -12, -PB], [-12, 50, -PB], [0, 0, TALL + HEAD], [W, 0, TALL + HEAD]], 200, 166);
  const P = proj(C), front = facing(C);
  let wide = value, hand = false;

  const g = mk("g", {}, svg);
  const [pr, pi] = rings(-12, -12, W + 12, 50, 9, 2.2);
  put(solid(g), prism(P, front, pr, pi, -PB, 0));
  const post = (x) => { const [r, i] = rings(x, 0, x + POST, POST, 1.4, 0.7); put(solid(g), prism(P, front, r, i, 0, TALL)); };
  post(0);
  post(W - POST);
  const [hr, hi] = rings(-1.5, -0.8, W + 1.5, POST + 0.8, 1.8, 0.9);
  put(solid(g), prism(P, front, hr, hi, TALL, TALL + HEAD));
  const leaf = solid(g), knob = mk("circle", { r: 1.7, class: "dot" }, g);
  leaf.sil.classList.add("hi");
  const slab = rrect(0, -THICK / 2, LEAF, THICK / 2, 1.1), top = rrect(0.9, -THICK / 2 + 0.7, LEAF - 0.9, THICK / 2 - 0.7, 0.4);

  const sp = spring(AJAR);
  let drawn = NaN;
  function draw() {
    const d = sp.x;
    if (d === drawn) return;
    drawn = d;
    const a = rad(d), hx = POST + 0.5, hy = POST / 2;
    put(leaf, prism(P, front, turned(slab, a, hx, hy), turned(top, a, hx, hy), 0.6, TALL - 1));
    const c = Math.cos(a), s = Math.sin(a), u = LEAF - 6, v = THICK / 2;
    place(knob, P(hx + u * c - v * s, hy + u * s + v * c, TALL * 0.48));
  }

  const B = register(stage, (dt) => { const m = stepS(sp, dt); draw(); return m; });
  bag.add(B.unregister);

  const mid = P(W / 2, POST / 2, TALL / 2);
  const say = () => { read.textContent = hand ? `${Math.round(sp.t)}°` : "rest"; };
  bag.add(pointer(stage, {
    move: (p) => {
      hand = true;
      const t = clamp(1.15 - Math.hypot(p[0] - mid[0], p[1] - mid[1]) / NEAR, 0, 1);
      sp.t = AJAR + (wide - AJAR) * t * t * (3 - 2 * t); say(); B.wake();
    },
    leave: () => { hand = false; sp.t = AJAR; say(); B.wake(); },
  }));
  bag.add(() => svg.replaceChildren());

  return {
    set: (v) => { wide = v; if (!hand) sp.t = AJAR; B.wake(); },
    destroy: bag.dispose,
  };
}

hairline({
  name: "door",
  means: "A door stands ajar in its frame and swings open as the pointer comes near.",
  rules: [1, 3, 4, 5],
  range: [50, 72, 88],
  tour: [[300, 262], [200, 158], [110, 80], null],
  mount,
});
