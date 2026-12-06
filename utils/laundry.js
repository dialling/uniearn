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
// cards already say "Laundry" as the type, so the title drops it for display
const short = t => (isLaundry(t) ? String(t).replace(HEAD, '') : String(t || ''));
module.exports = { enabled, CARE, careLabel, options, title, isLaundry, care, parse, short };
