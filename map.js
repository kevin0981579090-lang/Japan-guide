// 地圖：MapLibre GL JS，圖資是 map/*.json（由 Overture Maps／OpenStreetMap 整理，見 build_map.py）
// 每筆資料 [圖層, 等級, 名稱, 幾何…]，幾何是 1e-5 度的 polyline 編碼
const JMap = (() => {
  const THEME = {
    light: { sea: '#a9d8ea', land: '#f6f5f1', wood: '#d3ead0', park: '#c3e6c1', sand: '#f3ead0', edu: '#f0ebe6', comm: '#f4efe2', bld: '#e6e4df', bldEdge: '#d6d3cc',
      road: '#ffffff', roadEdge: '#d5d8dc', main: '#fdeaa8', mainEdge: '#e6cb74', hwy: '#f8c957', hwyEdge: '#d9a02c', rail: '#a3a9b0', shin: '#3b6fb5', metro: '#8f9bd0',
      text: '#3c4650', dim: '#6d7780', halo: '#ffffff', water: '#3d7d98', green: '#3f7d4e', sta: '#2f62a8', route: '#1a73e8', pin: '#ffffff' },
    dark: { sea: '#12303b', land: '#22292f', wood: '#1f3830', park: '#21433a', sand: '#3a372c', edu: '#2b3036', comm: '#302f30', bld: '#2e363d', bldEdge: '#3b444c',
      road: '#3d4750', roadEdge: '#1b2126', main: '#5e5a42', mainEdge: '#27261d', hwy: '#8f7434', hwyEdge: '#2b2413', rail: '#6f7983', shin: '#7fa9e2', metro: '#7e88b8',
      text: '#dde4ea', dim: '#a5b0ba', halo: '#161b1f', water: '#7db8cd', green: '#86c79a', sta: '#9cc3f5', route: '#7ab0ff', pin: '#161b1f' }
  };
  const KIND = { h: ['#6a4fb3', '宿'], s: ['#d0301c', '景'], f: ['#e07a10', '食'], b: ['#1779ba', '買'] };        // 飯店、景點、美食、購物
  const POI = { cv: ['#2f8f5b', '超'], dr: ['#c2407e', '藥'], mu: ['#7a5c3a', '館'], te: ['#7a6a50', '寺'], sh: ['#a0432f', '社'], hi: ['#7a6a50', '跡'], ma: ['#1779ba', '購'], ca: ['#94643a', '咖'], ho: ['#c03a3a', '醫'], sta: ['#2f62a8', '站'], fer: ['#2a7f9e', '港'], apt: ['#4b5a96', '機'], nb: ['#e07a10', '食'], nc: ['#94643a', '咖'], bs: ['#1779ba', '買'], hs: ['#6a4fb3', '宿'] };
  const isDark = () => { const t = document.documentElement.dataset.theme; return t ? t == 'dark' : matchMedia('(prefers-color-scheme:dark)').matches };
  const FC = f => ({ type: 'FeatureCollection', features: f });
  function decode(s) {
    const o = []; let i = 0, y = 0, x = 0;
    const next = () => { let r = 0, b = 0, c; do { c = s.charCodeAt(i++) - 63; r |= (c & 31) << b; b += 5 } while (c >= 32); return r & 1 ? ~(r >> 1) : r >> 1 };
    while (i < s.length) { y += next(); x += next(); o.push([x / 1e5, y / 1e5]) }
    return o;
  }
  function toGeo(rows) {
    const area = [], line = [], pt = [], bld = [];
    for (const [l, k, n, ...g] of rows) {
      if (l == 'road' || l == 'rail' || l == 'stream') line.push({ type: 'Feature', properties: { l, k, n, t: g[1] || 0 }, geometry: { type: 'LineString', coordinates: decode(g[0]) } });
      else if (l == 'bld') bld.push({ type: 'Feature', properties: { h: k || 6 }, geometry: { type: 'Polygon', coordinates: [decode(g[0])] } });
      else if (typeof g[0] == 'number') pt.push({ type: 'Feature', properties: { l, k, n }, geometry: { type: 'Point', coordinates: g } });
      else area.push({ type: 'Feature', properties: { l, k }, geometry: { type: 'Polygon', coordinates: g.map(decode) } });
    }
    return { area: FC(area), line: FC(line), pt: FC(pt), bld: FC(bld) };
  }
  const z = (...a) => ['interpolate', ['exponential', 1.5], ['zoom'], ...a];
  function style(c, on) {
    const L = (id, source, type, filter, paint, layout = {}, min = 0, max = 24) => ({ id, source, type, filter, paint, layout, minzoom: min, maxzoom: max });
    const is = (l, ...k) => k.length ? ['all', ['==', ['get', 'l'], l], ['in', ['get', 'k'], ['literal', k]]] : ['==', ['get', 'l'], l];
    const fill = (l, col, min = 0) => L('a-' + l, 'area', 'fill', is(l), { 'fill-color': col }, {}, min);
    const road = (id, k, col, edge, w, min) => {
      const f = is('road', ...k), lay = { 'line-cap': 'round', 'line-join': 'round' }, ww = (d) => z(...w.flatMap(([a, b]) => [a, b + d]));
      return [L(id + '-e', 'line', 'line', f, { 'line-color': edge, 'line-width': ww(1.6), 'line-opacity': ['case', ['==', ['get', 't'], 1], .35, 1] }, lay, min), L(id, 'line', 'line', f, { 'line-color': col, 'line-width': ww(0), 'line-opacity': ['case', ['==', ['get', 't'], 1], .35, 1] }, lay, min)];
    };
    const halo = { 'text-halo-color': c.halo, 'text-halo-width': 1.4 };
    const text = (id, src, f, col, size, min, max, extra = {}) => L(id, src, 'symbol', f, { 'text-color': col, ...halo }, { 'text-field': ['get', 'n'], 'text-size': size, 'text-max-width': 8, 'text-padding': 4, ...extra }, min, max);
    const layers = [
      { id: 'bg', type: 'background', paint: { 'background-color': c.sea } },
      L('jp', 'jp', 'fill', true, { 'fill-color': c.land }), L('jpl', 'jp', 'line', true, { 'line-color': c.dim, 'line-opacity': .45, 'line-width': .8, 'line-dasharray': [3, 2] }, {}, 0, 10),
      L('box', 'box', 'fill', true, { 'fill-color': c.land }), fill('wood', c.wood), fill('comm', c.comm, 12), fill('edu', c.edu, 12), fill('park', c.park), fill('sand', c.sand), fill('sea', c.sea), fill('water', c.sea),
      L('stream', 'line', 'line', is('stream'), { 'line-color': c.sea, 'line-width': z(12, .8, 16, 4) }, {}, 12),
      L('bld', 'bld', 'fill', true, { 'fill-color': c.bld, 'fill-outline-color': c.bldEdge }, { visibility: on ? 'none' : 'visible' }, 14.5),
      L('jrail', 'jline', 'line', is('road', 0), { 'line-color': c.hwy, 'line-width': z(4, .6, 9, 2) }, {}, 5, 9.5),
      ...road('r6', [6], c.road, c.roadEdge, [[14, .8], [18, 9]], 14), ...road('r5', [5], c.road, c.roadEdge, [[12.5, .5], [15, 3.2], [18, 15]], 12.8), ...road('r4', [4], c.road, c.roadEdge, [[11, .6], [15, 5], [18, 20]], 11.2),
      ...road('r3', [3], c.road, c.roadEdge, [[10, .8], [15, 6.5], [18, 23]], 10.5), ...road('rl', [.5, 1.5, 2.5], c.main, c.mainEdge, [[11, .6], [15, 4], [18, 14]], 11.5), ...road('r2', [2], c.main, c.mainEdge, [[8, .5], [12, 2], [15, 7.5], [18, 26]], 9),
      ...road('r1', [1], c.main, c.mainEdge, [[7, .8], [12, 2.6], [15, 8.5], [18, 28]], 8), ...road('r0', [0], c.hwy, c.hwyEdge, [[7, 1], [12, 3], [15, 9], [18, 28]], 7.5),
      L('rail-m', 'line', 'line', is('rail', 1), { 'line-color': c.metro, 'line-width': z(11, .8, 16, 3), 'line-dasharray': [4, 2] }, {}, 11.5),
      L('rail', 'line', 'line', is('rail', 0, 2), { 'line-color': c.rail, 'line-width': z(8, .7, 13, 1.6, 17, 4) }, {}, 8.5), L('rail-t', 'line', 'line', is('rail', 0, 2), { 'line-color': c.halo, 'line-width': z(13, .8, 17, 2.4), 'line-dasharray': [4, 4] }, {}, 13),
      L('jshin', 'jline', 'line', is('rail', 3), { 'line-color': c.shin, 'line-width': z(4, 1, 9, 2.6) }, {}, 4, 9.5), L('shin', 'line', 'line', is('rail', 3), { 'line-color': c.shin, 'line-width': z(9, 1.6, 16, 5) }, {}, 9.5),
      L('bld3', 'bld', 'fill-extrusion', true, { 'fill-extrusion-color': c.bld, 'fill-extrusion-height': ['get', 'h'], 'fill-extrusion-opacity': .82 }, { visibility: on ? 'visible' : 'none' }, 14),
      L('way-e', 'way', 'line', true, { 'line-color': c.halo, 'line-width': 8, 'line-opacity': .9 }, { 'line-cap': 'round', 'line-join': 'round' }), L('way', 'way', 'line', true, { 'line-color': ['get', 'c'], 'line-width': 4.5, 'line-dasharray': [1, 1.4] }, { 'line-cap': 'round', 'line-join': 'round' }),
      // 導航路線：實線是車，圓點是步行；now 是導航中的這一步
      L('route-e', 'route', 'line', true, { 'line-color': '#ffffff', 'line-width': z(9, 6, 16, 12) }, { 'line-cap': 'round', 'line-join': 'round' }),
      L('route', 'route', 'line', ['==', ['get', 'w'], 0], { 'line-color': ['get', 'c'], 'line-width': z(9, 3.5, 16, 8) }, { 'line-cap': 'round', 'line-join': 'round' }),
      L('route-w', 'route', 'line', ['==', ['get', 'w'], 1], { 'line-color': ['get', 'c'], 'line-width': z(9, 3.5, 16, 7), 'line-dasharray': [.05, 1.5] }, { 'line-cap': 'round', 'line-join': 'round' }),
      L('now', 'now', 'line', true, { 'line-color': '#d0301c', 'line-width': 9, 'line-opacity': .85 }, { 'line-cap': 'round', 'line-join': 'round' }),
      text('t-road', 'line', ['all', ['==', ['get', 'l'], 'road'], ['!=', ['get', 'n'], '']], c.dim, 11.5, 13.5, 24, { 'symbol-placement': 'line', 'symbol-spacing': 420, 'text-max-width': 99 }),
      text('t-rail', 'line', ['all', ['==', ['get', 'l'], 'rail'], ['!=', ['get', 'n'], '']], c.shin, 11, 12.5, 24, { 'symbol-placement': 'line', 'symbol-spacing': 520, 'text-max-width': 99 }),
      text('t-hood', 'pt', is('hood'), c.dim, 12.5, 13, 16.5),
      L('poi', 'pt', 'symbol', ['in', ['get', 'l'], ['literal', ['mu', 'te', 'sh', 'hi', 'ma', 'ca', 'ho', 'cv', 'dr', 'fer', 'apt']]], { 'text-color': c.dim, ...halo }, { 'icon-image': ['concat', 'poi|', ['get', 'l']], 'text-field': ['step', ['zoom'], '', 15.2, ['get', 'n']], 'text-size': 11, 'text-anchor': 'left', 'text-offset': [.95, 0], 'text-optional': true, 'text-max-width': 9, 'icon-padding': 7 }, 14.8),
      L('sta', 'pt', 'symbol', is('sta'), { 'text-color': c.sta, ...halo }, { 'icon-image': 'poi|sta', 'icon-size': z(10, .6, 15, 1), 'text-field': ['step', ['zoom'], '', 11.8, ['get', 'n']], 'text-size': 12, 'text-anchor': 'top', 'text-offset': [0, .7], 'text-optional': true }, 11),
      text('t-city', 'pt', is('city'), c.text, z(8, 12, 13, 16), 8.6, 13.5, { 'symbol-sort-key': ['-', 0, ['get', 'k']] }),
      text('t-jcity', 'jpt', ['all', ['==', ['get', 'l'], 'city'], ['>', ['get', 'k'], 300000]], c.dim, 11.5, 6.2, 8.6, { 'symbol-sort-key': ['-', 0, ['get', 'k']] }), text('t-pref', 'jpt', is('pref'), c.dim, 12, 5.4, 8),
      L('nb', 'nb', 'symbol', true, { 'text-color': c.text, ...halo }, { 'icon-image': ['get', 'i'], 'icon-allow-overlap': true, 'text-field': ['step', ['zoom'], '', 14, ['get', 'n']], 'text-size': 11.5, 'text-anchor': 'left', 'text-offset': [1.15, 0], 'text-optional': true, 'text-max-width': 9 }, 5),
      L('pin', 'pin', 'symbol', true, { 'text-color': c.text, 'text-halo-color': c.halo, 'text-halo-width': 1.8 }, { 'icon-image': ['get', 'i'], 'icon-anchor': 'bottom', 'icon-allow-overlap': true, 'icon-ignore-placement': false, 'text-field': ['get', 'n'], 'text-size': 13, 'text-variable-anchor-offset': ['left', [1.35, -1.35], 'right', [-1.35, -1.35], 'top', [0, .25], 'bottom', [0, -3.1]], 'text-optional': true, 'text-max-width': 8, 'text-justify': 'auto', 'symbol-sort-key': ['get', 'o'], 'symbol-z-order': 'source' })
    ];
    const e = { type: 'geojson', data: FC([]) };
    return { version: 8, sources: Object.fromEntries(['jp', 'box', 'area', 'line', 'bld', 'pt', 'jline', 'jpt', 'way', 'route', 'now', 'nb', 'pin'].map(k => [k, { ...e, ...(k == 'line' || k == 'area' ? { tolerance: .3 } : {}) }])), layers: layers.map(l => { if (l.filter === true) delete l.filter; return l }) };
  }
  // 圖示：用 canvas 畫，圖釘是水滴形，周邊小點是圓角方塊；dot 是清單裡的地點，cl 是擠在一起的好幾個（寫數量）
  function icon(id) {
    const [t, a, b, sel] = id.split('|'), s = 2, cv = document.createElement('canvas'), x = cv.getContext('2d');
    if (t == 'dot' || t == 'cl') {
      const w = t == 'dot' ? 24 : b > 99 ? 38 : b > 9 ? 34 : 30; cv.width = cv.height = w * s; x.scale(s, s); x.fillStyle = POI[a][0]; x.beginPath(); x.arc(w / 2, w / 2, w / 2 - 1.5, 0, 7); x.fill(); x.strokeStyle = '#fff'; x.lineWidth = t == 'dot' ? 1.8 : 2.6; x.stroke();
      x.fillStyle = '#fff'; x.font = `${t == 'dot' ? 700 : 800} ${t == 'dot' ? 13 : 14}px "Noto Sans TC","PingFang TC","Microsoft JhengHei",sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(t == 'dot' ? POI[a][1] : b, w / 2, w / 2 + .8);
    } else if (t == 'poi') {
      cv.width = cv.height = 18 * s; x.scale(s, s); const [col, ch] = POI[a]; x.fillStyle = col; x.beginPath(); x.roundRect(1, 1, 16, 16, a == 'sta' ? 4 : 8); x.fill(); x.strokeStyle = '#fff'; x.lineWidth = 1.4; x.stroke();
      x.fillStyle = '#fff'; x.font = '700 10px "Noto Sans TC","PingFang TC","Microsoft JhengHei",sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(ch, 9, 9.6);
    } else {
      const k = sel ? 1.25 : 1, w = 32 * k, h = 41 * k; cv.width = Math.ceil(w * s); cv.height = Math.ceil(h * s); x.scale(s * k, s * k);
      x.beginPath(); x.arc(16, 15.5, 13.5, Math.PI * .85, Math.PI * .15); x.quadraticCurveTo(25, 28, 16, 39.5); x.quadraticCurveTo(7, 28, 4, 21.6); x.closePath();
      x.fillStyle = /^#/.test(a) ? a : KIND[a][0]; x.fill(); x.strokeStyle = sel ? '#111' : '#fff'; x.lineWidth = 2; x.stroke();
      x.fillStyle = '#fff'; x.font = `800 ${b.length > 1 ? 13 : 15}px "Noto Sans TC","PingFang TC","Microsoft JhengHei",sans-serif`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(b, 16, 16.4);
    }
    return { d: x.getImageData(0, 0, cv.width, cv.height), r: s };
  }
  let map, mark, aimed, box = {}, cur = '', want = '', jp, all, load, dead = false, three = false; const cache = {}, last = { way: FC([]), route: FC([]), now: FC([]), nb: FC([]), pin: FC([]) }, cb = {};
  const set = (k, d) => map.getSource(k)?.setData(d);
  function fillAll() {
    set('jp', jp); if (all) { const g = toGeo(all); set('jline', g.line); set('jpt', g.pt) }
    for (const k in last) set(k, last[k]); if (cur && cache[cur]) show(cur);
  }
  function show(id) {
    cur = id; const g = cache[id], b = box[id]; set('box', FC([{ type: 'Feature', properties: {}, geometry: { type: 'Polygon', coordinates: [[[b[0], b[1]], [b[2], b[1]], [b[2], b[3]], [b[0], b[3]], [b[0], b[1]]]] } }]));
    for (const k of ['area', 'line', 'bld', 'pt']) set(k, g[k]);
  }
  // 地圖中心進到哪一區，就載入哪一區的街道
  async function detail() {
    const c = map.getCenter(); if (map.getZoom() < 7.6) return;
    const id = Object.keys(box).filter(i => c.lng > box[i][0] && c.lng < box[i][2] && c.lat > box[i][1] && c.lat < box[i][3]).sort((a, b) => Math.hypot(c.lng - (box[a][0] + box[a][2]) / 2, c.lat - (box[a][1] + box[a][3]) / 2) - Math.hypot(c.lng - (box[b][0] + box[b][2]) / 2, c.lat - (box[b][1] + box[b][3]) / 2))[0];
    if (!id || id == cur || id == want) return; want = id;
    try { cb.busy?.(true); if (!cache[id]) cache[id] = toGeo(await load(id)); if (want == id) show(id) } catch (e) { console.error(e) } finally { if (want == id) want = ''; cb.busy?.(false) }
  }
  return {
    KIND, POI, isDark, icon, get ok() { return !dead }, get zoom() { return map?.getZoom() },
    init(el, o) {
      ({ box, load } = o); jp = o.jp; all = o.all; Object.assign(cb, o.on);
      try {
        map = new maplibregl.Map({ container: el, style: style(THEME[isDark() ? 'dark' : 'light'], three), center: [136.5, 36], zoom: 4.6, minZoom: 3.5, maxZoom: 18, maxPitch: 65, attributionControl: false, localIdeographFontFamily: '"Noto Sans TC","PingFang TC","Microsoft JhengHei",sans-serif', locale: { 'NavigationControl.ZoomIn': '放大', 'NavigationControl.ZoomOut': '縮小', 'NavigationControl.ResetBearing': '轉回正北' }, cooperativeGestures: false });
      } catch (e) { dead = true; el.innerHTML = '<p class="nomap">這個瀏覽器沒有開啟 WebGL，地圖畫不出來。右側的行程、價格與導航連結仍可使用。</p>'; console.error(e); return }
      map.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), 'bottom-right'); map.addControl(new maplibregl.ScaleControl({ maxWidth: 90 }), 'bottom-left');
      map.on('styleimagemissing', e => { if (!map.hasImage(e.id) && /^(poi|pin|dot|cl)\|/.test(e.id)) { const i = icon(e.id); map.addImage(e.id, i.d, { pixelRatio: i.r }) } });
      map.on('style.load', fillAll); map.on('moveend', detail); map.on('zoomend', () => cb.zoom?.());
      map.on('click', e => { const f = map.queryRenderedFeatures([[e.point.x - 6, e.point.y - 6], [e.point.x + 6, e.point.y + 6]], { layers: ['pin', 'nb', 'poi', 'sta'] })[0]; if (!f) return cb.pick?.(null); if (f.layer.id == 'pin' || f.layer.id == 'nb') cb.pick?.(f.properties.id); else cb.poi?.(f.properties, f.geometry.coordinates) });
      for (const l of ['pin', 'nb', 'poi', 'sta']) { map.on('mouseenter', l, () => map.getCanvas().style.cursor = 'pointer'); map.on('mouseleave', l, () => map.getCanvas().style.cursor = '') }
      const re = () => map.setStyle(style(THEME[isDark() ? 'dark' : 'light'], three), { diff: false });
      matchMedia('(prefers-color-scheme:dark)').addEventListener('change', re); new MutationObserver(re).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
      let ow = 0, oh = 0; new ResizeObserver(() => { const w = el.clientWidth, h = el.clientHeight; if (w == ow && h == oh) return; ow = w; oh = h; const go = map.isMoving() && aimed; if (go) map.stop(); map.resize(); if (go) go() }).observe(el);
    },
    // pins: [{id, ll, k 類別, c 自訂顏色, t 圖釘上的字, n 名稱, sel}]
    pins(a) { last.pin = FC(a.map((p, i) => ({ type: 'Feature', properties: { id: p.id, n: p.n || '', i: `pin|${p.c || p.k}|${p.t ?? KIND[p.k][1]}|${p.sel ? 1 : ''}`, o: p.sel ? -1 : i }, geometry: { type: 'Point', coordinates: [p.ll[1], p.ll[0]] } })).reverse()); if (map?.isStyleLoaded || map) set('pin', last.pin) },
    ways(a) { last.way = FC(a.map(w => ({ type: 'Feature', properties: { c: w.c }, geometry: { type: 'LineString', coordinates: w.p.map(l => [l[1], l[0]]) } }))); if (map) set('way', last.way) },
    // route: [{p 座標, c 顏色, w 步行}]；now: 導航目前這一步；nb: 附近店家
    route(a) { last.route = FC(a.filter(w => w.p.length > 1).map(w => ({ type: 'Feature', properties: { c: w.c, w: w.w ? 1 : 0 }, geometry: { type: 'LineString', coordinates: w.p.map(l => [l[1], l[0]]) } }))); if (map) set('route', last.route) },
    now(p) { last.now = FC(p?.length > 1 ? [{ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: p.map(l => [l[1], l[0]]) } }] : []); if (map) set('now', last.now) },
    nb(a) { last.nb = FC(a.map(p => ({ type: 'Feature', properties: { id: p.id, n: p.n, i: p.i }, geometry: { type: 'Point', coordinates: [p.ll[1], p.ll[0]] } }))); if (map) set('nb', last.nb) },
    // 導航視角：箭頭在畫面下方，前進方向朝上
    cam(ll, b, zoom = 17) { aimed = null; if (map) map.easeTo({ center: [ll[1], ll[0]], bearing: b, zoom, pitch: 55, offset: [0, map.getContainer().clientHeight * .16], duration: matchMedia('(prefers-reduced-motion:reduce)').matches ? 0 : 700 }) },
    me(ll, b) {
      if (!map) return; if (!ll) { mark?.remove(); mark = null; return }
      if (!mark) { const e = document.createElement('div'); e.innerHTML = '<svg width="44" height="44" viewBox="0 0 44 44"><circle cx="22" cy="22" r="20" fill="#1a73e8" fill-opacity=".22"/><path d="M22 6 33 34 22 28 11 34Z" fill="#1a73e8" stroke="#fff" stroke-width="2.5" stroke-linejoin="round"/></svg>'; e.style.lineHeight = 0; mark = new maplibregl.Marker({ element: e, rotationAlignment: 'map', pitchAlignment: 'map' }) }
      mark.setLngLat([ll[1], ll[0]]).setRotation(b || 0).addTo(map);
    },
    fit(a, max = 14, pad) {
      if (!map || !a.length) return; aimed = () => this.fit(a, max, pad); map.stop(); map.resize(); const x = a.map(l => l[1]), y = a.map(l => l[0]), w = map.getContainer().clientWidth, h = map.getContainer().clientHeight, still = matchMedia('(prefers-reduced-motion:reduce)').matches;
      map.fitBounds([[Math.min(...x), Math.min(...y)], [Math.max(...x), Math.max(...y)]], { padding: pad || { top: Math.min(150, h * .42), bottom: Math.min(60, h * .14), left: Math.min(60, w * .12), right: Math.min(110, w * .2) }, maxZoom: max, duration: still ? 0 : 700, pitch: three ? 55 : 0, bearing: three ? map.getBearing() : 0 });
    },
    fly(ll, zoom) { aimed = () => this.fly(ll, zoom); if (map) map.easeTo({ center: [ll[1], ll[0]], offset: [0, map.getContainer().clientHeight < 420 ? -70 : 0], zoom: Math.max(map.getZoom(), zoom || 15), duration: matchMedia('(prefers-reduced-motion:reduce)').matches ? 0 : 600 }) },
    tilt() { three = !three; if (!map) return three; map.setLayoutProperty('bld3', 'visibility', three ? 'visible' : 'none'); map.setLayoutProperty('bld', 'visibility', three ? 'none' : 'visible'); map.easeTo({ pitch: three ? 55 : 0, bearing: three ? -15 : 0, zoom: three ? Math.max(map.getZoom(), 15.3) : map.getZoom() }); aimed = null; return three },
    search(q) { return cur && cache[cur] ? cache[cur].pt.features.filter(f => ['sta', 'ma', 'mu', 'te', 'hi', 'fer', 'apt', 'cv', 'dr'].includes(f.properties.l) && f.properties.n.toLowerCase().includes(q)).sort((a, b) => (b.properties.l == 'sta') - (a.properties.l == 'sta')).map(f => ({ ...f.properties, ll: [f.geometry.coordinates[1], f.geometry.coordinates[0]] })) : [] },
    // 一整區的某幾類地點（超商、藥妝）
    async pois(id, ks) { cache[id] ||= toGeo(await load(id)); return cache[id].pt.features.filter(f => ks.includes(f.properties.l) && f.properties.n).map(f => ({ l: f.properties.l, n: f.properties.n, ll: [f.geometry.coordinates[1], f.geometry.coordinates[0]] })) },
    raw: () => map
  };
})();
