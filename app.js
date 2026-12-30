// 全日本旅遊地圖導覽：看各區（explore）與我的行程（plan）
{
const $ = i => document.getElementById(i), $$ = (s, e = document) => [...e.querySelectorAll(s)];
const E = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt() + ';');
const yen = n => '¥' + Math.round(n).toLocaleString('en-US'), nt = n => 'NT$' + Math.round(n).toLocaleString('en-US');
const link = (u, t, c = '') => /^https?:/.test(u || '') ? `<a ${c && `class="${c}" `}href="${E(u)}" target="_blank" rel="noopener">${t}</a>` : '';
const add = (a, f) => a.reduce((t, x, i) => t + f(x, i), 0), est = s => s == 'e' ? '<span class="est">概估</span>' : '';
const hm = t => (t >= 1440 ? '隔日 ' : '') + Math.floor(t % 1440 / 60) + ':' + String(t % 60).padStart(2, '0'), dur = m => m < 60 ? m + ' 分' : Math.floor(m / 60) + ' 小時' + (m % 60 ? ' ' + m % 60 + ' 分' : '');
const WD = '日一二三四五六', KN = { s: '景點', f: '美食', b: '購物', h: '飯店' };
const km = (a, b) => { const p = Math.PI / 180, h = Math.sin((b[0] - a[0]) * p / 2) ** 2 + Math.cos(a[0] * p) * Math.cos(b[0] * p) * Math.sin((b[1] - a[1]) * p / 2) ** 2; return 12742 * Math.asin(Math.sqrt(h)) };
const ll = p => p.ll.join(','), gmap = p => p.mk ? `https://www.google.com/maps/search/${encodeURIComponent(p.j)}/@${ll(p)},17z` : 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent((p.ja || p.j) + ' ' + (p.addr || p.lo || city(p.r)));
const gdir = (a, b, k = 'transit') => `https://www.google.com/maps/dir/?api=1&origin=${encodeURIComponent(q1(a))}&destination=${encodeURIComponent(q1(b))}&travelmode=${k}`;
const q1 = p => p.c == 'x' || p.mk ? p.ll.join(',') : (p.ja || p.j) + ' ' + (p.addr || p.lo || city(p.r)), yt = q => 'https://www.youtube.com/results?search_query=' + encodeURIComponent(q);

let D = [], LK = {}, P = {}, R = null, day = 1, tab = 'day', mode = 'explore', chip = 'day', sel = null, cd = 0, flt = 'all', open = {};
const V = { ppl: 3, cap: 50000, rate: .209, buf: 20 }, pick = {}, ap = {};
// 我的行程：reg 區域順序、n 各區晚數、ev 已排的地點（k 是在該區的第幾天，t 開始、m 停留，單位分鐘）、fx 移動時段的開始時間、ed 使用者改過的區、man 自己排過順序、mv 各段選的走法、lk 跨區選的走法
const blank = () => ({ reg: [], n: {}, start: '2027-05-11', ev: [], fx: {}, ed: {}, man: 0, mv: {}, lk: {} });
const pkS = {}, own = {};      // 機加酒：區域 id → 套裝 id 或 'own'（自己查到的價格）
const NB = {}, NBR = {};       // 景點附近的店：景點 id → [[店 id, 公尺]…]；區域 id → 店
let T = blank(), undo = null;
try { const o = JSON.parse(localStorage.v2 || '{}'); for (const k in V) if (o.V && k in o.V) V[k] = o.V[k]; Object.assign(pick, o.pick); Object.assign(ap, o.ap); Object.assign(pkS, o.pk); Object.assign(own, o.own); T = { ...T, ...JSON.parse(localStorage.trip1 || '{}') } } catch { }
const save = () => { try { localStorage.v2 = JSON.stringify({ V, pick, ap, pk: pkS, own }); localStorage.trip1 = JSON.stringify(T) } catch { } };

/* ---------- 價格 ---------- */
const reg = id => D.find(r => r.id == id), city = id => (typeof id == 'string' ? reg(id) : id).name.split('・')[0];
const hotel = r => r.hotels.find(h => h.ja == pick[r.id]) || r.hotels[0];
const night = h => h.p3 * Math.ceil(V.ppl / 3) * (1 + V.buf / 100);       // 三人房價為一組，每多 3 人多訂一組
const akey = a => a.n + a.y, airs = r => r.air.o.map(a => ({ ...a, t: a.y + a.bag, key: akey(a), bus: a.bus ?? r.air.bus })).sort((x, y) => (x.s == 'm') - (y.s == 'm') || x.t - y.t);
const air = r => airs(r).find(a => a.key == ap[r.id]) || airs(r)[0];
// 機加酒：起價含 ng 晚，不夠的晚數用選的飯店補；沒選就是自己分開訂
const pks = r => (r.pk?.m || []).map(x => ({ ...x, t: x.y + x.bag }));
const pk = r => { const k = pkS[r.id], o = own[r.id]; return k == 'own' ? (o?.y > 0 ? { n: '我查到的機加酒', t: o.y, ng: o.ng ?? 6, id: 'own' } : null) : k && pks(r).find(x => x.id == k) || null };
const sum = (d, k) => k == 'go' ? add(d.go, g => g.y) : add(d.s, s => s.p.y);
const cost = (r, h = hotel(r), a = air(r), k = pk(r)) => { const c = { air: k ? k.t : a.t, bed: night(h) * Math.max(0, 6 - (k ? k.ng : 0)) / V.ppl * V.rate, tix: add(r.days, d => sum(d, 's')) * V.rate, go: (add(r.days, d => sum(d, 'go')) + (k ? r.air.bus : a.bus)) * V.rate }; c.all = c.air + c.bed + c.tix + c.go; c.pk = !!k; c.left = V.cap - c.all; return c };
const left = c => c.left < 0 ? `<span class="over">超出上限 ${nt(-c.left)}</span>` : `還剩 ${nt(c.left)}`;
const bars = c => { const b = (n, v, k = '') => `<div class="bar ${k}"><span>${n}</span><span><i style="width:${Math.min(100, v / Math.max(V.cap, c.all) * 100)}%"></i></span><span>${nt(v)}</span></div>`; return b(c.pk ? '機加酒' : '來回機票', c.air) + (c.pk && !c.bed ? '' : b(c.pk ? '另訂飯店' : '飯店', c.bed)) + b('門票', c.tix) + b('交通', c.go) + (c.left > 0 ? b('剩餘', c.left, 'left') : '') };
const calc = () => `<div class="calc"><label>人數<input data-v="ppl" type="number" min="1" max="20" value="${V.ppl}"></label><label>每人上限（台幣）<input data-v="cap" type="number" min="1000" step="1000" value="${V.cap}"></label><label>五月房價緩衝 %<input data-v="buf" type="number" min="0" max="200" step="5" value="${V.buf}"></label><label>日圓匯率<input data-v="rate" type="number" step="0.001" min="0.05" max="1" value="${V.rate}"></label></div>`;

/* ---------- 營業時間與移動 ---------- */
const allday = p => p.o[0][0] == 0 && p.o[0][1] == 1440;
const hours = p => p.hs == 'u' ? '營業時間未查' : allday(p) ? (p.hs == 'v' ? '24 小時營業' : '全天可去') : p.o.map(([a, b]) => hm(a) + '–' + hm(b)).join('、') + (p.last ? `，最後入場 ${hm(p.last)}` : '') + (p.off?.length ? `，週${p.off.map(i => WD[i]).join('、')}公休` : '');
const hest = p => p.hs == 'e' ? '<span class="est">時間待確認</span>' : '';
const issue = (p, wd, t, m) => p.off?.includes(wd) ? `週${WD[wd]}公休` : !p.o.some(([a, b]) => t >= a && t < b) ? (t < p.o[0][0] ? `${hm(p.o[0][0])} 才開門` : t >= p.o.at(-1)[1] ? `${hm(p.o.at(-1)[1])} 已打烊` : '休息時段') : p.last && t > p.last ? `最後入場 ${hm(p.last)}` : !p.o.some(([a, b]) => t >= a && t + m <= b) ? `${hm(p.o.find(([a, b]) => t >= a && t < b)[1])} 打烊，停留不夠` : '';
// 兩點之間的移動：1.2 公里內走路，其餘用大眾運輸估計
const mvY = c => c.k == 'car' ? c.tot * Math.ceil(V.ppl / 4) / V.ppl : c.y;      // 計程車一台最多坐 4 人，費用均分
const leg = (a, b) => { const d = km(a.ll, b.ll), c = T.mv[a.id + '>' + b.id]; if (c) return { d, min: c.min, y: mvY(c), x: `${MODE[c.k]} ${dur(c.min)}` }; if (d < .06) return { d, min: 0, y: 0, x: '同一棟或隔壁' }; if (d < 1.2) { const m = Math.max(2, Math.round(d * 1.3 / 4.5 * 60)); return { d, min: m, y: 0, x: `步行 ${m} 分` } } const m = Math.round((d < 30 ? 12 + d * 1.3 / 24 * 60 : 28 + d * 1.25 / 55 * 60) / 5) * 5; return { d, min: m, y: d < 30 ? Math.round((180 + d * 17) / 10) * 10 : Math.round(d * 21 / 10) * 10, x: `電車或公車約 ${dur(m)}` } };
const lks = (a, b) => LK[a + b] || LK[b + a], lk = (a, b) => { const l = lks(a, b); return l.o[T.lk[l.a + l.b]] || l.o[0] };
const MODE = { shin: '新幹線', rail: '電車', bus: '公車', car: '計程車', bike: '單車', walk: '步行' };

/* ---------- 看各區 ---------- */
const fig = (s, ph) => !s.img ? '' : `<figure><img src="${E(s.img)}" alt="${E(ph || s.n)}" loading="lazy"><figcaption>${ph ? '料理示意圖，' : ''}攝影：${link(s.cr.page, E(s.cr.by))}，${E(s.cr.lic)}</figcaption></figure>`;
const inT = id => T.ev.some(e => e.id == id), addb = p => `<label class="addb"><input type="checkbox" data-pick="${p.id}" ${inT(p.id) ? 'checked' : ''}>排進我的行程</label>`;
const hl = p => `<p>${allday(p) ? '' : '營業 '}${hours(p)}${hest(p)}</p><small>建議停留 ${dur(p.st)}${p.hn ? '。' + E(p.hn) : ''} ${link(p.hu, '時間來源')}</small>`;
// 每個景點附近的店：先放有價格的名店（1.2 公里內），再放圖資裡最近的餐廳與咖啡店
const walkTxt = m => m < 2000 ? `步行約 ${Math.max(1, Math.round(m * 1.3 / 75))} 分` : `約 ${(m / 1000).toFixed(1)} 公里`;
const nbItem = ([id, m]) => { const p = P[id], pl = mode == 'plan', e = inT(id); return `<li class="ni ${e ? 'on' : ''}" ${pl ? `data-drag="${id}"` : ''}><input type="checkbox" data-pick="${id}" ${e ? 'checked' : ''} aria-label="把${E(p.n)}排進行程"><div><button class="nm" data-info="${id}">${E(p.n)}</button><small>${E(p.x)}，${walkTxt(m)}${p.nb ? '' : '，' + E(p.p)}</small></div>${link(gmap(p), '地圖')}${pl ? '<span class="grip" aria-hidden="true">⠿</span>' : ''}</li>` };
const nbBox = (s, k = 4) => { const a = NB[s.id] || [], n = open['nb' + s.id] ? 99 : Math.max(k, a.findLastIndex(x => inT(x[0])) + 1); return a.length ? `<div class="nb" data-nbof="${s.id}" data-k="${k}">${n ? `<h4>附近美食</h4><ul>${a.slice(0, n).map(nbItem).join('')}</ul>` : ''}${a.length > n ? `<button data-nbm="${s.id}">${n ? `再看 ${a.length - n} 家` : `附近美食 ${a.length} 家`}</button>` : ''}</div>` : '' };
const VIEW = {
  day() {
    const d = R.days[day - 1], H = hotel(R), st = [H, ...d.s, H], N = R.shop.map(x => [x, Math.min(...d.s.map(s => km(s.ll, x.ll)))]).filter(a => a[1] < 3).sort((a, b) => a[1] - b[1]).slice(0, 6), q = sum(d, 'go'), t = sum(d, 's');
    return `<div class="days" role="group" aria-label="選擇日期">${R.days.map((_, i) => `<button data-day="${i + 1}" aria-pressed="${i + 1 == day}">第 ${i + 1} 天</button>`).join('')}</div>
<h2>${E(d.t)}</h2><p class="dim">每人 ${yen(q + t)}（交通 ${yen(q)}，門票 ${yen(t)}），${V.ppl} 人 ${yen((q + t) * V.ppl)}</p>
<p class="dim" style="margin-top:12px">以下交通與門票都是每位成人的價格。</p><ul class="go">${d.go.map(x => `<li><span>${E(x.x)} ${link(x.u, '來源')}</span><b>${x.y ? yen(x.y) : '免費'}${est(x.s)}</b></li>`).join('')}</ul>
<p class="dim">每段路程的時間與價格是用街道和車站資料估算的，點一段看路線與逐步指引。</p>
<div class="spots">${d.s.map((s, i) => `${legBox(st[i], s)}<article id="a-${s.id}">${fig(s)}<h3>${i + 1}. ${E(s.n)}</h3><small lang="ja">${E(s.j)}</small><p class="price">${s.p.y ? yen(s.p.y) : '免費'}${est(s.p.s)}</p>${s.note ? `<small>${E(s.note)}</small>` : ''}<p>${E(s.d)}</p>${hl(s)}<div class="links">${link(s.web, '官方網站')}${link(s.p.u, '票價來源')}${link(yt(s.n + ' 自由行'), 'YouTube 影片')}</div>${rl(s)}${addb(s)}${nbBox(s)}</article>`).join('')}${legBox(d.s.at(-1), H)}</div>
${N.length ? `<div class="near"><h3>附近的商場</h3><ul>${N.map(([x, k]) => `<li><span><a href="#${R.id}-shop">${E(x.n)}</a> <span class="dim">${E(x.x)}</span></span><span class="dim">約 ${k.toFixed(1)} 公里</span></li>`).join('')}</ul></div>` : ''}`
  },
  food() { return `<h2>${E(city(R))}必吃</h2><p class="dim" style="margin:6px 0 20px">價位是每人或每份的大約金額。菜單價格、店內環境和評價是從各網站整理的重點，可能已經調整，以店家公告為準。</p><div class="spots">${R.food.map((x, i) => `<article id="a-${x.id}">${fig(x, x.x)}<h3>${i + 1}. ${E(x.n)}</h3><small lang="ja">${E(x.j)}</small><p class="price">${E(x.p)}${est(x.s)}</p><p>${E(x.x)}</p>${hl(x)}<br><small lang="ja">${E(x.addr)}</small>${rvw(x)}<div class="links">${link(x.u, '價位來源')}${link(yt(x.n + ' ' + city(R)), 'YouTube 影片')}</div>${rl(x)}${addb(x)}</article>`).join('')}</div>` },
  shop() { return `<h2>${E(city(R))}購物</h2><p class="dim" style="margin:6px 0 20px">營業時間以官網為準。</p><div class="spots">${R.shop.map((x, i) => `<article id="a-${x.id}">${fig(x)}<h3>${i + 1}. ${E(x.n)}</h3><small lang="ja">${E(x.j)}</small><p>${E(x.x)}</p>${hl(x)}<br><small lang="ja">${E(x.addr)}</small><div class="links">${link(x.web, '官方網站')}${link(x.u, '資料來源')}</div>${rl(x)}${addb(x)}</article>`).join('')}</div>` },
  media() { return media(R) }
};
// 各網站的評論連結：Google 與食べログ 的評論、照片不能抄進網頁，只連過去
const gs = q => 'https://www.google.com/search?q=' + encodeURIComponent(q);
const rl = p => { const j = p.ja || p.j, c = city(p.r), food = p.c == 'f'; return `<div class="rl"><h4>看評論${p.c == 's' ? '' : '與照片'}</h4><div class="links">${link(gmap(p), 'Google 評論')}${food ? link(p.tb || gs(j + ' 食べログ'), '食べログ') : ''}${p.nb ? '' : link('https://www.tripadvisor.com.tw/Search?q=' + encodeURIComponent(j), 'Tripadvisor')}${p.c == 'h' ? link('https://www.booking.com/searchresults.zh-tw.html?ss=' + encodeURIComponent(j), 'Booking.com') : ''}${food ? link('https://www.google.com/search?udm=2&q=' + encodeURIComponent(j + ' 店内'), '店內照片') : ''}${p.nb ? '' : link(gs(p.n + ' ' + c + ' 心得 (site:ptt.cc OR site:dcard.tw)'), 'PTT、Dcard 心得')}</div></div>` };
// 餐廳：菜單價格、店內環境、評價重點（自己整理，附來源）
const rvw = p => { if (p.c != 'f' || p.nb) return ''; const v = p.rv; if (!v) return '<div class="rv"><p class="dim">還沒查到這家的菜單和店內環境，請先看下面的評論連結。</p></div>';
  return `<div class="rv">${v.m.length ? `<h4>菜單價格${v.d ? `<small>${E(v.d)}的價格</small>` : '<small>價格時間不明</small>'}</h4><ul class="mn">${v.m.map(([n, y]) => `<li><span>${E(n)}</span><b>${typeof y == 'number' ? yen(y) : E(y)}</b></li>`).join('')}</ul>` : ''}<h4>店內環境</h4><p>${E(v.e)}</p><h4>評價重點</h4>${v.g.length ? `<p><b class="gd">優點</b>${E(v.g.join('；'))}</p>` : ''}${v.b.length ? `<p><b class="bd">留意</b>${E(v.b.join('；'))}</p>` : ''}<p class="dim src">整理自${v.s.map(([n, u]) => link(u, E(n))).join('、')}</p></div>` };
