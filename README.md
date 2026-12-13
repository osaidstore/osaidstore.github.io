# OSAID store — static front end (round 1: look only)

No build step, no framework, no webfonts. Four code files (~15 KB) plus the app's own
screenshot images; the page itself makes no request the app records do not ask for.

```
index.html      markup + inline SVG sprite (download / back arrows)
styles.css      all styling
app.js          renders the list and the app page from the data
data/apps.js    the app records; the only file to touch when adding an app
```

## The app record

This is deliberately the shape a backend would serve, so the page does not have to be
redesigned when the admin page and database arrive. No colours, no formatted strings,
no icon glyphs: every presentation decision is made in `app.js` from these fields.

| field | type | set by admin | notes |
|---|---|---|---|
| `id` | string | auto (slug from name) | used in the app URL `#/app/<id>` |
| `name` | string | yes | Latin or Arabic; rendered with its own direction |
| `tagline` | string | yes | one line, clamped to two lines on the card |
| `description` | string | yes | long text, app page only |
| `whatsNew` | string[] | yes | optional release notes, app page only |
| `iconUrl` | string | yes (uploaded icon) | empty = placeholder monogram tile |
| `screenshots` | string[] | yes (uploaded images) | empty = the screenshots section is not drawn at all, so the page makes no image requests |
| `apkUrl` | string | yes (uploaded APK) | empty = button does nothing yet |
| `version` | string | yes | `"1.4"` |
| `sizeBytes` | number | computed from the APK | UI formats it to `42 MB` |
| `updatedAt` | string | set on publish | ISO date `2026-12-10`; UI formats it |
| `published` | boolean | yes | `false` hides it from the public store |
| `likes` | number | backend | 0 for now, not displayed yet |
| `downloads` | number | backend (incremented on download) | 0 for now, not displayed yet |

Two surfaces, one dataset: the public store reads records where `published` is true;
the admin page (not built) writes them. Nothing in the page assumes where the records
come from, so swapping `data/apps.js` for a database read is one function in `app.js`.

## Screenshots on the app page

A horizontal strip that scrolls sideways (CSS scroll-snap), not a shrunken row: each
image keeps its own height of 250 px and its real aspect ratio, so a portrait game
frame and a landscape one both look right, and the next image peeks in from the edge
so it is obvious there is more. Images are `loading="lazy"` and `decoding="async"`.
An app with `screenshots: []` renders no strip and requests nothing.

## Language

All UI text and all app text is Modern Standard Arabic. App names stay in Latin where
the app's name is Latin. Long taglines are clamped to two lines on the card, so a
one-line tagline is a style choice, not a limit.

## What is placeholder

- Store name `OSAID Store` (his pick) and the tagline under it.
- All four apps: names, taglines, descriptions, versions, sizes, dates, release notes.
- The three Rusty City screenshots are generated placeholder frames
  (`assets/shots/`), not captures from his game. 3 KB each.
- Icons: monogram tiles derived from the app name, not his real icons.
- Every download link: the button goes nowhere.
- `likes` / `downloads` are in the data but not shown.

## Not built yet

Hosting (GitHub Pages), the database, the admin page and login, search, real APKs.

## Preview

Open `index.html` directly, or serve the folder with `python3 -m http.server 8000`.
