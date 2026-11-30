# App template (internal scaffolding)

Every app built for Mostafa follows these rules. Copy this folder, then:

1. `index.html` - rename `APPNAME` everywhere, set `appId` in `MHAuth.init` to the app's folder name.
2. `sw.js` - set `VERSION` and `RUNTIME` to `<appname>-v1`, and bump both on every deploy.
3. `manifest.webmanifest` - name, short_name, colors. Icons: add 192/512 PNGs as data URIs when no binary upload route is available.
4. Data model: keep the whole app state in one object, save it to `localStorage` under one key, and return it from `getData()`. `applyData(obj)` must restore it and re-render, and be safe to call twice.
5. Call `MHAuth.save()` from the single local save path, and call it again on the `online` event so edits made offline push when the connection returns.
6. Keep the app fully usable signed out: no feature may require an account.

Checklist before publishing: 390px screenshots of every screen, offline open with the network blocked, one write while offline, no console errors, SW version bumped, hub page updated.
