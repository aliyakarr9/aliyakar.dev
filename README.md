# aliyakar.dev

Source of my personal site, [aliyakar.dev](https://aliyakar.dev).

## How it works

- **One static page.** `index.html` holds the layout, styles and script. There is no framework and no build step.
- **Content lives in `data/`.** Four JSON files (`site`, `projects`, `process`, `about`) hold every text on the page in English and Turkish. The page reads them when it loads.
- **Edited through Pages CMS.** `.pages.yml` describes the forms. Saving in the CMS commits to this repository.
- **Hosted on GitHub Pages** from the `main` branch. A push is live in a minute or two.

## Structure

| Path | What it is |
| --- | --- |
| `index.html` | Page layout, styles and script |
| `data/*.json` | All content, in two languages |
| `assets/story/` | Screenshots used in the project stories |
| `assets/hero/` | Images used in the opening scene |
| `.pages.yml` | Form definitions for Pages CMS |
| `404.html` | Page shown for a wrong address |

## Running it locally

The page loads its content with `fetch`, so it needs a local server:

```sh
python3 -m http.server 8000
```

Then open `http://localhost:8000`.

## Known trade-off

Content is rendered in the browser, so the page text is not in the initial HTML. Search engines that run JavaScript read it; link previews use the static title, description and image in the page head.
