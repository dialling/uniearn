// 2026-12-07: Laundry post form. The student picks the exact machine programs from the campus laundry app (with their prices) and a
// saved dorm address; the runner collects the basket at the door, runs those programs and brings it back. Order price = machine fees +
// what the student offers the runner. Programs and door travel in the title (user OK, like Trash run), building, room and dorm type
// in the order's own fields.
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const root = path.join(__dirname, '..'), read = f => fs.readFileSync(path.join(root, f), 'utf8');
const l = require('../utils/laundry'), flags = require('../utils/feature-flags');
assert.equal(flags.tcLaundryForm, true); assert.equal(l.enabled('laundry'), true); assert.equal(l.enabled('trash'), false);
let def; global.Page = x => { def = x; }; global.getApp = () => ({ globalData: {} });
const storage = {}; global.wx = { getStorageSync: k => storage[k], setStorageSync: (k, v) => { storage[k] = v; }, removeStorageSync: k => { delete storage[k]; }, redirectTo(o) { global.wx.last = o.url; }, showToast() {}, getSystemInfoSync: () => ({}) };

// 2026-12-07 (user screenshots): the programs and prices from the campus laundry app; Low heat ¥5 / 30 min from the user
assert.deepEqual(l.WASH.map(p => [p[2], p[3], p[4]]), [['Quick wash', 15, 5], ['Standard wash', 25, 7], ['Standard wash 40°C', 28, 10]], 'Spin only is off the form (user, 2026-12-07)');
assert.deepEqual(l.DRY.map(p => [p[1], p[3], p[4]]), [['高温烘干', 50, 8], ['中温烘干', 30, 4], ['低温烘干', 30, 5]]);
// dry is multi-select (user: "to dry completely, 8 + 4"); the suggestion is High heat + Medium heat, ¥12
assert.deepEqual(l.FULL, ['high', 'medium']); assert.equal(l.fullFee, 12);
assert.equal(l.full({ dry: ['medium', 'high'] }), true); assert.equal(l.full({ dry: ['high', 'low'] }), false);
assert.equal(l.fee({ wash: 'standard', dry: ['high', 'medium'] }), 19); assert.equal(l.fee({ dry: ['high', 'medium', 'low'] }), 17);
assert.equal(l.title({ dry: ['medium', 'high'] }, '3号楼', '512', false), 'Laundry · High heat dry + Medium heat dry · Building 3 · Room 512', 'dry programs in the order High, Medium, Low');
assert.equal(l.CLEAN, undefined, 'Drum clean is off the form (user, 2026-12-07)');
// fee and title, in the order the runner runs them: wash, then dry
assert.equal(l.fee({ wash: 'standard', dry: 'high' }), 15); assert.equal(l.fee({ wash: 'warm', dry: 'medium' }), 14); assert.equal(l.fee({}), 0);
assert.equal(l.fee({ wash: 'soap', dry: ['warm', 'x'] }), 0, 'only listed programs');
assert.equal(l.title({ wash: 'standard', dry: 'high' }, '3号楼', '512', false), 'Laundry · Standard wash + High heat dry · Building 3 · Room 512');
assert.equal(l.title({ wash: 'warm' }, '3号楼', '512', true), '洗衣服 · 标准洗+40度 · 3号楼 512室');
assert.equal(l.title({}, '3号楼', '512', false), '', 'nothing chosen → no title');
assert.equal(l.title({ dry: 'high' }, '', '512', false), '', 'no door → no title');
assert.deepEqual(l.lines({ wash: 'quick', dry: 'medium' }, false).map(x => x.label + ' ¥' + x.feeText), ['Quick wash ¥5', 'Medium heat dry ¥4']);
assert.equal(l.fee({ wash: 'spin' }), 0, 'no Spin only');
const progs = l.programs({ wash: 'warm' }, false); assert.deepEqual(progs.wash.map(x => x.on), [false, false, true]); assert.equal(progs.wash[1].hint, 'Everyday clothes'); assert.equal(progs.clean, undefined);
// plain tiles, no icons (user, 2026-12-07); the tile names drop "wash" / "dry" because they sit under the Wash / Dry headings
assert.equal(progs.wash[0].icon, undefined); assert.deepEqual(progs.wash.map(x => x.tile), ['Quick', 'Standard', 'Standard 40°C']); assert.deepEqual(l.programs({}, true).wash.map(x => x.tile), ['快洗', '标准洗', '标准洗+40度']);
assert.deepEqual(progs.dry.map(x => x.tile), ['High heat', 'Medium heat', 'Low heat']); assert.deepEqual(l.programs({}, true).dry.map(x => x.tile), ['高温', '中温', '低温']);
assert.ok(!fs.existsSync(path.join(root, 'assets/laundry')), 'the program icons are gone');