const media = r => { const l = (t, a) => `<h3>${t}</h3><ul class="media">${a.map(([n, u]) => `<li>${link(u, E(n))}</li>`).join('')}</ul>`; return l('YouTube 影片', r.video) + '<br>' + l('部落格與攻略', r.blog) + `<p class="links">${link(yt(city(r) + ' 自由行 2027'), '在 YouTube 找更多')}${link('https://www.google.com/search?q=' + encodeURIComponent(city(r) + ' 自由行 五月 遊記'), '找更多五月遊記')}</p>` };
// 「2027/5/9–5/16」寫成去程與回程日期
const legD = d => { const m = /^(\d+)\/(\d+\/\d+)–(\d+\/\d+)$/.exec(d); return m ? `${m[1]} 年 ${m[2]} 去、${m[3]} 回` : E(d) };
// 機加酒區塊：可選的套裝（適用期間含五月）、自己查到的價格、查價連結、其他網站參考價
const plus = (d, n) => { const [y, m, a] = d.split('-').map(Number), t = new Date(y, m - 1, a + n), z = x => String(x).padStart(2, '0'); return t.getFullYear() + z(t.getMonth() + 1) + z(t.getDate()) };
function bunRow(r, x) { const c = cost(r, hotel(r), air(r), x), f = 6 - x.ng; return `<label class="opt"><input type="radio" name="p" value="${E(x.id)}" ${pk(r)?.id == x.id ? 'checked' : ''}><b>${E(x.n)}<span class="est">含 ${x.ng} 晚</span></b><b class="r">${nt(x.t)} 起</b><span class="m"><small>${E(x.h)}${x.x ? '。' + E(x.x) : ''}。最晚 ${E(x.w)} 出發</small><small>${x.bag ? `套裝 ${nt(x.y)}，加來回 20 公斤行李約 ${nt(x.bag)}。` : ''}${f ? `另外 ${f} 晚用你選的飯店算，` : ''}每人總花費 ${nt(c.all)} 起${c.left < 0 ? '，<span class="over">超出上限</span>' : ''} ${link(x.u, '到可樂旅遊查五月價格')}</small></span></label>` }
function pkgBox() {
  const p = R.pk, el = $('pkg'); if (!p || !el) return; const A = pks(R).sort((x, y) => cost(R, hotel(R), air(R), x).all - cost(R, hotel(R), air(R), y).all), o = own[R.id] || {}, k = pk(R), s = cost(R, hotel(R), air(R), null), n = 3, more = A.slice(n), d0 = plus(T.start, 0), d1 = plus(T.start, 6), oc = o.y > 0 ? cost(R, hotel(R), air(R), { t: o.y, ng: o.ng ?? 6 }) : null;
  el.innerHTML = `<legend>機加酒（機票加飯店套裝）</legend><p class="dim">選一個，上面的總花費就會改用套裝價來算。價格是每人起價，也就是出發期間內最便宜的日子，<b>五月通常會更貴</b>。旅行社多半以兩人一間計價，三人一間要另外問。</p>
<label class="opt"><input type="radio" name="p" value="" ${k ? '' : 'checked'}><b>自己分開訂</b><b class="r">${nt(s.air + s.bed)}</b><span class="m"><small>${E(air(R).n)}來回機票，加${E(hotel(R).name)} 6 晚。每人總花費 ${nt(s.all)}</small></span></label>${A.slice(0, n).map(x => bunRow(R, x)).join('')}${more.length ? `<details data-open="pkm" ${open.pkm || more.some(x => x.id == k?.id) ? 'open' : ''}><summary>其他 ${more.length} 個機加酒</summary>${more.map(x => bunRow(R, x)).join('')}</details>` : ''}
<div class="opt"><input type="radio" name="p" value="own" id="pkown" ${k?.id == 'own' ? 'checked' : ''} ${o.y > 0 ? '' : 'disabled'}><label for="pkown"><b>用我查到的價格</b></label><b class="r" id="ownt">${oc ? nt(o.y) : ''}</b><span class="m"><small id="ownx">${ownTxt(oc)}</small><span class="calc"><label>每人價格（台幣）<input data-own="y" type="number" min="0" step="100" value="${o.y || ''}"></label><label>含幾晚<input data-own="ng" type="number" min="0" max="6" value="${o.ng ?? 6}"></label></span></span></div>
<h4>查五月的即時價格</h4><p class="links">${link(p.co, '可樂旅遊')}${p.ez ? link(`https://packages.eztravel.com.tw/roundtrip-TPE-${p.ez}?fromdt=${d0}&enddt=${d1}&dport=&aport=&roomqty=1&passenger=200&ages=&airline=&cabintype=x&direct=false&checkin=&checkout=`, `易遊網（${+d0.slice(4, 6)}/${+d0.slice(6)} 到 ${+d1.slice(4, 6)}/${+d1.slice(6)}）`) : ''}${link('https://tw.trip.com/packages/', 'Trip.com')}${link('https://www.kkday.com/zh-tw/blog/163204/asia-japan-self-guided-tour', 'KKday')}${link('https://www.settour.com.tw/act/gfg/japan/group/index.html', '東南旅遊')}</p><p class="dim">開啟後把人數改成 ${V.ppl} 人、日期改成你要的那幾天，再把查到的價格填在上面。</p>
${p.r.length ? `<details data-open="pkr" ${open.pkr ? 'open' : ''}><summary>其他參考價（不是五月，或玩不滿七天）</summary><ul class="go">${p.r.map(x => `<li><span>${E(x.n)}<small style="display:block">${E(x.x)} ${link(x.u, '來源')}</small></span><b>${nt(x.y)}</b></li>`).join('')}</ul></details>` : ''}`;
}
const ownTxt = c => c ? `每人總花費 ${nt(c.all)}${c.left < 0 ? '，<span class="over">超出上限</span>' : ''}` : '在旅行社網站查到價格後填進來，就會算進總花費。';
function flyRow(r, a) { const c = cost(r, hotel(r), a, null); return `<label class="opt"><input type="radio" name="a" value="${E(a.key)}" ${!pk(r) && a.key == air(r).key ? 'checked' : ''}><b>${E(a.n)}<span class="est">來回</span>${a.s == 'm' ? '<span class="est">未指定日期</span>' : ''}</b><b class="r">${nt(a.t)}</b><span class="m"><small>桃園和${E((a.ap || r.air.to))}來回，${a.s == 'm' ? '這條航線的中等價位，不是五月報價' : legD(a.d)}</small><small>${a.bag ? `來回票價 ${nt(a.y)}，加來回 20 公斤行李約 ${nt(a.bag)}` : '來回票價，含託運行李'}。每人總花費 ${nt(c.all)}${c.left < 0 ? '，<span class="over">超出上限</span>' : ''} ${link(a.u, '來源')}</small></span></label>` }
function money(own1) {
  if (!$('sum') || !R) return; if (!own1) pkgBox(); const c = cost(R), A = airs(R).map(a => a.n.startsWith('長榮航空（松山') ? a : a), n = 5;
  $('sum').innerHTML = `<p class="big">每人 ${nt(c.all)}</p><p>${left(c)}${c.left > 0 ? '，可以用在吃和買' : ''}</p><p class="dim">${V.ppl} 人合計 ${nt(c.all * V.ppl)}，每人上限 ${nt(V.cap)}</p>${bars(c)}${c.pk ? `<p class="dim">機加酒用${pkS[R.id] == 'own' ? '你填的價格' : '起價'}計算，${pk(R).ng < 6 ? `含 ${pk(R).ng} 晚，另外 ${6 - pk(R).ng} 晚住${E(hotel(R).name)}` : '六晚都含在內'}。</p>` : ''}`;
  $('fly').innerHTML = `<legend>選來回機票（${A.length} 個選項）</legend><p class="dim">${pk(R) ? '<b>你選了機加酒，機票已經包在套裝裡。</b>點下面任何一個航班，就會改回自己分開訂。' : ''}金額都是每人<b>去程加回程</b>的價格，已含廉航行李費的估計。機票隨時變動，出發前請重查。</p>${A.slice(0, n).map(a => flyRow(R, a)).join('')}${A.length > n ? `<details ${A.slice(n).some(a => a.key == air(R).key) || open.air ? 'open' : ''}><summary>其他 ${A.length - n} 個航班</summary>${A.slice(n).map(a => flyRow(R, a)).join('')}</details>` : ''}<p class="dim" style="margin-top:8px">機場到市區來回約 ${yen(air(R).bus)}${est(R.air.bs)}，已算進交通。</p>`;
  R.hotels.forEach((h, i) => { const x = cost(R, h); $('hp' + i).textContent = yen(night(h)); $('ht' + i).innerHTML = '每人總花費 ' + nt(x.all) + (x.left < 0 ? '，<span class="over">超出上限</span>' : '') });
}
function drawExplore() {
  const nav = `<nav id="nav" aria-label="據點">${[['', '全日本'], ...D.map(r => [r.id, city(r)])].map(([i, n]) => `<button data-go="${i}" aria-pressed="${i == (R ? R.id : '')}">${E(n)}</button>`).join('')}</nav>`;
  if (!R) { $('view').innerHTML = nav + D.map(r => { const c = cost(r); return `<button class="reg" data-go="${r.id}"><b>${E(r.name)}</b><span class="num">${nt(c.all)}</span><span class="dim">${r.air.o.length} 個航班、${r.hotels.length} 間飯店可選</span><span class="dim" style="text-align:end">${left(c)}</span></button>` }).join('') + `<p class="dim" style="border-top:1px solid var(--line);padding-top:12px">金額是每人總花費，含桃園來回機票、${V.ppl} 人六晚飯店、門票與當地交通，不含餐費與購物。每人上限 ${nt(V.cap)}。</p>`; return }
  const ha = R.hotels.map((h, i) => [h, i]).sort((x, y) => night(x[0]) - night(y[0])), hs = ha.filter(([h], i) => i < 6 || h == hotel(R)), hx = ha.filter(x => !hs.includes(x)), hrow = ([h, i]) => `<label class="opt"><input type="radio" name="h" value="${i}" ${h == hotel(R) ? 'checked' : ''}><b>${E(h.name)}</b><b class="r" id="hp${i}"></b><span class="m"><small id="ht${i}"></small><small>${E(h.access)}</small><small lang="ja">${E(h.addr)}</small><small>${E(h.note)}。${link(h.src, '房價來源')}</small><small class="hr">看評論：${link(gmap(h), 'Google')}${link('https://www.tripadvisor.com.tw/Search?q=' + encodeURIComponent(h.ja), 'Tripadvisor')}${link('https://www.booking.com/searchresults.zh-tw.html?ss=' + encodeURIComponent(h.ja), 'Booking.com')}</small></span></label>`;
  $('view').innerHTML = nav + `<h2>${E(R.name)}七天</h2><p>${E(R.air.may)}</p>
<section class="hotel" aria-label="預算"><div id="sum"></div>${calc()}
<fieldset class="opts" id="pkg"></fieldset>
<fieldset class="opts" id="fly"></fieldset>
<fieldset class="opts"><legend>選飯店</legend><p class="dim">${V.ppl} 人每晚的價格，已加五月緩衝。共 ${R.hotels.length} 家，從便宜排到貴。</p>${hs.map(hrow).join('')}${hx.length ? `<details data-open="hot" ${open.hot ? 'open' : ''}><summary>其他 ${hx.length} 家飯店</summary>${hx.map(hrow).join('')}</details>` : ''}</fieldset></section>
<div class="tabs" role="group" aria-label="內容">${[['day', '行程'], ['food', '美食'], ['shop', '購物'], ['media', '影片遊記']].map(([k, t]) => `<button data-tab="${k}" aria-pressed="${k == tab}">${t}</button>`).join('')}</div><section class="tab">${VIEW[tab]()}</section>`;
  money();
}

/* ---------- 我的行程：日期與固定移動時段 ---------- */
const nights = r => T.n[r] || 1, total = () => add(T.reg, nights);
function days() {
  const o = []; let i = 0; const [y, mo, da] = T.start.split('-').map(Number);
  T.reg.forEach((r, j) => { const last = j == T.reg.length - 1, c = nights(r) + (last ? 1 : 0); for (let k = 0; k < c; k++, i++) { const dt = new Date(y, mo - 1, da + i); o.push({ i, r, k, dt, wd: dt.getDay(), from: k == 0 && j ? T.reg[j - 1] : '', first: i == 0, last: last && k == c - 1 }) } });
  return o;
}
function fixed(d) {
  const o = [], r = reg(d.r), a = (key, t, m, n, x) => o.push({ key, t: T.fx[key] ?? t, m, n, x, fix: 1, p: hotel(r) });
  if (d.first) a('in', 540, 300, `桃園飛${city(d.r)}`, '含報到與進市區');
  if (d.from) { const l = lk(d.from, d.r); if (l.k == 'night' || l.k == 'ferry') a('mv-' + d.from + d.r, 480, 60, `抵達${city(d.r)}`, `前一晚搭${l.k == 'ferry' ? '渡輪' : '夜行巴士'}，${yen(l.y)}`); else a('mv-' + d.from + d.r, 540, Math.round((l.m + 25) / 15) * 15, `${city(d.from)}到${city(d.r)}`, `${l.t}，${yen(l.y)}`) }
  if (d.last && !d.first) a('out', 930, 300, `${city(d.r)}飛桃園`, '含進機場與報到');
  return o;
}
const evs = d => T.ev.filter(e => P[e.id].r == d.r && e.k == d.k).sort((a, b) => a.t - b.t);
const blocks = (d, no) => [...fixed(d), ...evs(d).filter(e => e.id != no).map(e => ({ ...e, p: P[e.id], ev: e }))].sort((a, b) => a.t - b.t);
const isFood = p => p.c == 'f' && !p.sn, DAYEND = 1290;
// 找一天裡最適合放這個地點的時段：要開著、不重疊、來回移動少，餐廳靠近用餐時間
function slot(d, p, m = p.st) {
  const B = blocks(d, p.id), H = hotel(reg(d.r)); let best = null; const meals = B.filter(b => b.ev && isFood(b.p)).map(b => b.t);
  // 附近的店沒查到營業時間，只排 11 點到 21 點
  for (let t = 540; t + m <= (isFood(p) ? 1380 : DAYEND); t += 15) {
    if (issue(p, d.wd, t, m) || p.nb && (t < 660 || t + m > 1260)) continue; const pv = B.filter(b => b.t < t).at(-1), nx = B.find(b => b.t >= t);
    if (pv && pv.t + pv.m > t || nx && t + m > nx.t) continue;
    const a = leg(pv && !pv.fix ? pv.p : H, p).min, b = nx ? leg(p, nx.p).min : 0;
    if (pv ? pv.t + pv.m + a > t : 540 + a > t) continue; if (nx && !nx.fix && t + m + b > nx.t || nx?.fix && t + m + 20 > nx.t) continue;
    let c = a + b - (pv && nx ? leg(pv.p, nx.p).min : 0) + (t - 540) / 40;
    if (isFood(p)) { const want = [720, 1095].filter(w => !meals.some(x => Math.abs(x - w) < 150)); c += Math.min(...(want.length ? want : [900]).map(w => Math.abs(t - w))) / 2 + (want.length ? 0 : 60) }
    if (!best || c < best.c) best = { t, c };
  }
  return best;
}
// 重排一天：先就近走景點與商場，到用餐時間就安插最近的餐廳
function arrange(d) {
  const E0 = evs(d); if (!E0.length) return; const F = fixed(d), H = hotel(reg(d.r)), rest = E0.map(e => ({ e, p: P[e.id] })); let cur = 540, pos = H, lunch = 0, dinner = 0;
  const skip = (t, m) => { for (const f of F) if (t < f.t + f.m && t + m > f.t) return f.t + f.m; return t };
  while (rest.length) {
    const cand = rest.map(x => {
      const w = leg(pos, x.p).min, m = x.e.m; let t = Math.max(cur + w, x.p.nb ? 660 : 540);
      if (isFood(x.p)) t = Math.max(t, !lunch && cur < 840 && x.p.o.some(([a]) => a < 840) ? 690 : 1050);
      t = Math.ceil(t / 15) * 15; for (let i = 0; i < 70 && (issue(x.p, d.wd, t, m) || skip(t, m) != t); i++) t = Math.max(t + 15, Math.ceil(skip(t, m) / 15) * 15);
      const bad = issue(x.p, d.wd, t, m) || t + m > 1440, close = Math.min(...x.p.o.map(o => o[1]));
      return { x, t, m, bad, s: (bad ? 1e4 : 0) + w * 1.1 + (t - cur) * .8 + (isFood(x.p) ? -20 : Math.max(0, close - 900) / 30) };
    }).sort((a, b) => a.s - b.s)[0];
    const { x, m } = cand; let t = cand.t; if (cand.bad) t = Math.max(540, Math.ceil(skip(cur + leg(pos, x.p).min, m) / 15) * 15);
    x.e.t = Math.min(t, 1440 - m); cur = x.e.t + m; pos = x.p; if (isFood(x.p)) x.e.t < 900 ? lunch = 1 : dinner = 1; rest.splice(rest.indexOf(x), 1);
  }
}
// 依晚數自動帶入一區的建議地點：市區組合優先，天數夠才排遠的一日遊
function suggest(rid) {
  T.ev = T.ev.filter(e => P[e.id].r != rid); const r = reg(rid), H = hotel(r), dd = days().filter(d => d.r == rid);
  const G = r.days.map((g, i) => ({ g, i, far: Math.max(...g.s.map(s => km(H.ll, s.ll))) })).filter(x => !x.g.s.some(s => s.st > 400)), near = G.filter(x => x.far < 13), far = G.filter(x => x.far >= 13), used = new Set(), eat = r.food.slice(), buy = r.shop.slice();
  const put = (d, p) => { const s = slot(d, p); if (!s) return false; T.ev.push({ id: p.id, k: d.k, t: s.t, m: p.st }); return true };
  const take = (arr, at, max) => { arr.sort((a, b) => km(at, a.ll) - km(at, b.ll)); return arr[0] && km(at, arr[0].ll) < max ? arr[0] : null }, drop = (a, x) => a.splice(a.indexOf(x), 1);
  for (const d of dd) {
    const F = fixed(d), free = 1290 - 540 - add(F, f => f.m) - (d.last && !d.first ? 240 : 0), full = free > 600;
    const pool = full && near.length <= dd.filter(x => x.i >= d.i).length ? (near.length ? near : far) : near.length ? near : full ? far : [];
    let at = H.ll; const g = (pool[0] || (full ? far[0] : null));
    if (g) { for (const a of [near, far]) if (a.includes(g)) drop(a, g); for (const s of g.g.s) if (put(d, s)) at = s.ll }
    if (full && g && g.far < 13 && near[0] && near.length > dd.filter(x => x.i > d.i).length) { const h = near.shift(); for (const s of h.g.s) put(d, s) }
    for (let i = 0; i < (full ? 2 : 1); i++) { const f = take(eat, i ? H.ll : at, 6) || take(eat, H.ll, 6); if (f && put(d, f)) drop(eat, f) }
    if (full) { const b = take(buy, at, 6); if (b && put(d, b)) drop(buy, b) }
    arrange(d); for (let w; (w = [...warn(d).keys()]).length;) { T.ev = T.ev.filter(e => e.id != w[0]); arrange(d) }   // 趕不上營業時間的就不自動帶入
  }
}
function fitDays(rid) { // 晚數或順序變了：放不下的地點重新找位置
  const dd = days().filter(d => d.r == rid);
  for (const e of T.ev.filter(e => P[e.id].r == rid)) { const d = dd.find(d => d.k == e.k), F = d && fixed(d).some(f => e.t < f.t + f.m && e.t + e.m > f.t); if (d && !F) continue; T.ev = T.ev.filter(x => x != e); auto(P[e.id], e.m) }
}
function auto(p, m = p.st, only) {
  const dd = days().filter(d => d.r == p.r && (only == null || d.i == only)); let best = null;
  for (const d of dd) { const s = slot(d, p, m); if (!s) continue; const E1 = evs(d), nearD = E1.length ? Math.min(...E1.map(e => km(P[e.id].ll, p.ll))) : km(hotel(reg(d.r)).ll, p.ll) / 2, c = s.c + nearD * 4 + add(E1, e => e.m) / 14; if (!best || c < best.c) best = { d, t: s.t, c } }
  let late = false; if (!best) { late = true; const d = dd.slice().sort((a, b) => add(blocks(a), e => e.m) - add(blocks(b), e => e.m))[0]; best = { d, t: Math.min(1380, Math.max(540, ...blocks(d).filter(b => b.key != 'out').map(b => b.t + b.m))) } }
  T.ev.push({ id: p.id, k: best.d.k, t: best.t, m }); return { ...best, late };
}
/* 區域順序：總移動時間加車資最少，頭尾用兩地來回機票各一半 */
const half = r => air(reg(r)).t / 2, ordCost = a => add(a.slice(1), (x, i) => { const l = lk(a[i], a[i + 1]); return l.m + l.y / 45 }) + (half(a[0]) + half(a.at(-1))) / 9;
function bestOrder(a) { if (a.length < 3) return a; if (a.length > 7) return a.slice().sort((x, y) => D.indexOf(reg(x)) - D.indexOf(reg(y))); let b = a, c = ordCost(a); const go = (h, r) => { if (!r.length) { const k = ordCost(h); if (k < c - 1e-6) { c = k; b = h } return } r.forEach((x, i) => go([...h, x], r.filter((_, j) => j != i))) }; go([], a); return b }
function setReg(list, nn) {
  const old = T.reg, want = Math.max(list.length, nn || (old.length ? total() : 6)); T.reg = list; if (!T.man) T.reg = bestOrder(list);
  if (nn || old.length != list.length) { const b = Math.floor(want / list.length || 0); T.n = Object.fromEntries(T.reg.map((r, i) => [r, b + (i < want % list.length ? 1 : 0)])) }
  T.ev = T.ev.filter(e => T.reg.includes(P[e.id].r)); for (const r of Object.keys(T.ed)) if (!T.reg.includes(r)) delete T.ed[r]; T.fx = {}; refit(); if (cd >= days().length) cd = 0;
}
const refit = () => { for (const r of T.reg) T.ed[r] ? fitDays(r) : suggest(r) };
const touch = p => { T.ed[p.r] = 1 };

/* 行程花費：每人 */
function tripCost() {
  const dd = days(), a = T.reg[0], z = T.reg.at(-1), A = air(reg(a)), Z = air(reg(z)), k = T.reg.length == 1 ? pk(reg(a)) : null, c = { air: k ? k.t : a == z ? A.t : A.t / 2 + Z.t / 2, bed: add(T.reg, r => night(hotel(reg(r))) * Math.max(0, nights(r) - (k ? k.ng : 0))) / V.ppl * V.rate, tix: add(T.ev, e => P[e.id].p?.y || 0) * V.rate, go: 0 };
  let y = (k ? reg(a).air.bus : A.bus / 2 + Z.bus / 2) + add(T.reg.slice(1), (r, i) => lk(T.reg[i], r).y); for (const d of dd) y += dayGo(d); c.go = y * V.rate; c.all = add(Object.values(c), x => x); c.pk = !!k; c.left = V.cap - c.all; return c;
}
// 當天交通：景點用原本查好的來回車資（同一張票只算一次），餐廳與商場的長距離用估計
function dayGo(d) {
  const m = new Map(), E1 = evs(d), H = hotel(reg(d.r)), own = new Set(); let y = 0, pv = H; const q = (a, b) => T.mv[a.id + '>' + b.id];
  for (const e of E1) { const p = P[e.id], c = q(pv, p); if (c) { own.add(e.id); y += mvY(c) } pv = p } if (E1.length && q(pv, H)) y += mvY(q(pv, H));
  // 同一組景點每一段都自己選了走法，就不再加原本查好的來回車資
  for (const e of E1) { const p = P[e.id]; if (p.c == 's' && !E1.every(x => P[x.id].c != 's' || P[x.id].di != p.di || own.has(x.id))) for (const g of reg(p.r).days[p.di].go) m.set(g.x.replace(/[（；].*/, ''), g.y) }
  y += add([...m.values()], v => v); pv = H; for (const e of E1) { const p = P[e.id]; if (p.c != 's' && !own.has(e.id) && ![...m.keys()].some(k => /一日券|周遊/.test(k))) y += Math.min(400, leg(pv, p).y); pv = p } return y;
}

/* ---------- 我的行程：畫面 ---------- */
const near = p => { const d = days()[cd], a = d && d.r == p.r ? evs(d).filter(e => e.id != p.id).map(e => P[e.id]) : [], b = a.length ? a : T.ev.filter(e => P[e.id].r == p.r && e.id != p.id).map(e => P[e.id]), c = b.length ? b : [hotel(reg(p.r))]; return c.map(x => [x, km(x.ll, p.ll)]).sort((x, y) => x[1] - y[1])[0] };
const price = p => p.nb ? E(p.x) : p.c == 's' ? (p.p.y ? '門票 ' + yen(p.p.y) + est(p.p.s) : '免費') : p.c == 'f' ? E(p.p) + est(p.s) : E(p.x);
function row(p) {
  const [x, k] = near(p), e = T.ev.find(e => e.id == p.id), d = e && days().find(d => d.r == p.r && d.k == e.k);
  return `<li class="it ${e ? 'on' : ''}" data-drag="${p.id}"><input type="checkbox" data-pick="${p.id}" ${e ? 'checked' : ''} aria-label="把${E(p.n)}排進行程">${p.img ? `<img src="${E(p.img)}" alt="" loading="lazy" draggable="false">` : `<span class="no">${KN[p.c][0]}</span>`}<div><button class="nm" data-info="${p.id}">${E(p.n)}</button><small>${price(p)}，停留 ${dur(p.st)}</small><small>${hours(p)}${hest(p)}</small><small>${d ? `<b>第 ${d.i + 1} 天 ${hm(e.t)}</b>` : `離${E(x.name || x.n)} ${k < 1 ? Math.round(k * 100) * 10 + ' 公尺' : k.toFixed(1) + ' 公里'}`}</small></div><span class="grip" aria-hidden="true">⠿</span></li>${p.c == 's' && NB[p.id] ? `<li class="nbli">${nbBox(p, e ? 3 : 0)}</li>` : ''}`;
}
const FL = [['all', '全部'], ['s', '景點'], ['f', '美食'], ['b', '購物'], ['m', '影片遊記']];
function section(rid) {
  const r = reg(rid), dd = days().filter(d => d.r == rid), G = [['s', '景點', r.days.flatMap(d => d.s)], ['f', '美食', r.food], ['b', '商場', r.shop]].filter(g => flt == 'all' || flt == g[0]);
  return `<section class="sec" id="sec-${rid}"><h2>${E(city(r))}</h2><p class="dim">第 ${dd[0].i + 1}${dd.length > 1 ? `–${dd.at(-1).i + 1}` : ''} 天，住${E(hotel(r).name)}。清單依離行程的遠近排列。</p>${G.map(([k, t, a]) => { const s = a.slice().sort((x, y) => inT(y.id) - inT(x.id) || near(x)[1] - near(y)[1]), key = rid + k, n = flt == 'all' && !open[key] ? Math.max(4, s.filter(p => inT(p.id)).length + 2) : 99; return `<h3>${k == 'f' ? '這區名店' : t}</h3><ul class="list">${s.slice(0, n).map(row).join('')}</ul>${s.length > n ? `<button data-more="${key}">再看 ${s.length - n} 個${t}</button>` : ''}` }).join('')}${flt == 'all' || flt == 'm' ? media(r) : ''}</section>`;
}
const KT = { train: '鐵路', plane: '飛機', bus: '日間巴士', night: '夜行巴士', ferry: '渡輪' };
// 兩區之間的走法：預設第一種，其他的可以改選
const legOpt = (a, b) => {
  const L = lks(a, b), l = lk(a, b), id = L.a + L.b; return `<li class="leg">${KT[l.k]}：${E(l.t)}，約 ${dur(l.m)}，${yen(l.y)}${est(l.s)} ${link(l.u, '來源')}${L.o.length > 1 ? `<details data-open="lk${id}" ${open['lk' + id] ? 'open' : ''}><summary>比較 ${L.o.length} 種走法</summary>${L.o.map((o, i) => `<label class="opt"><input type="radio" name="lk-${id}" value="${i}" ${o == l ? 'checked' : ''}><b>${KT[o.k]}，${dur(o.m)}</b><b class="r">${yen(o.y)}</b><span class="m"><small>${E(o.t)}${est(o.s)} ${link(o.u, '來源')}</small></span></label>`).join('')}<p class="dim">每人單程。飛機時間含進出機場。搭夜車時，房費沒有扣掉車上那一晚。</p></details>` : '<br><span class="dim">只查到這一種走法</span>'}</li>`;
};
function routeHtml() {
  const a = T.reg[0], z = T.reg.at(-1), A = air(reg(a)), Z = air(reg(z)), b = bestOrder(T.reg), dy = add(T.reg.slice(1), (r, i) => lk(T.reg[i], r).y) - add(b.slice(1), (r, i) => lk(b[i], r).y), dm = add(T.reg.slice(1), (r, i) => lk(T.reg[i], r).m) - add(b.slice(1), (r, i) => lk(b[i], r).m);
  return `<ol class="route"><li class="leg">桃園飛${E(city(a))}，${E(A.n)}${a == z ? '來回' : '單程約'} ${nt(a == z ? A.t : A.t / 2)}${a == z ? '' : est('e')}</li>${T.reg.map((r, i) => `${i ? legOpt(T.reg[i - 1], r) : ''}<li class="stop" data-regrow="${r}"><span class="grip" data-regdrag="${r}" aria-hidden="true">⠿</span><b>${E(city(r))}</b><button data-n="${r}:-1" aria-label="${E(city(r))}少一晚" ${nights(r) < 2 ? 'disabled' : ''}>－</button><output>${nights(r)} 晚</output><button data-n="${r}:1" aria-label="${E(city(r))}多一晚" ${total() > 13 ? 'disabled' : ''}>＋</button><button data-up="${i}" aria-label="${E(city(r))}往前移" ${i ? '' : 'disabled'}>↑</button></li>`).join('')}${a == z ? '' : `<li class="leg">${E(city(z))}飛桃園，${E(Z.n)}單程約 ${nt(Z.t / 2)}${est('e')}</li>`}</ol>${b.join() != T.reg.join() ? `<div class="tip">改走${b.map(r => E(city(r))).join('、')}比較順${dm > 0 ? `，少搭約 ${dur(dm)}` : ''}${dy > 0 ? `，省 ${yen(dy)}` : ''}。<br><button data-act="best">套用建議順序</button></div>` : T.reg.length > 2 ? '<p class="dim" style="margin-top:8px">這已經是時間與車資最省的順序。</p>' : ''}`;
}
// 這一天的每一段路
const stops = d => { const h = hotel(reg(d.r)), a = evs(d).map(e => P[e.id]); return a.length ? [h, ...a, h] : [] };
const dayLegs = d => { const a = stops(d); return a.length ? `<h3 style="margin-top:20px">第 ${d.i + 1} 天怎麼走</h3><p class="dim">點一段看路線、逐步指引，也可以換走法，花費會跟著改。</p><div class="lgs">${a.slice(1).map((p, i) => legBox(a[i], p)).join('')}</div>` : '' };
function drawPlan() {
  $('app').append($('cal'));      // 重畫清單前先把時間表移出來，手機版畫完再放回清單中間
  const chips = D.map(r => `<label><input type="checkbox" data-reg="${r.id}" ${T.reg.includes(r.id) ? 'checked' : ''}>${E(city(r))}</label>`).join('');
  if (!T.reg.length) { $('view').innerHTML = `<h2>想去哪幾區？</h2><p>勾一個或多個區域，會自動排好順序、住幾晚，並帶入附近的景點、美食和商場。之後都可以改。</p><div class="regs">${chips}</div><h3 style="margin-top:20px">或從這些組合開始</h3><div class="regs">${[['tokyo', 'kanazawa', 'osaka'], ['osaka', 'hiroshima', 'fukuoka'], ['tokyo', 'nagoya', 'osaka']].map(a => `<button data-set="${a}">${a.map(r => E(city(r))).join('、')}</button>`).join('')}</div>`; return }
  const c = tripCost(), dd = days(), gw = dd.some(d => d.dt >= new Date(2027, 3, 29) && d.dt < new Date(2027, 4, 6));
  $('view').innerHTML = `<h2>${dd.length} 天 ${T.reg.length} 區</h2><div class="regs">${chips}</div>
<div class="calc"><label>出發日<input type="date" id="start" value="${T.start}" min="2027-01-10" max="2028-03-31"></label></div>${gw ? '<p class="over">這段日期碰到黃金週，機票和房價會明顯變貴。</p>' : ''}
<h3>路線</h3>${routeHtml()}
<div class="tip"><b>每人 ${nt(c.all)}</b>，${left(c)}<details ${open.cost ? 'open' : ''} data-open="cost"><summary>費用明細與設定</summary>${bars(c)}${calc()}<p class="dim">含來回機票、飯店、門票與交通，不含餐費與購物。要換飯店、航班或機加酒，到「看各區」裡改。${T.reg.length > 1 && T.reg.some(r => pk(reg(r))) ? '走好幾個區域時，機加酒不會算進來，因為套裝只包一個地方的飯店。' : ''}</p></details></div>
<div id="calhere"></div>
${dayLegs(dd[cd] || dd[0])}
<div class="filter" role="group" aria-label="篩選">${FL.map(([k, t]) => `<button data-flt="${k}" aria-pressed="${k == flt}">${t}</button>`).join('')}</div>
<p class="dim" style="margin-top:10px">打勾會自動排進時間表，也可以把項目拖到想要的日期和時間。</p>${T.reg.map(section).join('')}`;
}
const list = () => { const y = $('side').scrollTop, w = scrollY; drawPlan(); setTimeout(fillLegs); if (innerWidth < 900) $('calhere').append($('cal')); $('side').scrollTop = y; if (innerWidth < 900) scrollTo(0, w) };
const H0 = 420, YP = t => (t - H0) + 0;     // 時間表從 7:00 開始，畫到 24:00
function drawCal() {
  const el = $('cal'), gw = $$('.gridwrap')[0], sx = gw?.scrollLeft || 0, sy = gw ? gw.scrollTop : null; if (!T.reg.length) { el.hidden = true; return } el.hidden = false; const dd = days(), p = innerWidth < 900 ? 1 : .92;
  el.style.setProperty('--p', p + 'px'); el.style.setProperty('--n', dd.length);
  const dn = d => `${d.dt.getMonth() + 1}/${d.dt.getDate()}（${WD[d.wd]}）`, bad = add(dd, d => warn(d).size);
  el.innerHTML = `<div class="calhead"><h2>時間表</h2>${bad ? `<span class="over">${bad} 個地方要調整</span>` : ''}<button data-act="all">重排全部順序</button><button data-act="copy">複製行程文字</button><button data-act="clear">清空</button></div>
<div class="dtabs" role="group" aria-label="選擇日期">${dd.map(d => `<button data-cd="${d.i}" aria-pressed="${d.i == cd}">第 ${d.i + 1} 天<br>${dn(d)}</button>`).join('')}</div>
<div class="gridwrap"><div class="gin"><div class="gh"><div class="dh corner"></div>${dd.map(d => `<div class="dh ${d.i == cd ? 'cur' : ''}"><button data-cd="${d.i}">第 ${d.i + 1} 天 ${dn(d)}</button><div class="t"><span>${E(city(d.r))}</span>${evs(d).length ? `<button data-arr="${d.i}">排順序</button><button data-dgo="${d.i}">走法</button>` : ''}</div></div>`).join('')}</div>
<div class="gb"><div class="hrs">${Array.from({ length: 16 }, (_, i) => `<span style="top:calc(${(i + 1) * 60}*var(--p))">${i + 8}:00</span>`).join('')}</div>${dd.map(col).join('')}</div></div></div>`;
  if (innerWidth < 900) $('calhere')?.append(el);
  const g = $$('.gridwrap')[0]; g.scrollLeft = sx; g.scrollTop = sy ?? 100 * p;
}
const dayLink = d => { const a = evs(d).map(e => P[e.id]), h = hotel(reg(d.r)); return a.length ? `https://www.google.com/maps/dir/?api=1&origin=${encodeURIComponent(q1(h))}&destination=${encodeURIComponent(q1(h))}&waypoints=${encodeURIComponent(a.slice(0, 9).map(q1).join('|'))}` : '' };
function warn(d) { const m = new Map(), B = blocks(d); let pv = null; for (const b of B) { if (b.ev) { const s = issue(b.p, d.wd, b.t, b.m), l = pv ? leg(pv.fix ? hotel(reg(d.r)) : pv.p, b.p) : null; if (s) m.set(b.id, s); else if (pv && pv.t + pv.m > b.t) m.set(b.id, '和上一個重疊'); else if (l && !pv.fix && pv.t + pv.m + l.min > b.t + 4) m.set(b.id, `移動要 ${dur(l.min)}`); } else if (pv?.ev && pv.t + pv.m > b.t) m.set(pv.id, '和移動時段重疊'); pv = b } return m }
function col(d) {
  const B = blocks(d), W = warn(d); let out = '', pv = null; const lane = []; B.forEach((b, i) => { const o = B.filter((x, j) => j < i && x.t + x.m > b.t); b.ln = o.length ? [0, 1, 2].find(n => !o.some(x => x.ln == n)) ?? 0 : 0; b.lap = B.some(x => x != b && x.t < b.t + b.m && x.t + x.m > b.t) });
  for (const b of B) {
    const st = `top:calc(${YP(b.t)}*var(--p));height:calc(${b.m - 2}*var(--p));${b.lap ? `left:${3 + b.ln * 48}%;width:47%` : 'left:3px;right:3px'}`;
    if (pv && b.ev && !b.lap) { const l = leg(pv.fix ? hotel(reg(d.r)) : pv.p, b.p), gap = b.t - pv.t - pv.m; if (gap >= 15 && l.min) out += `<button class="mv" data-lgo="${(pv.fix ? hotel(reg(d.r)) : pv.p).id}|${b.p.id}" style="top:calc(${YP(b.t)}*var(--p) - 15px)">${l.x}</button>` }
    out += b.fix ? `<div class="ev fix" data-fx="${b.key}" style="${st}"><b>${E(b.n)}</b>${hm(b.t)}–${hm(b.t + b.m)}<br>${E(b.x)}</div>`
      : `<div class="ev" role="button" tabindex="0" data-c="${b.p.c}" data-ev="${b.id}" style="${st}" title="${E(b.p.n)}，${hm(b.t)}–${hm(b.t + b.m)}"><b>${E(b.p.n)}</b>${W.has(b.id) ? `<span class="w">${E(W.get(b.id))}</span><br>` : ''}${hm(b.t)}–${hm(b.t + b.m)}${b.p.c == 's' ? '<br>' + (b.p.p.y ? yen(b.p.p.y) : '免費') : ''}<span class="grip" aria-hidden="true">⠿</span><span class="rs"></span></div>`;
    pv = b;
  }
  return `<div class="col ${d.i == cd ? 'cur' : ''}" data-d="${d.i}">${out}</div>`;
}
function planText() { return days().map(d => `第 ${d.i + 1} 天 ${d.dt.getMonth() + 1}/${d.dt.getDate()}（${WD[d.wd]}）${city(d.r)}，住${hotel(reg(d.r)).name}\n` + blocks(d).map(b => `  ${hm(b.t)}–${hm(b.t + b.m)} ${b.fix ? b.n + '，' + b.x : b.p.n + (b.p.c == 's' ? `，${b.p.p.y ? yen(b.p.p.y) : '免費'}` : '') + `，${b.p.j}`}`).join('\n')).join('\n\n') + `\n\n每人約 ${nt(tripCost().all)}，含機票、飯店、門票與交通。` }

/* ---------- 路線與導航 ---------- */
const GM = { shin: 'transit', rail: 'transit', bus: 'transit', car: 'driving', bike: 'bicycling', walk: 'walking' };
const nm = p => p.name || p.n, perY = o => o.k == 'car' ? mvY(o) : o.y, pairOf = (a, b) => a.id + '>' + b.id;
const modeTxt = o => `${o.n} ${dur(o.min)} ${o.k == 'car' ? '一台 ' + yen(o.tot) : o.y ? yen(o.y) : '免費'}`;
// 建議走法：時間加上票價（每 18 日圓抵 1 分鐘）；單車要另外租、公車沒查到路線，所以排後面
const LESS = { bike: 30, bus: 12, car: 6 }, bestWay = os => { const c = o => o.min + perY(o) / 18 + (LESS[o.k] || 0) + (o.k == 'walk' ? Math.max(0, o.min - 20) * .6 : 0); return os.slice().sort((a, b) => c(a) - c(b))[0] };
const isT = o => ['rail', 'shin', 'bus'].includes(o.k), oid = o => o.id || o.k, ways = (a, b) => Route.all(a.r, a.ll, b.ll);
// 其他電車路線比較花時間，要用到才算：want 是 v: 開頭（選過的路線）就立刻算
const waysX = (a, b, want) => (want || '').startsWith('v:') || Route.hasMore(a.r, a.ll, b.ll) ? [...ways(a, b), ...Route.more(a.r, a.ll, b.ll)] : ways(a, b);
const choose = (a, b, k) => { const c = mode == 'plan' && T.mv[pairOf(a, b)], os = waysX(a, b, k || c?.v), f = i => i && os.find(o => oid(o) == i); return f(k) || c && (f(c.v) || os.find(o => o.k == c.k)) || bestWay(ways(a, b)) }, picked = (a, b) => choose(a, b);
const roads = r => Route.load(r, load);
const legTxt = (a, b) => { const w = picked(a, b), os = ways(a, b).map(o => w.k == o.k ? w : o), c = mode == 'plan' && T.mv[pairOf(a, b)]; return os.length ? os.map(o => `<span class="${o == w ? 'w' : ''}">${modeTxt(o)}${c && o == w ? '（已選）' : ''}</span>`).join('') : km(a.ll, b.ll) < .06 ? '<span>同一棟或隔壁</span>' : '<span>要搭船或長途巴士，點開看查過的走法</span>' };
const legBox = (a, b) => `<button class="lg" data-lgo="${a.id}|${b.id}"><b>${E(nm(a))}到${E(nm(b))}</b><span class="lm" ${Route.has(a.r, a.ll, b.ll) ? '' : 'data-wait'}>${Route.has(a.r, a.ll, b.ll) ? legTxt(a, b) : '計算走法中…'}</span></button>`;
// 畫面先出來，路線再一段一段補上
async function fillLegs() {
  for (const r of new Set($$('.lm[data-wait]').map(x => P[x.parentNode.dataset.lgo.split('|')[0]].r))) try { await roads(r) } catch (e) { console.error(e); $$('.lm[data-wait]').forEach(x => x.textContent = '路網載入失敗，點開可用 Google 地圖查詢') }
  for (let x; x = $$('.lm[data-wait]').find(x => Route.ready(P[x.parentNode.dataset.lgo.split('|')[0]].r));) { const [a, b] = x.parentNode.dataset.lgo.split('|').map(i => P[i]); x.removeAttribute('data-wait'); x.innerHTML = legTxt(a, b); await new Promise(r => setTimeout(r)) }
}
const colr = l => l.k == 'rail' ? l.c || '#2f62a8' : l.k == 'bus' ? '#e07a10' : '#1a73e8', shape = o => o.legs.filter(l => l.pts).map(l => ({ p: l.pts, c: colr(l), w: l.k == 'walk' }));
let wayNo = 0;
// 一天的路線：先畫直線，路網載入後改畫實際的街道與鐵路
async function dayWays(st, base = []) {
  const no = ++wayNo, seen = st.length && Route.ready(st[0].r) && st.every((p, i) => !i || Route.has(p.r, st[i - 1].ll, p.ll)); if (!seen) { JMap.route([]); JMap.ways(st.length ? [...base, { c: '#1a73e8', p: st.map(p => p.ll) }] : base) } if (!st.length) return;
  try { await roads(st[0].r) } catch { return } if (no != wayNo) return; const o = [], rest = []; for (let i = 1; i < st.length; i++) { if (!Route.has(st[0].r, st[i - 1].ll, st[i].ll)) await new Promise(r => setTimeout(r)); if (no != wayNo) return; const w = picked(st[i - 1], st[i]); w ? o.push(...shape(w)) : rest.push({ c: '#1a73e8', p: [st[i - 1].ll, st[i].ll] }) }
  JMap.ways([...base, ...rest]); JMap.route(o);
}

let N = null;       // 目前打開的路線：a、b 起終點 id，k 走法，list 這一天的站，i 第幾段，st 導航步驟
const regOf = ll => D.slice().sort((x, y) => km(ll, hotel(x).ll) - km(ll, hotel(y).ll))[0].id;
// 車站、地圖上點的地點沒有固定區域：離另一端的據點 120 公里內就算同一區
const rOf = (p, o) => p.c == 'x' && o.r != p.r && km(p.ll, hotel(reg(o.r)).ll) < 120 ? o.r : p.r;
function openDir(a, b, k) {
  const d = mode == 'plan' ? days()[cd] : null, s = d ? stops(d) : R ? [hotel(R), ...R.days[day - 1].s, hotel(R)] : [], i = s.findIndex((p, j) => j && s[j - 1].id == a && p.id == b);
  if ($('dlg').open) $('dlg').close(); endGo(); wayNo++; const ra = rOf(P[a], P[b]), rb = rOf(P[b], P[a]); N = { a, b, k, list: s, i, r: rb, far: ra != rb && [ra, rb] }; $('dir').classList.remove('pk'); $('app').dataset.dir = 1; $('card').hidden = true; $('dir').hidden = false; drawDir(); requestAnimationFrame(() => dirMap(true));
}
function closeDir() { if (!N) return; endGo(); N = null; delete $('app').dataset.dir; $('dir').hidden = true; $('dir').innerHTML = ''; JMap.route([]); requestAnimationFrame(() => drawMap()) }
const cur = () => N && !N.far && Route.ready(N.r) ? choose({ ...P[N.a], r: N.r }, P[N.b], N.k) : null;
// 地圖上標出上車、下車、換車的車站
const stPins = o => { const s = [], q = (l, ll, n, t) => s.push({ id: 'st' + s.length, ll, k: 's', c: colr(l), t, n: n + (l.k == 'bus' ? '站牌' : '站') }); for (const l of o?.legs || []) if (l.la && l.lb) { const z = s.at(-1); z && l.k == 'rail' && Route.dist(z.ll, l.la) < 30 ? (z.t = '換') : q(l, l.la, l.a, '上'); q(l, l.lb, l.b, '下') } return s };
function dirMap(fit) {
  if (!N) return; const a = P[N.a], b = P[N.b], o = cur(); setDots([]); JMap.ways(o ? [] : [{ c: '#1a73e8', p: [a.ll, b.ll] }]); JMap.route(o ? shape(o) : []); JMap.pins([...stPins(o), { id: a.id, ll: a.ll, k: 'h', c: '#1a73e8', t: '起', n: nm(a) }, { id: b.id, ll: b.ll, k: 's', c: '#d0301c', t: '終', n: nm(b) }]);
  if (!fit) return; const w = innerWidth >= 900, h = $('mapbox').clientHeight; JMap.fit([a.ll, b.ll, ...(o ? o.legs.flatMap(l => l.pts || []) : [])], 16.5, w ? { top: 70, bottom: 50, left: 420, right: 90 } : { top: 40, bottom: $('dir').offsetHeight + 24, left: 30, right: 60 });
}
const sta = (n, p) => n ? E(n) + (p == 'x' ? '' : '站') : '';
const xf = o => Math.max(0, o.legs.filter(l => l.k == 'rail').length - 1), wm = o => Math.round(add(o.legs.filter(l => l.k == 'walk'), l => l.min)), t1 = m => dur(Math.max(1, Math.round(m)));
const lnm = n => n.replace(/\(.*/, ''), lsh = n => lnm(n).replace(/^(東京メトロ|Osaka Metro ?|都営|.{2,3}市営地下鉄|.{2,3}市地下鉄)/, ''), way8 = (a, b) => ['北', '東北', '東', '東南', '南', '西南', '西', '西北'][Math.round(Route.brg(a, b) / 45) & 7];
const toN = l => l.b ? (/站牌$/.test(l.b) ? `「${E(l.b.replace(/站牌$/, ''))}」站牌` : sta(l.b)) : E(nm(P[N.b]));
// 一段路的詳細走法：從哪裡上車、往哪個方向、坐幾站、哪裡下車、怎麼換車
function tline(o, a, b) {
  const one = o.legs.length == 1, L = o.legs.map((l, i) => {
    const pv = o.legs[i - 1], tgt = l.b ? o.legs[i + 1]?.la : b.ll;
    if (l.k == 'rail') {
      return `<li class="ride" style="--c:${E(l.c || '#2f62a8')}"><p class="at"><b>${pv?.k == 'rail' ? `在${sta(l.a)}換車` : `${sta(l.a)}上車`}</b></p><p><span class="ln">${l.ln.map(n => E(lnm(n))).join('、')}</span></p><p>${l.to && l.to != l.dir ? `往${E(l.to)}方向，` : ''}下一站是${E(l.dir)}</p>${l.via.length > 1 ? `<details><summary>坐 ${l.stops} 站，約 ${t1(l.min)}</summary><p class="via">${l.via.map((n, j) => j == l.via.length - 1 ? `<b>${E(n)}（下車）</b>` : E(n)).join('、')}</p></details>` : `<p>坐 1 站，約 ${t1(l.min)}</p>`}<small>${pv?.k == 'rail' ? '換車和等車' : '進站和等車'}抓 ${l.wait} 分${l.exp ? '，車程以特急估算' : ''}${l.ln.length > 1 ? '，直通運轉或原車續搭' : ''}</small><p class="at off"><b>${sta(l.b)}下車</b></p></li>`;
    }
    if (l.k == 'bus') return l.city ? `<li class="ride" style="--c:#e07a10"><p class="at"><b>「${E(l.a)}」站牌上車</b></p><p><span class="ln">公車</span></p><small>約 ${t1(l.min)}，含等車。這裡只有站牌位置，幾號公車、有沒有直達，請看 Google 地圖。</small><p class="at off"><b>「${E(l.b)}」站牌下車</b></p></li>` : `<li class="ride" style="--c:#e07a10"><p class="at"><b>${l.sea ? '轉搭渡輪' : '轉搭公車或計程車'}</b></p><p>${l.a ? `從${sta(l.a)}` : '從出發地'}到${toN(l)}，約 ${(l.m / 1000).toFixed(1)} 公里</p><small>約 ${t1(l.min)}，班次請看 Google 地圖。</small></li>`;
    const v = l.tr ? '步行換車，走到' : l.k == 'walk' ? '走到' : l.k == 'bike' ? '騎到' : '坐到';
    return `<li class="foot"><p><b>${v}${toN(l)}</b></p>${pv?.k == 'rail' && tgt && Route.dist(pv.lb, tgt) > 120 ? `<small>在車站的${way8(pv.lb, tgt)}方，出站時找那一側的出口</small>` : ''}${l.st?.length ? `<details ${one ? 'open' : ''}><summary>${Route.fm(l.m)}，約 ${t1(l.min)}</summary><ol class="st">${l.st.map(s => `<li><i aria-hidden="true">${s.ic}</i><span>${E(s.x)}</span><small>${Route.fm(s.m)}</small></li>`).join('')}</ol></details>` : `<small>${Route.fm(l.m)}，約 ${t1(l.min)}</small>`}</li>`;
  });
  return `<ol class="tl"><li class="pt"><b>${E(nm(a))}</b></li>${L.join('')}<li class="pt"><b>${E(nm(b))}</b></li></ol>`;
}
const chipsOf = o => o.legs.map(l => l.k == 'walk' ? l.min < 1 ? '' : `<span class="wk">走 ${Math.round(l.min)} 分</span>` : l.k == 'rail' ? `<span class="ln" style="--c:${E(l.c || '#2f62a8')}">${E(lsh(l.ln[0]))}</span>` : `<span class="ln" style="--c:#e07a10">${l.sea ? '渡輪' : l.city ? '公車' : '公車或計程車'}</span>`).filter(Boolean).join('<i aria-hidden="true">›</i>');
// 連外版：Google 的路線直接放在起點、終點下面；起終點或交通方式沒變就不重新載入
function gShow(k) {
  const g = $('dg'), a = P[N.a], b = P[N.b]; if (!g || !window.GKEY) return; if (km(a.ll, b.ll) < .06) { g.innerHTML = ''; g.dataset.s = ''; return }
  const m = N.far && lks(...N.far).o[0].k == 'plane' ? 'flying' : GM[k] || 'transit', s = `https://www.google.com/maps/embed/v1/directions?key=${encodeURIComponent(window.GKEY)}&origin=${encodeURIComponent(q1(a))}&destination=${encodeURIComponent(q1(b))}&mode=${m}&language=zh-TW`; if (g.dataset.s == s) return; g.dataset.s = s;
  g.innerHTML = `<details data-open="gg" ${open.gg === false ? '' : 'open'}><summary>Google 的路線與時間</summary><iframe id="gme" title="Google 地圖路線" loading="lazy" allowfullscreen referrerpolicy="strict-origin-when-cross-origin" src="${E(s)}"></iframe><div class="acts">${link(gdir(a, b, m == 'flying' ? 'transit' : m), m == 'transit' ? '看月台、出口和下一班車' : '用 Google 地圖開啟', 'btn')}</div></details>`;
}
async function drawDir() {
  if (N.pk) return drawPick();
  const n0 = N, a = P[N.a], b = P[N.b], r = reg(N.r), sel = (k, l) => `<div class="odr"><span>${l}</span><button data-pk="${k}" aria-label="更改${l}，目前是${E(nm(P[N[k]]))}"><b>${E(nm(P[N[k]]))}</b><i aria-hidden="true">▾</i></button></div>`;
  const top = `<button class="x" data-act="dirx" aria-label="關閉路線">×</button><h2>路線</h2>${N.i > 0 ? `<div class="seg"><button data-seg="-1" ${N.i > 1 ? '' : 'disabled'} aria-label="上一段">‹</button><span>這一天的第 ${N.i} 段，共 ${N.list.length - 1} 段</span><button data-seg="1" ${N.i < N.list.length - 1 ? '' : 'disabled'} aria-label="下一段">›</button></div>` : ''}<div class="od"><div>${sel('a', '起點')}${sel('b', '終點')}</div><button data-act="swap" aria-label="起點終點對調">⇅</button></div>`;
  if (!$('dh')) $('dir').innerHTML = '<div id="dh"></div><div id="dg"></div><div id="db"></div>'; $('dh').innerHTML = top; const db = $('db'), put = h => db.innerHTML = h;
  if (N.far) { put(farBox(...N.far, a, b)); return gShow() }
  if (!Route.ready(N.r)) { put('<p class="dim">載入這一區的街道與電車路線…</p>'); try { await roads(N.r) } catch (e) { console.error(e); if (N == n0) { put(`<p>路網載入失敗。</p>${link(gdir(a, b), '改用 Google 地圖', 'btn')}`); gShow() } return } if (N != n0 || N.pk) return; dirMap(true) }
  const A = { ...a, r: N.r }, o = cur(), os = waysX(A, b), more = Route.hasMore(N.r, a.ll, b.ll), y = $('dir').scrollTop, go = [...new Set([a, b].filter(p => p.c == 's').flatMap(p => reg(p.r).days[p.di].go.map(g => `${g.x}${g.y ? '，每人 ' + yen(g.y) : ''}`)))], mv = T.mv[N.a + '>' + N.b], on = o && mode == 'plan' && N.i > 0 && mv && (mv.v || mv.k) == oid(o);
  if (o) N.k = oid(o);
  const sc = m => m.min + m.y / 18 + xf(m) * 4 + (m.k == 'bus' ? 1e3 : 0), tr = os.filter(isT).sort((x, y) => sc(x) - sc(y)), rl = tr.filter(m => m.k != 'bus'), tags = new Map(), tag = (f, n) => { const v = rl.map(f), w = Math.min(...v); if (Math.max(...v) > w) { const m = rl[v.indexOf(w)]; tags.set(m, [...tags.get(m) || [], n]) } }; tag(m => m.min, '最快'); tag(m => m.y, '最省'); tag(xf, '換車最少'); tag(wm, '走路最少');
  const acts = `<div class="acts"><button class="go1" data-act="start">開始導航</button>${mode == 'plan' && N.i > 0 ? `<button data-act="use" aria-pressed="${!!on}">${on ? '已選這個走法' : '用這個走法'}</button>` : ''}${window.GKEY || !o ? '' : link(gdir(a, b, GM[o.k]), 'Google 地圖', 'btn')}</div>`;
  const tab = (k, n, m, s) => `<button data-mode-k="${E(k)}" aria-pressed="${s}"><span>${n}</span><b>${dur(m.min)}</b><small>${m.k == 'car' ? '一台 ' + yen(m.tot) : m.y ? yen(m.y) : '免費'}</small></button>`, bt = tr.length && (isT(o) ? o : bestWay(rl.length ? rl : tr));
  const cd1 = m => { const x = m == o, tg = tags.get(m); return `<li class="${x ? 'on' : ''}"><button class="rc" data-way="${E(oid(m))}" aria-expanded="${x}"><span class="r1"><b>${dur(m.min)}</b><span>每人 ${yen(m.y)}</span>${(tg || []).map(n => `<em>${n}</em>`).join('')}</span><span class="chips">${chipsOf(m)}</span><small>${m.k == 'bus' ? '只知道站牌位置，路線請看 Google 地圖' : `${xf(m) ? `換車 ${xf(m)} 次` : '不用換車'}，走路共 ${wm(m)} 分`}</small></button>${x ? `<div class="rd">${acts}${tline(m, a, b)}</div>` : ''}</li>` };
  put(`${os.length ? `<div class="mt" role="group" aria-label="交通方式">${bt ? tab(oid(bt), '大眾運輸', bt, isT(o)) : ''}${os.filter(m => !isT(m)).map(m => tab(m.k, m.n, m, m == o)).join('')}</div>
${isT(o) ? `<ul class="rcs">${tr.map(cd1).join('')}</ul>${!more && rl.length ? '<p class="dim">正在找其他電車路線…</p>' : ''}` : acts + tline(o, a, b)}${o.k == 'car' ? `<p class="dim">依這一區的公定費率估算${V.ppl > 1 ? `，${V.ppl} 人平均每人 ${yen(perY(o))}` : ''}。沒有算塞車、深夜加成${o.toll ? '，已含高速公路過路費的估計' : ''}。</p>` : o.k == 'bike' ? '<p class="dim">費用以共享單車每 30 分鐘約 ¥165 估算，各地不同，山區或小鎮可能租不到。</p>' : ''}` : km(a.ll, b.ll) < .06 ? '<p>兩個地方在同一棟或隔壁，不用移動。</p>' : `<p>這一段要搭船或長途巴士，街道與電車資料算不出來。</p><div class="acts">${link(gdir(a, b), '用 Google 地圖查班次', 'btn go1')}</div>`}
${go.length ? `<h3>行程裡查過的走法</h3><ul class="gox">${go.map(g => `<li>${E(g)}</li>`).join('')}</ul>` : ''}<p class="dim">上面的走法是用車站與街道資料估算的，沒有月台、即時班次和路況。${window.GKEY ? '和 Google 不同時，以 Google 為準。' : '出發前請點 Google 地圖確認。'}</p>`);
  $('dir').scrollTop = y; gShow(o?.k);
  if (o && isT(o) && !more && rl.length) setTimeout(() => { if (N != n0 || N.pk || N.st) return; Route.more(N.r, a.ll, b.ll); drawDir() }, 60);
}
// 起點和終點在不同區域：列出查過的城市間走法
function farBox(ra, rb, a, b) {
  const o = lks(ra, rb).o, fast = Math.min(...o.map(x => x.m)), cheap = Math.min(...o.map(x => x.y)), many = o.length > 1;
  return `<h3>${city(ra)}到${city(rb)}</h3><ul class="farl">${o.map(x => `<li><b>${KT[x.k]}，${dur(x.m)}</b><b>每人 ${yen(x.y)}</b><small>${E(x.t)}${est(x.s)} ${link(x.u, '來源')}</small><span>${many && x.m == fast ? '<em>最快</em>' : ''}${many && x.y == cheap ? '<em>最省</em>' : ''}</span></li>`).join('')}</ul>${window.GKEY ? '' : `<div class="acts">${link(gdir(a, b), 'Google 地圖', 'btn go1')}</div>`}<p class="dim">這兩個地方在不同區域，時間只算城市之間，飛機已含進出機場。到車站或機場的路，請把終點改成車站再查一次。</p>`;
}

/* ---------- 起點、終點的挑選清單 ---------- */
const X = {}, STA = {}, PKC = [['s', '景點'], ['f', '美食'], ['b', '購物'], ['h', '飯店'], ['sta', '車站']]; let xn = 0;
const newX = (n, ll, r) => { const id = 'x' + ++xn; X[id] = { id, n, j: n, c: 'x', ll, r: r || regOf(ll) }; return id };
const addSta = st => { for (const r in st || {}) STA[r] = st[r].map(([n, y, x], i) => X[`sta:${r}:${i}`] = { id: `sta:${r}:${i}`, n: /[駅站]$/.test(n) ? n : n + '站', j: n, c: 'x', ll: [y, x], r }) };
const MK = {}, addMk = m => { for (const r in m || {}) { MK[r] = {}; for (const k of ['h', 'b']) MK[r][k] = (m[r][k] || []).map(([n, y, x, t], i) => X[`mk:${r}:${k}:${i}`] = { id: `mk:${r}:${k}:${i}`, n, j: n, c: 'x', ll: [y, x], r, mk: k, x: t || '飯店' }) } };
function openPick(k) { const p = P[N[k]], o = P[N[k == 'a' ? 'b' : 'a']]; N.pk = { k, r: p.c == 'x' ? N.far ? p.r : N.r : p.r, c: p.c == 'x' ? p.mk || (p.id.startsWith('sta:') ? 'sta' : 's') : p.c, q: '', o }; drawPick(); if (innerWidth >= 900) $('pkq').focus() }
function closePick() { N.pk = null; $('dir').classList.remove('pk'); drawDir() }
function drawPick() {
  const K = N.pk; $('dir').classList.add('pk'); $('dir').innerHTML = `<div class="pkh"><button class="x" data-act="pkx" aria-label="回到路線">×</button><h2>選${K.k == 'a' ? '起點' : '終點'}</h2><input id="pkq" type="search" placeholder="搜尋全部景點、店家、車站" aria-label="搜尋地點" autocomplete="off" value="${E(K.q)}"><div class="pkr"><select id="pkr" aria-label="區域">${D.map(r => `<option value="${r.id}" ${r.id == K.r ? 'selected' : ''}>${E(city(r))}</option>`).join('')}</select>${navigator.geolocation ? '<button data-pkid="me">我的位置</button>' : ''}</div><div class="pkc" id="pkc" role="group" aria-label="類別"></div></div><div id="pkl"></div>`; $('dir').scrollTop = 0; listPick();
}
const pkRow = (p, o, far) => { const d = km(p.ll, o.ll) * 1000, sub = far ? city(p.r) + (p.mk ? p.x : p.c == 'x' ? '車站' : KN[p.c]) : p.nb ? p.x : p.mk ? '地圖上的' + p.x : p.c == 'h' ? `${V.ppl} 人每晚 ${yen(night(p))}` : p.c == 's' || p.c == 'b' || p.c == 'f' ? p.j != nm(p) ? p.j : '' : ''; return `<button data-pkid="${p.id}" ${p.id == N[N.pk.k] ? 'aria-current="true"' : ''}><span>${E(nm(p))}${sub ? `<small>${E(sub)}</small>` : ''}</span>${p.id == o.id ? '' : `<small>${Route.fm(d)}</small>`}</button>` };
function listPick() {
  const K = N.pk, r = reg(K.r), o = K.o, by = (x, y) => km(x.ll, o.ll) - km(y.ll, o.ll), q = K.q.trim().toLowerCase();
  const L = { s: r.days.flatMap(d => d.s), f: [...r.food, ...(NBR[K.r] || []).slice().sort(by)], b: [...r.shop, ...(MK[K.r]?.b || []).slice().sort(by)], h: [...r.hotels, ...(MK[K.r]?.h || []).slice().sort(by)], sta: (STA[K.r] || []).slice().sort(by) };
  $('pkc').hidden = !!q; $('pkc').innerHTML = PKC.map(([c, n]) => `<button data-pkc="${c}" aria-pressed="${c == K.c}">${n}<small>${L[c].length}</small></button>`).join('');
  if (!q) return void ($('pkl').innerHTML = L[K.c].map(p => pkRow(p, o)).join(''));
  const ns = p => [p.n, p.name, p.j, p.ja].map(x => (x || '').toLowerCase()), m = p => ns(p).some(x => x.includes(q)), rk = p => ns(p).includes(q) ? 0 : ns(p).some(x => x.startsWith(q)) ? 1 : 2, a = [...Object.values(P).filter(p => p.c != 'x' && m(p)), ...Object.values(STA).flat().filter(m), ...Object.values(MK).flatMap(k => k.h).filter(m)].sort((x, y) => (y.r == K.r) - (x.r == K.r) || rk(x) - rk(y) || !!(x.nb || x.mk) - !!(y.nb || y.mk) || by(x, y)).slice(0, 60);
  K.hit = a.length < 60 ? JMap.search(q).filter(h => h.l != 'sta' && !a.some(p => p.n == h.n)).sort(by).slice(0, 30) : [];
  $('pkl').innerHTML = (a.map(p => pkRow(p, o, 1)).join('') + K.hit.map((h, i) => `<button data-pkid="hit:${i}"><span>${E(h.n)}<small>地圖上的店家</small></span><small>${Route.fm(km(h.ll, o.ll) * 1000)}</small></button>`).join('') || '<p class="dim">清單裡找不到，換個關鍵字試試。</p>') + (window.GM?.on ? `<button data-pkg="1" class="pkg"><span>在 Google 找「${E(K.q.trim())}」<small>${E(city(r))}一帶的所有店家與地點</small></span></button><div id="pkgo"></div>` : '');
}
function setPick(id) {
  const K = N.pk, a = K.k == 'a', o = a ? N.b : N.a; N.pk = null; $('dir').classList.remove('pk'); if (id == 'me') { drawDir(); return locate(K.k) }
  if (id.startsWith('hit:')) { const h = K.hit[+id.slice(4)]; id = newX(h.n, h.ll) } P[id] ||= X[id]; id == o ? openDir(N.b, N.a) : openDir(a ? id : N.a, a ? N.b : id);
}
// 導航步驟：把每一段攤平，電車與公車各算一步
function flat(o) {
  const s = [], one = o.legs.length == 1; for (const l of o.legs) {
    if (l.k == 'rail') s.push({ ic: '車', x: `在${l.a}站搭${/^[A-Z]/.test(l.ln[0]) ? ' ' : ''}${lnm(l.ln[0])}`, sub: `${l.to && l.to != l.dir ? `往${l.to}方向，` : ''}下一站是${l.dir}，坐 ${l.stops} 站，在${l.b}站下車`, p: l.pts, m: l.m, t: l.min + l.wait, z: 14 });
    else if (l.k == 'bus') s.push({ ic: l.sea ? '船' : '公', x: l.city ? `在「${l.a}」站牌搭公車` : l.sea ? '轉搭渡輪' : '轉搭公車或計程車', sub: l.city ? `在「${l.b}」站牌下車，路線請看 Google 地圖` : `到${l.b ? l.b + '站' : nm(P[N.b])}，約 ${Math.round(l.min)} 分`, p: l.pts, m: l.m, t: l.min, z: 14 });
    else { const q = l.st?.length ? l.st : [{ ic: '↑', x: '往目的地走', m: l.m, p: l.pts }], w = add(q, x => x.m) || 1; q.forEach((x, i) => s.push({ ic: x.ic, x: x.x, sub: !one && !i && l.b ? `先走到${/站牌$/.test(l.b) ? l.b : l.b + '站'}` : '', p: x.p, m: x.m, t: l.min * x.m / w, z: o.k == 'car' ? 16.3 : 17.3 })) }
  }
  const e = P[N.b]; s.push({ ic: '旗', x: `抵達${nm(e)}`, sub: '', p: [e.ll], m: 0, t: 0, z: 17 }); return s;
}
function startGo() { const o = cur(); if (!o) return; N.st = flat(o); N.s = 0; $('dir').hidden = true; $('go').hidden = false; $('app').dataset.go = 1; JMap.fit([P[N.a].ll], 16); requestAnimationFrame(() => step(0)); navigator.wakeLock?.request('screen').then(w => N ? N.lock = w : w.release()).catch(() => { }) }
const say = t => { if (!N?.voice || !window.speechSynthesis) return; speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(t); u.lang = 'zh-TW'; speechSynthesis.speak(u) };
function step(i, at) {
  if (!N?.st) return; const s = N.st, q = s[i], b = q.p.length > 1 ? Route.brg(q.p[0], q.p.find((p, j) => j && Route.dist(q.p[0], p) > 12) || q.p.at(-1)) : N.b0 || 0, m = add(s.slice(i), x => x.m), t = add(s.slice(i), x => x.t), nx = s[i + 1], neu = N.s != i || !at; N.s = i; N.b0 = b;
  $('go').innerHTML = `<div class="now"><i aria-hidden="true">${q.ic}</i><div><b>${E(q.x)}</b><span>${q.m ? Route.fm(at?.left ?? q.m) : ''}${q.sub ? `${q.m ? '，' : ''}${E(q.sub)}` : ''}</span>${nx ? `<small>下一步：${E(nx.x)}</small>` : ''}</div></div><div class="ctl"><p><b>${m ? '剩 ' + dur(Math.max(1, Math.round(t))) : '已到達'}</b><span>${m ? Route.fm(m) : ''}${N.msg ? '，' + E(N.msg) : ''}</span></p><div><button data-act="prev" ${i ? '' : 'disabled'}>上一步</button><button data-act="next" class="go1" ${nx ? '' : 'disabled'}>下一步</button><button data-act="gps" aria-pressed="${!!N.gps}">跟著定位</button>${window.speechSynthesis ? `<button data-act="voice" aria-pressed="${!!N.voice}">語音</button>` : ''}<button data-act="endgo">結束</button></div></div>`;
  JMap.now(q.p); JMap.me(at?.ll || q.p[0], b); JMap.cam(at?.ll || q.p[0], b, q.z); if (neu) say(q.x + (q.sub ? '，' + q.sub : q.m ? '，' + Route.fm(q.m) : ''));
}
function endGo() { if (!N) return; if (N.gps != null) navigator.geolocation.clearWatch(N.gps); N.lock?.release?.().catch(() => { }); window.speechSynthesis?.cancel(); N.st = null; N.gps = null; $('go').hidden = true; $('go').innerHTML = ''; delete $('app').dataset.go; JMap.now(null); JMap.me(null) }
// 拿不到定位時說明原因：被所在平台擋住、下載檔、沒給權限、收不到訊號
const geoMsg = (e, x = '請用上一步、下一步') => window.top != window.self ? '這個平台不開放網頁定位，' + x : location.protocol == 'file:' ? '下載檔拿不到定位，' + x : !e || e.code == 1 ? '還沒允許定位。請到手機設定打開瀏覽器的定位權限，再重新整理' : '暫時收不到定位訊號，請到窗邊或戶外再按一次「跟著定位」';
// 定位跟隨：找離目前位置最近的一步；偏離 80 公尺以上就從現在的位置重新計算
function gps() {
  if (N.gps != null) { navigator.geolocation.clearWatch(N.gps); N.gps = null; N.msg = ''; return step(N.s) }
  let got = 0; const geo = navigator.geolocation, stop = m => { if (!N) return; if (N.gps != null) geo?.clearWatch(N.gps); N.gps = null; N.msg = ''; toast(m); if (N.st) step(N.s) }; if (!geo) return stop(geoMsg());
  const on = async e => {
    if (!N?.st) return; got = 1; const ll = [e.coords.latitude, e.coords.longitude]; if (km(ll, P[N.b].ll) > 80) return stop('你目前不在這一區，請用上一步、下一步預覽');
    let best = null; N.st.forEach((s, i) => { if (i < N.s) return; let left = s.m, d = 1e9, l = 0; s.p.forEach((p, j) => { if (!j) { const x = Route.dist(ll, p); if (x < d) { d = x; left = s.m } return } const a = s.p[j - 1], L = Route.dist(a, p), k = Math.cos(a[0] * Math.PI / 180), y = p[0] - a[0], x = (p[1] - a[1]) * k, q = y * y + x * x, t = q ? Math.max(0, Math.min(1, ((ll[0] - a[0]) * y + (ll[1] - a[1]) * k * x) / q)) : 0, z = Route.dist(ll, [a[0] + y * t, a[1] + (p[1] - a[1]) * t]); if (z < d) { d = z; left = s.m - l - L * t } l += L }); if (!best || d < best.d - 6) best = { i, d, left: Math.max(0, left) } });
    N.msg = ''; if (best.d > 80 && e.coords.accuracy < 60 && Date.now() - (N.re || 0) > 15000 && !/^(shin|rail|bus|v:)/.test(N.k)) { N.re = Date.now(); P.me = { id: 'me', n: '我的位置', j: '我的位置', c: 'x', r: N.r, ll }; N.a = 'me'; const o = cur(); if (o) { N.st = flat(o); N.s = 0; N.msg = '已重新規劃路線'; dirMap(false); return step(0, { ll }) } }
    step(best.i, { ll, left: best.left });
  };
  // 沒給權限就停；精準定位逾時先改用一般定位再試；已經定位過的，短暫收不到訊號不中斷
  const bad = hi => e => { if (!N?.st) return; if (e.code == 1) return stop(geoMsg(e)); if (got) return; if (!hi) return stop(geoMsg(e)); geo.clearWatch(N.gps); N.gps = geo.watchPosition(on, bad(0), { maximumAge: 60000, timeout: 20000 }) };
  N.msg = '定位中'; N.gps = geo.watchPosition(on, bad(1), { enableHighAccuracy: true, maximumAge: 2000, timeout: 12000 }); step(N.s);
}
const locate = (side) => !navigator.geolocation ? (toast(geoMsg(null, '請從清單選地點')), drawDir()) : navigator.geolocation.getCurrentPosition(e => { if (!N) return; const ll = [e.coords.latitude, e.coords.longitude]; if (km(ll, hotel(reg(N.r)).ll) > 200) { toast(`你目前不在${city(N.r)}附近`); return drawDir() } P.me = { id: 'me', n: '我的位置', j: '我的位置', c: 'x', r: N.r, ll }; openDir(side == 'a' ? 'me' : N.a, side == 'b' ? 'me' : N.b) }, e => { toast(e.code == 1 ? geoMsg(e, '請從清單選地點') : '暫時收不到定位訊號，請從清單選地點'); if (N) drawDir() }, { maximumAge: 60000, timeout: 20000 });
// 從哪裡出發：行程裡的上一站，沒有就用飯店
function dirTo(id) {
  const p = P[id], s = mode == 'plan' ? stops(days().find(d => T.ev.some(e => e.id == id && d.r == p.r && e.k == d.k)) || days()[cd]) : R ? [hotel(R), ...R.days[day - 1].s] : [], i = s.findIndex((x, j) => j && x.id == id); if (mode == 'plan' && i > 0) cd = days().find(d => T.ev.some(e => e.id == id && d.r == p.r && e.k == d.k)).i;
  const a = i > 0 ? s[i - 1] : sel && P[sel] && sel != id && P[sel].r == p.r ? P[sel] : hotel(reg(p.r)); openDir(a.id == id ? s.find(x => x.id != id)?.id || a.id : a.id, id);
}

/* ---------- 地圖 ---------- */
const CH = [['day', '行程'], ['s', '景點'], ['f', '美食'], ['b', '購物'], ['h', '飯店'], ['cv', '超商藥妝']];
function drawMap(refit = true) {
  if (N) { mlv = ''; return dirMap(false) }
  $('chips').innerHTML = CH.filter(c => R || mode == 'plan' && T.reg.length || c[0] == 'day').map(([k, t]) => `<button data-chip="${k}" aria-pressed="${k == chip}">${k == 'day' && !R && mode != 'plan' ? '十個據點' : t}${'sfbh'.includes(k) && mlR() ? `<small>${allOf(mlR(), k).length}</small>` : ''}</button>`).join(''); listMap();
  let pins = [], ways = [], fit = [], path = [], shops = []; const pin = (p, t, n = p.name || p.n, o = {}) => pins.push({ id: p.id, ll: p.ll, k: p.c, t, n, sel: sel == p.id, ...o });
  const kinds = rs => rs.flatMap(r => chip == 'h' ? r.hotels : chip == 'cv' ? [hotel(r)] : [hotel(r), ...(chip == 's' ? r.days.flatMap(d => d.s) : chip == 'f' ? r.food : r.shop)]);
  if (mode == 'plan') {
    const dd = days(), d = dd[cd]; if (!dd.length) { D.forEach(r => pin(hotel(r), undefined, city(r))); fit = pins }
    else if (chip == 'day') {
      T.reg.slice(1).forEach((r, i) => ways.push({ c: '#6a4fb3', p: [hotel(reg(T.reg[i])).ll, hotel(reg(r)).ll] }));
      const a = evs(d).map(e => P[e.id]), h = hotel(reg(d.r)); T.reg.forEach(r => pin(hotel(reg(r)), undefined, r == d.r ? hotel(reg(r)).name : city(r))); a.forEach((p, i) => pin(p, i + 1 + ''));
      T.ev.filter(e => P[e.id].r == d.r && e.k != d.k).forEach(e => pin(P[e.id], '', '')); if (a.length) path = [h, ...a, h]; shops = a.flatMap(p => (NB[p.id] || []).map(x => x[0])); fit = [h, ...a];
    } else { let i = 0; kinds(d ? [reg(d.r)] : []).forEach(p => pin(p, p.c == 'h' ? undefined : ++i + '')) }
  } else if (!R) { D.forEach(r => pin(hotel(r), undefined, city(r))); fit = pins }
  else if (chip == 'day' && tab != 'food' && tab != 'shop') { const h = hotel(R), s = R.days[day - 1].s; pin(h); s.forEach((x, i) => pin(x, i + 1 + '')); path = [h, ...s, h]; shops = s.flatMap(p => (NB[p.id] || []).map(x => x[0])); fit = [h, ...s] }
  else { const a = chip == 'day' ? [hotel(R), ...(tab == 'food' ? R.food : R.shop)] : kinds([R]); let i = 0; a.forEach(p => pin(p, p.c == 'h' ? undefined : ++i + '')); fit = a.filter(p => km(p.ll, hotel(R).ll) < 25 || a.length < 9) }
  const L = mlR(), k = chip != 'day' ? chip : mode != 'plan' && { food: 'f', shop: 'b' }[tab]; if (L && k) shops = (k == 'cv' ? mlItems(L).a : allOf(L, k)).map(p => p.id);
  if (sel && NB[sel]) shops.push(...NB[sel].map(x => x[0]));
  if (sel && P[sel] && !pins.some(p => p.id == sel)) { const p = P[sel], q = p.mk && JMap.POI[dk(p)]; q ? pin(p, q[1], p.n, { c: q[0] }) : p.c != 'x' && pin(p) }
  const seen = new Set(pins.map(p => p.id)); setDots([...new Set(shops)].filter(i => (P[i].nb || P[i].mk) && !seen.has(i)).map(i => P[i]), !!k); JMap.pins(pins);
  dayWays(path, ways); if (!refit) return;
  // 打勾或換飯店時留在原本看的地方，換分類、換區或換排序才重新對準
  if (L && chip != 'day') { const v = [mode, L.id, chip, ml.ref, chip == 'cv' && !CV[L.id]?.length].join(); if (v != mlv) mlFit(L); mlv = v } else mlv = '', JMap.fit(fit.map(p => p.ll), R || mode == 'plan' && T.reg.length ? 14.5 : 7);
}
/* 地圖分類的完整清單：精選加上圖資裡的店家，和起終點的挑選清單是同一份 */
const ml = { on: true, ref: '' }, CV = {}, CL = []; let dots = [], dbig = false, dz = 0, mlk = '', mls = null, mlv = '';
const mlR = () => mode == 'plan' ? reg(days()[cd]?.r) : R;
const allOf = (r, k) => k == 's' ? r.days.flatMap(d => d.s) : k == 'f' ? [...r.food, ...(NBR[r.id] || [])] : k == 'b' ? [...r.shop, ...(MK[r.id]?.b || [])] : k == 'h' ? [...r.hotels, ...(MK[r.id]?.h || [])] : CV[r.id] || [];
const dk = p => p.mk == 'b' ? 'bs' : p.mk == 'h' ? 'hs' : p.mk == 'c' ? p.l : p.sn ? 'nc' : 'nb';
// 排序：預設精選在前，其他依離飯店遠近；選了某個地點，就全部依離那裡的遠近
function mlItems(r) {
  const h = hotel(r), f = P[ml.ref]?.r == r.id ? P[ml.ref] : null, o = f || h, by = (x, y) => km(x.ll, o.ll) - km(y.ll, o.ll), A = allOf(r, chip), own = A.filter(p => !p.nb && !p.mk), etc = A.filter(p => p.nb || p.mk).sort(by);
  return { o, f, a: f || chip == 'cv' ? A.slice().sort(by).slice(0, chip == 'cv' ? 80 : 999) : [...(chip == 'h' ? own.sort((x, y) => night(x) - night(y)) : own), ...etc] };
}
const mlPad = () => { const q = $('mapbox'), w = q.clientWidth, h = q.clientHeight; return innerWidth >= 900 && !$('ml').hidden ? { top: Math.min(150, h * .36), bottom: Math.min(60, h * .16), left: Math.min(370, w * .5), right: Math.min(90, w * .14) } : undefined };
function mlFit(r) { // 看得到大部分的店；太遠的郊區從清單點
  const { o, f, a } = mlItems(r), s = a.map(p => [p, km(p.ll, o.ll)]).filter(x => x[1] < 25).sort((x, y) => x[1] - y[1]), n = f ? 14 : chip == 'cv' ? 30 : Math.ceil(s.length * .8); JMap.fit([o, ...s.slice(0, n).map(x => x[0])].map(p => p.ll), f ? 16 : 15, mlPad());
}
function listMap() {
  const el = $('ml'), r = mlR(), on = r && chip != 'day' && ml.on; el.hidden = !on; $('app').toggleAttribute('data-ml', !!on); if (!on) return;
  if (chip == 'cv' && !CV[r.id]) { el.innerHTML = '<p class="dim" style="padding:14px">載入超商與藥妝店…</p>'; CV[r.id] = []; JMap.pois(r.id, ['cv', 'dr']).then(a => { CV[r.id] = a.map((p, i) => P[`cv:${r.id}:${i}`] = { ...p, id: `cv:${r.id}:${i}`, j: p.n, c: 'x', mk: 'c', r: r.id, x: p.l == 'cv' ? '超商' : '藥妝、藥局' }); if (chip == 'cv' && mlR() == r) drawMap() }).catch(e => { delete CV[r.id]; console.error(e); el.innerHTML = '<p style="padding:14px">店家載入失敗，請再點一次。</p>' }); return }
  const { o, f, a } = mlItems(r), t = CH.find(c => c[0] == chip)[1], key = r.id + chip + ml.ref, y = key == mlk ? el.scrollTop : 0, H = hotel(r), no = new Map(allOf(r, chip).filter(p => !p.nb && !p.mk).map((p, i) => [p.id, chip == 'h' ? '宿' : i + 1])), ae = document.activeElement, fc = el.contains(ae) && (ae.dataset.see ? `[data-see="${ae.dataset.see}"]` : ae.id ? '#' + ae.id : ae.dataset.pick ? `[data-pick="${ae.dataset.pick}"]` : ae.name == 'mlh' ? `[value="${ae.value}"]` : '');
  const li = p => { const own = no.has(p.id), q = own ? JMap.KIND[p.c] : JMap.POI[dk(p)], e = inT(p.id), can = p.c != 'h' && p.c != 'x', d = km(p.ll, o.ll) * 1000, sub = p.c == 'h' ? `${V.ppl} 人每晚 ${yen(night(p))}` : p.mk == 'h' ? '地圖上的飯店，沒有房價' : p.nb || p.mk ? E(p.x) : p.c == 'b' ? hours(p) : price(p); return `<li class="${e || p == H ? 'on' : ''}" ${can && mode == 'plan' ? `data-drag="${p.id}"` : ''}>${can ? `<input type="checkbox" data-pick="${p.id}" ${e ? 'checked' : ''} aria-label="把${E(nm(p))}排進行程">` : p.c == 'h' ? `<input type="radio" name="mlh" value="${p.id}" ${p == H ? 'checked' : ''} aria-label="住${E(nm(p))}">` : '<span></span>'}<button data-see="${p.id}" ${p.id == sel ? 'aria-current="true"' : ''}><i style="background:${q[0]}">${own ? no.get(p.id) : q[1]}</i><span><b>${E(nm(p))}</b><small>${own && chip != 's' ? '<em>精選</em>' : ''}${sub}</small></span><small>${d < 30 ? '' : Route.fm(d)}</small></button>${can && mode == 'plan' ? '<span class="grip" aria-hidden="true">⠿</span>' : ''}</li>` };
  const opt = (v, n) => `<option value="${v}" ${v == (f ? ml.ref : '') ? 'selected' : ''}>${E(n)}</option>`;
  el.innerHTML = `<div class="mlh"><b>${E(city(r))}${t} ${chip == 'cv' && a.length == 80 ? '最近 ' : ''}${a.length} ${chip == 's' ? '個' : '家'}</b><button class="x" data-act="mlx" aria-label="收起清單">×</button><select id="mlr" aria-label="排序">${opt('', chip == 's' ? '照建議順序' : chip == 'cv' ? '離飯店近的在前' : '精選在前，其他依離飯店遠近')}${chip == 'cv' ? '' : opt(H.id, '離飯店近的在前')}${r.days.flatMap(d => d.s).map(s => opt(s.id, `離${s.n}近的在前`)).join('')}</select><small>${chip == 'h' ? '圓圈是選住哪一間，點名稱看位置和路線。' : chip == 'cv' ? '點名稱看位置和路線。' : '打勾排進行程，點名稱看位置和路線。'}</small></div><ul>${a.map(li).join('')}</ul>`;
  el.scrollTop = y; if (fc) el.querySelector(fc)?.focus({ preventScroll: true });
  if (sel != mls || key != mlk) { const b = $$('#ml [aria-current]')[0], v = b?.getBoundingClientRect(), w = el.getBoundingClientRect(), h = el.firstChild.offsetHeight; if (v && (v.top < w.top + h || v.bottom > w.bottom)) el.scrollTop += v.top - w.top - h - 40 } mls = sel; mlk = key;
}
// 太擠的店合成一個數字，放大或點數字就會散開；放到最大時，同一棟的店排成一圈
const setDots = (a, big) => { dots = a; dbig = big; drawDots() };
function drawDots() {
  const z = JMap.zoom || 11, k = 512 * 2 ** z, rad = z >= 16.7 ? 0 : dbig ? 27 : 22, q = dots.map(p => ({ p, x: (p.ll[1] + 180) / 360 * k, y: (.5 - Math.asinh(Math.tan(p.ll[0] * Math.PI / 180)) / 2 / Math.PI) * k })), out = [], used = new Set(), same = {}; dz = z; CL.length = 0;
  q.forEach((a, i) => {
    if (used.has(i)) return; const m = [a]; if (rad) for (let j = i + 1; j < q.length; j++) if (!used.has(j) && Math.hypot(q[j].x - a.x, q[j].y - a.y) < rad) { used.add(j); m.push(q[j]) }
    if (m.length > 1) { CL.push(m.map(x => x.p)); const c = i => m.reduce((s, x) => s + x.p.ll[i], 0) / m.length; out.push({ id: 'cl:' + (CL.length - 1), n: '', ll: [c(0), c(1)], i: `cl|${dk(a.p)}|${m.length}` }); return }
    const g = Math.round(a.x / 12) + ',' + Math.round(a.y / 12), n = same[g] = (same[g] ?? -1) + 1, w = n * 1.05, l = n ? [a.p.ll[0] + Math.sin(w) * (20 + n * 2) / k * 360 * Math.cos(a.p.ll[0] * Math.PI / 180), a.p.ll[1] + Math.cos(w) * (20 + n * 2) / k * 360] : a.p.ll;
    out.push({ id: a.p.id, n: a.p.n, ll: l, i: 'dot|' + dk(a.p) });
  });
  JMap.nb(out);
}
function card(p, poi) {
  const c = $('card'); window.GM?.clear(); sel = p?.id || null; if (!p && !poi) { c.hidden = true; return }
  c.hidden = false; c.className = p?.img ? '' : 'noimg';
  if (p?.c == 'x') { c.innerHTML = `<div><h3>${E(p.n)}</h3><small>${E(p.x || '')}${p.mk == 'h' ? '，圖資沒有房價，請到訂房網站查' : ''}</small></div><div class="act">${link(gmap(p), 'Google 地圖', 'btn')}<button data-to="${p.id}" class="go1">路線</button></div><button class="x" data-act="card" aria-label="關閉">×</button>`; return }
  if (poi) { P.poi = { id: 'poi', n: poi.n, j: poi.n, c: 'x', ll: poi.ll, r: regOf(poi.ll) }; c.innerHTML = `<div><h3>${E(poi.n)}</h3><small>${{ sta: '車站', cv: '超商', dr: '藥妝、藥局', mu: '博物館', te: '寺院', sh: '神社', hi: '古蹟', ma: '商場', ca: '咖啡店', ho: '醫院', fer: '渡輪碼頭', apt: '機場' }[poi.l] || ''}</small></div><div class="act">${link(poi.u || 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(poi.n + ' ' + poi.ll.map(x => x.toFixed(5)).join(',')), 'Google 地圖', 'btn')}<button data-to="poi" class="go1">路線</button></div><button class="x" data-act="card" aria-label="關閉">×</button>`; return }
  c.innerHTML = `${p.img ? `<img src="${E(p.img)}" alt="">` : ''}<div><h3>${E(p.name || p.n)}</h3><small>${p.c == 'h' ? `${V.ppl} 人每晚 ${yen(night(p))}` : price(p)}</small><br><small>${p.c == 'h' ? E(p.access) : hours(p) + hest(p)}</small></div><div class="act">${p.c == 'h' ? `<button data-stay="${p.id}" ${hotel(reg(p.r)) == p ? 'disabled' : ''}>${hotel(reg(p.r)) == p ? '已選這間' : '住這間'}</button>` : `<button data-toggle="${p.id}">${inT(p.id) ? '移出行程' : '排進行程'}</button><button data-info="${p.id}">詳細</button>`}<button data-to="${p.id}" class="go1">路線</button></div><button class="x" data-act="card" aria-label="關閉">×</button>`;
}
function info(id) {
  const p = P[id], e = T.ev.find(e => e.id == id), dd = days(), d = e && dd.find(d => d.r == p.r && d.k == e.k), s = d && warn(d).get(id), B = d && blocks(d), i = B?.findIndex(b => b.id == id), pv = d && (B[i - 1]?.ev ? B[i - 1].p : hotel(reg(p.r))), r = reg(p.r);
  $('dlg').innerHTML = `<button class="x" data-act="close" aria-label="關閉" style="top:12px;right:12px">×</button><h2>${E(p.n)}</h2>${p.j == p.n ? '' : `<small lang="ja">${E(p.j)}</small>`}${s ? `<p class="over">${E(s)}</p>` : ''}
${e ? `<div class="form"><label>日期<select id="e-d">${dd.filter(x => x.r == p.r).map(x => `<option value="${x.k}" ${x.k == e.k ? 'selected' : ''}>第 ${x.i + 1} 天 ${x.dt.getMonth() + 1}/${x.dt.getDate()}</option>`).join('')}</select></label><label>開始<input id="e-t" type="time" step="900" value="${String(Math.floor(e.t / 60)).padStart(2, '0')}:${String(e.t % 60).padStart(2, '0')}"></label><label>停留（分鐘）<input id="e-m" type="number" min="15" max="720" step="15" value="${e.m}"></label></div>` : ''}
<div class="links"><button data-toggle="${id}" ${e ? '' : 'class="go1"'}>${e ? '移出行程' : '排進行程'}</button><button data-to="${id}">${pv ? `從${E(nm(pv))}過來的路線` : '看路線'}</button>${link(gmap(p), 'Google 地圖', 'btn')}</div>
${fig(p, p.c == 'f' ? p.x : '').replace('<figure>', '<figure style="margin-top:14px">')}<p class="price">${price(p)}</p>${p.note ? `<small>${E(p.note)}</small>` : ''}${p.d ? `<p>${E(p.d)}</p>` : p.nb ? '<p class="dim">店家取自公開圖資，沒有價格與營業時間，去之前請在 Google 地圖確認。</p>' : p.c == 'f' ? `<p>${E(p.x)}</p>` : ''}${hl(p)}${p.addr ? `<br><small lang="ja">${E(p.addr)}</small>` : ''}${rvw(p)}
${p.c == 's' ? `<p style="margin-top:8px">從市區過去：${r.days[p.di].go.map(g => `${E(g.x)}${g.y ? '，每人 ' + yen(g.y) : ''}${est(g.s)}`).join('；')}</p>` : ''}
<div class="links">${link(p.web, '官方網站')}${link(p.c == 's' ? p.p.u : p.u, p.c == 's' ? '票價來源' : '資料來源')}${p.nb ? '' : link(yt(p.n + ' ' + city(p.r)), 'YouTube 影片')}${link('https://www.google.com/search?q=' + encodeURIComponent(p.n + ' 遊記 部落格'), '部落格遊記')}</div>${window.GM?.on ? '<section id="gp"><h4>Google 評分、評論與照片</h4></section>' : ''}${rl(p)}${p.c == 's' ? nbBox(p) : ''}`;
  if (!$('dlg').open) $('dlg').showModal(); if (window.GM?.on) window.GM.place(p, $('gp'));
  const ch = () => { const [h, m] = $('e-t').value.split(':').map(Number), mm = Math.round(+$('e-m').value); if (isNaN(h) || !(mm >= 15)) return; snap(); e.k = +$('e-d').value; e.t = Math.min(1425, Math.max(H0, h * 60 + m)); e.m = Math.min(720, mm); touch(p); const n = days().find(d => d.r == p.r && d.k == e.k); cd = n.i; commit() };
  if (e) for (const k of ['e-d', 'e-t', 'e-m']) $(k).onchange = ch;
}

/* ---------- 變更行程 ---------- */
const snap = () => { undo = JSON.stringify(T) };
let tt; const toast = (m, u) => { $('toast').innerHTML = `<span>${E(m)}</span>${u ? '<button data-act="undo">復原</button>' : ''}`; $('toast').hidden = false; clearTimeout(tt); tt = setTimeout(() => $('toast').hidden = true, 6000) };
function commit(fit) { save(); const s = $('side').scrollTop, y = scrollY; draw(); $('side').scrollTop = s; if (innerWidth < 900) scrollTo(0, y); drawMap(fit); if (!$('card').hidden && sel) card(P[sel]) }
function toggle(id, dayI, t) {
  const p = P[id]; snap();
  if (inT(id) && dayI == null) { T.ev = T.ev.filter(e => e.id != id); touch(p); commit(); toast(`已移出「${p.n}」`, 1); return }
  if (!T.reg.includes(p.r)) { const first = !T.reg.length; setReg([...T.reg, p.r]); if (first) toast(`已建立${city(p.r)}行程`, 1) }
  T.ev = T.ev.filter(e => e.id != id); touch(p); let r;
  if (dayI != null) { const d = days()[dayI]; if (d.r != p.r) { toast(`第 ${dayI + 1} 天在${city(d.r)}，「${p.n}」在${city(p.r)}，請拖到${city(p.r)}的日期`); T = JSON.parse(undo); commit(); return } if (t == null) r = auto(p, p.st, dayI); else { r = { d, t }; T.ev.push({ id, k: d.k, t, m: p.st }) } } else {
    // 附近的店優先排在同一個景點那天
    const h = p.nb || p.c == 'f' ? T.ev.filter(e => (NB[e.id] || []).some(x => x[0] == id)).sort((a, b) => km(P[a.id].ll, p.ll) - km(P[b.id].ll, p.ll))[0] : null, d = h && days().find(d => d.r == p.r && d.k == h.k);
    if (d) { r = auto(p, p.st, d.i); if (r.late) { T.ev = T.ev.filter(e => e.id != id); r = null } } r ||= auto(p);
  }
  cd = r.d.i; commit(); toast(r.late ? `第 ${r.d.i + 1} 天已排滿或沒開，先放在 ${hm(r.t)}` : `「${p.n}」排在第 ${r.d.i + 1} 天 ${hm(r.t)}`, 1);
}

/* ---------- 拖曳：清單到時間表、時間表內移動與拉長、區域排序 ---------- */
let g = null;
const at = (x, y, s) => document.elementsFromPoint(x, y).find(e => e.matches?.(s) || e.closest?.(s))?.closest(s);
document.addEventListener('pointerdown', e => {
  if (e.button || e.target.closest('input,a,select,button:not(.nm)')) return; const mouse = e.pointerType == 'mouse', grip = e.target.closest('.grip'), rs = e.target.closest('.rs'); if (!mouse && !grip && !rs) return;
  const rg = e.target.closest('[data-regdrag]'), ev = e.target.closest('[data-ev],[data-fx]'), it = e.target.closest('[data-drag]'); if (!rg && !ev && !it) return;
  const b = ev?.getBoundingClientRect(); g = { x: e.clientX, y: e.clientY, on: 0, id: rg ? rg.dataset.regdrag : ev ? ev.dataset.ev || ev.dataset.fx : it.dataset.drag, k: rg ? 'reg' : rs ? 'size' : ev ? (ev.dataset.fx ? 'fix' : 'ev') : 'new', off: b ? e.clientY - b.top : 14, el: ev, pid: e.pointerId };
  if (!mouse) e.preventDefault();
});
document.addEventListener('pointermove', e => {
  if (!g || e.pointerId != g.pid) return; if (!g.on) { if (Math.hypot(e.clientX - g.x, e.clientY - g.y) < 6) return; g.on = 1; getSelection()?.removeAllRanges(); document.body.style.userSelect = 'none'; if (g.k != 'size') { const h = document.createElement('div'); h.id = 'ghost'; h.textContent = g.k == 'reg' ? city(g.id) : g.k == 'fix' ? '移動時段' : P[g.id].n; document.body.append(h) } if ((g.k == 'new' || g.k == 'ev') && innerWidth < 900) { $('tray').innerHTML = days().filter(d => d.r == P[g.id].r || !T.reg.length).map(d => `<div data-tray="${d.i}">第 ${d.i + 1} 天<br>${d.dt.getMonth() + 1}/${d.dt.getDate()}</div>`).join('') || `<div data-tray="-1">放開就加入<br>${E(city(P[g.id].r))}</div>`; $('tray').hidden = false } }
  e.preventDefault(); const p = parseFloat($('cal').style.getPropertyValue('--p')) || 1; g.cx = e.clientX; g.cy = e.clientY;
  if (g.k == 'size') { const q = T.ev.find(x => x.id == g.id); g.m = Math.min(720, Math.max(15, Math.round((q.m + (e.clientY - g.y) / p) / 15) * 15)); g.el.style.height = (g.m - 2) * p + 'px'; g.el.title = dur(g.m); return }
  const h = $('ghost'); h.style.left = e.clientX + 'px'; h.style.top = e.clientY - 26 + 'px'; $$('.shade').forEach(x => x.remove()); $$('.drop').forEach(x => x.classList.remove('drop')); g.to = null;
  if (g.k == 'reg') { const s = at(e.clientX, e.clientY, '[data-regrow]'); if (s && s.dataset.regrow != g.id) { s.classList.add('drop'); g.to = s.dataset.regrow } return }
  aim(e.clientX, e.clientY);
}, { passive: false });
setInterval(() => {
  if (!g?.on || g.k == 'reg' || g.k == 'size') return; const w = $$('.gridwrap')[0], b = w?.getBoundingClientRect(), x = g.cx, y = g.cy; if (!b || x < b.left || x > b.right || y < b.top || y > Math.min(b.bottom + 20, innerHeight)) return; const l = w.scrollLeft, t = w.scrollTop;
  if (y > Math.min(b.bottom, innerHeight) - 36) w.scrollTop += 14; if (y < b.top + 84) w.scrollTop -= 14; if (x > b.right - 36) w.scrollLeft += 14; if (x < b.left + 54) w.scrollLeft -= 14; if (l != w.scrollLeft || t != w.scrollTop) aim(x, y);
}, 40);
// 找出游標下的日期與時間，畫出虛線框
function aim(x, y0) {
  const p = parseFloat($('cal').style.getPropertyValue('--p')) || 1, h = $('ghost'); $$('.shade').forEach(x => x.remove()); $$('.drop').forEach(x => x.classList.remove('drop')); g.to = null;
  const tr = at(x, y0, '[data-tray]'); if (tr) { tr.classList.add('drop'); g.to = { d: +tr.dataset.tray }; return }
  const c = at(x, y0, '.col'); if (c) { const m = g.k == 'new' ? P[g.id].st : g.k == 'fix' ? days().flatMap(fixed).find(f => f.key == g.id).m : T.ev.find(x => x.id == g.id).m, y = y0 - c.getBoundingClientRect().top - g.off, t = Math.max(H0, Math.min(1440 - Math.min(m, 60), Math.round((y / p + H0) / 15) * 15)), d = days()[+c.dataset.d]; const s = document.createElement('div'); s.className = 'shade'; s.style.cssText = `top:${YP(t) * p}px;height:${m * p}px`; const w1 = g.k == 'fix' ? '' : d.r != P[g.id].r ? `這天在${city(d.r)}` : issue(P[g.id], d.wd, t, m); s.textContent = hm(t) + (w1 ? '，' + w1 : ''); c.append(s); c.classList.add('drop'); g.to = { d: d.i, t }; return }
  if (g.k == 'ev' && at(x, y0, '#side')) { h.textContent = '放開就移出行程'; g.to = 'out' } else if (g.k == 'ev') h.textContent = P[g.id].n;
}
let justDrag = 0;
const drop = ok => {
  if (!g) return; const q = g; g = null; $('ghost')?.remove(); $('tray').hidden = true; $$('.shade').forEach(x => x.remove()); $$('.drop').forEach(x => x.classList.remove('drop')); document.body.style.userSelect = ''; if (!q.on) return; justDrag = Date.now(); if (!ok) return drawCal();
  if (q.k == 'size') { snap(); const e = T.ev.find(x => x.id == q.id); if (q.m) e.m = q.m; touch(P[q.id]); return commit(false) }
  if (!q.to) return; if (q.k == 'reg') { snap(); const a = T.reg.filter(r => r != q.id), i = T.reg.indexOf(q.to); a.splice(i, 0, q.id); T.reg = a; T.man = 1; T.fx = {}; refit(); return commit() }
  if (q.to == 'out') return toggle(q.id); if (q.k == 'fix') { const f = days().find(d => fixed(d).some(f => f.key == q.id)); if (f.i != q.to.d) return toast('移動時段只能在同一天內調整'); snap(); T.fx[q.id] = q.to.t; cd = f.i; return commit(false) }
  if (q.to.d < 0) return toggle(q.id); if (q.k == 'new') return toggle(q.id, q.to.d, q.to.t);
  const d = days()[q.to.d], e = T.ev.find(x => x.id == q.id), p = P[q.id]; if (d.r != p.r) return toast(`第 ${d.i + 1} 天在${city(d.r)}，「${p.n}」在${city(p.r)}`); snap(); touch(p); if (q.to.t == null) { T.ev = T.ev.filter(x => x != e); auto(p, e.m, d.i) } else { e.k = d.k; e.t = q.to.t } cd = d.i; commit();
};
document.addEventListener('pointerup', () => drop(true)); document.addEventListener('pointercancel', () => drop(false)); document.addEventListener('dragstart', e => e.preventDefault());

/* ---------- 畫面切換與事件 ---------- */
function draw() { setTimeout(fillLegs); $('app').dataset.mode = mode; $$('.modes button').forEach(b => b.setAttribute('aria-pressed', b.dataset.mode == mode)); if (mode == 'plan') { drawPlan(); drawCal() } else { $('cal').hidden = true; drawExplore() } }
function route() {
  closeDir();
  const [a, b] = location.hash.slice(1).split('-'), p = R, m = mode; mode = a == 'plan' ? 'plan' : 'explore'; if (mode == 'explore') { R = D.find(r => r.id == a) || null; tab = R && VIEW[b] ? b : 'day'; day = Math.min(7, Math.max(1, +b || 1)) } else R = null;
  chip = 'day'; card(null); draw(); drawMap(); if (p != R && p || m != mode) { scrollTo(0, 0); $('side').scrollTop = 0 }
}
function go(id, d) { const h = id ? '#' + id + (d && d != 1 && d != 'day' ? '-' + d : '') : '#all'; if (location.hash == h) route(); else location.hash = h }
const keep = f => { const t = $$('.tabs')[0], y = t.getBoundingClientRect().top, s = innerWidth < 900 ? window : $('side'); addEventListener('hashchange', () => { const q = $$('.tabs')[0]; if (q) s.scrollBy(0, q.getBoundingClientRect().top - Math.min(y, innerHeight * .6)) }, { once: true }); f() };
const stay = id => { const p = P[id]; pick[p.r] = p.ja; commit(false); toast(`${city(p.r)}改住${p.name}，花費已更新`) };
const ACT = {
  best() { snap(); T.man = 0; T.reg = bestOrder(T.reg); T.fx = {}; refit(); cd = 0; commit(); toast('已改成建議順序', 1) }, all() { snap(); days().forEach(arrange); commit(); toast('每一天都重排好了', 1) },
  clear() { snap(); T = { ...blank(), start: T.start }; cd = 0; commit(); toast('已清空行程', 1) }, undo() { if (undo) { T = JSON.parse(undo); undo = null; cd = Math.min(cd, Math.max(0, days().length - 1)); $('toast').hidden = true; commit() } },
  mlx() { ml.on = false; listMap(); $$('#chips [aria-pressed=true]')[0]?.focus() }, dirx: closeDir, pkx: closePick, swap() { openDir(N.b, N.a, N.k?.startsWith('v:') ? 'rail' : N.k) }, start: startGo, prev() { step(N.s - 1) }, next() { step(N.s + 1) }, gps, voice() { N.voice = !N.voice; step(N.s) }, endgo() { endGo(); $('dir').hidden = false; dirMap(true) },
  use() { const o = cur(), k = N.a + '>' + N.b; snap(); if (T.mv[k] && (T.mv[k].v || T.mv[k].k) == oid(o)) delete T.mv[k]; else T.mv[k] = { k: o.k, v: oid(o), min: o.min, ...(o.k == 'car' ? { tot: o.tot } : { y: o.y }) }; const on = !!T.mv[k]; commit(false); drawDir(); toast(on ? `這段改成${o.n}，花費已更新` : '已改回原本的估計', 1) },
  card() { card(null); drawMap(false) }, close() { $('dlg').close() },
  async copy() { const t = planText(); try { await navigator.clipboard.writeText(t); toast('行程文字已複製，可以貼給朋友') } catch { $('dlg').innerHTML = `<button class="x" data-act="close" aria-label="關閉" style="top:12px;right:12px">×</button><h2>行程文字</h2><p class="dim">全選後複製，就能貼給朋友。</p><textarea readonly style="width:100%;height:50vh;font:inherit;font-size:14px;margin-top:10px;background:var(--soft);color:inherit;border:0;border-radius:8px;padding:10px">${E(t)}</textarea>`; $('dlg').showModal(); $$('#dlg textarea')[0].select() } }
};
document.addEventListener('click', e => {
  if (Date.now() - justDrag < 250) { e.preventDefault(); return } const v = e.target.closest('[data-ev]'); if (v) return info(v.dataset.ev); if (e.target == $('dlg')) return $('dlg').close(); const b = e.target.closest('button'); if (!b) return; const s = b.dataset;
  if (s.pk) return openPick(s.pk); if (s.pkid) return setPick(s.pkid); if (s.pkc) { N.pk.c = s.pkc; return listPick() } if (s.pkg) { const K = N.pk, q = K.q.trim(), h = hotel(reg(K.r)).ll; b.hidden = true; return window.GM.find(q, K.o.r == K.r ? K.o.ll : h, $('pkgo'), l => { if (N?.pk == K) setPick(newX(`Google 上的「${q}」`, l)) }) }
  if (s.lgo) return openDir(...s.lgo.split('|')); if (s.to) return dirTo(s.to); if (s.modeK || s.way) { const w = s.way; if (w && w == N.k) return; N.k = s.modeK || w; drawDir(); if (w) { const c = $$('.rcs .on')[0], q = $('dir'); if (c) { q.scrollTop = Math.max(0, q.scrollTop + c.getBoundingClientRect().top - q.getBoundingClientRect().top - 12); c.firstChild.focus({ preventScroll: true }) } } return dirMap(true) }
  if (s.seg) { const i = N.i + +s.seg, l = N.list; return openDir(l[i - 1].id, l[i].id) } if (s.dgo) { cd = +s.dgo; commit(false); const l = stops(days()[cd]); return openDir(l[0].id, l[1].id) }
  if (s.nbm) { open['nb' + s.nbm] = 1; $$(`[data-nbof="${s.nbm}"]`).forEach(x => x.outerHTML = nbBox(P[s.nbm], +x.dataset.k)); return }
  if ('go' in s) go(s.go); else if (s.mode) s.mode == 'plan' ? go('plan') : go(''); else if (s.act) ACT[s.act]?.(); else if (s.info) { if ($('dlg').open) $('dlg').close(); info(s.info); if (JMap.ok && P[s.info]) { sel = s.info; drawMap(false); JMap.fly(P[s.info].ll, 14.5) } }
  else if (s.toggle) { const o = $('dlg').open; toggle(s.toggle); if (o) inT(s.toggle) ? info(s.toggle) : $('dlg').close() } else if (s.chip) { ml.on = chip != s.chip || !ml.on; chip = s.chip; mlv = ''; drawMap(); if (innerWidth < 900 && ml.on && chip != 'day') $('mapbox').scrollIntoView({ block: 'start' }) }
  else if (s.see) { const p = P[s.see]; sel = p.id; card(p); drawMap(false); JMap.fly(p.ll, 16.2); if (innerWidth < 900) $('mapbox').scrollIntoView({ block: 'start' }) } else if (s.stay) stay(s.stay); else if (s.flt) { flt = s.flt; list() } else if (s.more) { open[s.more] = 1; list() }
  else if (s.set) { snap(); T.man = 0; T.ed = {}; setReg(s.set.split(','), 6); cd = 0; commit() } else if (s.n) { const [r, n] = s.n.split(':'); snap(); T.n[r] = Math.max(1, nights(r) + +n); refit(); cd = Math.min(cd, days().length - 1); commit() } else if (s.up) { snap(); const i = +s.up, a = T.reg.slice();[a[i - 1], a[i]] = [a[i], a[i - 1]]; T.reg = a; T.man = 1; T.fx = {}; refit(); commit() }
  else if (s.cd) { cd = +s.cd; chip = 'day'; commit(); if (innerWidth >= 900) $('sec-' + days()[cd].r)?.scrollIntoView({ block: 'start' }) } else if (s.arr) { snap(); const d = days()[+s.arr]; arrange(d); T.ed[d.r] = 1; cd = d.i; commit(); toast(`第 ${d.i + 1} 天重排好了`, 1) }
  else if (s.gs) { $('hits').hidden = true; $('q').value = ''; window.GM.search(s.gs) }
  else if (s.hit) { const [t, i] = [s.hit[0], s.hit.slice(2)]; $('hits').hidden = true; $('q').value = ''; if (t == 'p') { const p = P[i]; sel = i; if (mode == 'explore' && R?.id != p.r) go(p.r); setTimeout(() => { sel = i; drawMap(false); card(p); JMap.fly(p.ll, 15.5) }, 60) } else { const h = HIT[+i]; card(null, h); JMap.fly(h.ll, 15.8) } }
  else if (b.getAttribute('aria-pressed') == 'true') return; else if (s.tab) keep(() => go(R.id, s.tab)); else if (s.day) { const x = b.parentNode.scrollLeft; keep(() => go(R.id, +s.day)); requestAnimationFrame(() => { const q = $$('.days')[0]; if (q) q.scrollLeft = x }) }
});
document.addEventListener('keydown', e => { if (e.key == 'Escape' && N && !$('dlg').open) return N.pk ? closePick() : N.st ? ACT.endgo() : closeDir(); const v = e.target.closest?.('[data-ev]'); if (!v) return; if (e.key == 'Enter' || e.key == ' ') { e.preventDefault(); info(v.dataset.ev) } else if (e.key == 'ArrowUp' || e.key == 'ArrowDown') { e.preventDefault(); snap(); const q = T.ev.find(x => x.id == v.dataset.ev); q.t = Math.min(1425, Math.max(H0, q.t + (e.key == 'ArrowUp' ? -15 : 15))); touch(P[q.id]); commit(false); $$('[data-ev]').find(x => x.dataset.ev == q.id)?.focus() } else if (e.key == 'Delete') toggle(v.dataset.ev) });
document.addEventListener('change', e => {
  const t = e.target, s = t.dataset; if (s.pick) { const o = $('dlg').open; toggle(s.pick); return o && P[s.pick].nb ? $$('#dlg [data-nbof]').forEach(x => x.outerHTML = nbBox(P[x.dataset.nbof], +x.dataset.k)) : undefined }
  if (t.id == 'mlr') { ml.ref = t.value; return drawMap() } if (t.name == 'mlh') return stay(t.value);
  if (t.id == 'pkr') { N.pk.r = t.value; return listPick() }
  if (t.name?.startsWith('lk-')) { snap(); T.lk[t.name.slice(3)] = +t.value; T.fx = {}; refit(); return commit(false) } if (s.reg) { snap(); const a = t.checked ? [...T.reg, s.reg] : T.reg.filter(r => r != s.reg); if (!a.length) { T = { ...blank(), start: T.start } } else setReg(a); cd = 0; commit(); $$(`[data-reg="${s.reg}"]`)[0]?.focus(); return }
  if (t.name == 'h') { pick[R.id] = R.hotels[t.value].ja; save(); money(); drawMap(false) } else if (t.name == 'p') { if (t.value) pkS[R.id] = t.value; else delete pkS[R.id]; save(); money(); $$('#pkg input').find(x => x.checked)?.focus() } else if (t.name == 'a') { ap[R.id] = t.value; delete pkS[R.id]; save(); money(); $$('#fly input').find(x => x.checked)?.focus() }
  else if (t.id == 'start' && /^\d{4}-\d\d-\d\d$/.test(t.value)) { snap(); T.start = t.value; refit(); commit(false) } else if (s.v && mode == 'plan') { open.cost = 1; commit(false) }
});
document.addEventListener('input', e => { const s = e.target.dataset, v = +e.target.value;
  if (s.own && R) { const o = own[R.id] ||= { ng: 6 }, had = o.y > 0; o[s.own] = s.own == 'ng' ? e.target.value === '' ? 6 : Math.min(6, Math.max(0, Math.round(v))) : Math.max(0, v); const on = o.y > 0, r = $('pkown'); if (s.own == 'y') { if (on && !had) pkS[R.id] = 'own'; if (!on && pkS[R.id] == 'own') delete pkS[R.id] } r.disabled = !on; if (pkS[R.id] == 'own') r.checked = true; else if (!pk(R)) $$('#pkg input[name=p]')[0].checked = true; const c = on ? cost(R, hotel(R), air(R), { t: o.y, ng: o.ng }) : null; $('ownt').textContent = c ? nt(o.y) : ''; $('ownx').innerHTML = ownTxt(c); save(); return money(1) }
  if (s.v) { const k = s.v; if (e.target.value === '' || !(k == 'buf' ? v >= 0 : v > 0)) return; V[k] = k == 'ppl' ? Math.min(20, Math.max(1, Math.round(v))) : v; save(); if (mode == 'explore') money() } if (e.target.id == 'q') search(e.target.value); if (e.target.id == 'pkq') { N.pk.q = e.target.value; listPick() } });
document.addEventListener('toggle', e => { if (e.target.dataset?.open) open[e.target.dataset.open] = e.target.open; else if (e.target.closest?.('#fly')) open.air = e.target.open }, true);
let HIT = [];
function search(q) {
  const s = q.trim().toLowerCase(), u = $('hits'); if (!s) { u.hidden = true; return } const cur = R?.id || days()[cd]?.r, m = p => (p.n + (p.name || '') + (p.j || '') + (p.ja || '')).toLowerCase().includes(s);
  const a = Object.values(P).filter(p => p.c != 'x' && m(p)).sort((x, y) => (y.r == cur) - (x.r == cur) || !!x.nb - !!y.nb).slice(0, 7); HIT = JMap.search(s).slice(0, 10 - a.length);
  u.innerHTML = a.map(p => `<li><button data-hit="p:${p.id}"><span>${E(p.name || p.n)}</span><span class="dim">${E(city(p.r))}${KN[p.c]}</span></button></li>`).join('') + HIT.map((h, i) => `<li><button data-hit="o:${i}"><span>${E(h.n)}</span><span class="dim">${h.l == 'sta' ? '車站' : '周邊'}</span></button></li>`).join('') || '<li style="padding:8px 18px">找不到，換個關鍵字試試。</li>'; if (window.GM?.on) u.insertAdjacentHTML('beforeend', `<li><button data-gs="${E(q.trim())}"><span>在 Google 找「${E(q.trim())}」</span><span class="dim">附近所有店家</span></button></li>`); u.hidden = false;
}
$('q').addEventListener('keydown', e => { if (e.key == 'Escape') $('hits').hidden = true; if (e.key == 'Enter') $$('#hits button')[0]?.click() }); document.addEventListener('pointerdown', e => { if (!e.target.closest('.top')) $('hits').hidden = true });
$('tilt').onclick = () => $('tilt').setAttribute('aria-pressed', JMap.tilt());
addEventListener('hashchange', route); let ww = innerWidth; addEventListener('resize', () => { if ((ww < 900) != (innerWidth < 900) && mode == 'plan') drawCal(); ww = innerWidth });

const get = u => fetch(u).then(r => { if (!r.ok) throw Error(u); return r.json() });
const load = window.OFFLINE ? window.OFFLINE : get;
Promise.all(['data.json', 'links.json', 'japan.json', 'map/all.json', 'near.json'].map(load)).then(([d, l, j, a, nb]) => {
  D = d; for (const x of l) LK[x.a + x.b] = x; addSta(j.st); addMk(j.mk);
  for (const r of D) { r.hotels.forEach(h => { h.c = 'h'; h.r = r.id; h.n = h.name; P[h.id] = h }); r.days.forEach((g, i) => g.s.forEach(s => { s.c = 's'; s.r = r.id; s.di = i; P[s.id] = s })); r.food.forEach(f => { f.c = 'f'; f.r = r.id; P[f.id] = f }); r.shop.forEach(b => { b.c = 'b'; b.r = r.id; P[b.id] = b }) }
  // 圖資裡的連鎖店可以排進行程（營業時間未查）；圖資飯店只能看路線
  for (const k of Object.values(MK)) { k.h.forEach(p => P[p.id] = p); k.b.forEach(p => P[p.id] = Object.assign(p, { c: 'b', nb: 1, st: 45, o: [[0, 1440]], off: [], hs: 'u' })) }
  for (const n of nb) { Object.assign(n, { c: 'f', nb: 1, j: n.n, st: n.sn ? 45 : 60, o: [[0, 1440]], off: [], hs: 'u' }); P[n.id] = n; (NBR[n.r] ||= []).push(n); for (const s of n.at) (NB[s] ||= []).push([n.id, km(P[s].ll, n.ll) * 1000]) }
  for (const r of D) for (const s of r.days.flatMap(d => d.s)) { const own = r.food.map(f => [f.id, km(s.ll, f.ll) * 1000]).filter(x => x[1] < 1200), by = (x, y) => x[1] - y[1]; NB[s.id] = [...own.sort(by), ...(NB[s.id] || []).sort(by)] }
  T.ev = T.ev.filter(e => P[e.id] && T.reg.includes(P[e.id].r)); T.reg = T.reg.filter(reg);
  JMap.init($('map'), { box: Object.fromEntries(D.map(r => [r.id, r.box])), jp: j, all: a, load: id => load(`map/${id}.json`), on: { busy: b => $('busy').hidden = !b, zoom: () => Math.abs((JMap.zoom || 0) - dz) > .05 && drawDots(), pick: id => { if (id?.startsWith('cl:')) return JMap.fit(CL[+id.slice(3)].map(p => p.ll), 17, mlPad()); if (N?.pk) return id && P[id] && setPick(id); if (N) return; if (!id) { card(null); return drawMap(false) } sel = id; card(P[id]); drawMap(false); if (mode == 'explore' && !R) go(P[id].r) }, poi: (p, c) => N?.pk ? setPick(newX(p.n, [c[1], c[0]])) : N || card(null, { ...p, ll: [c[1], c[0]] }) } });
  route();
}).catch(e => { $('view').textContent = '資料載入失敗，請重新整理頁面。'; console.error(e) });
window.__t = { NB, openDir, get N() { return N }, dayGo, get T() { return T }, set T(v) { T = v }, days, evs, tripCost, setReg, commit, P, warn, leg, toggle };
}
