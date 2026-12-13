# OSAID Store

Two surfaces over one Firestore collection: a public store anyone can read, and a
private admin only he can write to. No build step, no framework, no webfonts.

```
index.html          public store
styles.css          store styling + shared tokens
app.js              store: reads published apps from Firestore over REST, renders grid and app page
unlock.js           the silent 15-tap gesture on the store header
firebase-config.js  the Firebase web config (public by design) + collection name
admin.html          private admin (noindex, never linked from the store)
admin.css           admin styling
admin.js            admin: Firebase Auth sign-in, Firestore reads/writes, password change
assets/shots/       the three sample screenshots (placeholders)
```

## Hosting

GitHub Pages, repository root, at `https://osaidstore.github.io/` (that origin is the one
authorized in Firebase Auth). The pages must be served over http(s): opening them from
`file://` will not work, because the store calls Firestore cross-origin and the admin
loads its SDK as a module.

## The public store (no SDK)

`app.js` sends one POST to `…/documents:runQuery` with a structured query filtered on
`status == "published"`. The filter is required: Firestore rejects an unfiltered list
against these rules. No Firebase SDK is loaded on this page, so a visit costs one small
JSON request (plus its CORS preflight) instead of ~120 KB of SDK.

- Skeleton cards while loading, a clear empty state, and an error state with a retry
  button if the request fails or takes more than 12 seconds.
- Results are sorted newest first by `updatedAt`. A document with no `name` is skipped,
  so a half-written record cannot show up as a blank card.
- The app page (`#/app/<id>`) is a hash route in the same file, so it needs no server
  rewrite rules.

## The admin

Reached only by tapping the **OSAID Store** word in the store header 15 times. There is
no visible feedback at all (no line, no counter, no colour change); the only feedback is
a short vibration, and the count resets after 3.5 seconds without a tap. The 15th tap
opens `admin.html`, which asks for his email and password and signs in with Firebase Auth.

Inside: his apps with a green **منشور** or amber **مسودة** pill, an add/edit form, and
settings for changing the password (real Firebase password change, with re-authentication)
and signing out. Saving writes straight to Firestore; deleting removes the document.

The Firebase SDK (v11.6.0, modular) is loaded only by `admin.js`.

## The record

One document per app in `apps`, id = slug of the name.

| field | type | notes |
|---|---|---|
| `name` | string | required; a document without one is ignored by the store |
| `tagline` | string | one line under the name |
| `description` | string | app page |
| `whatsNew` | string[] | one entry per line in the form |
| `iconUrl` | string | URL of an uploaded icon; empty = monogram tile |
| `screenshots` | string[] | URLs, in display order |
| `apkUrl` | string | download URL |
| `version` | string | `"1.4"` |
| `sizeBytes` | number | typed in MB in the form, stored as bytes |
| `updatedAt` | string | ISO date, set on save |
| `status` | string | `"published"` or `"draft"` — the field the rules read |
| `likes`, `downloads` | number | carried in the record, not displayed yet |

## Uploads

Pictures and APKs go from his phone straight into the repo that serves the site, through
GitHub's Contents API. No Storage, no third party, no server.

- **Pictures** are resized in the browser before they leave the phone (icon to 512 px,
  screenshots to 900 px, JPEG) and written to `assets/uploads/`. A 3 MB camera photo
  becomes about 150 KB.
- **APKs** are written to `apps/`. The Contents API takes base64, so the request body is
  about a third larger than the file, and GitHub warns above 50 MB per file and blocks
  at 100 MB. The form caps direct upload at 70 MB and says so plainly; above that the
  URL field is the way.
- Every upload shows the file name, a percentage, megabytes done of total, and a cancel
  button. The APK box also carries one amber line above the bar: stay on Wi-Fi for big
  files, and closing the page cancels the upload. A failure keeps the file selected and offers a retry, with a message for each
  case: bad token, no write permission, too big, connection dropped.
- The stored URL is the Pages URL (`https://osaidstore.github.io/…`). GitHub rebuilds
  Pages after the commit, so a fresh file answers 404 for up to about a minute; the form
  says that next to the finished upload.
- The URL field beside every upload stays, for anything he already has a link to.

### Where the token lives

Not in the repo, not in the page, not in `localStorage`. The admin reads it after the
Firebase sign-in from one Firestore document, `config/github`, field `token`, and keeps
it in memory for that page session only. It is sent only to `api.github.com`.

The rule that makes this safe, and that the Firebase side owns:

```
match /config/{docId} {
  allow get: if request.auth != null && request.auth.uid == "<his uid>";
  allow list, write: if false;
}
```

`get` and not `read`: `read` includes `list`, which would let a signed-in session
enumerate the collection.

If the document is missing or unreadable, the form says uploading is off and every URL
field still works, so a broken token never blocks publishing.

## What is still open

- **Uploads need the `config/github` document** described above, and the rule beside it.
- **Drafts need a read rule.** The admin lists the whole collection; if the rules only
  allow reading `status == "published"` (even for him), the admin falls back to the
  published list and shows a warning instead of the drafts. Adding
  `request.auth.uid == "<his uid>"` to the read condition fixes it.
- The collection currently holds one stray document, `apps/sample`, with only
  `status: published`. It has no name, so the store ignores it. Delete it when convenient.
- Nothing is seeded: the store shows its empty state until he publishes his first app.
- Likes, comments and download counts are not built yet.
