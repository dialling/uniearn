// 2026-12-07: Laundry post form. The student picks Wash, Dry or both and a saved dorm address; the runner collects the basket
// at the door and brings it back. Machine fee is part of the reward. Choice and door travel in the title (user OK, like Trash run),
// building, room and dorm type in the order's own fields.
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const root = path.join(__dirname, '..'), read = f => fs.readFileSync(path.join(root, f), 'utf8');
const l = require('../utils/laundry'), flags = require('../utils/feature-flags');
assert.equal(flags.tcLaundryForm, true); assert.equal(l.enabled('laundry'), true); assert.equal(l.enabled('trash'), false);
let def; global.Page = x => { def = x; }; global.getApp = () => ({ globalData: {} });
const storage = {}; global.wx = { getStorageSync: k => storage[k], setStorageSync: (k, v) => { storage[k] = v; }, removeStorageSync: k => { delete storage[k]; }, redirectTo(o) { global.wx.last = o.url; }, showToast() {}, getSystemInfoSync: () => ({}) };

// labels and titles, in the order wash, dry whatever the tap order
assert.equal(l.careLabel(['dry', 'wash'], false), 'Wash + dry'); assert.equal(l.careLabel(['wash'], false), 'Wash'); assert.equal(l.careLabel(['dry'], true), '烘干');
assert.equal(l.careLabel(['wash', 'dry'], true), '洗衣+烘干'); assert.equal(l.careLabel([], false), '');
assert.equal(l.title(['wash', 'dry'], '3号楼', '512', false), 'Laundry · Wash + dry · Building 3 · Room 512');
assert.equal(l.title(['wash'], '3号楼', '512', true), '洗衣服 · 洗衣 · 3号楼 512室');
assert.equal(l.title([], '3号楼', '512', false), '', 'nothing chosen → no title');
assert.equal(l.title(['dry'], '', '512', false), '', 'no door → no title');

