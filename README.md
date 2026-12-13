# OSAID Store — static front end (design round, no backend)

Two surfaces over one dataset: the public store and a private admin. No build step,
no framework, no webfonts, no external requests.

```
index.html      public store
styles.css      store styling
app.js          renders the grid and the app page from the data
data/apps.js    the app records
data/auth.js    the admin password hash (prototype only)
auth-lib.js     password check, unlock flag, password change
unlock.js       the 15-tap gesture and the password sheet on the store
admin.html      private admin (noindex, never linked from the store)
admin.css       admin styling (also loaded on demand by the store's password sheet)
admin.js        gate, app list, add/edit form, password change
```

## Reaching the admin

There is no button and no link anywhere on the store. Tapping the word **OSAID Store**
in the store header 15 times opens a password sheet. The correct password opens
`admin.html`.

- No visible feedback at all: no line, no counter, no colour change. The word looks
  exactly like plain text while it is being tapped. The only feedback is a short
  vibration in his hand, which nobody watching can see.
- The count resets after 3.5 seconds without a tap, so a stray hand opens nothing.
- `admin.html` also asks for the password if it is opened directly. Unlocking lasts
  for the browser tab session, so moving around inside the admin does not re-prompt.

**Demo password: `osaid2026`** — change it from الإعدادات → تغيير كلمة السر.

## How the password is stored right now

`data/auth.js` holds a SHA-256 hash of the password, not the password itself. The check
runs in the browser (`auth-lib.js`). Changing the password writes a new hash to this
browser's `localStorage`, so the new password works on that device only; the file's
default stays the same everywhere else.

This is a curtain, not a lock. Anyone who opens the files can read the code and the
hash, and the app data is public anyway. With a backend the password is verified on the
server, no hash ships to the browser, the admin page is only served to a signed-in
session, and password reset happens by email.

## The app record

One object per app, the shape the admin writes and the database will serve. No colours,
no formatted strings: every presentation decision is made in `app.js` from these fields.

| field | type | set by | notes |
|---|---|---|---|
| `id` | string | auto (slug from name) | used in `#/app/<id>` |
| `name` | string | admin | Latin or Arabic, rendered in its own direction |
| `tagline` | string | admin | one line, clamped to two |
| `description` | string | admin | app page only |
| `whatsNew` | string[] | admin | one line per change |
| `iconUrl` | string | admin (upload) | empty = placeholder monogram tile |
| `screenshots` | string[] | admin (uploads) | empty = no strip, no image requests |
| `apkUrl` | string | admin (upload) | empty = button does nothing |
| `version` | string | admin | `"1.4"` |
| `sizeBytes` | number | computed from the APK | UI formats to `42 MB` |
| `updatedAt` | string | set on save | ISO date, UI formats to `10 ديسمبر` |
| `published` | boolean | admin (switch) | `false` = draft, hidden from the store |
| `likes`, `downloads` | number | backend | 0 for now, not displayed |

The public store renders records where `published !== false`. The admin renders all of
them with a published/draft pill. That single flag is the "only he publishes" hook.

## Screenshots on the app page

A horizontal strip that scrolls sideways (CSS scroll-snap), each image 250 px tall and
keeping its own aspect ratio, so portrait and landscape both look right. The next image
peeks in at the edge as the cue. Images are lazy. An app with no screenshots draws
nothing and requests nothing.

## What is placeholder

- All five app records: names, taglines, descriptions, versions, sizes, dates, notes.
- Icons are monogram tiles; the three Rusty City screenshots are generated frames.
- Download links go nowhere.
- The admin's save and delete only change the in-memory list: reload the page and
  everything returns to `data/apps.js`. No upload is stored anywhere.
- The password, as described above.
- The admin shows a demo draft (`Rusty City 2`) so both states are visible.

## Not built yet

Hosting, the database, real authentication, file storage for icons/screenshots/APKs,
likes, comments, download counts, search.

## Preview

Serve the folder (`python3 -m http.server 8000`) or open `index.html` directly. The
password check needs a secure context: https or localhost, or `file://` in Chrome.
