/**
 * Scope: seven blocks in a row on a plinth, and a thin mat that slides along
 * the row under the pointer. A block rises as the mat comes under it and
 * sinks as it leaves: what is on the mat is in, the rest stays low. At rest
 * the mat sits off centre under three blocks. The slider is the mat's width,
 * in blocks.
 *
 * The pattern: scrub. One spring carries the mat; every height is read from
 * the mat's position, so the row and the mat can never disagree.
 */
const { Cam, clamp, facing, fit, prism, proj, rings, spring, stepS, mk, pointer, put, register, disposer, solid } = HL;

const N = 7, PITCH = 26, FOOT = 18, D = 30, LEN = (N - 1) * PITCH + FOOT, TOP = 46, PB = 5, MAT = 1.8;
const LOW = [5, 7, 4, 6, 5, 7, 4];
const mid = (i) => i * PITCH + FOOT / 2;

function mount({ stage, svg, read }, value) {
  const bag = disposer();
  const C = Cam(45, 0.5, 1.62);
  fit(C, [[-10, -10, -PB], [LEN + 10, D + 10, -PB], [LEN + 10, -10, -PB], [-10, D + 10, -PB], [0, 0, TOP], [LEN, 0, TOP]], 200, 166);
  const P = proj(C), front = facing(C);
  let half = (value * PITCH) / 2, hand = false;
  const lim = (x) => clamp(x, half - 2, LEN - half + 2);
  const home = () => lim(mid(2) + 4);

  const g = mk("g", {}, svg);
  const [pr, pi] = rings(-10, -10, LEN + 10, D + 10, 9, 2.2);
  put(solid(g), prism(P, front, pr, pi, -PB, 0));
  const mat = solid(g);
  mat.sil.classList.add("hi");
  const blocks = [];
  for (let i = 0; i < N; i++) {
    const [ring, inner] = rings(i * PITCH, 0, i * PITCH + FOOT, D, 4, 1.2);
    blocks.push({ ring, inner, el: solid(g) });
  }

  const sp = spring(home());
  let drawn = NaN, dh = NaN;
  function draw() {
    const x = sp.x;
    if (x === drawn && half === dh) return;
    drawn = x; dh = half;
    const [mr, mi] = rings(x - half - 3, -5, x + half + 3, D + 5, 6, 1.4);
    put(mat, prism(P, front, mr, mi, 0, MAT));
    blocks.forEach((b, i) => {
      const u = Math.abs(mid(i) - x), w = clamp((half + FOOT / 2 - u) / FOOT, 0, 1), e = w * w * (3 - 2 * w);
      const top = TOP * (1 - 0.28 * Math.min(1, u / half) ** 2);
      put(b.el, prism(P, front, b.ring, b.inner, 0, LOW[i] + (top - LOW[i]) * e));
    });
  }

  const B = register(stage, (dt) => { const m = stepS(sp, dt); draw(); return m; });
  bag.add(B.unregister);

  // The pointer is read along the row's own direction on screen, from the row's resting axis.
  const o = P(0, D / 2, 0), a = P(1, D / 2, 0), ex = [a[0] - o[0], a[1] - o[1]], ee = ex[0] * ex[0] + ex[1] * ex[1];
  function say() {
    if (!hand) { read.textContent = "rest"; return; }
    const on = [];
    for (let i = 0; i < N; i++) if (Math.abs(mid(i) - sp.t) <= half) on.push(i + 1);
    read.textContent = on.length ? `${on[0]}–${on[on.length - 1]}` : "0";
  }
  bag.add(pointer(stage, {
    move: (p) => { hand = true; sp.t = lim(((p[0] - o[0]) * ex[0] + (p[1] - o[1]) * ex[1]) / ee); say(); B.wake(); },
    leave: () => { hand = false; sp.t = home(); say(); B.wake(); },
  }));
  bag.add(() => svg.replaceChildren());

  return {
    set: (v) => { half = (v * PITCH) / 2; sp.t = hand ? lim(sp.t) : home(); B.wake(); },
    destroy: bag.dispose,
  };
}

hairline({
  name: "scope",
  means: "A mat slides along a row of blocks: the ones it comes under rise, the rest stay low.",
  rules: [1, 3, 5, 9],
  range: [2, 3, 4.4],
  tour: [[130, 154], [280, 229], [205, 192], null],
  mount,
});
