// 2026-12-06: Gym coupon post form (Taicang service grid, switch: feature-flags tcGymForm).
// Every XJTLU student gets about ¥100 of sports coupons in the XJTLU app. A student who has run out posts the sports centre,
// sport, day and time; a runner with coupons left books it in the XJTLU app and sends the booking QR code.
// No new order fields: centre, sport, day and time travel in the title (runners see them on the job card), the session start
// is the task deadline (task_due_at: book it before it starts), and the note goes in description.
const time = require('./china-time');
const OPEN = 10, CLOSE = 21; // both sports centres: 10:00–21:00
// sports as listed in the XJTLU sports app for each centre (user screenshots, 2026-12-06)
const S = {
  basketball: ['篮球', 'Basketball'], badminton: ['羽毛球', 'Badminton'], tennis: ['网球', 'Tennis'], squash: ['壁球', 'Squash'],
  tabletennis: ['乒乓球', 'Table tennis'], fitness: ['健身', 'Fitness'], football: ['足球', 'Football'], wushu: ['武术', 'Martial arts'],
  billiards: ['桌球', 'Billiards'], golf: ['高尔夫', 'Golf'], climbing: ['攀岩', 'Climbing'], fencing: ['击剑', 'Fencing'],
  archery: ['射箭', 'Archery'], volleyball: ['排球', 'Volleyball'], room: ['活动室', 'Activity room'], rowing: ['划船机', 'Rowing machine'],
  swimming: ['游泳', 'Swimming'], dance: ['舞蹈', 'Dance'], freestyle: ['自由泳', 'Freestyle swim'], breaststroke: ['蛙泳', 'Breaststroke'],
  pickleball: ['匹克球', 'Pickleball']
};
const CENTRES = [
  { id: 'sip', zh: 'SIP 体育馆', en: 'SIP Sports Centre', shortZh: 'SIP', shortEn: 'SIP', addrZh: '崇文路与雪堂街交汇处', addrEn: 'Chongwen Rd at Xuetang St',
    sports: ['basketball', 'badminton', 'tennis', 'squash', 'tabletennis', 'fitness', 'football', 'wushu', 'billiards', 'golf', 'climbing', 'fencing', 'archery', 'volleyball', 'room', 'rowing'] },
  { id: 'tc', zh: '太仓体育馆', en: 'Taicang Sports Centre', shortZh: '太仓', shortEn: 'Taicang', addrZh: '太仓市江南路北侧', addrEn: 'Jiangnan Rd, Taicang campus',
    sports: ['basketball', 'badminton', 'tennis', 'swimming', 'squash', 'tabletennis', 'fitness', 'football', 'dance', 'billiards', 'golf', 'fencing', 'archery', 'volleyball', 'room', 'freestyle', 'breaststroke', 'pickleball'] }
];
// 2026-12-06 (user request): a basketball court or golf bay costs too much for one person's coupon, so these book 1 hour only
const ONE_HOUR = ['basketball', 'golf'];
const maxHours = sport => (ONE_HOUR.includes(sport) ? 1 : 0); // 0 = no limit
const enabled = serviceId => !!require('./feature-flags').tcGymForm && serviceId === 'gym';
const L = zh => (zh ? 0 : 1);
// 2026-12-06: the picker shows just SIP / TC side by side (user request); the full name is the screen-reader label
function centres(zh) { return CENTRES.map(c => ({ id: c.id, code: c.id === 'tc' ? 'TC' : 'SIP', label: zh ? c.zh : c.en, addr: zh ? c.addrZh : c.addrEn })); }
// each sport has a white line icon (assets/sports/<id>.svg) shown on a round violet tile, like the XJTLU sports app
function sports(centreId, zh) { const c = CENTRES.find(x => x.id === centreId); return c ? c.sports.map(id => ({ id, label: S[id][L(zh)], icon: '/assets/sports/' + id + '.svg' })) : []; }
// 8 sports per swipe page (4 across, 2 rows)
function pages(list, size = 8) { const out = []; for (let i = 0; i < list.length; i += size) out.push(list.slice(i, i + size)); return out; }
const WEEK = { zh: ['周日', '周一', '周二', '周三', '周四', '周五', '周六'], en: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] };
const MONTH = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const dayStart = key => Date.parse(key + 'T00:00:00+08:00');
function dayLabel(key, zh) { const p = time.parts(dayStart(key)); return zh ? p.month + '月' + p.day + '日 ' + WEEK.zh[p.weekday] : WEEK.en[p.weekday] + ' ' + p.day + ' ' + MONTH[p.month - 1]; }
// 2026-12-06: today and the next 6 days in China time, all 7 in one row (no sideways scroll, like the XJTLU app).
// Today is always listed; once it has no bookable hour left it is shown greyed out (open: false).
function days(zh, now = Date.now()) {
  const out = [];
  for (let i = 0; i < 7; i++) {
    const key = time.dayKey(now + i * time.DAY), p = time.parts(dayStart(key));
    out.push({ key, top: i === 0 ? (zh ? '今天' : 'Today') : WEEK[zh ? 'zh' : 'en'][p.weekday], num: String(p.day), open: slots(key, 1, now).some(s => s.open) });
  }
  return out;
}
const pad = n => String(n).padStart(2, '0');
// hourly start times; a slot needs 30 minutes' notice so the runner has time to book it, and must end by 21:00
function slots(key, hours = 1, now = Date.now()) {
  const out = [];
  for (let h = OPEN; h < CLOSE; h++) { const at = dayStart(key) + h * 3600000; out.push({ time: pad(h) + ':00', end: pad(h + 1) + ':00', hour: h, at, open: at - now >= 30 * 60000 && h + hours <= CLOSE }); }
  return out;
}
const range = (hour, hours) => pad(hour) + ':00–' + pad(hour + hours) + ':00';
// 2026-12-06: the student taps any hours they want (o.times, e.g. [12, 18, 19]); o.hour + o.hours still works for one block
function hoursOf(o) {
  const list = Array.isArray(o.times) ? o.times : o.hour >= OPEN ? Array.from({ length: o.hours || 1 }, (_, i) => o.hour + i) : [];
  return [...new Set(list.map(Number))].filter(h => h >= OPEN && h < CLOSE).sort((a, b) => a - b);
}
// back-to-back hours read as one block: [12, 18, 19] → "12:00–13:00, 18:00–20:00"
function times(o, zh) {
  const runs = [];
  for (const h of hoursOf(o)) { const last = runs[runs.length - 1]; if (last && last[0] + last[1] === h) last[1]++; else runs.push([h, 1]); }
  return runs.map(r => range(r[0], r[1])).join(zh ? '、' : ', ');
}
function title(o, zh) {
  const c = CENTRES.find(x => x.id === o.centre), s = S[o.sport];
  if (!c || !s || !o.day || !hoursOf(o).length) return '';
  return (zh ? '健身券 · ' : 'Gym coupon · ') + s[L(zh)] + ' · ' + (zh ? c.shortZh : c.shortEn) + ' · ' + dayLabel(o.day, zh) + ' ' + times(o, zh);
}
// the booking slip on the form: exactly what the runner books
function slip(o, zh) {
  const c = CENTRES.find(x => x.id === o.centre), s = S[o.sport];
  return { sport: s ? s[L(zh)] : '', centre: c ? (zh ? c.zh : c.en) : '', day: o.day ? dayLabel(o.day, zh) : '', time: o.day ? times(o, zh) : '' };
}
// the first chosen hour: the runner must book before then
const startAt = o => { const h = hoursOf(o); return o.day && h.length ? dayStart(o.day) + h[0] * 3600000 : 0; };
// 2026-12-06: job cards read the booking back out of the title (no server fields yet; same approach as Trash run).
// "Gym coupon · Badminton · Taicang · Mon 7 Dec 18:00–20:00" or "健身券 · 羽毛球 · SIP · 12月7日 周一 18:00–20:00".
// Older free-text posts ("Gym coupon: …") are not bookings and stay plain task cards.
const isGym = t => !!parse(t, false);
const SHORT_TO_CENTRE = { sip: 'sip', taicang: 'tc', '太仓': 'tc', tc: 'tc' };
// the booking in the reader's language; the day comes from the deadline (the first hour) when there is one
function parse(t, zh, dueAt) {
  const bits = String(t || '').split(' · ');
  if (bits.length < 4 || !/^\s*(Gym coupon|健身券)$/.test(bits[0])) return null;
  const sport = Object.keys(S).find(id => S[id].includes(bits[1].trim()));
  const centre = CENTRES.find(c => c.id === SHORT_TO_CENTRE[bits[2].trim().toLowerCase()]);
  const rest = bits.slice(3).join(' · '), hrs = [];
  for (const m of rest.matchAll(/(\d{2}):00–(\d{2}):00/g)) for (let h = Number(m[1]); h < Number(m[2]); h++) hrs.push(h);
  if (!sport || !centre || !hrs.length) return null;
  const day = Number(dueAt) > 0 ? dayLabel(time.dayKey(Number(dueAt)), zh) : rest.replace(/[\d:–、,\s]+$/, '').trim();
  return { sport: S[sport][L(zh)], icon: '/assets/sports/' + sport + '.svg', centre: zh ? centre.zh : centre.en, code: centre.id === 'tc' ? 'TC' : 'SIP', day, time: times({ times: hrs }, zh), hours: hrs.length };
}
// 2026-12-07 (user request): a Gym coupon post has no 1-hour timer; it stays up until the booking starts (the deadline).
// past(): the booking time has gone, so nobody can book it any more and the Jobs hall stops showing it.
// The order itself is cancelled and refunded by the server at task_due_at (docs/gym-coupon-expiry-server.md).
const past = (r, now = Date.now()) => !!r && r.service === 'gym' && Number(r.dueAt) > 0 && Number(r.dueAt) <= now;
// "Fri 11 Dec 16:00": the day and start of the first booked hour, read from a parse() result
const until = g => (g && g.day && g.time ? g.day + ' ' + g.time.slice(0, 5) : '');
// 2026-12-07 (user request): a finished booking confirms itself once the booked session is over (end of the last booked
// hour, on the booked day), not 2 hours after the QR code is sent; until then the student can report a problem.
// If the QR code somehow arrives after the session, the usual 2 hours apply. The server does the real confirming
// (docs/gym-coupon-expiry-server.md); the app shows the same time.
function endAt(r) {
  const g = r && r.service === 'gym' ? parse(r.title, false, r.dueAt) : null;
  if (!g || !(Number(r.dueAt) > 0)) return 0;
  const ends = [...g.time.matchAll(/–(\d{2}):00/g)].map(m => Number(m[1]));
  return ends.length ? dayStart(time.dayKey(Number(r.dueAt))) + Math.max(...ends) * 3600000 : 0;
}
function autoAt(r) {
  const end = endAt(r), at = Number(r && r.deliveredAt) || 0;
  if (!end || !at) return 0;
  return end > at ? end : at + 2 * 3600000;
}
// "Mon 7 Dec 17:00" / "12月7日 周一 17:00"
const at = (ms, zh) => { if (!ms) return ''; const p = time.parts(ms); return dayLabel(time.dayKey(ms), zh) + ' ' + pad(p.hour) + ':' + pad(p.minute); };
// the review card's time tile: { clock: '19:00', day: 'Today' | 'Tomorrow' | 'Wed 9 Dec' }
function tile(ms, zh, now = Date.now()) {
  if (!ms) return { clock: '', day: '' };
  const p = time.parts(ms), key = time.dayKey(ms), diff = Math.round((dayStart(key) - dayStart(time.dayKey(now))) / time.DAY);
  return { clock: pad(p.hour) + ':' + pad(p.minute), day: diff === 0 ? (zh ? '今天' : 'Today') : diff === 1 ? (zh ? '明天' : 'Tomorrow') : dayLabel(key, zh) };
}
module.exports = { OPEN, CLOSE, CENTRES, ONE_HOUR, maxHours, enabled, centres, sports, pages, days, slots, hoursOf, times, title, slip, startAt, dayLabel, isGym, parse, past, until, endAt, autoAt, at, tile };