// read back in either language ("标准洗+40度" is not "标准洗"); older free-text "Laundry: …" posts stay plain tasks
assert.deepEqual(['Laundry · Standard wash + High heat dry · Building 3 · Room 512', '洗衣服 · 中温烘干 · 3号楼 512室', 'Laundry: one bag', 'Laundry · · Building 3', 'Laundry · Wash · Building 3', 'Trash run · Building 3 · Room 512'].map(l.isLaundry), [true, true, false, false, false, false]);
assert.deepEqual(l.read('洗衣服 · 标准洗+40度+高温烘干 · 3号楼 512室'), { wash: 'warm', dry: ['high'] });
assert.deepEqual(l.read('洗衣服 · 高温烘干+中温烘干 · 3号楼 512室'), { wash: '', dry: ['high', 'medium'] });
assert.deepEqual(l.read('Laundry · Quick wash + Low heat dry · Building 3 · Room 512'), { wash: 'quick', dry: ['low'] });
assert.deepEqual(l.read('洗衣服 · 标准洗 · 3号楼 512室'), { wash: 'standard', dry: [] });
assert.deepEqual(l.read('Laundry · Standard wash 40°C + Medium heat dry · Building 3 · Room 512'), { wash: 'warm', dry: ['medium'] });
const wash = l.parse('Laundry · Quick wash · Building 3 · Room 512', false, 9), dry = l.parse('Laundry · Standard wash + High heat dry · Building 3 · Room 512', false, '18.5');
assert.equal(wash.label, 'Quick wash'); assert.equal(wash.feeText, '5'); assert.equal(wash.keepText, '4.00', 'the runner keeps the reward minus the machines');
assert.equal(dry.fee, 15); assert.equal(dry.keepText, '3.50'); assert.equal(l.parse('Laundry · Quick wash · Building 3 · Room 512', false).keepText, '', 'no reward given');
assert.ok(/^Wash it at the laundry centre, or use your own washer to get ¥\d+ more$/.test(wash.where), 'wash only: own washer earns the wash fee');
assert.equal(dry.where, 'Dry it at the laundry centre. Wash it in your own washer to get ¥7 more', 'drying is at the laundry centre; the Standard wash fee is the extra'); assert.equal(l.parse('Laundry · High heat dry · Building 3 · Room 512', false, 12).where, 'Dry it at the laundry centre');
assert.equal(wash.note, 'Your runner can use the laundry centre, or their own washer if they live in your building', 'the student reads it from their side');
assert.equal(l.parse('Laundry · Standard wash + High heat dry · Building 3 · Room 512', true).label, '标准洗+高温烘干', 'shown in the readerʼs language');
assert.equal(l.short('Laundry · Quick wash · Building 3 · Room 512'), 'Quick wash · Building 3 · Room 512');
// 2026-12-07 pickup time, typed like takeaway's ETA: any time of day (laundry centre open 24 hours), 30 minutes' notice, 7 days;
// hidden from the hall once it has passed
{ const now = Date.parse('2026-12-07T14:40:00+08:00');
  assert.deepEqual(l.days(false, now).map(d => d.top), ['Today', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']);
  assert.equal(l.days(false, Date.parse('2026-12-07T23:40:00+08:00'))[0].open, false, 'today greys out once 23:59 is under 30 minutes away'); assert.equal(l.days(false, Date.parse('2026-12-07T22:30:00+08:00'))[0].open, true, 'still open late in the evening');
  assert.deepEqual(l.check('2026-12-07', '1530', false, now), { at: Date.parse('2026-12-07T15:30:00+08:00') });
  assert.deepEqual(l.check('2026-12-09', '15:30', false, now), { at: Date.parse('2026-12-09T15:30:00+08:00') }, 'only the digits count');
  assert.equal(l.check('2026-12-07', '1500', false, now).error, 'Make it at least 30 minutes from now so a runner can get there');
  for (const t of ['0000', '0230', '0730', '2230', '2359']) assert.deepEqual(l.check('2026-12-08', t, false, now), { at: Date.parse('2026-12-08T' + t.slice(0, 2) + ':' + t.slice(2) + ':00+08:00') }, t + ' is fine: the laundry centre is open 24 hours');
  assert.equal(l.check('2026-12-08', '2400', false, now).error, 'Enter a real time, like 15:30');
  assert.equal(l.check('2026-12-08', '2575', false, now).error, 'Enter a real time, like 15:30'); assert.deepEqual(l.check('2026-12-08', '15', false, now), {}, 'not finished typing');
  assert.equal(l.when(Date.parse('2026-12-07T16:05:00+08:00'), false, now), 'Today 16:05'); assert.equal(l.when(Date.parse('2026-12-08T09:00:00+08:00'), true, now), '明天 09:00');
  assert.equal(l.when(Date.parse('2026-12-10T21:45:00+08:00'), false, now), 'Thu 10 Dec 21:45');
  assert.equal(l.past({ service: 'laundry', dueAt: Date.parse('2026-12-07T14:30:00+08:00') }, now), true); assert.equal(l.past({ service: 'laundry', dueAt: Date.parse('2026-12-07T14:50:00+08:00') }, now), false);
  assert.equal(l.past({ service: 'trash', dueAt: 1 }, now), false); }

// the order kind, the shared door plaque and the runner trip card
const xp = require('../utils/xp-orders');
assert.equal(xp.toRequest({ id: 9, type: 'other', title: 'Laundry · High heat dry · Building 3 · Room 512', status: 'pending' }).service, 'laundry');
assert.equal(xp.toRequest({ id: 10, type: 'other', title: 'Laundry: please', status: 'pending' }).service, '');
assert.equal(require('../utils/trash-run').plate({ service: 'laundry', dorm: '3号楼', room: '512', dormGender: 'female' }, false).place, 'Building 3, Room 512');
const tc = require('../utils/runner-trip-card').card({ id: 't1', category: 'task', station: '', dorm: '1号楼' }, [{ id: 'xp-5', category: 'task', service: 'laundry', title: 'Laundry · Quick wash · Building 1 · Room 942', status: 'taken', dorm: '1号楼', room: '942', reward: 2 }], 'en');
assert.equal(tc.items[0].title, 'Quick wash · Building 1 · Room 942'); assert.equal(tc.type, 'Laundry'); assert.equal(tc.service, 'laundry');

// post form markup
const form = read('pages/task-post/index.wxml');
const block = form.slice(form.indexOf('<block wx:if="{{trash||laundry||buy}}">'), form.indexOf('<block wx:elif="{{gym}}">'));
for (const bit of ['wx:for="{{laundryPrograms.wash}}"', 'wx:for="{{laundryPrograms.dry}}"', 'data-group="wash" data-value="{{item.id}}" bindtap="laundryPick"', 'data-group="dry" data-value="{{item.id}}" bindtap="laundryPick"', '<text class="lw-chip-name">{{item.chip}}</text><text class="lw-chip-fee">¥{{item.feeText}}</text>', 'class="lw-chips" role="group"', 'class="lw-chips" role="radiogroup"', 'class="lw-tip {{laundryFull?', "'Suggested'", "'Add both ¥'+laundryFullFee", '{{laundryTimes}}', 'src="/assets/icons3d/wash.svg"', 'src="/assets/icons3d/dry.svg"', "'Fully dry: High + Medium'", 'role="checkbox" aria-checked="{{item.on}}"', 'bindtap="laundryFullDry"', '<view wx:if="{{!laundryWhere}}" class="tp-note">', 'wx:for="{{trashAddrs}}"', 'bindtap="trashPick"', "'Which door?'", "'Add a photo of the basket'", "laundry||buy?(zh?'选填':'Optional')"]) assert.ok(block.includes(bit), 'laundry form has ' + bit);
assert.ok(form.includes(`<view wx:if="{{service && !trash && !gym && !laundry && !buy && !car && !survey}}" class="tp-service">`));
// 2026-12-07 (user): the 'fully dry' suggestion comes first in the Dry group, before the dry tiles
assert.ok(block.indexOf('icons3d/dry.svg') < block.indexOf('laundryPrograms.dry') && block.indexOf('laundryPrograms.dry') < block.indexOf('bindtap="laundryFullDry"') && block.indexOf('bindtap="laundryFullDry"') < block.indexOf('{{laundryTimes'), 'Dry heading, the dry pills, the suggested Fully dry button under them, then the times');
assert.ok(!block.includes('lw-tile') && !block.includes('lw-full'), 'the old tiles and the separate suggestion line are gone');
{ const l = require('../utils/laundry');
  assert.deepEqual(l.programs({}, false).wash.map(x => x.chip + ' ¥' + x.feeText), ['Quick ¥5', 'Standard ¥7', '40°C ¥10']);
  assert.deepEqual(l.programs({}, false).dry.map(x => x.chip + ' ¥' + x.feeText), ['High ¥8', 'Medium ¥4', 'Low ¥5']);
  assert.deepEqual(l.programs({}, true).dry.map(x => x.chip), ['高温', '中温', '低温']);
  assert.equal(l.times({ wash: 'standard', dry: ['medium', 'high'] }, false), 'Standard 25 min · High 50 min · Medium 30 min');
  assert.equal(l.times({ wash: 'warm' }, true), '40度 28 分钟');
  assert.equal(l.times({}, false), ''); }
// the price card: a receipt of the machine fees, then what the student offers the runner
for (const bit of ['<view wx:if="{{laundry}}" class="lw-receipt"', 'wx:for="{{laundryLines}}"', '¥{{laundryFee}}', "'For your runner'", "' for the machines and detergent, ¥':' for the machines, ¥'"]) assert.ok(form.includes(bit), 'price card has ' + bit);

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
assert.equal(page.data.trashDorm, '2号楼'); assert.equal(page.data.validTitle, false); assert.equal(page.data.postLabel, 'Choose a wash or dry program');
const tap = (group, value) => page.laundryPick({ currentTarget: { dataset: { group, value } } });
tap('dry', 'high'); assert.equal(page.data.laundryFee, 8); assert.equal(page.data.title, '', 'no pickup time yet'); assert.equal(page.data.postLabel, 'Enter a pickup time');
// 2026-12-07 (user request): the student picks the day, then types the exact time (four digits, like takeaway's ETA)
assert.ok(page.data.laundryDays.length === 7 && page.data.laundryDay); assert.equal(page.data.laundryAt, 0);
const day = page.data.laundryDays[2].key; page.laundryDayPick({ currentTarget: { dataset: { value: day } } }); assert.equal(page.data.laundryDay, day);
const typeTime = v => page.inputLaundryTime({ detail: { value: v } });
page.startLaundryTime(); assert.equal(page.data.laundryTimeFocus, true); assert.equal(page.data.laundryD1, '0');
typeTime('22'); assert.equal(page.data.laundryD1 + page.data.laundryD2 + ':' + page.data.laundryD3 + page.data.laundryD4, '22:00'); assert.equal(page.data.laundryAt, 0);
typeTime('2960'); assert.equal(page.data.laundryTimeInvalid, true); assert.equal(page.data.laundryTimeError, 'Enter a real time, like 15:30'); assert.equal(page.data.laundryAt, 0); assert.equal(page.data.postLabel, 'Enter a pickup time');
page.blurLaundryTime(); assert.equal(page.data.laundryDigits, '', 'a rejected time is not kept');
page.startLaundryTime(); typeTime('1530'); const want = l.check(day, '1530', false).at; assert.equal(page.data.laundryAt, want); assert.equal(page.data.laundryTimeText, '1530'); assert.equal(page.data.laundryWhen, l.when(want, false)); assert.equal(page.data.laundryTimeError, '');
page.blurLaundryTime(); assert.equal(page.data.laundryDigits, '1530', 'kept after leaving the box');
page.startLaundryTime(); typeTime('09'); page.blurLaundryTime(); assert.equal(page.data.laundryDigits, '1530', 'half-typed goes back to the last time'); assert.equal(page.data.laundryAt, want);
assert.equal(page.data.title, 'Laundry · High heat dry · Building 2 · Room 305'); assert.equal(page.data.laundryWhere, 'Dried at the laundry centre');
// total = machines + the runner's part; the button shows the total
const offer = page.data.price; assert.equal(offer, 5, 'the runnerʼs part starts at ¥5 (user, 2026-12-07)'); assert.equal(page.data.minPrice, 5); assert.deepEqual(page.data.prices, [5, 8, 10, 15]); assert.equal(page.data.total, (offer + 8).toFixed(2)); assert.equal(page.data.postLabel, 'Post laundry · ¥' + (offer + 8).toFixed(2));
tap('wash', 'standard'); tap('wash', 'warm'); assert.equal(page.data.laundrySel.wash, 'warm', 'one wash program at a time');
tap('clean', 'clean'); assert.equal(page.data.title, 'Laundry · Standard wash 40°C + High heat dry · Building 2 · Room 305', 'no Drum clean any more'); assert.deepEqual(page.data.laundryLines.map(x => x.feeText), ['10', '8']); assert.equal(page.data.laundryFee, 18);
assert.deepEqual(page.data.laundryPrograms.wash.map(x => x.on), [false, false, true]);
tap('dry', 'high'); assert.equal(page.data.title, 'Laundry · Standard wash 40°C · Building 2 · Room 305', 'tap again to take it off');
tap('wash', 'warm'); assert.equal(page.data.postLabel, 'Choose a wash or dry program'); assert.equal(page.data.total, offer.toFixed(2));
tap('wash', 'quick'); tap('soap', 'x'); tap('dry', 'warm'); assert.equal(page.data.title, 'Laundry · Quick wash · Building 2 · Room 305', 'only listed programs');
// several dry programs; the "completely dry" suggestion adds High + Medium and takes them off again
tap('dry', 'low'); tap('dry', 'medium'); assert.deepEqual(page.data.laundrySel.dry, ['low', 'medium']); assert.equal(page.data.laundryFull, false);
page.laundryFullDry(); assert.equal(page.data.laundryFull, true); assert.equal(page.data.title, 'Laundry · Quick wash + High heat dry + Medium heat dry + Low heat dry · Building 2 · Room 305'); assert.equal(page.data.laundryFee, 22);
assert.deepEqual(page.data.laundryPrograms.dry.map(x => x.on), [true, true, true]);
page.laundryFullDry(); assert.deepEqual(page.data.laundrySel.dry, ['low'], 'tap again: High and Medium come off');
tap('dry', 'low'); page.laundryFullDry(); assert.equal(page.data.title, 'Laundry · Quick wash + High heat dry + Medium heat dry · Building 2 · Room 305'); assert.equal(page.data.laundryFee, 17);
page.laundryFullDry(); assert.equal(page.data.title, 'Laundry · Quick wash · Building 2 · Room 305'); assert.equal(page.data.laundryTimes, 'Quick 15 min');
page.priceInput({ detail: { value: '4' } }); assert.equal(page.data.validPrice, false, 'under ¥5 for the runner is not allowed'); assert.equal(page.data.postLabel, 'Price must be ¥5–500, up to 2 decimals');
page.priceBlur(); assert.equal(page.data.priceText, '5', 'leaving the box puts it back to ¥5');
page.changePrice({ currentTarget: { dataset: { delta: -1 } } }); assert.equal(page.data.price, 5, 'the − button stops at ¥5');
page.priceInput({ detail: { value: '10' } }); assert.equal(page.data.total, '15.00'); assert.equal(page.data.postLabel, 'Post laundry · ¥15.00');
page.trashUse(null); assert.equal(page.data.postLabel, 'Add your dorm address'); page.trashPick({ currentTarget: { dataset: { id: 'r1' } } });
(async () => {
  page.setData({ note: '', photos: [], phone: '13800000001' }); await page.post();
  assert.ok(sent, 'a photo or note is optional for laundry'); const d = sent.data;
  assert.equal(d.title, 'Laundry · Quick wash · Building 2 · Room 305'); assert.equal(d.price, page.data.price + 5, 'the order price is machines + the runnerʼs part'); assert.equal(d.dorm, '2号楼'); assert.equal(d.room, '305'); assert.equal(d.dormGender, 'male'); assert.equal(d.taskMode, 'offline'); assert.equal(d.category, 'task'); assert.equal(d.dueAt, want, 'the pickup time is the order deadline');
  sent = null; page.setData({ note: 'Blue basket by the door' }); await page.post(); assert.equal(sent.data.note, 'Blue basket by the door');
  // 2026-12-07 (user): no extra question; the dorm type comes from the saved address
  { const fw = read('pages/task-post/index.wxml'); assert.ok(!fw.includes('tr-gender') && !fw.includes('trashGenderPick'), 'no gender question on the form'); }
  { const routes = require('../utils/saved-routes'), tr = require('../utils/trash-run'), real = routes.list;
    routes.list = () => [{ id: 'a', destinationType: 'dorm', dorm: '2号楼', room: '305', dormGender: 'male' }, { id: 'b', destinationType: 'dorm', dorm: '3号楼', room: '43', dormGender: '' }];
    try { const got = tr.dorms(false).find(x => x.id === 'b'); assert.equal(got.gender, '', 'an older address saved without a dorm type is not filled in automatically'); assert.equal(got.genderLabel, ''); }
    finally { routes.list = real; } }
  // 2026-12-07 (user): the Laundry student can add photos after posting; they reach the runner like takeaway placement photos
  { const tw = read('pages/task/index.wxml'), tj = read('pages/task/index.js');
    assert.ok((tw.match(/class="flow-card lp-card"/g) || []).length === 1 && tw.includes('wx:if="{{laundryPhotoEdit}}" class="flow-card lp-card"'), 'one photo card under the ticket, like takeaway');
    assert.ok(tw.includes('src="/assets/icons3d/{{serviceIcon}}.svg"') && tj.includes("serviceIcon:"), 'each service pill has a 3D icon');
    assert.ok(tw.includes('bindtap="addLaundryPhoto"') && tw.includes('catchtap="removeLaundryPhoto"') && tj.includes('async addLaundryPhoto(') && tj.includes('async removeLaundryPhoto('), 'add and remove handlers exist');
    assert.ok(tj.includes("orders.act('riderPhoto'"), 'saved through the placement-photo route');
    assert.ok(read('utils/xp-orders.js').includes("r.category === 'takeout' || r.service === 'laundry'"), 'the runner phone fetches laundry photos'); }
  // 2026-12-07 (user): like takeaway delivery, the Laundry runner finishes only with a photo
  { const tj = read('pages/task/index.js'), tw = read('pages/task/index.wxml');
    assert.ok(tj.includes("if(this.data.laundryInfo&&!photo)return ui.toast("), 'no photo, no finish');
    assert.ok(tw.includes('<text wx:if="{{laundryInfo||buyInfo}}" class="tt-shot-need">') && tw.includes('class="tt-done-hint"'), 'the photo tile says it is required'); }
  // 2026-12-07 laundry flow check: the runnerʼs preview panel reads as laundry; the pickup time row stops after delivery
  { const po = require('../utils/public-order').view({ id: 'xp-1', category: 'task', service: 'laundry', status: 'waiting', reward: 22, title: 'Laundry · Quick wash + High heat dry + Medium heat dry · Building 1 · Room 942', dueAt: Date.now() + 3600000, campusId: 'sip' }, 'en');
    const f = Object.fromEntries(po.fields.map(x => [x.label, x.value]));
    assert.equal(f.Type, 'Laundry'); assert.equal(f['Help type'], undefined, 'no help type for laundry');
    assert.equal(f.Programs, 'Quick wash, High heat dry, Medium heat dry'); assert.equal(f.Machines, 'Â¥17 paid by the runner Â· runner keeps at least Â¥5.00'.replace(/Â/g, ''));
    assert.ok(f['Pick up the basket'] && !f['Complete by'], 'the time is the pickup time');
    assert.ok(read('pages/task/index.wxml').includes("laundryWhen && (request.status==='waiting' || request.status==='taken')")); }
  // 2026-12-07 (user, option A): the hall card keeps the total and adds "You keep at least ¥X" under it for runners
  { const jw = read('pages/jobs/index.wxml'), jj = read('pages/jobs/index.js');
    assert.ok(jw.includes(`<text wx:if="{{item.laundryKeep}}" class="nj-keep">{{zh?'至少得 ¥':'You keep at least ¥'}}{{item.laundryKeep}}</text>`));
    assert.ok(jj.includes("laundryKeep:laundry&&laundry.keepText&&!rs.some(r=>r.isMine)?String(Number(laundry.keepText)):''"), 'not on the studentʼs own post'); }
  // 2026-12-07 (user): detergent in the basket, or the runnerʼs for ¥1 more (only with a wash); it rides in the title and the fee
  { const l = require('../utils/laundry');
    assert.equal(l.fee({ wash: 'quick', soap: true }), 6); assert.equal(l.fee({ wash: 'quick' }), 5); assert.equal(l.fee({ dry: ['high'], soap: true }), 8, 'no detergent without a wash');
    for (const zh of [false, true]) { const t2 = l.title({ wash: 'quick', soap: true, dry: ['high'] }, 'B1', '942', zh), p = l.parse(t2, zh, 20);
      assert.ok(p.soap && p.fee === 14 && p.machineFeeText === '13' && p.keepText === '7.00', 'the runner keeps the detergent ¥1: ' + t2); assert.deepEqual(p.lines.map(x => x.id), ['quick', 'soap', 'high']); }
    assert.equal(l.times({ wash: 'quick', soap: true }, false), 'Quick 15 min');
    const pw = read('pages/task-post/index.wxml');
    assert.ok(pw.includes('data-group="soap" data-value="runner" bindtap="laundryPick"') && read('pages/task-post/index.js').includes("group==='soap'"), 'the detergent chips call laundryPick');
    assert.ok(pw.includes(`<view wx:if="{{survey ? phoneAsk||phoneError : !(laundry||buy) || phoneError || phone.length!==11}}" class="flow-card tp-card tp-phone-card">`), 'Laundry hides a saved phone'); }
  // 2026-12-07 (user): Trash run / Laundry task card: the contact row first (closed), then the service title
  { const tw = read('pages/task/index.wxml'), i = tw.indexOf('<view class="tt-person tt-person-top">'), j = tw.indexOf(' <view class="tt-top">');
    assert.ok(i > 0 && j > i && /<\/view>\r?\n <\/view>$/.test(tw.slice(i, j).trimEnd()), 'contact row closes before the service title'); }
  // 2026-12-08 flow check: the posted pop-up names Laundry, and the runnerʼs finish question is about the laundry and the photo
  { const tw = read('pages/task/index.wxml'), tj = read('pages/task/index.js');
    assert.ok(tw.includes("(buyInfo?buyInfo.name:laundryInfo?(zh?'洗衣服':'Laundry'):trashPlate?(zh?'扔垃圾':'Trash run')") && tw.includes("icons3d/{{serviceIcon||'task'}}.svg"), 'posted pop-up names the service');
    assert.ok(tj.includes("this.data.laundryInfo?(zh?'同学会看到你的照片，然后确认完成。':'The student sees your photo, then confirms.')"), 'finish question for laundry'); }
  // 2026-12-07 (user): posting with such an address asks menʼs / womenʼs dorms once, saves it, and blocks the post without an answer
  { const da = require('../utils/dorm-gender-ask'), saved = [], routes = { list: () => [{ id: 'b', destinationType: 'dorm', dorm: '3号楼', room: '43', dormGender: '' }], save: x => saved.push(x) };
    const realSheet = wx.showActionSheet, realToast = wx.showToast; wx.showToast = () => {};
    try {
      assert.equal(da.need({ destinationType: 'place', dorm: '' }), false, 'places have no dorm type');
      assert.equal(da.need({ destinationType: 'dorm', dorm: '2号楼', dormGender: 'male' }), false);
      wx.showActionSheet = o => o.success({ tapIndex: 1 });
      assert.equal(await da.ensure({ routeId: 'b', destinationType: 'dorm', dorm: '3号楼', dormGender: '' }, routes, false), 'female');
      assert.equal(saved[0].dormGender, 'female', 'the answer is saved to that address'); assert.equal(saved[0].id, 'b');
      wx.showActionSheet = o => o.fail({});
      assert.equal(await da.ensure({ routeId: 'b', destinationType: 'dorm', dorm: '3号楼', dormGender: '' }, routes, false), '', 'closing the question does not post');
      for (const f of ['pages/task-post/index.js', 'pages/create/index.js', 'pages/takeaway/index.js']) assert.ok(read(f).includes("dorm-gender-ask"), f + ' asks before posting');
    } finally { wx.showActionSheet = realSheet; wx.showToast = realToast; } }

  // job card, My orders, runner card and task page
  const jobs = read('pages/jobs/index.js'), jobsWxml = read('pages/jobs/index.wxml'), task = read('pages/task/index.wxml');
  assert.ok(jobs.includes("laundry=task&&rs.length===1&&rs[0].service==='laundry'?require('../../utils/laundry').parse(rs[0].title,zh,rs[0].reward):null") && jobs.includes('gym,laundry,'));
  for (const bit of ['<block wx:elif="{{item.laundry}}"><view class="nj-a"><text class="job-route-origin">{{item.laundryKind}}</text></view><view class="nj-b"><text class="job-route-destination">{{item.laundryPlace}}</text><text wx:for="{{item.location.genders}}"']) assert.ok(jobsWxml.includes(bit), 'simple hall card has ' + bit);
  assert.ok(!jobsWxml.includes('nj-laundry-fee') && !jobs.includes("'Includes ¥'+laundry.feeText"), 'hall card: no machine fee line (it is in the Take dialog)');
  assert.ok(jobs.includes("laundryPlace:laundry?(hallLocation.detail(rs[0],language).building||laundry.building):''"));
  { const l = require('../utils/laundry');
    assert.equal(l.parse('Laundry · Quick wash + High heat dry · Building 2 · Room 43', false, 25).kind, 'Wash + dry');
    assert.equal(l.parse('Laundry · Quick wash · Building 2 · Room 43', false, 25).kind, 'Wash only');
    assert.equal(l.parse('洗衣服 · 中温烘干 · 2号楼 43室', true, 25).kind, '只烘干');
    assert.equal(l.parse('Laundry · Quick wash · Building 2 · Room 43', false, 25).building, 'Building 2');
    assert.equal(l.parse('洗衣服 · 快洗 · 2号楼 43室', true, 25).building, '2号楼'); }
  // pickup time everywhere: hall card and filter, Take dialog, task page, My orders; the server note
  assert.ok(jobs.includes("&&!require('../../utils/laundry').past(r)") && jobs.includes("laundryWhen:laundry&&rs[0].dueAt?require('../../utils/laundry').when(rs[0].dueAt,zh):''") && jobs.includes("' for the machines ('+lf.machineLabel+', you pay them) and at least ¥'+lf.keepText+' for you'+(lf.soap?', including ¥1 for bringing your own detergent':'')+'. Pickup '+laundryAt+': get the basket from the studentʼs door, run these programs and bring it back.'"));
  assert.ok(jobsWxml.includes(`<view wx:if="{{tab==='open' && !item.running && item.laundryWhen}}" class="nj-when nj-pickup-time"><text class="nj-when-dot"/><text>{{zh?'上门取 ':'Pickup '}}{{item.laundryWhen}}</text></view>`) && !jobsWxml.includes('lj-slip'), 'like a Takeaway card: the time by the title, no inner box');
  assert.ok(task.includes(`<view wx:if="{{laundryWhen && (request.status==='waiting' || request.status==='taken')}}" class="tt-when">`) && task.includes(`{{laundryWhen?(zh?'上门取：':'Pickup ')+laundryWhen:ui.doneBy+request.due}}`));
  assert.ok(read('pages/requests/index.js').includes("'On the job board now. Pickup '+laundryWhen+'.'"));
  // 2026-12-07 (user): report system like takeaway and auto-confirm 2 hours after it is done
  { const rr = require('../utils/report-reasons'), order = { service: 'laundry', category: 'task', status: 'delivered' };
    assert.equal(l.autoAt({ service: 'laundry', deliveredAt: 1000 }), 1000 + 2 * 3600000); assert.equal(l.autoAt({ service: 'gym', deliveredAt: 1000 }), 0);
    assert.deepEqual(rr.list(order, false, false).map(x => x.label), ['Laundry not back', 'Not done right', 'Something else']);
    assert.deepEqual(rr.list(order, false, true).map(x => x.label), ['衣服没送回来', '洗得不对', '其他问题']);
    assert.deepEqual(rr.ids(order, false), ['Task not completed', 'Result differs', 'Something else'], 'same reason ids as other tasks, so the server accepts them');
    assert.deepEqual(rr.list({ ...order, status: 'taken' }, true, false).map(x => x.label), ['Student not responding', 'Something else'], 'runner keeps runner reasons');
    const tj = read('pages/task/index.js');
    assert.ok(task.includes(`<view wx:if="{{(gymSlip || laundryInfo || buyInfo || surveyInfo) && request.isMine && (request.status==='delivered'||request.status==='disputed')}}" class="flow-card gq-done">`) && task.includes("!gymSlip && !laundryInfo && !buyInfo && !surveyInfo}}\" class=\"tk-confirm-wrap\""), 'student finished card with Somethingʼs wrong, no second confirm button');
    assert.ok(task.includes("disabled=\"{{!(surveyInfo?surveyCanReport:buyInfo?buyCanReport:laundryInfo?laundryCanReport:gymCanReport) || request.feedbackOpen}}\" bindtap=\"openReport\"") && task.includes("' If you donʼt, it confirms itself at '+laundryAutoText+'.'"));
    assert.ok(task.includes(`<view wx:if="{{laundryInfo && laundryAuto.clock && request.status==='delivered' && request.isRunner}}" class="gr-card`) && task.includes("'Paid 2 hours after you finish'"), 'runner sees when it pays out');
    assert.ok(tj.includes("openReport(){if(this.id&&(this.data.gymCanReport||this.data.laundryCanReport||this.data.buyCanReport||this.data.surveyCanReport))") && tj.includes("laundryCanReport:r.service==='laundry'&&r.status==='delivered'&&Date.now()<require('../../utils/laundry').autoAt(r)") && tj.includes('if(this.data.laundryInfo)return this.laundryConfirmInfo();') && tj.includes('if(this.data.laundryInfo)return this.laundryReportInfo();')); }
  const form2 = read('pages/task-post/index.wxml');
  for (const bit of ['wx:for="{{laundryDays}}"', 'bindtap="laundryDayPick"', 'bindfocus="startLaundryTime" bindinput="inputLaundryTime" bindblur="blurLaundryTime"', '{{laundryD1}}', '{{laundryTimeError?laundryTimeError:', "'When should the runner come?'"]) assert.ok(form2.includes(bit), 'form has ' + bit);
  assert.ok(read('docs/laundry-server.md').includes('expires_at_ms = task_due_at'), 'server note');
  assert.ok(jobsWxml.includes(`item.laundry?(zh?'洗衣服':'Laundry')`) && (jobsWxml.match(/item\.laundry\?'laundry'/g) || []).length === 2, 'job card and Done row show the laundry icon and name');
  assert.ok(read('pages/requests/index.js').includes(`v.service==='laundry'?'laundry'`)); assert.ok(read('pages/requests/runner-card.wxml').includes(`item.service==='laundry'?'laundry'`));
  assert.ok(read('pages/task/index.js').includes("laundryInfo:r.service==='laundry'?require('../../utils/laundry').parse(r.title,zh,r.reward):null"));
  for (const bit of [`src="/assets/icons3d/{{buyInfo?'market':laundryInfo?'laundry':'trash'}}.svg"`, '<view wx:if="{{laundryInfo}}" class="tt-care">', 'wx:for="{{laundryInfo.lines}}"', "'You pay the machines ¥'+laundryInfo.machineFeeText+' · you keep at least ¥'+laundryInfo.keepText", '<view wx:if="{{!request.isMine}}" class="tt-care-where">{{laundryInfo.where}}</view>', `'Laundry back at the door?'`, `&& !gymSlip && !laundryInfo && !buyInfo && !surveyInfo}}" class="tk-brief-edit"`]) assert.ok(task.includes(bit), 'task page has ' + bit);
  assert.ok(read('utils/waiting-ticket.wxml').includes(`'Your laundry is back at your door. Check it, then confirm.'`));
  console.log('Laundry: machine programs and prices, total = machines + runner, door from the saved dorm, laundry cards and task page passed');
})().catch(e => { console.error(e); process.exit(1); });
