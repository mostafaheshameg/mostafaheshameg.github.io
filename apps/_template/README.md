# App template (internal scaffolding)

Every app built for Mostafa follows these rules. Copy this folder, then:

1. `index.html` - rename `APPNAME` everywhere, set `appId` in `MHAuth.init` to the app's folder name.
2. `sw.js` - set `VERSION` and `RUNTIME` to `<appname>-v1`, and bump both on every deploy.
3. `manifest.webmanifest` - name, short_name, colors. Icons: add 192/512 PNGs as data URIs when no binary upload route is available.
4. Data model: keep the whole app state in one object, save it to `localStorage` under one key, and return it from `getData()`. `applyData(obj)` must restore it and re-render, and be safe to call twice.
5. Call `MHAuth.save()` from the single local save path, and call it again on the `online` event so edits made offline push when the connection returns.
6. Keep the app fully usable signed out: no feature may require an account.

## Rights protection (every app, from the first commit)

- Footer on every page: `<footer class="site-foot"><span dir="ltr">© 2026 Mostafa Hesham, all rights reserved</span><a href="#/terms">الشروط والخصوصية</a></footer>`
- `LICENSE` file in the app's repo (root repo already carries one) plus the copyright line at the top of `index.html`.
- A short Arabic terms and privacy page at `#/terms`: copyright line, what data is stored, account (optional, Firebase) if used, the app's own external services only, ads only if the app shows ads, how to delete your data, and terms (free for personal use, no copying the design or code without written permission, provided as is).
- Author metadata: `<meta name="author" content="Mostafa Hesham">`, `<meta name="copyright" ...>` and the `author` field in the manifest.
- No AI or assistant branding anywhere in the UI, code comments or metadata.

Checklist before publishing: 390px screenshots of every screen, offline open with the network blocked, one write while offline, no console errors, SW version bumped, hub page updated, rights footer and `#/terms` present on every screen.
