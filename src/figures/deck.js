/**
 * Deck: a stack of game cards on a plinth. The pointer draws the top card: it
 * slides off along the deck and lifts as it goes, on a spring, and the card
 * under it shows. The top card carries what such a card has, a title rule and
 * five word rules, and the bright stroke. At rest it sits a little way out.
 * The slider is how far the card is drawn.
 *
 * The pattern: scrub. One spring for the draw; the lift is read from it.
 */
const { Cam, clamp, facing, fit, open, prism, proj, ringAt, rings, run, seg, spring, stepS, mk, pointer, put, register, disposer, solid } = HL;

const W = 46, D = 64, TALL = 16, CARD = 1.6, PB = 5, REST = 0.3, RUN = 40;
const WORDS = [22, 30, 38, 46, 54];

function mount({ stage, svg, read }, value) {
  const bag = disposer();
  const C = Cam(45, 0.5, 2.2);
  fit(C, [[-10, -10, -PB], [W + RUN, D + 10, -PB], [W + RUN, -10, -PB], [-10, D + 10, -PB], [0, 0, TALL + 24], [W + 42, 0, TALL + 24]], 200, 166);
  const P = proj(C), front = facing(C);
  let far = value, hand = false;

  const g = mk("g", {}, svg);
  const [pr, pi] = rings(-10, -10, W + RUN, D + 10, 9, 2.2);
  put(solid(g), prism(P, front, pr, pi, -PB, 0));
  const [dr, di] = rings(0, 0, W, D, 5, 1.3);
  put(solid(g), prism(P, front, dr, di, 0, TALL));
  // the cards in the stack: their edges, on the two faces the camera sees
  const edge = run(dr, front);
  mk("path", { class: "nf lo", d: [4, 8, 12].map((z) => open(ringAt(P, edge, z))).join("") }, g);
  const card = solid(g), title = mk("path", { class: "nf" }, g), words = mk("path", { class: "nf lo" }, g);
  card.sil.classList.add("hi");

  const sp = spring(REST * far);
  let drawn = NaN;
  function draw() {
    const s = sp.x;
    if (s === drawn) return;
    drawn = s;
    const z = TALL + 0.45 * s, t = z + CARD;
    const [cr, ci] = rings(s, 0, s + W, D, 5, 1.3);
    put(card, prism(P, front, cr, ci, z, t));
    title.setAttribute("d", seg(P(s + 8, 11, t), P(s + W - 8, 11, t)));
    words.setAttribute("d", WORDS.map((y) => seg(P(s + 11, y, t), P(s + W - 11, y, t))).join(""));
  }

  const B = register(stage, (dt) => { const m = stepS(sp, dt); draw(); return m; });
  bag.add(B.unregister);

  // read along the deck's own x direction on screen, from the deck's resting middle
  const o = P(W / 2, D / 2, TALL), a = P(W / 2 + 1, D / 2, TALL), ex = [a[0] - o[0], a[1] - o[1]], ee = ex[0] * ex[0] + ex[1] * ex[1];
  const say = () => { read.textContent = hand ? `${Math.round((100 * sp.t) / far)}%` : "rest"; };
  bag.add(pointer(stage, {
    move: (p) => { hand = true; sp.t = clamp(((p[0] - o[0]) * ex[0] + (p[1] - o[1]) * ex[1]) / ee + far * 0.35, 0, far); say(); B.wake(); },
    leave: () => { hand = false; sp.t = REST * far; say(); B.wake(); },
  }));
  bag.add(() => svg.replaceChildren());

  return {
    set: (v) => { const k = sp.t / far; far = v; sp.t = k * far; B.wake(); },
    destroy: bag.dispose,
  };
}

hairline({
  name: "deck",
  means: "A deck of game cards: the pointer draws the top card off the stack, and it lifts as it goes.",
  rules: [1, 3, 5, 9],
  range: [18, 30, 42],
  tour: [[270, 196], [160, 141], [240, 181], null],
  mount,
});
