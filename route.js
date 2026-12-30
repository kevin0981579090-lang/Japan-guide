// 路線計算：全部在瀏覽器裡算，不連任何外部服務
// 路網來自 nav/<區>.json（build_nav.py 由 OpenStreetMap／Overture 與 station_database 整理）
// 步行、單車、計程車走道路網的最短時間；電車走車站順序圖。時間與票價都是估計值
const Route = (() => {
  const U = 1.11195, CELL = 250, nets = {}, memo = new Map();      // 座標單位 1e-5 度，約 1.11 公尺
  const tick = () => new Promise(r => setTimeout(r));
  function dec(s) {
    const o = []; let i = 0, y = 0, x = 0;
    const next = () => { let r = 0, b = 0, c; do { c = s.charCodeAt(i++) - 63; r |= (c & 31) << b; b += 5 } while (c >= 32); return r & 1 ? ~(r >> 1) : r >> 1 };
    while (i < s.length) { y += next(); x += next(); o.push(y, x) }
    return o;
  }
  // 道路等級：0 高速 1 國道 2 主要 3 次要 4 三級 5 街道 6 行人徒步 7 步道 8 樓梯 9 巷道；速度為公尺／秒
  const SPD = { walk: [0, 1.15, 1.25, 1.25, 1.25, 1.25, 1.25, 1.2, .6, 1.2], bike: [0, 3.2, 3.6, 3.6, 3.6, 3.4, 2, 2.4, 0, 2.6], car: [16.7, 9.4, 7.5, 6.4, 5.6, 4.2, 0, 0, 0, 2.6] };
  const MAXV = { walk: 1.25, bike: 3.6, car: 16.7 }, MODES = ['walk', 'bike', 'car'];

  function heap() { // [優先值, 內容] 的二元堆積
    const k = [], v = [];
    return {
      get n() { return k.length }, top: () => k[0],
      push(a, b) { let i = k.length; k.push(a); v.push(b); while (i) { const p = i - 1 >> 1; if (k[p] <= a) break; k[i] = k[p]; v[i] = v[p]; i = p } k[i] = a; v[i] = b },
      pop() { const r = v[0], a = k.pop(), b = v.pop(), n = k.length; if (n) { let i = 0; for (; ;) { let c = 2 * i + 1; if (c >= n) break; if (c + 1 < n && k[c + 1] < k[c]) c++; if (k[c] >= a) break; k[i] = k[c]; v[i] = v[c]; i = c } k[i] = a; v[i] = b } return r }
    };
  }

  /* ---------- 建路網 ---------- */
  async function build(id, rows) {
    const G = { id, S: [], L: [], B: [], N: [''], E: [], ny: [], nx: [], kx: 0, grid: new Map() }, key = new Map(); let i = 0;
    const node = (y, x) => { const k = y * 4e7 + x; let n = key.get(k); if (n == null) { n = G.ny.length; key.set(k, n); G.ny.push(y); G.nx.push(x) } return n };
    for (const r of rows) {
      if (++i % 6000 == 0) await tick();
      if (r[0] == 'n') G.N = r[1];
      else if (r[0] == 's') G.S.push({ n: r[1], ll: [r[2], r[3]] });
      else if (r[0] == 'b') G.B.push({ n: r[1], ll: [r[2], r[3]] });
      else if (r[0] == 'l') G.L.push({ n: r[1], k: r[2], v: r[3], lp: r[4], s: r[5], g: r[6], c: r[7] });
      else {
        const g = dec(r[3]); if (!G.kx) G.kx = Math.cos(g[0] / 1e5 * Math.PI / 180); const ei = G.E.length; let m = 0, lc = -1;
        for (let j = 0; j < g.length; j += 2) {
          let n = 1; if (j) { const dy = g[j] - g[j - 2], dx = g[j + 1] - g[j - 1]; m += Math.hypot(dy, dx * G.kx) * U; n = Math.max(1, Math.ceil(Math.max(Math.abs(dy), Math.abs(dx)) / CELL * 2)) }
          for (let q = 1; q <= n; q++) { const f = q / n, y = j ? g[j - 2] + (g[j] - g[j - 2]) * f : g[0], x = j ? g[j - 1] + (g[j + 1] - g[j - 1]) * f : g[1], c = Math.floor(y / CELL) * 1e5 + Math.floor(x / CELL); if (c == lc) continue; lc = c; const a = G.grid.get(c); a ? a.at(-1) != ei && a.push(ei) : G.grid.set(c, [ei]) }
        }
        G.E.push({ a: node(g[0], g[1]), b: node(g.at(-2), g.at(-1)), k: r[1], n: r[2], g, m });
      }
    }
    const n = G.ny.length, h = G.h = new Int32Array(n + 1); for (const e of G.E) { h[e.a + 1]++; h[e.b + 1]++ } for (let j = 0; j < n; j++) h[j + 1] += h[j];
    const at = h.slice(), adj = G.adj = new Int32Array(h[n]); G.E.forEach((e, j) => { adj[at[e.a]++] = j; adj[at[e.b]++] = j });
    await tick(); G.comp = {};
    for (const m of MODES) { const p = new Int32Array(n).map((_, j) => j), f = x => { while (p[x] != x) { p[x] = p[p[x]]; x = p[x] } return x }; for (const e of G.E) if (SPD[m][e.k]) p[f(e.a)] = f(e.b); G.comp[m] = p.map((_, j) => f(j)) }
    await tick(); rail(G); return G;
  }

  /* ---------- 道路：貼到最近的路，再找最短時間 ---------- */
  function near(G, ll, mode, max) {
    const Y = ll[0] * 1e5, X = ll[1] * 1e5, cy = Math.floor(Y / CELL), cx = Math.floor(X / CELL), best = new Map(), seen = new Set(), sp = SPD[mode], cp = G.comp[mode]; let lo = Infinity;
    for (let r = 0; r * CELL * U * G.kx < max + 300; r++) {
      if (lo < (r - 1) * CELL * U * G.kx) break;
      for (let a = -r; a <= r; a++) for (let b = -r; b <= r; b += Math.abs(a) == r ? 1 : 2 * r || 1) for (const ei of G.grid.get((cy + a) * 1e5 + cx + b) || []) {
        if (seen.has(ei)) continue; seen.add(ei); const e = G.E[ei]; if (!sp[e.k] || mode == 'car' && !e.k) continue; const g = e.g; let along = 0, q = null;
        for (let j = 2; j < g.length; j += 2) {
          const ay = g[j - 2], ax = g[j - 1], dy = (g[j] - ay) * U, dx = (g[j + 1] - ax) * U * G.kx, L = dy * dy + dx * dx, py = (Y - ay) * U, px = (X - ax) * U * G.kx, t = L ? Math.max(0, Math.min(1, (py * dy + px * dx) / L)) : 0, d = Math.hypot(py - dy * t, px - dx * t), s = Math.sqrt(L);
          if (!q || d < q.d) q = { d, e: ei, la: along + s * t }; along += s;
        }
        if (q.d > max) continue; lo = Math.min(lo, q.d); const c = cp[e.a], o = best.get(c); if (!o || q.d < o.d) best.set(c, q);
      }
    }
    return best;
  }
  function cut(G, e, a, b) { // 取一條路上 a 到 b 公尺的線
    const g = e.g, rev = a > b; if (rev) [a, b] = [b, a]; const o = []; let s = 0;
    const at = (j, m, L) => { const t = L ? (m - s) / L : 0; return [(g[j - 2] + (g[j] - g[j - 2]) * t) / 1e5, (g[j - 1] + (g[j + 1] - g[j - 1]) * t) / 1e5] };
    for (let j = 2; j < g.length; j += 2) { const L = Math.hypot(g[j] - g[j - 2], (g[j + 1] - g[j - 1]) * G.kx) * U; if (s + L >= a && !o.length) o.push(at(j, a, L)); if (o.length && s + L >= b) { o.push(at(j, b, L)); break } if (o.length) o.push([g[j] / 1e5, g[j + 1] / 1e5]); s += L }
    if (o.length < 2) o.push(o[0] || [g.at(-2) / 1e5, g.at(-1) / 1e5]); return rev ? o.reverse() : o;
  }
  function road(G, mode, a, b, max = mode == 'car' ? 1500 : 600) {
    const A = near(G, a, mode, max), B = near(G, b, mode, max), sp = SPD[mode].slice(); if (mode == 'car' && dist(a, b) < 20000) sp[0] = 6;   // 市區內計程車通常不走收費高速
    let pa, pb; for (const [c, x] of A) { const y = B.get(c); if (y && (!pa || x.d + y.d < pa.d + pb.d)) { pa = x; pb = y } } if (!pa) return null;
    const ea = G.E[pa.e], eb = G.E[pb.e], n = G.ny.length, D = new Float64Array(n).fill(Infinity), P = new Int32Array(n).fill(-1), H = heap(), Y = b[0] * 1e5, X = b[1] * 1e5, v = MAXV[mode];
    const est = j => Math.hypot(G.ny[j] - Y, (G.nx[j] - X) * G.kx) * U / v * .98 - pb.d / v, start = (j, m) => { const t = m / sp[ea.k]; if (t < D[j]) { D[j] = t; P[j] = -2; H.push(t + est(j), j) } };
    let best = Infinity, end = -1; const done = new Uint8Array(n); if (pa.e == pb.e) { best = Math.abs(pa.la - pb.la) / sp[ea.k]; end = -2 }
    start(ea.a, pa.la); start(ea.b, ea.m - pa.la);
    while (H.n && H.top() < best) {
      const j = H.pop(); if (done[j]) continue; done[j] = 1; const d = D[j];
      if (j == eb.a && d + pb.la / sp[eb.k] < best) { best = d + pb.la / sp[eb.k]; end = j } if (j == eb.b && d + (eb.m - pb.la) / sp[eb.k] < best) { best = d + (eb.m - pb.la) / sp[eb.k]; end = j }
      for (let q = G.h[j]; q < G.h[j + 1]; q++) { const ei = G.adj[q], e = G.E[ei], s = sp[e.k]; if (!s) continue; const o = e.a == j ? e.b : e.a, t = d + e.m / s; if (t < D[o]) { D[o] = t; P[o] = ei; H.push(t + est(o), o) } }
    }
    if (end == -1) return null; const pc = [], add = (e, x, y) => { if (Math.abs(x - y) > .5) pc.push({ k: e.k, n: G.N[e.n], p: cut(G, e, x, y), m: Math.abs(x - y) }) };
    if (end == -2) add(ea, pa.la, pb.la);
    else { add(eb, end == eb.a ? 0 : eb.m, pb.la); let j = end; while (P[j] >= 0) { const e = G.E[P[j]], o = e.a == j ? e.b : e.a; add(e, o == e.a ? 0 : e.m, o == e.a ? e.m : 0); j = o } add(ea, pa.la, j == ea.a ? 0 : ea.m); pc.reverse() }
    const off = pa.d + pb.d, len = pc.reduce((t, x) => t + x.m, 0), toll = pc.reduce((t, x) => t + (x.k ? 0 : x.m), 0);
    const pts = [a, ...pc.flatMap(x => x.p), b].filter((p, i, q) => !i || p[0] != q[i - 1][0] || p[1] != q[i - 1][1]);
    return { m: len + (off > 25 ? off * 1.2 : 0), s: best + (off > 25 ? off * 1.2 / 1.2 : 0), pts, pc, toll, off: pb.d };
  }

  /* ---------- 逐步指引 ---------- */
  const brg = (p, q) => { const y = q[0] - p[0], x = (q[1] - p[1]) * Math.cos(p[0] * Math.PI / 180); return (Math.atan2(x, y) * 180 / Math.PI + 360) % 360 };
  const dist = (p, q) => Math.hypot(p[0] - q[0], (p[1] - q[1]) * Math.cos(p[0] * Math.PI / 180)) * 111195;
  const head = (p, end) => { let i = end ? p.length - 1 : 0, s = 0; const d = end ? -1 : 1; for (let j = i + d; j >= 0 && j < p.length; j += d) { s = dist(p[i], p[j]); if (s > 18 || j == 0 || j == p.length - 1) return end ? brg(p[j], p[i]) : brg(p[i], p[j]) } return 0 };
  const COMP = ['北', '東北', '東', '東南', '南', '西南', '西', '西北'], fm = m => m < 950 ? Math.max(10, Math.round(m / 10) * 10) + ' 公尺' : (m / 1000).toFixed(1) + ' 公里';
  function steps(r, mode) {
    const o = []; let cur = null; const min = mode == 'car' ? 45 : 14;
    for (const x of r.pc) {
      const last = cur && cur.p.length > 1, a = last ? ((head(x.p) - head(cur.p, true) + 540) % 360) - 180 : 0, st = x.k == 8, hw = x.k == 0;
      const same = cur && cur.st && (st || x.m < min) || cur && (cur.st == st) && (cur.hw == hw) && Math.abs(a) < 38 && (cur.n == x.n || !x.n || !cur.n || Math.abs(a) < 20 && x.m < min * 2);
      if (same) { cur.p.push(...x.p.slice(1)); cur.m += x.m; if (!cur.n || x.m > cur.nm) { if (x.n) { cur.n = x.n; cur.nm = x.m } } continue }
      if (cur && cur.m < min && !cur.st && o.length > 1) { const pv = o[o.length - 2]; const a2 = ((head(x.p) - head(pv.p, true) + 540) % 360) - 180; cur.a = a2; cur.p.push(...x.p.slice(1)); cur.m += x.m; cur.n = x.n || cur.n; cur.nm = x.m; cur.st = st; cur.hw = hw; continue }
      cur = { a, p: x.p.slice(), m: x.m, n: x.n, nm: x.m, st, hw }; o.push(cur);
    }
    return o.map((s, i) => {
      const n = s.n ? `「${s.n.replace(/;/g, ' ')}」` : '', A = Math.abs(s.a), t = A > 150 ? '迴轉' : A > 38 ? (s.a > 0 ? '右轉' : '左轉') : A > 20 ? (s.a > 0 ? '靠右走' : '靠左走') : '直走';
      const x = s.st ? '走樓梯' : !i ? `往${COMP[Math.round(head(s.p) / 45) % 8]}${mode == 'walk' ? '走' : '出發'}${n ? '，沿著' + n : ''}` : s.hw && !o[i - 1].hw ? `${t}，上高速公路${n}` : !s.hw && o[i - 1].hw ? `下高速公路${n ? '，接' + n : ''}` : t + (n ? `，${t == '直走' ? '接' : '走'}${n}` : '');
      return { x, ic: s.st ? '階' : !i ? '↑' : A > 150 ? '↩' : A > 38 ? (s.a > 0 ? '→' : '←') : A > 20 ? (s.a > 0 ? '↗' : '↖') : '↑', m: s.m, p: s.p };
    });
  }

  /* ---------- 電車 ---------- */
  const THRU = [['京阪本線', '京阪鴨東線'], ['御堂筋線', '北大阪急行'], ['福岡市地下鉄空港線', '筑肥線'], ['阪急神戸本線', '神戸高速東西線'], ['阪神本線', '神戸高速東西線'], ['神戸高速東西線', '山陽電鉄本線'], ['近鉄難波線', '近鉄奈良線'], ['近鉄難波線', '近鉄大阪線'], ['近鉄京都線', '近鉄橿原線'], ['近鉄奈良線', '近鉄京都線'], ['阪神なんば線', '近鉄難波線'], ['南海本線', '南海空港線'], ['阪和線', '関西空港線'], ['関西本線(大和路線)', '大阪環状線'], ['東海道新幹線', '山陽新幹線'], ['山陽新幹線', '九州新幹線'], ['東北新幹線', '上越新幹線'], ['東北新幹線', '北陸新幹線'], ['東北新幹線', '山形新幹線'], ['東北新幹線', '秋田新幹線'], ['東北新幹線', '北海道新幹線'], ['東横線', '副都心線'], ['半蔵門線', '田園都市線'], ['半蔵門線', '東武伊勢崎線'], ['日比谷線', '東武伊勢崎線'], ['千代田線', '小田急小田原線'], ['京急本線', '都営浅草線'], ['都営浅草線', '京成押上線'], ['京急本線', '京急空港線'], ['京急本線', '京急逗子線'], ['中央本線', '青梅線'], ['千歳線', '函館本線'], ['千歳線', '千歳線'], ['日光線', '東武伊勢崎線'], ['東武日光線', '東武伊勢崎線'], ['鹿児島本線', '長崎本線'], ['東北本線', '仙山線'], ['予讃線', '本四備讃線'], ['宇野線', '本四備讃線'], ['小田急小田原線', '箱根登山']];
  const thru = (a, b) => { const x = a.split('(')[0], y = b.split('(')[0]; return x == y || THRU.some(([p, q]) => a.includes(p) && b.includes(q) || a.includes(q) && b.includes(p)) };
  const CITY = { tokyo: 1, osaka: 1, nagoya: 1 }, WAIT = (k, id) => ({ sub: 4, tram: 5, cable: 8, shin: 14 })[k] || (CITY[id] ? 5 : 11);
  // 每一站間的分鐘數：短站距加停站時間，長途快車用平均時速
  const seg = (l, m) => { const km = m / 1000; return l.k == 'shin' ? 2 + km / 190 * 60 : l.k == 'cable' ? 7 : l.k == 'tram' ? .5 + km / 15 * 60 : l.k == 'sub' ? .6 + km / 45 * 60 : l.v > 58 ? km / l.v * 60 + .1 : l.k == 'jr' ? .6 + km / 68 * 60 : .5 + km / 55 * 60 };
  function rail(G) {
    let off = G.S.length; const ps = G.S.map(() => []); G.pos = [];
    G.L.forEach((l, i) => { l.off = off; off += l.s.length; l.m = l.g.map(s => { const g = dec(s); let m = 0; for (let j = 2; j < g.length; j += 2) m += Math.hypot(g[j] - g[j - 2], (g[j + 1] - g[j - 1]) * G.kx) * U; return m }); l.s.forEach((s, p) => { ps[s].push([i, p]); G.pos[l.off + p] = [i, p] }) });
    G.ps = ps; G.tn = off; G.tr = G.S.map(() => []);
    for (let a = 0; a < G.S.length; a++) for (let b = a + 1; b < G.S.length; b++) { if (Math.abs(G.S[a].ll[0] - G.S[b].ll[0]) > .0045) continue; const d = dist(G.S[a].ll, G.S[b].ll); if (d < 450) { G.tr[a].push([b, d]); G.tr[b].push([a, d]) } }
  }
  const JR = { sapporo: 'h', sendai: 'e', tokyo: 'e', takamatsu: 's', fukuoka: 'k' };
  // 票價表：[公里上限, 日圓]，j 開頭是只有幾個距離有公告值、中間用內插。2026 年 4 月的票價
  const FARE = {
    e: [[3, 160], [6, 200], [10, 210], [15, 260], [20, 350], [25, 440], [30, 530], [35, 620], [40, 720], [45, 810], [50, 910], [60, 1040], [70, 1230], [80, 1410], [90, 1600], [100, 1790], [120, 2090], [140, 2420]],
    w: [[3, 150], [6, 190], [10, 200], [15, 240], [20, 330], [25, 420], [30, 510], [35, 590], [40, 680], [45, 770], [50, 860], [60, 990], [70, 1170], [80, 1340], [90, 1520], [100, 1690], [120, 1980], [140, 2310]],
    'Osaka Metro': [[3, 190], [7, 240], [13, 290], [19, 340], [99, 390]], 東京メトロ: [[6, 180], [11, 210], [19, 260], [27, 300], [99, 330]], 都営: [[4, 180], [9, 220], [15, 280], [21, 330], [27, 380], [99, 430]], 名古屋市営: [[3, 210], [7, 240], [11, 270], [15, 310], [99, 340]], 京都市営: [[3, 220], [7, 260], [11, 290], [15, 330], [99, 360]], 神戸市営: [[3, 210], [7, 240], [10, 280], [13, 310], [16, 350], [19, 380], [99, 410]], 福岡市地下鉄: [[3, 210], [7, 260], [11, 300], [15, 340], [19, 360], [99, 380]], 札幌市営: [[3, 210], [7, 250], [11, 290], [15, 330], [19, 360], [99, 380]], 仙台市営: [[3, 210], [6, 250], [9, 310], [12, 340], [99, 370]],
    広電: [[99, 240]], 札幌市電: [[99, 230]], 長崎電軌: [[99, 150]], 熊本市電: [[99, 200]], 岡山電軌: [[99, 160]], 富山地鉄市内: [[99, 240]], 富山地鉄富山: [[99, 240]], 阪堺: [[99, 240]], 京福: [[99, 250]], 都電: [[99, 170]]
  };
  const PTS = { h: [210, 270, 310, 470, 680, 1380], s: [190, 240, 280, 430, 630, 1240], k: [200, 240, 270, 450, 660, 1300], 東武: [160, 160, 210, 330, 430, 750], 西武: [170, 170, 250, 330, 450, 690], 京成: [140, 160, 190, 330, 440, 790], 京王: [140, 140, 210, 320, 360, 700], 小田急: [140, 170, 230, 300, 390, 650], 東急: [140, 180, 230, 290, 350, 600], 京急: [150, 180, 230, 320, 410, 710], 相鉄: [160, 190, 210, 300, 400, 700], 名鉄: [180, 210, 330, 460, 630, 1120], 近鉄: [180, 240, 300, 490, 590, 1070], 南海: [180, 240, 290, 490, 610, 930], 京阪: [180, 240, 320, 400, 440, 700], 阪急: [170, 170, 240, 290, 330, 540], 阪神: [160, 160, 250, 300, 320, 500], 西鉄: [180, 240, 360, 480, 600, 1000], つくば: [180, 230, 370, 580, 750, 1200], 東京臨海: [210, 280, 400, 500, 600, 900], ゆりかもめ: [190, 260, 390, 500, 600, 900], 江ノ島: [200, 220, 310, 400, 500, 800], 箱根登山: [160, 220, 510, 700, 900, 1500], 東京モノレール: [180, 230, 390, 520, 600, 900], 大阪モノレール: [200, 250, 380, 500, 600, 900], 北陸鉄道: [200, 290, 490, 700, 900, 1500], 伊予鉄道: [250, 300, 520, 800, 1000, 1500], 沖縄: [250, 290, 360, 420, 500, 700], ゆいレール: [250, 290, 360, 420, 500, 700], _: [200, 230, 350, 550, 750, 1400] };
  const XK = [2, 4, 10, 20, 30, 60], op = n => n.startsWith('JR') || n.includes('新幹線') ? 'JR' : Object.keys(FARE).find(k => k.length > 1 && n.startsWith(k)) || Object.keys(PTS).find(k => k.length > 1 && n.startsWith(k)) || n.slice(0, 3);
  function fare(id, o, km) {
    const key = o == 'JR' ? JR[id] || 'w' : o, t = FARE[key]; if (t) { const r = t.find(r => km <= r[0]); return r ? r[1] : t.at(-1)[1] + Math.ceil((km - t.at(-1)[0]) * 1.65) * 10 }
    const p = PTS[key] || PTS._; if (km <= XK[0]) return p[0]; let i = XK.findIndex(x => km <= x); if (i < 0) i = 5; return Math.ceil((p[i - 1] + (p[i] - p[i - 1]) * (km - XK[i - 1]) / (XK[i] - XK[i - 1])) / 10) * 10;
  }
  function access(G, ll) { // 到附近車站：走得到就走，太遠就先搭公車或計程車
    const a = G.S.map((s, i) => [i, dist(ll, s.ll)]).filter(x => G.ps[x[0]].length).sort((x, y) => x[1] - y[1]).slice(0, 14), o = a.filter(x => x[1] < 1600).map(([i, d]) => [i, d * 1.3 / 75 + 1, 'walk', d]);
    if (a[0] && a[0][1] > 1400) for (const [i, d] of a.slice(0, 6)) if (d < 30000) o.push([i, 12 + d * 1.35 / 420, 'bus', d]); return o;
  }
  // slow：不搭新幹線。w：tp 每次上車多算幾分鐘（少轉乘）、ww 走路加權（少走路）、ban 已用過的路線（換一條線）、co 偏好的公司
  function train(G, a, b, slow, w0 = {}) {
    const { tp = 0, ww = 1, ban, co } = w0, mul = i => (ban?.has(i) ? 1.6 : 1) * (co && (op(G.L[i].n) == 'JR') != (co == 'JR') ? 1.5 : 1);
    if (!G.S.length) return null; const n = G.tn, D = new Float64Array(n + 1).fill(Infinity), P = new Int32Array(n + 1).fill(-1), H = heap(), W = new Array(n + 1), A = access(G, a), B = new Map(access(G, b).map(x => [x[0], x]));
    const rel = (j, t, p, w) => { if (t < D[j] - 1e-9) { D[j] = t; P[j] = p; W[j] = w; H.push(t, j) } }; for (const x of A) rel(x[0], x[1] * (x[2] == 'walk' ? ww : 1) + (x[2] == 'bus' ? 8 : 0), -2, x);
    const seen = new Uint8Array(n + 1); let hit = false;
    while (H.n) {
      const j = H.pop(); if (seen[j]) continue; seen[j] = 1; const d = D[j]; if (j == n) { hit = true; break }
      if (j < G.S.length) { const e = B.get(j); if (e && P[j] >= G.S.length) rel(n, d + e[1] * (e[2] == 'walk' ? ww : 1) + (e[2] == 'bus' ? 8 : 0), j, e); for (const [i, p] of G.ps[j]) { if (slow && G.L[i].k == 'shin') continue; const w = WAIT(G.L[i].k, G.id); rel(G.L[i].off + p, d + w + 4 + tp + (ban?.has(i) ? 6 : 0), j, w) } for (const [s, m] of G.tr[j]) if (P[j] >= G.S.length) rel(s, d + m * 1.3 / 75 * ww + 2, j, 'tr'); continue }
      const [i, p] = G.pos[j], l = G.L[i], s = l.s[p], L = l.s.length, q0 = mul(i); rel(s, d + .5, j, 'off');
      if (p + 1 < L) rel(j + 1, d + q0 * seg(l, l.m[p]), j, 1); if (p) rel(j - 1, d + q0 * seg(l, l.m[p - 1]), j, -1); if (l.lp && p == L - 1) rel(l.off, d + q0 * seg(l, l.m[p]), j, 1); if (l.lp && !p) rel(l.off + L - 1, d + q0 * seg(l, l.m[L - 1]), j, -1);
      for (const [q, r] of G.ps[s]) if (q != i && thru(l.n, G.L[q].n)) rel(G.L[q].off + r, d + .7, j, 'th');
    }
    if (!hit) return null; const seq = []; for (let j = n; j != -2 && j != -1; j = P[j]) seq.push(j); seq.reverse();
    const legs = []; let cur = null; const first = W[seq[0]], nm = i => G.S[i].n; legs.push({ k: first[2], a: '', b: nm(seq[0]), p: G.S[seq[0]].ll, min: first[1], m: first[3] * 1.3 });
    for (let q = 1; q < seq.length; q++) {
      const j = seq[q], p = seq[q - 1]; if (j == n) { const e = W[j]; legs.push({ k: e[2], a: nm(p), from: G.S[p].ll, b: '', min: e[1], m: e[3] * 1.3 }); break }
      if (j < G.S.length) { if (p < G.S.length) legs.push({ k: 'walk', tr: 1, a: nm(p), b: nm(j), from: G.S[p].ll, p: G.S[j].ll, min: Math.max(1, dist(G.S[p].ll, G.S[j].ll) * 1.3 / 75), m: dist(G.S[p].ll, G.S[j].ll) * 1.3 }); else { cur.b = nm(j); cur = null } continue }
      const [i, x] = G.pos[j], l = G.L[i]; if (p < G.S.length) { cur = { k: 'rail', ln: [l.n], li: [i], c: l.c, a: nm(p), la: G.S[p].ll, via: [], stops: 0, wait: W[j], min: 0, m: 0, seg: [], pts: [], kd: l.k }; legs.push(cur); continue }
      if (W[j] == 'th') { if (cur.ln.at(-1) != l.n) cur.ln.push(l.n); cur.li.push(i); cur.min += .7; continue }
      const y = G.pos[p][1], fw = W[j] == 1, gi = fw ? y : x, m = l.m[gi], g = dec(l.g[gi]), pt = []; for (let u = 0; u < g.length; u += 2) pt.push([g[u] / 1e5, g[u + 1] / 1e5]); if (!fw) pt.reverse();
      cur.pts.push(...pt); cur.stops++; cur.dir ||= nm(l.s[x]); cur.via.push(nm(l.s[x])); cur.lb = G.S[l.s[x]].ll; cur.to = l.lp || !['sub', 'tram', 'cable'].includes(l.k) ? '' : nm(fw ? l.s.at(-1) : l.s[0]); cur.min += seg(l, m); cur.m += m; const o = op(l.n), z = cur.seg.at(-1); if (z && z[0] == o) { z[1] += m; if (l.k == 'shin') z[2] = (z[2] || 0) + m } else cur.seg.push([o, m, l.k == 'shin' ? m : 0]);
    }
    const rl = legs.filter(l => l.k == 'rail' && l.stops); if (!rl.length) return null;
    // JR 一次搭超過 45 公里，多半會坐特急：時間縮短，另加特急費
    let ex = 0; if (!slow) for (const l of rl) if (l.kd == 'jr' && l.m > 45000 && l.min > l.m / 1000 / 72 * 60) { l.min = l.m / 1000 / 72 * 60; l.exp = 1; ex += l.m < 50000 ? 760 : l.m < 100000 ? 1290 : l.m < 150000 ? 1730 : 2390 }
    // 同一家公司連續搭乘合併計價
    let y = ex, z = null; const flush = () => { if (z) y += fare(G.id, z[0], z[1] / 1000) + (z[2] ? z[2] < 36000 ? 880 : z[2] < 100000 ? 1760 : 2530 : 0) }; for (const l of rl) for (const s of l.seg) { if (z && z[0] == s[0]) { z[1] += s[1]; z[2] += s[2] } else { flush(); z = s.slice() } } flush();
    const min = legs.reduce((t, l) => t + l.min + (l.wait || 0), 0); return { legs, min, y, bus: legs.filter(l => l.k == 'bus').reduce((t, l) => t + 200 + l.m / 1000 * 30, 0) };
  }

  /* ---------- 各種方式一次算好 ---------- */
  const TAXI = { sapporo: [600, 1050, 272], sendai: [700, 1300, 275], tokyo: [500, 1000, 232], nagoya: [500, 910, 232], kanazawa: [700, 1220, 226], osaka: [600, 1200, 231], hiroshima: [800, 1450, 300], takamatsu: [800, 1500, 275], fukuoka: [600, 1100, 287], naha: [650, 1650, 350] };
  const taxi = (id, m, toll) => { const [y, a, b] = TAXI[id]; return y + Math.max(0, Math.ceil((m * 1.08 - a) / b)) * 100 + (toll > 1500 ? Math.round((250 + toll / 1000 * 27) / 10) * 10 : 0) };
  const walkLeg = (G, a, b, t) => { const r = road(G, 'walk', a, b); return r ? { m: r.m, min: Math.max(1, r.s / 60), pts: r.pts, st: steps(r, 'walk') } : { m: dist(a, b) * 1.3, min: Math.max(1, dist(a, b) * 1.3 / 75), pts: [a, b], st: [] } };
  const wkm = new Map(), walkTo = (G, a, b) => { const k = G.id + a + b; if (!wkm.has(k)) wkm.set(k, walkLeg(G, a, b)); return wkm.get(k) };
  const sig = legs => legs.filter(l => l.k == 'rail').map(l => l.ln[0] + l.a + '>' + l.b).join('|');
  // 把找到的電車路線補上實際走路路線，算出總時間、票價、轉乘次數與走路時間；wk 是全程步行，走路反而快就不列
  function made(G, a, b, tr, wk) {
    const d = dist(a, b), bs = tr.legs.filter(l => l.k == 'bus'); if (bs.reduce((t, l) => t + l.m, 0) > d * .8 || bs.some(l => l.m > 20000)) return null;
    let min = 0; const legs = tr.legs.map(l => {
      if (l.k == 'walk') { const f = l.from || a, t = l.p || b; if (dist(f, t) < 25) return null; const w = walkTo(G, f, t); min += w.min; return { ...l, ...w } }
      if (l.k == 'bus') { const f = l.from || a, t = l.p || b, r = road(G, 'car', f, t); min += l.min; return { ...l, pts: r ? r.pts : [f, t], sea: !r } }
      min += l.min + l.wait; return l;
    }).filter(Boolean); if (wk && min > wk.s / 60 * 1.25 && wk.s < 2700) return null;
    const by = Math.round(tr.bus / 10) * 10; return { min: Math.round(min), y: tr.y + by, legs, sea: legs.some(l => l.sea), far: by > 0, sig: sig(tr.legs), xf: Math.max(0, tr.legs.filter(l => l.k == 'rail').length - 1), wm: Math.round(legs.reduce((t, l) => t + (l.k == 'walk' ? l.min : 0), 0)) };
  }
  // 其他電車路線：少轉乘、少走路、換一條線、換一家公司，去掉重複和明顯不划算的
  function alts(G, a, b, os) {
    const d = dist(a, b), o = []; if (d < 700 || !G.S.length) return o; const base = os.filter(x => x.k == 'rail' || x.k == 'shin'), wk = os.find(x => x.k == 'walk'), have = new Set(base.map(x => x.sig)), t0 = train(G, a, b, 0); if (!t0) return o;
    const rl = t0.legs.filter(l => l.k == 'rail'), main = rl.slice().sort((x, y) => y.min - x.min)[0], every = new Set(rl.flatMap(l => l.li)), shin = rl.some(l => l.kd == 'shin');
    const T = [{ tp: 14 }, { ww: 3 }, { ban: new Set(main.li) }, { ban: every }, { ban: every, tp: 10 }, { co: 'JR' }, { co: 'x' }, { co: 'x', ww: 2.5 }, { ban: new Set(main.li), ww: 2.5 }];
    for (const w of T) for (const sl of shin ? [0, 1] : [0]) { const t = train(G, a, b, sl, w); if (!t || t.min > 300) continue; const s = sig(t.legs); if (have.has(s)) continue; have.add(s); const m = made(G, a, b, t, wk && { s: wk.min * 60 }); if (m) { const sh = t.legs.some(l => l.kd == 'shin'); o.push({ k: sh ? 'shin' : 'rail', n: sh ? '新幹線' : '電車', id: 'v:' + s, ...m }) } }
    const all = [...base, ...o], fast = Math.min(...all.map(x => x.min)), worse = (x, y) => y != x && y.min <= x.min && y.y <= x.y && y.xf <= x.xf && y.wm <= x.wm && (y.min < x.min || y.y < x.y || y.xf < x.xf || y.wm < x.wm);
    const lines = x => x.legs.filter(l => l.k == 'rail').map(l => l.ln[0]).join(), seen = new Set(base.map(lines)); return o.filter(x => x.min <= fast * 1.5 + 12 && (x.min <= fast * 1.2 + 6 || !all.some(y => worse(x, y)))).sort((x, y) => x.min + x.y / 18 + x.xf * 4 - (y.min + y.y / 18 + y.xf * 4)).filter(x => { const l = lines(x); if (seen.has(l)) return !all.some(y => y != x && lines(y) == l && y.min <= x.min + 2); seen.add(l); return true }).slice(0, 4);
  }
  function plan(G, a, b) {
    const d = dist(a, b), o = []; if (d < 40) return o;
    const car = d < 90000 ? road(G, 'car', a, b) : null, wk = d < 9000 ? road(G, 'walk', a, b) : null, bk = d > 500 && d < 16000 ? road(G, 'bike', a, b) : null, tr = d > 700 ? train(G, a, b) : null, sh = tr?.legs.some(l => l.kd == 'shin'), t2 = sh ? train(G, a, b, 1) : null;
    for (const [t1, nm] of [[tr, sh ? '新幹線' : '電車'], [t2, '電車']]) { if (!t1 || t1 == t2 && (t2.min > 300 || t2.y >= o[0]?.y)) continue; const m = made(G, a, b, t1, wk); if (m) o.push({ k: nm == '新幹線' ? 'shin' : 'rail', n: nm, ...m }) }
    if (car && d > 1000 && d < 14000) {
      const st = p => G.B.map(s => [s, dist(p, s.ll)]).sort((x, y) => x[1] - y[1])[0], A = st(a), B = st(b);
      if (A && B && A[1] < 450 && B[1] < 450 && dist(A[0].ll, B[0].ll) > 700) { const r = road(G, 'car', A[0].ll, B[0].ll), w1 = walkLeg(G, a, A[0].ll), w2 = walkLeg(G, B[0].ll, b); const mb = r ? r.m / 235 + 7 : 0; if (r && !(wk && w1.min + mb + w2.min > wk.s / 60)) { o.push({ k: 'bus', n: '公車', min: Math.round(w1.min + mb + w2.min), y: r.m < 8000 ? 230 : 230 + Math.round((r.m - 8000) / 1000 * 3) * 10, legs: [{ k: 'walk', a: '', b: A[0].n + '站牌', ...w1 }, { k: 'bus', city: 1, a: A[0].n, b: B[0].n, la: A[0].ll, lb: B[0].ll, min: mb, m: r.m, pts: r.pts }, { k: 'walk', a: B[0].n + '站牌', b: '', ...w2 }] }) } }
    }
    if (car && car.m > 500 && (d < 45000 || !o.length)) o.push({ k: 'car', n: '計程車', min: Math.max(2, Math.round(car.s / 60 + 1)), tot: taxi(G.id, car.m, car.toll), toll: car.toll > 1500, legs: [{ k: 'car', a: '', b: '', min: car.s / 60, m: car.m, pts: car.pts, st: steps(car, 'car') }] });
    if (bk && bk.s < 4500) { const m = Math.max(2, Math.round(bk.s / 60)); o.push({ k: 'bike', n: '單車', min: m, y: Math.ceil((m + 5) / 30) * 165, legs: [{ k: 'bike', a: '', b: '', min: m, m: bk.m, pts: bk.pts, st: steps(bk, 'bike') }] }) }
    if (wk && wk.s < 8400) o.push({ k: 'walk', n: '步行', min: Math.max(1, Math.round(wk.s / 60)), y: 0, legs: [{ k: 'walk', a: '', b: '', min: wk.s / 60, m: wk.m, pts: wk.pts, st: steps(wk, 'walk') }] });
    return o;
  }
  return {
    dist, brg, fm, load(id, get) { return nets[id] ||= get(`nav/${id}.json`).then(r => build(id, r)).then(G => nets[id].G = G) }, ready: id => !!nets[id]?.G,
    all(id, a, b) { const k = id + a + b; if (!memo.has(k)) memo.set(k, plan(nets[id].G, a, b)); return memo.get(k) },
    more(id, a, b) { const k = 'm' + id + a + b; if (!memo.has(k)) memo.set(k, alts(nets[id].G, a, b, this.all(id, a, b))); return memo.get(k) }, hasMore: (id, a, b) => memo.has('m' + id + a + b), has: (id, a, b) => memo.has(id + a + b), raw: id => nets[id]?.G
  };
})();
