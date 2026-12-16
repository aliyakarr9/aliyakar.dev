// Site bundle: the Hairline kernel (MIT, Lucas Marques) + our own figures + a small mount.
import { readFileSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
const HERE = new URL(".", import.meta.url).pathname;
const names = ["scope", "balance", "steps", "deck", "door", "stall"];
const src = [
  readFileSync(HERE + "kernel.js", "utf8"),
  "const FIG = {}; const hairline = (f) => { FIG[f.name] = f; };",
  ...names.map((n) => "{\n" + readFileSync(HERE + n + ".js", "utf8") + "\n}"),
  `export function mount(name, el, opts = {}) {
    const f = FIG[name];
    if (!f) return null;
    HL.inject(document);
    el.setAttribute("data-hairline", name); el.setAttribute("role", "img"); el.setAttribute("aria-label", opts.label == null ? f.means : opts.label);
    const svg = HL.mk("svg", { viewBox: "0 0 400 320", "aria-hidden": "true" }, el);
    let h;
    try { h = f.mount({ stage: el, svg, read: { textContent: "" } }, f.range[1]); }
    catch (e) { svg.remove(); el.removeAttribute("data-hairline"); el.removeAttribute("role"); el.removeAttribute("aria-label"); throw e; }
    let playing = null;
    const stop = () => { if (playing) { playing.stop(); playing = null; } };
    return {
      /* one lap of the figure's tour, then back to rest; a real pointer takes over at any time */
      lap() { stop(); const stops = f.tour || HL.LAP; playing = HL.tour(el, stops, (i) => { if (stops[i] === null) setTimeout(stop, 0); }); },
      destroy() { stop(); h.destroy(); },
    };
  }`,
].join("\n");
writeFileSync(HERE + ".bundle.src.js", src);
execFileSync("npx", ["esbuild", HERE + ".bundle.src.js", "--format=esm", "--minify", "--target=es2020",
  "--banner:js=/* Figures (scope, balance, steps, deck, door, stall) (c) Ali Yakar. Engine: Hairline kernel, MIT License, Copyright (c) Lucas Marques, https://github.com/lucasmarkes/hairline */",
  "--outfile=" + HERE + "../../assets/figures.js"], { stdio: "inherit" });