// read back in either language; older free-text "Laundry: …" posts stay plain tasks
assert.deepEqual(['Laundry · Wash + dry · Building 3 · Room 512', '洗衣服 · 烘干 · 3号楼 512室', 'Laundry: one bag', 'Laundry · · Building 3', 'Trash run · Building 3 · Room 512'].map(l.isLaundry), [true, true, false, false, false]);
assert.deepEqual(l.care('洗衣服 · 洗衣+烘干 · 3号楼 512室'), ['wash', 'dry']);
const wash = l.parse('Laundry · Wash · Building 3 · Room 512', false), dry = l.parse('Laundry · Wash + dry · Building 3 · Room 512', false);
assert.deepEqual(wash.care, ['wash']); assert.equal(wash.label, 'Wash');
assert.equal(wash.where, 'Laundry centre, or a washer in your own room in the same building', 'wash only: own washer in the building is fine');
assert.equal(dry.where, 'Dry it at the laundry centre', 'drying is at the laundry centre');
assert.equal(wash.note, 'Your runner can use the laundry centre, or their own washer if they live in your building', 'the student reads it from their side');
assert.equal(l.parse('洗衣服 · 烘干 · 3号楼 512室', true).label, '烘干');
assert.equal(l.short('Laundry · Wash · Building 3 · Room 512'), 'Wash · Building 3 · Room 512');
// 2026-12-07 pickup time: 08:00–22:00 hour windows, 30 minutes' notice, 7 days; hidden from the hall once the hour is over
{ const now = Date.parse('2026-12-07T14:40:00+08:00');
  assert.deepEqual(l.slots('2026-12-07', now).map(x => x.time), ['16:00', '17:00', '18:00', '19:00', '20:00', '21:00'], '15:00 is only 20 minutes away');
  assert.equal(l.slots('2026-12-08', now).length, 14); assert.equal(l.slots('2026-12-08', now)[0].time, '08:00');
  assert.deepEqual(l.days(false, now).map(d => d.top), ['Today', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']);
  assert.equal(l.days(false, Date.parse('2026-12-07T21:40:00+08:00'))[0].open, false, 'today greys out after the last hour');
  assert.equal(l.pickupAt('2026-12-09', 15), Date.parse('2026-12-09T15:00:00+08:00')); assert.equal(l.pickupAt('2026-12-09', 22), 0);
  assert.equal(l.when(l.pickupAt('2026-12-07', 16), false, now), 'Today 16:00–17:00'); assert.equal(l.when(l.pickupAt('2026-12-08', 9), true, now), '明天 09:00–10:00');
  assert.equal(l.when(l.pickupAt('2026-12-10', 21), false, now), 'Thu 10 Dec 21:00–22:00');
  assert.equal(l.past({ service: 'laundry', dueAt: l.pickupAt('2026-12-07', 13) }, now), true); assert.equal(l.past({ service: 'laundry', dueAt: l.pickupAt('2026-12-07', 14) }, now), false, 'still inside the hour');
  assert.equal(l.past({ service: 'trash', dueAt: 1 }, now), false); } assert.equal(l.short('Buy milk'), 'Buy milk');

// the order kind, the shared door plaque and the runner trip card
const xp = require('../utils/xp-orders');
assert.equal(xp.toRequest({ id: 9, type: 'other', title: 'Laundry · Dry · Building 3 · Room 512', status: 'pending' }).service, 'laundry');
assert.equal(xp.toRequest({ id: 10, type: 'other', title: 'Laundry: please', status: 'pending' }).service, '');
assert.equal(require('../utils/trash-run').plate({ service: 'laundry', dorm: '3号楼', room: '512', dormGender: 'female' }, false).place, 'Building 3, Room 512');
const tc = require('../utils/runner-trip-card').card({ id: 't1', category: 'task', station: '', dorm: '1号楼' }, [{ id: 'xp-5', category: 'task', service: 'laundry', title: 'Laundry · Wash · Building 1 · Room 942', status: 'taken', dorm: '1号楼', room: '942', reward: 2 }], 'en');
assert.equal(tc.items[0].title, 'Wash · Building 1 · Room 942'); assert.equal(tc.type, 'Laundry'); assert.equal(tc.service, 'laundry');

// post form markup
const form = read('pages/task-post/index.wxml');
const block = form.slice(form.indexOf('<block wx:if="{{trash||laundry}}">'), form.indexOf('<block wx:elif="{{gym}}">'));
for (const bit of ['wx:for="{{laundryOptions}}"', 'role="checkbox" aria-checked="{{item.on}}"', 'data-value="{{item.id}}" bindtap="laundryPick"', '{{laundryWhere?laundryWhere', 'wx:for="{{trashAddrs}}"', 'bindtap="trashPick"', "'Which door?'", "'Add a photo of the basket'", "laundry?(zh?'选填':'Optional')"]) assert.ok(block.includes(bit), 'laundry form has ' + bit);
assert.ok(form.includes(`<view wx:if="{{service && !trash && !gym && !laundry}}" class="tp-service">`));
assert.ok(form.includes(`{{laundry?(zh?'赏金里包含洗衣机、烘干机的费用。':'The reward also covers the machine fee.'):ui.typeAny}}`), 'the reward covers the machine');

// post form page: tap Wash and Dry, door from the saved dorm, order carries dorm, room, dorm type and note
const store = require('../utils/store'); store.reset();
store.update(s => { s.language = 'en'; s.profile = { ...s.profile, onboarded: true, loggedOut: false, campusId: 'taicang', universityId: 'xjtlu', accountId: 'a1', phone: '13800000001', name: 'Mia' };
  s.routes = [{ id: 'r1', accountId: 'a1', campusId: 'taicang', default: true, name: 'My dorm', station: 'x', dorm: '2号楼', room: '305', dormGender: 'male', destinationType: 'dorm' }]; });
require('../utils/util').getToken = () => 't';
const orders = require('../utils/orders'); let sent = null; orders.act = async (action, args) => { sent = { action, ...args }; return { id: 'xp-1' }; }; orders.upload = async p => p;
require('../pages/task-post/index');
const page = { ...def, data: structuredClone(def.data), setData(v, cb) { Object.assign(this.data, v); if (cb) cb(); } };
page.onLoad({ service: 'laundry' });
assert.equal(page.data.laundry, true); assert.equal(page.data.trash, false); assert.equal(page.data.taskMode, 'offline'); assert.equal(page.data.deadlineMode, 'none');
assert.equal(page.data.trashDorm, '2号楼'); assert.equal(page.data.validTitle, false); assert.equal(page.data.postLabel, 'Choose wash, dry or both');
const tap = id => page.laundryPick({ currentTarget: { dataset: { value: id } } });
tap('dry'); assert.equal(page.data.title, '', 'no pickup time yet'); assert.equal(page.data.postLabel, 'Choose a pickup time');
// 2026-12-07 (user request): the student picks when the runner comes; the first open day is chosen, no hour yet
assert.ok(page.data.laundryDays.length === 7 && page.data.laundryDay && page.data.laundrySlots.length > 0); assert.equal(page.data.laundryHour, -1);
const hour = page.data.laundrySlots[0].hour, pickHour = h => page.laundryHourPick({ currentTarget: { dataset: { hour: h } } });
pickHour(hour); assert.equal(page.data.laundryHour, hour); assert.equal(page.data.laundryWhen, l.when(l.pickupAt(page.data.laundryDay, hour), false)); assert.deepEqual(page.data.laundrySlots.filter(x => x.on).map(x => x.hour), [hour]);
pickHour(hour); assert.equal(page.data.laundryHour, -1, 'tap again to take it off'); pickHour(hour);
pickHour(99); assert.equal(page.data.laundryHour, hour, 'only listed hours');
assert.equal(page.data.title, 'Laundry · Dry · Building 2 · Room 305'); assert.equal(page.data.laundryWhere, 'Dried at the laundry centre'); assert.match(page.data.postLabel, /^Post laundry · ¥/);
tap('wash'); assert.equal(page.data.title, 'Laundry · Wash + dry · Building 2 · Room 305'); assert.deepEqual(page.data.laundryOptions.map(o => o.on), [true, true]);
tap('dry'); assert.equal(page.data.title, 'Laundry · Wash · Building 2 · Room 305', 'tap again to take it off');
tap('soap'); assert.equal(page.data.title, 'Laundry · Wash · Building 2 · Room 305', 'only wash and dry');
page.trashUse(null); assert.equal(page.data.postLabel, 'Add your dorm address'); page.trashPick({ currentTarget: { dataset: { id: 'r1' } } });
(async () => {
  page.setData({ note: '', photos: [], phone: '13800000001' }); await page.post();
  assert.ok(sent, 'a photo or note is optional for laundry'); const d = sent.data;
  assert.equal(d.title, 'Laundry · Wash · Building 2 · Room 305'); assert.equal(d.dorm, '2号楼'); assert.equal(d.room, '305'); assert.equal(d.dormGender, 'male'); assert.equal(d.taskMode, 'offline'); assert.equal(d.category, 'task'); assert.equal(d.dueAt, l.pickupAt(page.data.laundryDay, hour), 'the pickup hour is the order deadline');
  sent = null; page.setData({ note: 'Blue basket by the door' }); await page.post(); assert.equal(sent.data.note, 'Blue basket by the door');

  // job card, My orders, runner card and task page
  const jobs = read('pages/jobs/index.js'), jobsWxml = read('pages/jobs/index.wxml'), task = read('pages/task/index.wxml');
  assert.ok(jobs.includes("laundry=task&&rs.length===1&&rs[0].service==='laundry'?require('../../utils/laundry').parse(rs[0].title,zh):null") && jobs.includes('gym,laundry,'));
  // pickup time everywhere: hall card and filter, Take dialog, task page, My orders; the server note
  assert.ok(jobs.includes("&&!require('../../utils/laundry').past(r)") && jobs.includes("laundryWhen:laundry&&rs[0].dueAt?require('../../utils/laundry').when(rs[0].dueAt,zh):''") && jobs.includes("'You earn ¥'+pay+' (it covers the machine fee). Go to the studentʼs door '+laundryAt+' for the basket, and bring it back when itʼs done.'"));
  assert.ok(jobsWxml.includes(`<view wx:if="{{item.laundryWhen}}" class="nj-when nj-laundry-when"><text class="nj-when-dot"/><text>{{zh?'上门取 ':'Pickup '}}{{item.laundryWhen}}</text></view>`));
  assert.ok(task.includes(`<view wx:if="{{laundryWhen && request.status!=='confirmed'}}" class="tt-when">`) && task.includes(`{{laundryWhen?(zh?'上门取：':'Pickup ')+laundryWhen:ui.doneBy+request.due}}`));
  assert.ok(read('pages/requests/index.js').includes("'On the job board now. Pickup '+laundryWhen+'.'"));
  const form2 = read('pages/task-post/index.wxml');
  for (const bit of ['wx:for="{{laundryDays}}"', 'bindtap="laundryDayPick"', 'wx:for="{{laundrySlots}}"', 'data-hour="{{item.hour}}" bindtap="laundryHourPick"', "'When should the runner come?'"]) assert.ok(form2.includes(bit), 'form has ' + bit);
  assert.ok(read('docs/laundry-server.md').includes('task_due_at + 1 小时'), 'server note');
  assert.ok(jobsWxml.includes(`item.laundry?(zh?'洗衣服':'Laundry')`) && (jobsWxml.match(/item\.laundry\?'laundry'/g) || []).length === 2, 'job card and Done row show the laundry icon and name');
  assert.ok(read('pages/requests/index.js').includes(`v.service==='laundry'?'laundry'`)); assert.ok(read('pages/requests/runner-card.wxml').includes(`item.service==='laundry'?'laundry'`));
  assert.ok(read('pages/task/index.js').includes("laundryInfo:r.service==='laundry'?require('../../utils/laundry').parse(r.title,zh):null"));
  for (const bit of [`src="/assets/icons3d/{{laundryInfo?'laundry':'trash'}}.svg"`, '<view wx:if="{{laundryInfo}}" class="tt-care"><text class="tt-care-chip">{{laundryInfo.label}}</text><text wx:if="{{!request.isMine}}" class="tt-care-where">{{laundryInfo.where}}</text></view>', `'Laundry back at the door?'`, `&& !gymSlip && !laundryInfo}}" class="tk-brief-edit"`]) assert.ok(task.includes(bit), 'task page has ' + bit);
  assert.ok(read('utils/waiting-ticket.wxml').includes(`'Your laundry is back at your door. Check it, then confirm.'`));
  console.log('Laundry: wash / dry / both, door from the saved dorm, machine fee in the reward, laundry cards and task page passed');
})().catch(e => { console.error(e); process.exit(1); });
