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

## Uploads: links for now

Firebase Storage needs the paid Blaze plan with a card, so the admin takes **URLs** for
the icon, the screenshots and the APK. The picker buttons are still there; using one
explains that uploads are not available yet and points at the URL field. Nothing is
silently dropped.

One-tap upload later needs either Blaze + a card (Storage, with rules scoped to his uid),
or a free image host for the images plus GitHub release assets for the APK. The form
would gain a real upload button that writes the returned URL into the same fields, so
nothing else on the page changes.

## What is still open

- **Drafts need a read rule.** The admin lists the whole collection; if the rules only
  allow reading `status == "published"` (even for him), the admin falls back to the
  published list and shows a warning instead of the drafts. Adding
  `request.auth.uid == "<his uid>"` to the read condition fixes it.
- The collection currently holds one stray document, `apps/sample`, with only
  `status: published`. It has no name, so the store ignores it. Delete it when convenient.
- Nothing is seeded: the store shows its empty state until he publishes his first app.
- Likes, comments and download counts are not built yet.
