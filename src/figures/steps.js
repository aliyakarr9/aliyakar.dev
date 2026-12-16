/**
 * Steps: a flight of six steps climbing away from the viewer, and a peg. The
 * steps up to the one under the pointer stand at full height, the ones past
 * it lie flat and dim, not built yet; the change spreads out from the step
 * chosen. The peg hops to that step and carries the bright stroke. At rest
 * three steps are built and the peg stands on the third. The slider is the
 * stagger, in ms.
 *
 * The pattern: one of many. Tweens, a stagger by distance, and a hit test on
 * each step's own resting top.
 */
const { Cam, circ, clamp, facing, fit, lerp, prism, proj, rings, tdone, tset, tval, tween, unproj, mk, pointer, put, register, disposer, solid } = HL;

const N = 6, PITCH = 24, DEP = 21, WID = 44, FLAT = 3, PB = 5, PR = 5.5, PEG = 13, HOP = 11, REST = 2;
const H = (k) => 10 + k * 9;
const LENY = (N - 1) * PITCH + DEP, cy = (p) => (N - 1 - p) * PITCH + DEP / 2;

function mount({ stage, svg, read }, value) {
  const bag = disposer();
  let stag = value;
  const C = Cam(45, 0.5, 1.85);
  fit(C, [[-10, -10, -PB], [WID + 10, LENY + 10, -PB], [WID + 10, -10, -PB], [-10, LENY + 10, -PB], [0, 0, H(N - 1) + PEG + HOP], [WID, 0, H(N - 1) + PEG + HOP]], 200, 166);
  const P = proj(C), front = facing(C);

  const g = mk("g", {}, svg);
  const [pr, pi] = rings(-10, -10, WID + 10, LENY + 10, 9, 2.2);
  put(solid(g), prism(P, front, pr, pi, -PB, 0));
  // From the top step, which is farthest, down to the first, which is nearest: appending is painting back to front.
  const steps = [];
  for (let k = N - 1; k >= 0; k--) {
    const y0 = (N - 1 - k) * PITCH, [ring, inner] = rings(0, y0, WID, y0 + DEP, 4, 1.2);
    steps[k] = { ring, inner, el: solid(g), h: tween(k <= REST ? H(k) : FLAT), drawn: NaN };
    steps[k].el.sil.classList.toggle("lo", k > REST);
  }
  const peg = solid(g), where = tween(REST);
  peg.sil.classList.add("hi");
  const disc = (R, p) => circ(R, 28).map((q) => ({ u: q.u + WID / 2, v: q.v + cy(p), nu: q.nu, nv: q.nv }));

  const B = register(stage, (_dt, now) => {
    let moving = false;
    const hs = steps.map((s, k) => {
      const h = tval(s.h, now);
      if (!tdone(s.h, now)) moving = true;
      if (h !== s.drawn) { s.drawn = h; put(s.el, prism(P, front, s.ring, s.inner, 0, h)); }
      return h;
    });
    const p = tval(where, now), k0 = clamp(Math.floor(p), 0, N - 2), f = clamp(p - k0, 0, 1);
    if (!tdone(where, now)) moving = true;
    const z = lerp(hs[k0], hs[k0 + 1], f) + HOP * Math.sin(Math.PI * f);
    put(peg, prism(P, front, disc(PR, p), disc(PR - 1.3, p), z, z + PEG));
    return moving;
  });
  bag.add(B.unregister);

  let act = -1;
  /** Builds the flight up to step a (-1 goes back to rest). The stagger spreads out from the step chosen. */
  function setActive(a) {
    if (a === act) return;
    act = a;
    const now = performance.now(), to = a < 0 ? REST : a;
    steps.forEach((s, k) => {
      tset(s.h, k <= to ? H(k) : FLAT, now, Math.abs(k - to) * stag);
      s.el.sil.classList.toggle("lo", k > to);
    });
    tset(where, to, now, 0);
    read.textContent = a < 0 ? "rest" : `${a + 1}/${N}`;
    B.wake();
  }

  /** The step whose own resting top, at its built height, holds the pointer nearest its middle. */
  function hit(p) {
    let best = 0, bd = Infinity;
    for (let k = 0; k < N; k++) {
      const [x, y] = unproj(C, p[0], p[1], H(k)), d = Math.hypot((x - WID / 2) * 0.5, y - cy(k));
      if (d < bd) { bd = d; best = k; }
    }
    return best;
  }

  bag.add(pointer(stage, { move: (p) => setActive(hit(p)), leave: () => setActive(-1) }));
  bag.add(() => svg.replaceChildren());

  return {
    set: (v) => { stag = v; },
    destroy: bag.dispose,
  };
}

hairline({
  name: "steps",
  means: "A flight of steps is built up to the one under the pointer, and a peg hops to it.",
  rules: [1, 2, 5, 8],
  range: [20, 45, 80],
  tour: [[122, 242], [278, 91], [247, 138], null],
  mount,
});
