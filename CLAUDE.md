# aliyakar.dev

Ali Yakar's portfolio. Static site on GitHub Pages (branch `main`, repository root, custom domain in `CNAME`). Content is edited by Ali through Pages CMS, which writes to `data/*.json`.

## Working with Ali

- Speak Turkish. Technical terms can stay in English.
- Act as a co-founder and senior mentor: explain why, discuss trade-offs, push back when he is wrong.
- He judges animation from **videos**, not still images. Record a short video of any motion change before asking for approval.
- Standing taste: no neon colours, no emoji or icon glyphs, motion should feel professional and original rather than templated. Each project gets its own scene that says something about that project.
- Show a design before publishing it, unless it is a bug fix. Fixes can go straight to `main`.

## Before any work

```sh
git pull --rebase origin main   # Ali edits data/*.json through the CMS; never overwrite his changes
```

## Layout

| Path | What it is |
|---|---|
| `index.html` | The whole page: CSS, markup and an inline script. Renders from `data/*.json`, bilingual (TR/EN). |
| `data/site.json`, `projects.json`, `process.json`, `about.json` | Content. Every text field has `_en` and `_tr` versions. |
| `.pages.yml` | Pages CMS schema. Keep it in step with any new data field or device type. |
| `src/scene/scene.js` | Source of the 3D project scene (Three.js). **Edit here, then build.** |
| `assets/scene.js` | Built scene bundle. Never edit by hand. |
| `src/figures/*.js` | Source of the pointer-reactive line figures (document cards and "Now" cards), on the Hairline kernel (MIT, see `LICENSE-hairline`). |
| `assets/figures.js` | Built figures bundle. Never edit by hand. |
| `assets/cursor.js` | Comet pointer (mouse only). Plain source, no build. |
| `assets/story/` | Screenshots and the gameplay reel used by the scene. |
| `en/`, `tr/` | Short links that set the language and redirect to `/`. |

## Build

```sh
npm install
npm run build          # scene + figures
npm run serve          # http://localhost:8765
```

After rebuilding `assets/scene.js` or `assets/figures.js`, bump the `?v=` number where `index.html` imports it, or visitors keep a cached copy.

## How the page decides what to show

- 3D mode (`html.three`) runs when motion is allowed, WebGL works, Save-Data is off, the window is at least 520 px tall and 340 px wide, and the URL has no `?3d=0`. Otherwise the classic page shows. Both must keep working.
- `three-portrait` is set on phones and upright tablets; the scene has a separate layout for it.
- The address bar is kept clean: `?lang=` and `#section` are read on arrival and then removed.
- Useful switches: `?3d=0` classic page, `?cur=0` normal pointer, `?lab=1` effect picker.

## Project scenes (`device` in `data/projects.json`)

| Device | Used by | Scene |
|---|---|---|
| `phone` | Pandu, BreathNew | iPhone frames |
| `mac` | DynamicNotch | MacBook |
| `suite` | TDAPP | A live task list drawn on a canvas: tasks tick off, XP chips fly out, level bar fills, pomodoro counts down. Task names are hard-coded in `TASKS`. |
| `game` | SafeCity 2072 | A guard booth: main CRT with pixel-mosaic cuts and a scan beam, two camera feeds, a pixel status strip. |
| `trials` | A Bond Beyond Death | One large screen playing `video` (four 4.5 s clips, one per trial) with ASCII cuts; stills until the reel has fully downloaded; a lighter `-sm.mp4` for phones and slow links. |

Project buttons link to `link`; an itch.io link changes the label to "itch.io'dan indir".

## Checking work

There is no GPU in the cloud sandbox, so real smoothness cannot be measured there. Test with headless Chrome using `--use-gl=swiftshader --enable-unsafe-swiftshader --ignore-gpu-blocklist`, at desktop (1440×900), phone (390×844, touch) and tablet (820×1180) sizes, in both themes and both languages, plus `?3d=0` and reduced motion. Check the console for errors.

## Open items

- Stats band still says "4 apps, 3 platforms"; there are now 7 projects and Windows.
- SafeCity 2072: jam name, theme and each person's role are unknown; README in its repo asks for them too.
- Project buttons on desktop do not say what they do for some kinds ("Kartı çevir" on Pandu, no label on DynamicNotch until hover).
- No CV link on the site.
