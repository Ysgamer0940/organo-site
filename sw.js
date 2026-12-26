// ORGANO service worker: makes the app work offline.
// Strategy: try the network first (so you always get your newest files),
// and fall back to the saved copy when there is no internet.
// If you add a NEW page or script, add its name to FILES below.

const CACHE = "organo-v1";

const FILES = [
    "./", "index.html", "manifest.json", "style.css", "script.js",
    "compounds.html", "functional-groups.html",
    "molecule.html", "molecule.js",
    "molecule-3d.html", "molecules3d.js", "viewer3d.js",
    "builder.html", "builder.js",
    "builder3d.html", "builder3d.js", "chem-engine.js", "symmetry.js",
    "quiz.html", "quiz.js",
    "progress.html", "progress.js",
    "lib/three.min.js", "lib/OrbitControls.js",
    "icons/icon-192.png", "icons/icon-512.png", "icons/icon-maskable-512.png"
];

self.addEventListener("install", event => {
    event.waitUntil(
        caches.open(CACHE).then(cache =>
            // add files one by one so one missing file cannot break the install
            Promise.all(FILES.map(file => cache.add(file).catch(() => {})))
        ).then(() => self.skipWaiting())
    );
});

self.addEventListener("activate", event => {
    event.waitUntil(
        caches.keys()
            .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
            .then(() => self.clients.claim())
    );
});

self.addEventListener("fetch", event => {
    if (event.request.method !== "GET") return;

    const url = new URL(event.request.url);
    if (url.origin !== location.origin) return;

    event.respondWith(
        fetch(event.request)
            .then(response => {
                const copy = response.clone();
                caches.open(CACHE).then(cache => cache.put(event.request, copy));
                return response;
            })
            .catch(() => caches.match(event.request).then(saved => saved || caches.match("index.html")))
    );
});
