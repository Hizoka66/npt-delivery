'use strict';
const PREFIX='delivery-shell:'+self.registration.scope+':';
const CACHE=PREFIX+'v126';const SHELL=['./index.html','./app.css','./config.js','./qr-core.js','./domain.js?v=126','./app.js?v=126','./xlsx.js','./manifest.webmanifest','./jsQR.js','./npt-v116-192.png','./npt-v116-512.png'];
self.addEventListener('install',e=>e.waitUntil(caches.open(CACHE).then(c=>c.addAll(SHELL)).then(()=>self.skipWaiting())));
self.addEventListener('activate',e=>e.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(k=>k.startsWith(PREFIX)&&k!==CACHE).map(k=>caches.delete(k)))).then(()=>self.clients.claim())));
self.addEventListener('fetch',e=>{const u=new URL(e.request.url);if(u.pathname.endsWith('/index2.html'))return;const allowed=SHELL.some(p=>new URL(p,self.registration.scope).pathname===u.pathname);
 if(e.request.method!=='GET'||u.origin!==self.location.origin||(!allowed&&e.request.mode!=='navigate'))return;
 e.respondWith(fetch(e.request).catch(()=>caches.match(e.request).then(r=>r||(e.request.mode==='navigate'?caches.match('./index.html'):Response.error()))));
});
