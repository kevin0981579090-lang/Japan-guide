// 連外版專用：把底圖換成真正的 Google 地圖，並顯示 Google 的評分、評論與照片。
// 需要 config.js 的 window.GKEY；金鑰失效、到期或載入失敗時，會自動退回本站自己畫的地圖。
// Google 的評論與照片只即時顯示，不儲存；localStorage 只記地點編號（place ID）。
if (window.GKEY) (() => {
  const $ = i => document.getElementById(i), J = Object.create(null), S = { pins: [], ways: [], route: [], now: null, nb: [] }, D = { pins: [], ways: [], route: [], now: [], nb: [] }, urls = {};
  const mem = (k, v) => { try { if (v === undefined) return localStorage.getItem(k); localStorage.setItem(k, v) } catch { return null } };
  let map, me, cb = {}, on = mem('gmap') != '0', dead = false, seen = 0, wait = [];
  const L = l => ({ lat: l[0], lng: l[1] }), live = () => on && map && !dead, still = () => matchMedia('(prefers-reduced-motion:reduce)').matches;
  for (const f of ['init', 'pins', 'ways', 'route', 'now', 'nb', 'cam', 'me', 'fit', 'fly', 'tilt', 'search']) J[f] = JMap[f].bind(JMap);

  // 圖示沿用本站地圖的圖釘
  function icon(id) {
    if (!urls[id]) { const { d, r } = JMap.icon(id), c = document.createElement('canvas'); c.width = d.width; c.height = d.height; c.getContext('2d').putImageData(d, 0, 0); urls[id] = [c.toDataURL(), d.width / r, d.height / r] }
    const [url, w, h] = urls[id], pin = id.startsWith('pin'); return { url, scaledSize: new google.maps.Size(w, h), anchor: new google.maps.Point(w / 2, pin ? h : h / 2), labelOrigin: new google.maps.Point(w / 2, h + 8) };
  }
  const wipe = k => { D[k].forEach(x => x.setMap(null)); D[k] = [] };
  const line = (p, o) => new google.maps.Polyline({ map, path: p.map(L), clickable: false, ...o });
  const draw = {
    pins() { wipe('pins'); D.pins = S.pins.map((p, i) => { const m = new google.maps.Marker({ map, position: L(p.ll), title: p.n || '', zIndex: p.sel ? 999 : 300 - i, icon: icon(`pin|${p.c || p.k}|${p.t ?? JMap.KIND[p.k][1]}|${p.sel ? 1 : ''}`) }); m.addListener('click', () => cb.pick?.(p.id)); return m }); names() },
    nb() { wipe('nb'); D.nb = S.nb.map(p => { const m = new google.maps.Marker({ map, position: L(p.ll), title: p.n, zIndex: 100, icon: icon(p.i) }); m.addListener('click', () => cb.pick?.(p.id)); return m }); names() },
    ways() { wipe('ways'); D.ways = S.ways.map(w => line(w.p, { strokeColor: w.c, strokeOpacity: .75, strokeWeight: 4, zIndex: 5 })) },
    route() {
      wipe('route'); for (const w of S.route.filter(w => w.p.length > 1)) {
        if (w.w) D.route.push(line(w.p, { strokeOpacity: 0, zIndex: 12, icons: [{ icon: { path: google.maps.SymbolPath.CIRCLE, scale: 3.6, fillColor: w.c, fillOpacity: 1, strokeColor: '#fff', strokeWeight: 1.2 }, offset: '0', repeat: '12px' }] }));
        else D.route.push(line(w.p, { strokeColor: '#fff', strokeOpacity: 1, strokeWeight: 9, zIndex: 10 }), line(w.p, { strokeColor: w.c, strokeOpacity: 1, strokeWeight: 5.5, zIndex: 11 }));
      }
    },
    now() { wipe('now'); if (S.now?.length > 1) D.now = [line(S.now, { strokeColor: '#d0301c', strokeOpacity: .85, strokeWeight: 8, zIndex: 14 })] }
  };
  // 店名：依目前縮放，會疊在一起的就先不寫，放大後才出現
  function names() {
    if (!live()) return; const z = map.getZoom() || 10, k = 256 * 2 ** z, box = [], xy = l => [(l[1] + 180) / 360 * k, (.5 - Math.asinh(Math.tan(l[0] * Math.PI / 180)) / 2 / Math.PI) * k];
    for (const [s, d, dot] of [[S.pins, D.pins, 0], [S.nb, D.nb, 1]]) s.map((p, i) => [p, d[i]]).sort((a, b) => !!b[0].sel - !!a[0].sel).forEach(([p, m]) => {
      if (!m) return; const [x, y] = xy(p.ll), w = Math.min(130, (p.n || '').length * 12.5) / 2 + 3, y0 = y + (dot ? 14 : 1), b = [x - w, y0, x + w, y0 + 17], ok = p.n && (!dot || z >= 15.5) && (p.sel || !box.some(c => b[0] < c[2] && b[2] > c[0] && b[1] < c[3] && b[3] > c[1]));
      if (ok) box.push(b); const t = ok ? p.n : ''; if ((m.getLabel()?.text || '') != t) m.setLabel(ok ? { text: p.n, className: 'gml', fontSize: dot ? '12px' : '12.5px', fontWeight: '700', color: '#17333a' } : null);
    });
  }
  const oz = Object.getOwnPropertyDescriptor(JMap, 'zoom').get;
  Object.defineProperty(JMap, 'zoom', { get: () => live() ? map.getZoom() - 1 : oz() });
  for (const k in draw) JMap[k] = a => { S[k] = a; J[k](a || (k == 'now' ? null : [])); if (live()) draw[k]() };

  // 本站地圖的縮放比 Google 小 1 級
  JMap.fit = (a, max = 14, pad) => {
    seen = [a, max, pad]; if (!live()) return J.fit(a, max, pad); if (!a.length) return; const b = new google.maps.LatLngBounds(); a.forEach(l => b.extend(L(l)));
    if (map.getTilt() && !three) map.moveCamera({ tilt: 0, heading: 0 }); if (b.getNorthEast().equals(b.getSouthWest())) { map.setCenter(L(a[0])); return map.setZoom(max + 1) }
    const h = $('mapbox').clientHeight, w = $('mapbox').clientWidth; map.fitBounds(b, pad || { top: Math.min(150, h * .3), bottom: Math.min(60, h * .14), left: Math.min(60, w * .12), right: Math.min(110, w * .2) });
    google.maps.event.addListenerOnce(map, 'idle', () => { if (map.getZoom() > max + 1) map.setZoom(max + 1) });
  };
  JMap.fly = (l, z) => { if (!live()) return J.fly(l, z); map.panTo(L(l)); map.setZoom(Math.max(map.getZoom() || 0, (z || 15) + 1)) };
  JMap.cam = (l, b, z = 17) => { if (!live()) return J.cam(l, b, z); map.moveCamera({ center: L(l), heading: b, tilt: 45, zoom: z + 1 }); JMap.me(l, b) };
  JMap.me = (l, b) => {
    J.me(l, b); if (!map || dead) return; if (!l) { me?.setMap(null); me = null; if (live() && !three) map.moveCamera({ tilt: 0, heading: 0 }); return }
    const vec = map.getRenderingType?.() == 'VECTOR'; me ||= new google.maps.Marker({ map, zIndex: 2000, clickable: false }); me.setPosition(L(l));
    me.setIcon({ path: 'M0 -14 10 12 0 6 -10 12Z', scale: 1.25, fillColor: '#1a73e8', fillOpacity: 1, strokeColor: '#fff', strokeWeight: 2.5, rotation: (b || 0) - (vec ? map.getHeading() || 0 : 0) });
  };
  let three = false;
  JMap.tilt = () => { if (!live()) return J.tilt(); three = !three; map.moveCamera({ tilt: three ? 55 : 0, heading: three ? -15 : 0, zoom: three ? Math.max(map.getZoom(), 17) : map.getZoom() }); return three };
  Object.defineProperty(JMap, 'ok', { get: () => true });

  function face() { // 切換兩種底圖
    const g = live(); $('app').toggleAttribute('data-g', !!g); const b = $('gsw'); if (b) { b.hidden = dead || !map; b.textContent = g ? '改看簡易地圖' : '改看 Google 地圖' }
  }
  function fail(why) {
    if (dead) return; dead = true; console.warn('Google 地圖無法使用，改用本站地圖。', why || ''); face(); $('gmap')?.remove(); $('gsw')?.remove(); if (seen) J.fit(...seen);
    const t = document.querySelector('.attr'); if (t && !t.dataset.f) { t.dataset.f = 1; t.insertAdjacentHTML('afterbegin', 'Google 地圖目前無法使用，已改用簡易地圖。') } wait.splice(0).forEach(f => f(false));
  }
  window.gm_authFailure = () => fail('金鑰沒有通過');

  JMap.init = (el, o) => {
    J.init(el, o); cb = o.on; el.insertAdjacentHTML('afterend', '<div id="gmap"></div><button id="gsw" hidden></button>');
    $('gsw').onclick = () => { on = !on; mem('gmap', on ? '1' : '0'); face(); if (live()) for (const k in draw) draw[k](); if (seen) JMap.fit(...seen) };
    const s = document.createElement('script'); s.async = true; s.onerror = () => fail('載入失敗'); window.__gmReady = start;
    s.src = 'https://maps.googleapis.com/maps/api/js?' + new URLSearchParams({ ...(window.GKEY == 'dev' ? {} : { key: window.GKEY }), v: 'weekly', loading: 'async', language: 'zh-TW', callback: '__gmReady' }); document.head.append(s);
  };
  async function start() {
    try {
      await google.maps.importLibrary('maps'); await google.maps.importLibrary('marker'); if (dead) return;
      map = new google.maps.Map($('gmap'), { center: { lat: 36, lng: 136.5 }, zoom: 5, minZoom: 4, colorScheme: JMap.isDark() ? 'DARK' : 'LIGHT', renderingType: 'VECTOR', gestureHandling: 'greedy', mapTypeControl: false, fullscreenControl: false, cameraControl: false, zoomControl: true, streetViewControl: true, clickableIcons: true, tiltInteractionEnabled: true, headingInteractionEnabled: true });
      let lz = 0; map.addListener('idle', () => { if (!live() || Math.abs(map.getZoom() - lz) < .05) return; lz = map.getZoom(); cb.zoom?.(); names() });
      // 點 Google 地圖上的店家：用本站的卡片顯示，可以直接看路線
      map.addListener('click', e => { if (!e.placeId) return cb.pick?.(null); e.stop(); const l = [e.latLng.lat(), e.latLng.lng()]; spot(e.placeId, l) });
      face(); if (live()) { for (const k in draw) draw[k](); if (seen) JMap.fit(...seen) }
      google.maps.importLibrary('places').then(() => wait.splice(0).forEach(f => f(true)), fail);
    } catch (e) { fail(e) }
  }
  const places = () => dead ? Promise.resolve(false) : customElements.get('gmp-place-details') ? Promise.resolve(true) : new Promise(r => wait.push(r));
  const el = (t, o = {}, ...k) => { const e = document.createElement(t); Object.assign(e, o); e.append(...k); return e };
  const paint = e => { e.style.colorScheme = JMap.isDark() ? 'dark' : 'light'; return e };
  function details(id) { // Google 的地點資訊：評分、評論、照片、營業時間
    const r = el('gmp-place-details-place-request'); r.setAttribute('place', id); const d = paint(el('gmp-place-details', {}, r, el('gmp-place-all-content')));
    d.addEventListener('gmp-error', () => d.replaceWith(el('p', { className: 'dim', textContent: 'Google 的資料載入失敗，請改點「Google 評論」連結。' }))); return d;
  }
  function spot(id, l) {
    cb.poi?.({ n: '地圖上選的地點', l: '', u: `https://www.google.com/maps/search/?api=1&query=${l.join(',')}&query_place_id=${encodeURIComponent(id)}` }, [l[1], l[0]]); const c = $('card'); if (c.hidden) return;
    const b = el('div', { className: 'gpd' }); c.append(b); places().then(ok => ok ? b.append(details(id)) : b.remove());
  }
  const dist = (a, p) => Math.hypot((a[0] - p.lat()) * 111, (a[1] - p.lng()) * 111 * Math.cos(a[0] * Math.PI / 180));
  function find(q, l, n, r) { // 文字搜尋，結果由 Google 元件顯示
    const t = el('gmp-place-text-search-request'); t.textQuery = q; t.maxResultCount = n; t.locationBias = { center: L(l), radius: r };
    const s = paint(el('gmp-place-search', {}, t, el('gmp-place-all-content'))); s.selectable = true; return s;
  }
  let hits = []; const clear = () => { hits.forEach(m => m.setMap(null)); hits = [] };
  window.GM = {
    get on() { return !dead },
    // 詳細視窗：找出同一個地點，再顯示完整資訊
    place(p, box) {
      if (!box) return; places().then(ok => {
        if (!ok) return box.remove(); const key = 'gpid:' + p.id, old = mem(key); if (old) return box.append(details(old));
        const s = find((p.ja || p.j || p.n) + (p.addr ? ' ' + p.addr : ''), p.ll, 1, 800), no = x => s.replaceWith(el('p', { className: 'dim', textContent: x === 1 ? '在 Google 找不到同一個地點，請點「Google 評論」連結確認。' : 'Google 的資料載入失敗，請改點「Google 評論」連結。' }));
        s.addEventListener('gmp-error', no); s.addEventListener('gmp-load', () => { const g = s.places?.[0]; if (!g || g.location && dist(p.ll, g.location) > (p.c == 's' ? 4 : 1)) return no(1); mem(key, g.id); s.replaceWith(details(g.id)) }); box.append(s);
      });
    },
    // 搜尋框：直接在 Google 找任何店家
    search(q) {
      const c = $('card'), m = live() && map.getCenter(), l = m ? [m.lat(), m.lng()] : seen?.[0]?.[0] || [35.68, 139.76]; clear(); cb.pick?.(null); c.hidden = false; c.className = 'noimg';
      const h = el('div', {}, el('h3', { textContent: `Google 搜尋「${q}」` }), el('small', { textContent: '點一家看評論與路線' })), x = el('button', { className: 'x', textContent: '×' }), b = el('div', { className: 'gpd' }); x.dataset.act = 'card'; x.setAttribute('aria-label', '關閉'); c.replaceChildren(h, b, x);
      places().then(ok => {
        if (!ok) return b.append(el('p', { className: 'dim', textContent: 'Google 搜尋目前無法使用。' })); const s = find(q, l, 8, 3000); b.append(s);
        s.addEventListener('gmp-error', () => s.replaceWith(el('p', { className: 'dim', textContent: 'Google 搜尋失敗，請稍後再試。' })));
        s.addEventListener('gmp-load', () => { if (!live()) return; const B = new google.maps.LatLngBounds(); hits = (s.places || []).filter(g => g.location).map((g, i) => { B.extend(g.location); const k = new google.maps.Marker({ map, position: g.location, zIndex: 900, icon: icon(`pin|#1a73e8|${i + 1}|`) }); k.addListener('click', () => pick(g)); return k }); if (hits.length) map.fitBounds(B, 80) });
        const pick = g => { clear(); const p = [g.location.lat(), g.location.lng()]; spot(g.id, p); JMap.fly(p, 16) }; s.addEventListener('gmp-select', e => pick(e.place));
      });
    },
    // 路線的起點、終點：在 Google 找任何地點
    find(q, l, box, cb) {
      const no = x => box.replaceChildren(el('p', { className: 'dim', textContent: x })); no('Google 搜尋中…'); places().then(ok => {
        if (!ok) return no('Google 搜尋目前無法使用。'); const s = find(q, l, 10, 20000); s.addEventListener('gmp-error', () => no('Google 搜尋失敗，請稍後再試。')); s.addEventListener('gmp-load', () => { box.querySelector('p')?.remove(); if (!s.places?.length) no('Google 也找不到，換個關鍵字試試。') });
        s.addEventListener('gmp-select', e => { const g = e.place?.location; if (g) cb([g.lat(), g.lng()]) }); box.append(s);
      });
    },
    clear
  };
})();
