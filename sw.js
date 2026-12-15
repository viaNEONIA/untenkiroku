const CACHE='mileage-v2';
const FILES=['./','./index.html','./style.css','./app.js','./core.js','./manifest.webmanifest','./icons/icon-192.png','./icons/icon-512.png','./ocr/tesseract.min.js','./ocr/worker.min.js','./ocr/tesseract-core-lstm.js','./ocr/tesseract-core-lstm.wasm','./ocr/eng.traineddata.gz'];
self.addEventListener('install',e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(FILES)).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith('mileage-')&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{if(e.request.method!=='GET'||new URL(e.request.url).origin!==location.origin)return;e.respondWith(caches.open(CACHE).then(async c=>{const hit=await c.match(e.request);if(hit)return hit;try{return await fetch(e.request)}catch(err){if(e.request.mode==='navigate')return c.match('./index.html');throw err}}))});
