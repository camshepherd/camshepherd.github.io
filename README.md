# camshepherd.com

The source for my personal site. It's a static, read-only page that collects my university essays, dissertations and games from **King's College London**, the **University of Southampton** and **Durham University**. Each paper has its front cover, a summary and the year it was written, and can be read in the browser or downloaded.

There's no backend, no sign-in, no tracking and no build step: it's plain HTML, CSS and JavaScript served as static files.

```
camshepherd-site/
├── public/                     ← everything that gets deployed (the web root)
│   ├── index.html              ← the page
│   ├── 404.html
│   ├── favicon.ico / favicon.svg / apple-touch-icon.png
│   ├── site.webmanifest, robots.txt, sitemap.xml
│   ├── data/papers.json        ← ALL content lives here (eras, photos, papers, games)
│   ├── papers/*.pdf            ← the papers themselves
│   ├── covers/*.webp           ← page-1 cover images (generated from the PDFs)
│   ├── media/                  ← audio (Gecko: Breathe, band session)
│   ├── play/<game>/            ← Unity WebGL builds playable in the browser (Ship Shooter, Girl, Malius Hux)
│   └── assets/
│       ├── css/main.css
│       ├── js/main.js          ← scroll loading, era colours, PDF reader
│       ├── fonts/              ← self-hosted Unbounded + Newsreader (SIL OFL)
│       └── img/                ← headshot, emblem, icons, social card, eras/ (period photos)
├── source/                     ← originals: headshot, emblem sketch, photos, Ship Shooter title screen (not deployed)
├── scripts/build_assets.py     ← regenerates covers / icons / headshot sizes
├── scripts/make_play_pages.py  ← generates the in-browser play pages from papers.json
├── .github/workflows/pages.yml ← publishes public/ to GitHub Pages on push to main
├── README.md                   ← you are here
└── DEPLOY.md                   ← hosting on GCP at camshepherd.com
```

---

## Run it locally

The page loads `data/papers.json` with `fetch()`, and browsers block that for `file://` URLs. **Double-clicking `index.html` won't work**, so serve the `public/` folder over HTTP instead. Any of these will do:

### Option A: Python (nothing to install on macOS/Linux)

```bash
cd camshepherd.github.io
python3 -m http.server 8080 --directory public
```

Open **http://localhost:8080**. Stop it with `Ctrl+C`.
(On Windows use `py -m http.server 8080 --directory public`.)

### Option B: Node

```bash
cd camshepherd.github.io
npm start            # runs: npx serve public -l 8080
```

Open **http://localhost:8080**.

### Editing while it runs

There's no build, so edit any file under `public/` and refresh the browser. If a change to `papers.json` doesn't show, hard-refresh (`Cmd/Ctrl+Shift+R`).

---

## Adding a new paper

1. Drop the PDF into `public/papers/`, named with a short slug, e.g. `my-new-essay-2026.pdf`.
2. Generate its cover from page 1:
   ```bash
   pip install pillow cairosvg            # once
   # needs poppler: brew install poppler   /   sudo apt install poppler-utils
   python3 scripts/build_assets.py covers
   ```
3. Add an entry to `public/data/papers.json` under `"papers"`. The `id` must match the file name (without `.pdf`):
   ```json
   {
     "id": "my-new-essay-2026",
     "era": "kcl",
     "kind": "Essay",
     "title": "The Title of the Essay",
     "date": "March 2026",
     "year": 2026,
     "module": "Module name (CODE)",
     "pages": 18,
     "size": "0.5 MB",
     "summary": "Two or three sentences shown on the front page.",
     "tags": ["Tag one", "Tag two"]
   }
   ```
   Add `"featured": true` to make the card full-width. Cards appear in the order they're listed.
4. Optional: add the PDF URL to `public/sitemap.xml`.

## Adding or updating a game

Games live in the `"games"` array in `public/data/papers.json` and appear under the *Games & prototypes* heading at the end of their period:

