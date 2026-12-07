// 2026-12-07: Laundry post form (Taicang service grid, switch: feature-flags tcLaundryForm).
// The student picks the machine programs from the campus laundry app (user screenshots, 2026-12-07) and one of their saved
// dorm addresses; the runner collects the basket at the room door, runs exactly those programs and brings it back.
// The runner pays the machines, so the order price = machine fees + what the student offers the runner.
// Where it is done: drying is at the laundry centre; a wash without drying may also be done by a runner in the same building
// who has a washer in their room.
// No new order fields (user OK, 2026-12-07, "like Trash run"): building and room travel as the order's dorm/room,
// gender as dorm_type, and the title carries the programs and the door:
// "Laundry · Standard wash + High heat dry · Building 1 · Room 942" / "洗衣服 · 标准洗+高温烘干 · 1号楼 942室".
const campus = require('./campus');
const enabled = serviceId => !!require('./feature-flags').tcLaundryForm && serviceId === 'laundry';
// [id, zh, en, minutes, fee ¥, hint zh, hint en]; prices and times as shown in the laundry app (Low heat from the user, 2026-12-07).
// One wash program; dry programs can be stacked (user, 2026-12-07: "to dry completely, 8 + 4" = High heat then Medium heat).
const WASH = [
  ['quick', '快洗', 'Quick wash', 15, 5, '适用不太脏的衣物', 'Clothes that arenʼt very dirty'],
  ['standard', '标准洗', 'Standard wash', 25, 7, '适合常规衣物', 'Everyday clothes'],
  ['warm', '标准洗+40度', 'Standard wash 40°C', 28, 10, '', '']
];
// Spin only (单脱) and Drum clean (桶自洁) were taken off the form (user, 2026-12-07)
const DRY = [
  ['high', '高温烘干', 'High heat dry', 50, 8, '', ''],
  ['medium', '中温烘干', 'Medium heat dry', 30, 4, '', ''],
  ['low', '低温烘干', 'Low heat dry', 30, 5, '', '']
];
// 2026-12-07 (user): the student says whether detergent is in the basket; if the runner brings their own it costs ¥1 more.
// It rides in the title like a program ("Quick wash + Runnerʼs detergent") and in the fee, so no new order field.
const SOAP = ['soap', '跑手带洗衣液', 'Runnerʼs detergent', 0, 1, '', ''];
const SOAP_FEE = SOAP[4];
// the runnerʼs part (on top of the machines) is at least ¥5 (user, 2026-12-07; was ¥8 earlier the same day)
const MIN_REWARD = 5;
// the suggested pair for clothes that should come back completely dry
const FULL = ['high', 'medium'];
const ALL = [...WASH, SOAP, ...DRY];
// form tiles sit under a Wash or Dry heading, so the English tile names drop "wash" / "dry" ("Quick", "High heat"),
// and Chinese drops 烘干 (高温); no icons (user, 2026-12-07: none fitted well)
const tile = (p, zh) => (DRY.includes(p) ? (zh ? p[1].replace('烘干', '') : p[2].replace(/ dry$/, '')) : (zh ? p[1] : p[2].replace(' wash', '')));
// chip names (user picked the price-chip design, 2026-12-07): the shortest name that is still clear under its heading
const CHIP = { quick: ['快洗', 'Quick'], standard: ['标准洗', 'Standard'], warm: ['40度', '40°C'], soap: ['洗衣液', 'Detergent'], high: ['高温', 'High'], medium: ['中温', 'Medium'], low: ['低温', 'Low'] };
const row = (p, zh, on) => ({ id: p[0], label: zh ? p[1] : p[2], tile: tile(p, zh), chip: CHIP[p[0]][zh ? 0 : 1], min: p[3], fee: p[4], feeText: String(p[4]), hint: zh ? p[5] : p[6], on: !!on });
const norm = sel => { const w = WASH.some(p => p[0] === (sel && sel.wash)) ? sel.wash : '', d = [].concat((sel && sel.dry) || []); const o = { wash: w, dry: DRY.map(p => p[0]).filter(id => d.includes(id)) }; if (w && sel && sel.soap) o.soap = true; return o; };
// the chosen programs in the order the runner runs them: the wash, then the dry programs (High, Medium, Low)
function steps(sel) { const v = norm(sel); return [WASH.find(p => p[0] === v.wash), v.soap ? SOAP : null, ...DRY.filter(p => v.dry.includes(p[0]))].filter(Boolean); }
// High + Medium both chosen: the "completely dry" suggestion is on
const full = sel => { const d = norm(sel).dry; return FULL.every(id => d.includes(id)); };
const fullFee = FULL.reduce((n, id) => n + DRY.find(p => p[0] === id)[4], 0);
const fee = sel => steps(sel).reduce((n, p) => n + p[4], 0);
// receipt lines: [{ label: 'Standard wash', min: 25, fee: 7, feeText: '7' }, …]
const lines = (sel, zh) => steps(sel).map(p => row(p, zh, true));
// the chosen programs' times under the chips: "Standard 25 min · High 50 min"
const times = (sel, zh) => steps(sel).filter(p => p[3] > 0).map(p => CHIP[p[0]][zh ? 0 : 1] + ' ' + p[3] + (zh ? ' 分钟' : ' min')).join(' · ');
// what the job is in two words, for the Jobs hall card (user, 2026-12-07: "wash only or wash and dry")
const kind = (sel, zh) => { const v = norm(sel), w = !!v.wash, d = v.dry.length > 0; return w && d ? (zh ? '洗 + 烘干' : 'Wash + dry') : w ? (zh ? '只洗' : 'Wash only') : d ? (zh ? '只烘干' : 'Dry only') : ''; };
// the building from the title ("Building 1" / "1号楼"), without the room
const building = t => { const p = String(t || '').replace(HEAD, '').split(' · '); return p.length > 1 ? p[1].replace(/\s*\d+室$/, '').trim() : ''; };
const label = (sel, zh) => steps(sel).map(p => (zh ? p[1] : p[2])).join(zh ? '+' : ' + ');
// the form's two groups
function programs(sel, zh) { const v = norm(sel); return { wash: WASH.map(p => row(p, zh, v.wash === p[0])), dry: DRY.map(p => row(p, zh, v.dry.includes(p[0]))) }; }
function title(sel, code, room, zh) {
  const what = label(sel, zh), r = String(room || '').replace(/\s/g, '');
  if (!what || !code || !r) return '';
  return zh ? '洗衣服 · ' + what + ' · ' + code + ' ' + r + '室' : 'Laundry · ' + what + ' · ' + campus.buildingLabel(code, 'en') + ' · Room ' + r;
}
// Recognised by the title this form writes ("Laundry · …" / "洗衣服 · …"); older free-text posts ("Laundry: …") stay plain tasks.
const HEAD = /^\s*(Laundry|洗衣服)\s*·\s*/;
// the programs read back from the title, in either language (longest names first: "标准洗+40度" before "标准洗")
function read(t) {
  let what = String(t || '').replace(HEAD, '').split(' · ')[0] || '';
  const names = ALL.flatMap(p => [[p, p[1]], [p, p[2]]]).sort((x, y) => y[1].length - x[1].length), got = [];
  for (const [p, name] of names) { const i = what.toLowerCase().indexOf(name.toLowerCase()); if (i >= 0 && !got.includes(p)) { got.push(p); what = what.slice(0, i) + '|' + what.slice(i + name.length); } }
  const w = WASH.find(p => got.includes(p));
  return norm({ wash: w ? w[0] : '', soap: got.includes(SOAP), dry: DRY.filter(p => got.includes(p)).map(p => p[0]) });
}
const isLaundry = t => { if (!require('./feature-flags').tcLaundryForm || !HEAD.test(String(t || ''))) return false; const v = read(t); return !!(v.wash || v.dry.length); };
// what the runner and the student see; with the order reward, keepText = what the runner keeps after paying the machines
function parse(t, zh, reward) {
  if (!isLaundry(t)) return null;
  const sel = read(t), dry = sel.dry.length > 0;
  return {
    sel, kind: kind(sel, zh), wash: !!sel.wash, soap: !!sel.soap, dry: dry, building: building(t), label: label(sel, zh), lines: lines(sel, zh), fee: fee(sel), feeText: String(fee(sel)),
    // 2026-12-07 (user): the ¥1 for the runnerʼs own detergent stays with the runner, so "keep" takes off the machines only
    machineFee: fee(sel) - (sel.soap ? SOAP_FEE : 0), machineFeeText: String(fee(sel) - (sel.soap ? SOAP_FEE : 0)),
    machineLabel: steps(sel).filter(p => p !== SOAP).map(p => (zh ? p[1] : p[2])).join(zh ? '+' : ' + '),
    keepText: Number.isFinite(Number(reward)) && reward !== '' && reward != null ? Math.max(0, Number(reward) - fee(sel) + (sel.soap ? SOAP_FEE : 0)).toFixed(2) : '',
    // for the runner
    // 2026-12-07 (user): one short line; with a wash it adds that the runnerʼs own washer earns that wash fee on top
    where: (() => { const wf = sel.wash ? WASH.find(p => p[0] === sel.wash)[4] : 0;
      if (dry && wf) return zh ? '到洗衣中心烘干；用自己的洗衣机洗，多赚 ¥' + wf : 'Dry it at the laundry centre. Wash it in your own washer to get ¥' + wf + ' more';
      if (dry) return zh ? '到洗衣中心烘干' : 'Dry it at the laundry centre';
      return zh ? '到洗衣中心洗，或用自己的洗衣机多赚 ¥' + wf : 'Wash it at the laundry centre, or use your own washer to get ¥' + wf + ' more'; })(),
    // for the student on the post form
    note: dry ? (zh ? '在洗衣中心烘干' : 'Dried at the laundry centre') : (zh ? '跑手可以去洗衣中心，住同一栋楼的跑手也可以用自己房间的洗衣机' : 'Your runner can use the laundry centre, or their own washer if they live in your building')
  };
}
// 2026-12-07 (user request): the student says when the runner comes to the door for the basket: a day (today and the
// next 6 days), then the exact time typed like takeaway's "Food delivery app ETA" (four digits, 00:00), any time of day
// (the laundry centre is open 24 hours, user 2026-12-07) and at least 30 minutes away. It is the order's task_due_at (a real order field), so nothing new goes in the title.
const time = require('./china-time'), gc = require('./gym-coupon');
const NOTICE = 30 * 60000, MIN = 60000;
const pad = n => String(n).padStart(2, '0');
const dayStart = key => Date.parse(key + 'T00:00:00+08:00');
const WEEK = { zh: ['周日', '周一', '周二', '周三', '周四', '周五', '周六'], en: ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] };
// a day is open while its last minute (23:59) is still at least 30 minutes away
function days(zh, now = Date.now()) {
  const out = [];
  for (let i = 0; i < 7; i++) {
    const key = time.dayKey(now + i * time.DAY), p = time.parts(dayStart(key));
    out.push({ key, top: i === 0 ? (zh ? '今天' : 'Today') : WEEK[zh ? 'zh' : 'en'][p.weekday], num: String(p.day), open: dayStart(key) + (24 * 60 - 1) * MIN - now >= NOTICE });
  }
  return out;
}
// the typed four digits on that day → { at } or { error } (empty digits → {})
function check(key, digits, zh, now = Date.now()) {
  const d = String(digits || '').replace(/\D/g, '');
  if (!key || d.length < 4) return {};
  const h = Number(d.slice(0, 2)), m = Number(d.slice(2, 4)), mins = h * 60 + m;
  if (h > 23 || m > 59) return { error: zh ? '请输入有效时间，例如 15:30' : 'Enter a real time, like 15:30' };
  const at = dayStart(key) + mins * MIN;
  if (at - now < NOTICE) return { error: zh ? '至少要在 30 分钟后，给跑手留点时间' : 'Make it at least 30 minutes from now so a runner can get there' };
  return { at };
}
// "Today 15:30" / "Tomorrow 09:00" / "Wed 9 Dec 21:45"
function when(at, zh, now = Date.now()) {
  if (!(Number(at) > 0)) return '';
  const key = time.dayKey(Number(at)), diff = Math.round((dayStart(key) - dayStart(time.dayKey(now))) / time.DAY), p = time.parts(Number(at));
  const day = diff === 0 ? (zh ? '今天' : 'Today') : diff === 1 ? (zh ? '明天' : 'Tomorrow') : gc.dayLabel(key, zh);
  return day + ' ' + pad(p.hour) + ':' + pad(p.minute);
}
// the pickup time has passed and nobody took it: the Jobs hall stops showing it (the server cancels and refunds, docs/laundry-server.md)
const past = (r, now = Date.now()) => !!r && r.service === 'laundry' && Number(r.dueAt) > 0 && Number(r.dueAt) <= now;
// 2026-12-07 (user): like takeaway, a finished laundry job confirms itself 2 hours after the runner marks it done
// (the server already does this for every order, docs/wallet-integration.md); the student can report a problem until then
const AUTO = 2 * 3600000;
const autoAt = r => (r && r.service === 'laundry' && Number(r.deliveredAt) > 0 ? Number(r.deliveredAt) + AUTO : 0);
// cards already say "Laundry" as the type, so the title drops it for display
const short = t => (isLaundry(t) ? String(t).replace(HEAD, '') : String(t || ''));
module.exports = { enabled, SOAP_FEE, MIN_REWARD, WASH, DRY, FULL, full, fullFee, steps, fee, lines, times, kind, label, programs, title, read, isLaundry, parse, short, days, check, when, past, autoAt };
