// 2026-12-09 (user): Car pool post form: the pick-up spot, where to go, the day and time, and how many seats.
// No new order fields: everything travels in the title (it starts with "Car pool: " / "拼车：" like the other
// services), and the ride time is the order's dueAt, the same as Laundry's pickup time.
const laundry = require('./laundry');
const enabled = serviceId => serviceId === 'carpool';
// 2026-12-13 (user): rides inside the campus, off campus, and between the two campuses. The places sit in three groups
// and one group shows at a time; the boxes stay editable for any other place. The Taicang dorms are Building 1-7 (user) and the
// teaching buildings are Building A-H.
const P = {
  sip: ['sip', '园区校区', 'SIP campus'], tc: ['tc', '太仓校区', 'TC campus'],
  tcs: ['tcs', '太仓站', 'Taicang Station'], tcss: ['tcss', '太仓南站', 'Taicang South Station'],
  szc: ['szc', '苏州中心', 'Suzhou Center'], hq: ['hq', '上海虹桥', 'Shanghai Hongqiao']
};
const AREAS = [['wenyuan', '文缘', 'Wenyuan'], ['wenxing', '文星', 'Wenxing'], ['wencui', '文萃', 'Wencui'], ['wenhui', '文荟', 'Wenhui']];
const PLACES = {
  taicang: {
    dorm: [1, 2, 3, 4, 5, 6, 7].map(n => ['d' + n, n + '号楼', 'Building ' + n]),
    campus: 'ABCDEFGH'.split('').map(x => ['b' + x, x + '栋', 'Building ' + x]),
    off: [P.sip, P.tcs, P.tcss, P.szc, P.hq]
  },
  sip: {
    dorm: AREAS,
    campus: [['north', '北门', 'North gate'], ['south', '南门', 'South gate'], ['east', '东门', 'East gate']],
    off: [P.tc, P.szc, P.hq]
  }
};
// trips too long for an e-bike
const FAR = { taicang: ['sip', 'szc', 'hq'], sip: ['tc', 'hq'] };
const GROUPS = [['dorm', '宿舍', 'Dorms', 'home'], ['campus', '校内', 'Campus', 'campus'], ['off', '校外', 'Off campus', 'roadtrip']];
const campusKey = c => (c === 'taicang' ? 'taicang' : 'sip');
const group = g => (GROUPS.some(x => x[0] === g) ? g : 'dorm');
const groups = (sel, zh) => GROUPS.map(([id, cn, en, icon]) => ({ id, icon, label: zh ? cn : en, on: group(sel) === id }));
const places = campus => { const p = PLACES[campusKey(campus)]; return p.dorm.concat(p.campus, p.off); };
// 2026-12-13 (user): Dorms and Campus ask SIP or TC first, then show that campus's places
const CAMPUS_NAMES = { sip: ['园区校区', 'SIP campus'], taicang: ['太仓校区', 'TC campus', 'Taicang campus'] };
const otherCampus = c => (campusKey(c) === 'sip' ? 'taicang' : 'sip');
const sides = (sel, zh) => ['sip', 'taicang'].map(id => ({ id, label: CAMPUS_NAMES[id][zh ? 0 : 1], on: sel === id }));
const onCampus = (label, key, zh) => (zh ? CAMPUS_NAMES[key][0] + ' ' + label : label + ', ' + CAMPUS_NAMES[key][1]);
// a dorm's name already says its campus: Building 1-7 are Taicang, Wenyuan / Wenxing / Wencui / Wenhui are SIP
const isDorm = (key, s) => PLACES[key].dorm.some(p => p[1] === s || p[2] === s) || (key === 'sip' && AREAS.some(a => [a[1], a[2]].some(n => s.startsWith(n + ' ') && /^[A-D]\d\d$/.test(s.slice(n.length + 1)))));
// what a tapped place writes in the box; a building or gate on the other campus carries that campus's name, because
// the order itself only says the campus it was posted on. Dorms stay plain (2026-12-13, user).
function value(campus, id, zh) {
  const own = places(campus).find(p => p[0] === id);
  if (own) return zh ? own[1] : own[2];
  const key = otherCampus(campus), there = PLACES[key].dorm.concat(PLACES[key].campus).find(p => p[0] === id);
  if (!there) return '';
  const label = zh ? there[1] : there[2];
  return isDorm(key, label) ? label : onCampus(label, key, zh);
}
// the tiles of one group (none until SIP or TC is chosen); a chosen place is marked as the pick-up or the destination
function tiles(campus, g, side, from, to, zh) {
  const kind = group(g), list = kind === 'off' ? PLACES[campusKey(campus)].off : side ? PLACES[campusKey(side)][kind] : [];
  return list.map(([id, cn, en]) => { const v = value(campus, id, zh); return { id, label: zh ? cn : en, role: place(from) === v ? 'from' : place(to) === v ? 'to' : '' }; });
}
// "Wenyuan, SIP campus" / "园区校区 文缘" → the place and its campus
function splitCampus(text) {
  const s = String(text || '');
  for (const key of Object.keys(CAMPUS_NAMES)) for (const n of CAMPUS_NAMES[key]) {
    if (s.endsWith(', ' + n)) return { name: s.slice(0, -n.length - 2), key };
    if (s.startsWith(n + ' ')) return { name: s.slice(n.length + 1), key };
  }
  return null;
}
// is this end of the ride on the campus the order was not posted on?
const isThere = (campus, text) => { const key = otherCampus(campus), s = splitCampus(text); return CAMPUS_NAMES[key].includes(String(text || '')) || isDorm(key, String(text || '')) || !!(s && s.key === key); };
function far(campus, from, to) {
  const a = place(from), b = place(to);
  if (isThere(campus, a) !== isThere(campus, b)) return true;
  return places(campus).some(p => FAR[campusKey(campus)].includes(p[0]) && !['sip', 'tc'].includes(p[0]) && [p[1], p[2]].some(l => l === a || l === b));
}
// the saved dorm as a pick-up: Taicang "3号楼" → Building 3, SIP "D01" → Wenyuan D01
function dormPlace(code, zh) {
  const s = String(code || '').trim(), n = s.match(/^([1-7])号楼$/);
  if (n) return zh ? n[1] + '号楼' : 'Building ' + n[1];
  const a = require('./campus').areaOfBuilding(s), area = a && AREAS.find(x => x[0] === a.id);
  return area ? (zh ? area[1] : area[2]) + ' ' + s : '';
}
// a listed place in the reader's language; a typed place stays as it is
const ALL = places('taicang').concat(places('sip'), [['dorm', '宿舍区', 'Dorm area'], ['gate', '校门口', 'Campus gate']]);
function relabel(text, zh) {
  const there = splitCampus(text);
  if (there) return onCampus(relabel(there.name, zh), there.key, zh);
  const s = String(text || ''), hit = ALL.find(p => p[1] === s || p[2] === s);
  if (hit) return zh ? hit[1] : hit[2];
  const m = s.match(/^(\S+) ([A-D]\d\d)$/), area = m && AREAS.find(a => a[1] === m[1] || a[2] === m[1]);
  return area ? (zh ? area[1] : area[2]) + ' ' + m[2] : s;
}
// Now: about 10 minutes away, on a 5-minute mark, so a runner can get there
const nowAt = (now = Date.now()) => Math.ceil((now + 10 * 60000) / 300000) * 300000;
function check(key, digits, zh, now) {
  const r = laundry.check(key, digits, zh, now);
  return r.error && /30/.test(r.error) && !/15:30/.test(r.error) ? { error: zh ? '至少要在 30 分钟后；想马上走请选「现在」' : 'Make it at least 30 minutes from now, or choose Now' } : r;
}
// 2026-12-09 (user): two ways. Take me to: a student with a car drives you. Go together: find students going the same
// way and share the ride. The count is people riding (take, counting you) or people wanted (together, not counting you).
// 2026-12-10 (user): Take me to → Get a ride (找人送我), a plainer name for asking someone to take you
const MODES = [['take', '找人送我', 'Get a ride'], ['together', '找人同路', 'Go together']];
const HEADS = { take: ['拼车·找人送我：', 'Car pool · Get a ride: '], together: ['拼车·找同路：', 'Car pool · Go together: '] };
const MAX_SEATS = 4, MAX_WANTED = 3;
const mode = m => (m === 'together' ? 'together' : 'take');
// 2026-12-13 (user): Go together is coming soon, like Group buy, until carpoolFree is on (docs/carpool-server.md)
const soon = m => mode(m) === 'together' && !require('./feature-flags').carpoolFree;
const modes = (sel, zh) => MODES.map(([id, cn, en]) => ({ id, label: zh ? cn : en, soon: soon(id), on: mode(sel) === id }));
const place = s => String(s || '').replace(/[·→:：]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 24);
// 2026-12-10 (user): Take me to asks how: by car, by e-bike, or either. An e-bike carries one person, so E-bike and
// Either allow one person; Car allows up to 4.
const VEHICLES = [['car', '汽车', 'Car'], ['ebike', '电动车', 'E-bike'], ['either', '都可以', 'Either']];
const vehicle = v => (v === 'car' || v === 'ebike' ? v : 'either');
const vehicles = (sel, zh) => VEHICLES.map(([id, cn, en]) => ({ id, label: zh ? cn : en, cap: id === 'car' ? (zh ? '最多 4 人' : 'Up to 4') : (zh ? '1 人' : '1 person'), on: vehicle(sel) === id }));
const vehicleText = (v, zh) => ({ car: zh ? '汽车' : 'by car', ebike: zh ? '电动车' : 'by e-bike', either: zh ? '汽车或电动车' : 'car or e-bike' })[vehicle(v)];
const maxSeats = (m, v) => (mode(m) === 'together' ? MAX_WANTED : vehicle(v) === 'car' ? MAX_SEATS : 1);
const seats = (n, m, v) => Math.max(1, Math.min(maxSeats(m, v), Math.floor(Number(n) || 1)));
const label = (list, id, zh) => { const p = list.find(x => x[0] === id); return p ? (zh ? p[1] : p[2]) : ''; };
const seatText = (n, zh, m, v) => { const k = seats(n, m, v); return mode(m) === 'together' ? (zh ? '找 ' + k + ' 人' : 'looking for ' + k) : (zh ? k + ' 人' : k + (k === 1 ? ' person' : ' people')); };
// the title keeps the real date ("Thu 10 Dec 15:30"), so it still reads right on later days
const stamp = (at, zh) => { const time = require('./china-time'), p = time.parts(Number(at)), pad = n => String(n).padStart(2, '0'); return require('./gym-coupon').dayLabel(time.dayKey(Number(at)), zh) + ' ' + pad(p.hour) + ':' + pad(p.minute); };
// "Car pool: Campus gate → Taicang Station · Thu 10 Dec 15:30 · 2 seats"
function title(o, zh) {
  const from = place(o.from), to = place(o.to);
  if (!from || !to || !(Number(o.at) > 0)) return '';
  return HEADS[mode(o.mode)][zh ? 0 : 1] + from + ' → ' + to + ' · ' + stamp(o.at, zh) + (mode(o.mode) === 'take' ? ' · ' + vehicleText(o.vehicle, zh) : '') + ' · ' + seatText(o.seats, zh, o.mode, o.vehicle);
}
function missing(o, zh) {
  return !place(o.from) ? (zh ? '写上车地点' : 'Add a pick-up spot') : !place(o.to) ? (zh ? '写目的地' : 'Add where you are going') : (zh ? '选出发时间' : 'Choose a time');
}
const isCarpool = t => /^(Car pool[ :·]|拼车[：·])/.test(String(t || ''));
// title → { mode, from, to, when, vehicle, seats } for cards
function parse(t) {
  const s = String(t || '');
  if (!isCarpool(s)) return null;
  const m = /^(Car pool · Go together: |拼车·找同路：)/.test(s) ? 'together' : 'take';
  const parts = s.replace(/^(Car pool · (Get a ride|Take me to|Go together): |拼车·(找人送我|送我去|找同路)：|Car pool: |拼车：)/, '').split(' · '), route = (parts[0] || '').split(' → ');
  return { mode: m, from: route[0] || '', to: route[1] || '', when: parts[1] || '', vehicle: parts.length > 3 ? parts[2] : '', seats: parts.length > 2 ? parts[parts.length - 1] : '' };
}
// 2026-12-13 (user): a ride between the two campuses: one end is on the campus the order was not posted on
function betweenCampuses(r) {
  if (!require('./feature-flags').carpoolBothCampuses || !r) return false;
  const p = parse(r.title);
  return !!p && (isThere(r.campusId, p.from) || isThere(r.campusId, p.to));
}
// a runner on the other campus reads "Building D, TC campus": the place alone does not say which campus it is on
function seenFrom(text, orderCampus, viewerCampus, zh) {
  const key = campusKey(orderCampus), label = relabel(text, zh), s = String(text || '');
  if (key === campusKey(viewerCampus)) return label;
  const p = PLACES[key], listed = p.campus.some(x => x[1] === s || x[2] === s);
  return listed ? onCampus(label, key, zh) : label;
}
// 2026-12-13: a ride leaves the Jobs hall once its time has passed, like Laundry and Gym coupon
const past = (r, now = Date.now()) => !!r && isCarpool(r.title) && Number(r.dueAt) > 0 && Number(r.dueAt) <= now;
module.exports = { past, enabled, VEHICLES, vehicle, vehicles, vehicleText, maxSeats, groups, group, places, sides, value, tiles, far, dormPlace, relabel, betweenCampuses, seenFrom, nowAt, stamp, MODES, mode, modes, soon, MAX_WANTED, MAX_SEATS, place, seats, label, seatText, title, missing, isCarpool, parse, days: laundry.days, check, when: laundry.when };