```json
{
  "id": "pingu-dingu",
  "era": "soton",
  "title": "Pingu Dingu",
  "kind": "Prototype",
  "when": "2018 – 2019",
  "status": "Build coming soon",
  "summary": "…",
  "tags": ["Arcade"],
  "image": "/assets/img/games/pingu-dingu.webp",
  "play": "/play/pingu-dingu/",
  "downloads": [
    { "label": "Windows", "href": "https://github.com/camshepherd/camshepherd.github.io/releases/download/games-v1/pingu-dingu-windows.zip", "size": "40 MB" }
  ],
  "source": [{ "label": "Source on GitHub", "href": "https://github.com/…" }]
}
```

- **Image:** leave `image` out and the card shows the striped *Image pending* panel. To add one, put a 16:10 picture in `public/assets/img/games/` and set `image`. The current covers are title-screen captures from the browser builds (originals in `source/`), and the SDI logo is `source/sdi-logo.png`.
- **Builds:** upload the zips to the `games-v1` GitHub Release (see DEPLOY.md) and list their Release URLs in `downloads`. Change `status` (e.g. to `"Playable now"`) when they go up.
- **Browser version:** put a Unity WebGL build in `public/play/<folder>/`: `Build/<folder>.json`, the three `.unityweb` files renamed to match, `Build/UnityLoader.js`, and a copy of `TemplateData/` from `play/ship-shooter/`. Then give the game `"play": "/play/<folder>/"` and `"web": { "size": "20 MB" }` (plus `"webId": "<folder>"` if the folder name differs from the game's `id`), and run `python3 scripts/make_play_pages.py` to generate its play page from `scripts/play_page_template.html`.
- `"lost": true` styles the status as lost (used for SDI) and greys out the placeholder if there's no image.

## Period photos

Each era in `papers.json` can also have an `aside`: a highlighted note under its intro, like the no-AI note on KCL or the Gecko note on Durham. `asideIcon` sets the symbol in front of it, `asideImage` adds artwork beside it, and `asideAudio` (`{ "src", "title", "subtitle", "duration" }`) adds a play/download player. Put audio files in `public/media/`. The optional `photo` is `{ "src": "...", "alt": "...", "caption": "..." }`. Use `{ "pending": true, "caption": "..." }` to show a placeholder, as Durham does now. To add the Durham robes photo, save it as `public/assets/img/eras/durham-graduation.webp` and replace Durham's `photo` with `{ "src": "/assets/img/eras/durham-graduation.webp", "alt": "…", "caption": "Graduation, Durham University" }`. Put photos in `public/assets/img/eras/` as `.webp`.

To add a **new period** (e.g. a PhD), add an object to `"eras"` with its own `theme` colours (`bg`, `bgDeep`, `accent`, `ink`), then add a nav link in `index.html`: `<a href="#era-ID" data-goto="ID">Label</a>`.

## How it works

- **Scroll loading:** `main.js` queues the era headers and cards, then renders three at a time as the loader at the bottom comes into view (IntersectionObserver). Cover images are lazy-loaded. The nav pills render everything up to the chosen period before jumping to it.
- **Era colours:** each era's `theme` from `papers.json` is applied to CSS custom properties when that section crosses the middle of the screen. `@property` makes the colours fade rather than snap. KCL is crimson, Southampton is oxblood and Durham is palatinate purple; the hero is near-black.
- **Reading and downloading:** on desktop, *Read now* opens the PDF in an in-page reader with *Open in new tab* and *Download* buttons. On phones it opens the browser's own PDF viewer in a new tab, because iOS can't show PDFs in iframes properly. *Download PDF* uses the `download` attribute with a clean file name.
- **Animations:** letter-by-letter title reveal, a rotating text ring around the portrait, a spinning emblem stamp, a marquee, record sleeves that slide their "vinyl" out on hover, 3D tilt on covers, parallax ghost years and a scroll-progress bar. All of these are turned off for visitors who set *reduce motion*.
- **Icons:** `scripts/build_assets.py icons` redraws the pencil emblem from `source/emblem-sketch.jpg` as a clean vector, which `favicon.ico` (16–256 px), `favicon.svg`, the Apple touch icon and the site logo are made from. The rough texture behind the hero is a direct trace of the sketch (`source/emblem-traced.svg`).

## Deploying

See **[DEPLOY.md](DEPLOY.md)**. The site is published to **GitHub Pages** by `.github/workflows/pages.yml` on every push to `main`. The game zips live on the `games-v1` GitHub Release, and `camshepherd.com` points at GitHub from Google Cloud DNS.
