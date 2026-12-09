/* laqta beta — pass-through only. The live service worker is scoped at
   /apps/laqta/ and would otherwise answer beta requests from its cache,
   which would hide exactly the kind of bug beta exists to catch.
   This worker caches nothing and never intercepts a request. */
self.addEventListener("install", function (e) { self.skipWaiting(); });
self.addEventListener("activate", function (e) { e.waitUntil(self.clients.claim()); });
