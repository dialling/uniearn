// 2026-12-07: Laundry post form (Taicang service grid, switch: feature-flags tcLaundryForm).
// The student picks Wash, Dry or both and one of their saved dorm addresses; the runner collects the basket at the room door,
// does it and brings it back to the door. The machine fee is part of the reward (user decision, 2026-12-07).
// Where it is done: drying is at the laundry centre; wash only may also be done by a runner in the same building
// who has a washer in their room.
// No new order fields (user OK, 2026-12-07, "like Trash run"): building and room travel as the order's dorm/room,
// gender as dorm_type, and the title carries the choice and the door: "Laundry · Wash + dry · Building 1 · Room 942".
const campus = require('./campus');
const enabled = serviceId => !!require('./feature-flags').tcLaundryForm && serviceId === 'laundry';
const CARE = ['wash', 'dry'];
const WORD = { wash: ['洗衣', 'Wash'], dry: ['烘干', 'Dry'] };
// ['wash','dry'] → "Wash + dry" / "洗衣+烘干"; always in the order wash, dry
function careLabel(care, zh) {
  const list = CARE.filter(c => (care || []).includes(c));
  if (!list.length) return '';
  if (zh) return list.map(c => WORD[c][0]).join('+');
  return list.map((c, i) => (i ? WORD[c][1].toLowerCase() : WORD[c][1])).join(' + ');
}
// the two tiles on the form
function options(care, zh) {
  return CARE.map(id => ({ id, label: WORD[id][zh ? 0 : 1], on: (care || []).includes(id) }));
}
function title(care, code, room, zh) {
  const what = careLabel(care, zh), r = String(room || '').replace(/\s/g, '');
  if (!what || !code || !r) return '';
  return zh ? '洗衣服 · ' + what + ' · ' + code + ' ' + r + '室' : 'Laundry · ' + what + ' · ' + campus.buildingLabel(code, 'en') + ' · Room ' + r;
}
// Recognised by the title this form writes ("Laundry · …" / "洗衣服 · …"); older free-text posts ("Laundry: …") stay plain tasks.
const HEAD = /^\s*(Laundry|洗衣服)\s*·\s*/;
const isLaundry = t => !!require('./feature-flags').tcLaundryForm && HEAD.test(String(t || '')) && care(t).length > 0;
// the choice read back from the title, in either language
function care(t) {
  const what = String(t || '').replace(HEAD, '').split(' · ')[0] || '';
  return CARE.filter(c => WORD[c].some(w => new RegExp('(^|[+\\s])' + w + '($|[+\\s])', 'i').test(what)));
}
// what the runner and the student see: { care: ['wash'], label: 'Wash', where: 'Laundry centre, or your own washer' }
function parse(t, zh) {
  if (!isLaundry(t)) return null;
  const c = care(t), dry = c.includes('dry');
  return {
    care: c, label: careLabel(c, zh),
    // for the runner
    where: dry ? (zh ? '到洗衣中心烘干' : 'Dry it at the laundry centre') : (zh ? '洗衣中心，或同楼跑手自己房间的洗衣机' : 'Laundry centre, or a washer in your own room in the same building'),
    // for the student on the post form
    note: dry ? (zh ? '在洗衣中心烘干' : 'Dried at the laundry centre') : (zh ? '跑手可以去洗衣中心，住同一栋楼的跑手也可以用自己房间的洗衣机' : 'Your runner can use the laundry centre, or their own washer if they live in your building')
  };
}
// 2026-12-07 (user request): the student picks when the runner comes to the door to take the basket: a day (today and the
// next 6 days) and a one-hour window between 08:00 and 22:00, at least 30 minutes away. The window start is the order's
// task_due_at (a real order field), so nothing new goes in the title.
const time = require('./china-time'), gc = require('./gym-coupon');
const OPEN = 8, CLOSE = 22, NOTICE = 30 * 60000, HOUR = 3600000;
const pad = n => String(n).padStart(2, '0');
const dayStart = key => Date.parse(key + 'T00:00:00+08:00');
function slots(key, now = Date.now()) {
  const out = [];
  for (let h = OPEN; h < CLOSE; h++) { const at = dayStart(key) + h * HOUR; if (at - now >= NOTICE) out.push({ hour: h, time: pad(h) + ':00', end: pad(h + 1) + ':00', at }); }
  return out;
}
const WEEK = { zh: ['周日', '周一', '周二', '周三', '周四', '周五', '周六'], en: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] };
function days(zh, now = Date.now()) {
  const out = [];
  for (let i = 0; i < 7; i++) {
    const key = time.dayKey(now + i * time.DAY), p = time.parts(dayStart(key));
    out.push({ key, top: i === 0 ? (zh ? '今天' : 'Today') : WEEK[zh ? 'zh' : 'en'][p.weekday], num: String(p.day), open: slots(key, now).length > 0 });
  }
  return out;
}
const pickupAt = (key, hour) => (key && hour >= OPEN && hour < CLOSE ? dayStart(key) + hour * HOUR : 0);
// "Today 15:00–16:00" / "Tomorrow …" / "Wed 9 Dec 15:00–16:00"
function when(at, zh, now = Date.now()) {
  if (!(Number(at) > 0)) return '';
  const key = time.dayKey(Number(at)), diff = Math.round((dayStart(key) - dayStart(time.dayKey(now))) / time.DAY), h = time.parts(Number(at)).hour;
  const day = diff === 0 ? (zh ? '今天' : 'Today') : diff === 1 ? (zh ? '明天' : 'Tomorrow') : gc.dayLabel(key, zh);
  return day + ' ' + pad(h) + ':00–' + pad(h + 1) + ':00';
}
// the pickup window is over and nobody took it: the Jobs hall stops showing it (the server cancels and refunds, docs/laundry-server.md)
const past = (r, now = Date.now()) => !!r && r.service === 'laundry' && Number(r.dueAt) > 0 && Number(r.dueAt) + HOUR <= now;
// cards already say "Laundry" as the type, so the title drops it for display
const short = t => (isLaundry(t) ? String(t).replace(HEAD, '') : String(t || ''));
module.exports = { enabled, CARE, careLabel, options, title, isLaundry, care, parse, short, OPEN, CLOSE, slots, days, pickupAt, when, past };
