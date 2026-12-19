// 2026-12-09 (user): Car pool post page: Take me to (a student with a car drives you) or Go together (friends going
// the same way); pick-up spot, where to go, the time, and how many people
const assert = require('assert'), fs = require('fs');
const c = require('../utils/carpool');
assert.equal(c.enabled('carpool'), true); assert.equal(c.enabled('task'), false);
const at = Date.now() + 3 * 3600000;
// Take me to (the default)
const t = c.title({ vehicle: 'car', from: 'Campus gate', to: 'Shanghai Hongqiao', at, seats: 2 }, false);
assert.ok(t.startsWith('Car pool · Get a ride: Campus gate → Shanghai Hongqiao · ') && t.endsWith(' · by car · 2 people'), t);
assert.ok(c.title({ from: '校门口', to: '太仓站', at, seats: 1 }, true).startsWith('拼车·找人送我：校门口 → 太仓站 · '));
assert.ok(c.title({ from: 'A', to: 'B', at: Date.parse('2026-12-10T15:30:00+08:00'), seats: 1 }, false).endsWith(' · Thu 10 Dec 15:30 · car or e-bike · 1 person'), 'real date in the title');
// Go together
const g = c.title({ mode: 'together', from: 'A', to: 'B', at, seats: 2 }, false);
assert.ok(g.startsWith('Car pool · Go together: A → B · ') && g.endsWith(' · looking for 2'), g);
assert.ok(c.title({ mode: 'together', from: 'A', to: 'B', at, seats: 2 }, true).endsWith(' · 找 2 人'));
assert.deepEqual(c.modes('together', false).map(m => m.label + (m.on ? '*' : '')), ['Get a ride', 'Go together*']);
assert.deepEqual(c.modes('', true).map(m => m.label + (m.on ? '*' : '')), ['找人送我*', '找人同路']);
assert.deepEqual([c.seats(0), c.seats(9, 'take', 'car'), c.seats(3, 'take', 'car'), c.seats(4, 'together')], [1, 4, 3, 3], 'riding 1-4, wanted 1-3');
// incomplete posts have no title; the button says what is missing
assert.equal(c.title({ from: 'A', to: '', at, seats: 1 }, false), '');
assert.equal(c.title({ from: 'A', to: 'B', at: 0, seats: 1 }, false), '');
assert.equal(c.missing({ from: '', to: 'B' }, false), 'Add a pick-up spot');
assert.equal(c.missing({ from: 'A', to: '' }, false), 'Add where you are going');
assert.equal(c.missing({ from: 'A', to: 'B' }, false), 'Choose a time');
assert.equal(c.place(' Gate · A → B: x '), 'Gate A B x', 'title separators are stripped from typed places');
// parse for cards
assert.deepEqual((p => [p.mode, p.from, p.to, p.seats])(c.parse(t)), ['take', 'Campus gate', 'Shanghai Hongqiao', '2 people']);
assert.deepEqual((p => [p.mode, p.from, p.to, p.seats])(c.parse(g)), ['together', 'A', 'B', 'looking for 2']);
assert.ok(c.isCarpool(g) && c.isCarpool('Car pool: an older post') && !c.isCarpool('Laundry: x'));
// the page
const w = fs.readFileSync('pages/task-post/index.wxml', 'utf8'), j = fs.readFileSync('pages/task-post/index.js', 'utf8');
assert.ok(w.includes('<block wx:elif="{{car}}">'));
for (const bit of ['bindtap="carModePick"', 'class="cp-field cp-from', 'class="cp-field cp-to', 'bindtap="carSwap"', 'class="cp-places ', 'bindtap="carPick"', 'bindfocus="carFocus"', 'bindtap="carDayPick"', 'bindinput="inputCarTime"', 'data-step="-1" bindtap="carSeat"', 'data-step="1" bindtap="carSeat"', "carSeats>=carMax?'off':''", 'bindtap="carNoteAdd"'])
  assert.ok(w.includes(bit), bit);
assert.ok(w.includes("!buy && !car && !survey}}\" class=\"tp-service\""), 'no service tile');
assert.ok(w.includes("src=\"/assets/icons3d/{{item.id==='together'?'friends':'carpool'}}.svg\"") && fs.existsSync('assets/icons3d/friends.svg'), 'mode tiles: the car and two people');
assert.ok(w.indexOf('icons3d/carpool.svg') > w.indexOf('class="cp-rides"'), 'the car only in the Ride by tiles; the route card uses the map');
assert.ok(j.includes("if(sv&&require('../../utils/carpool').enabled(sv.id))this.carInit();"));
assert.ok(j.includes("carInit(){this._carVehicleSet=false;this._carFocus='';this.setData({car:true,carMode:'take',"), 'Take me to first');
assert.ok(j.includes("if(a.car)orderData.dueAt=a.carAt;"), 'the ride time is the due time');
assert.ok(j.includes("a.car?(zh?'发布拼车 · ¥':'Post car pool · ¥')"));
for (const h of ['carModePick', 'carField', 'carPick', 'carSwap', 'carSeat', 'carNoteAdd', 'carDayPick', 'startCarTime', 'inputCarTime', 'blurCarTime']) assert.ok(j.includes('\n ' + h + '('), h);
// 2026-12-09 (user): Take me to starts at ¥2; Go together is free (held until the server accepts ¥0, docs/carpool-server.md)
// 2026-12-11: never below the campus minimum, so what the page shows is what the order costs (SIP ¥3, Taicang ¥2)
assert.ok(j.includes("return this.data&&this.data.car?Math.max(2,m):") && j.includes("carMin:Math.max(2,require('../../utils/taicang-campus').minPrice()),priceText:String(Math.max(2,"), 'Get a ride from ¥2, at least the campus minimum');
{
  // 2026-12-11 (user): the Jobs hall shows a Car pool post as a ride ticket
  const hj = fs.readFileSync('pages/jobs/index.js', 'utf8'), hw = fs.readFileSync('pages/jobs/index.wxml', 'utf8');
  assert.ok(hj.includes("car=task&&rs.length===1?require('../../utils/carpool').parse(rs[0].title):null,") && hj.includes('time:w.slice(-1)[0]'));
  assert.ok(hw.includes('<block wx:elif="{{item.car}}"><view class="nj-a"><text class="job-route-origin">{{item.car.from}}</text>') && hw.includes("&&!item.buy&&!item.car?'nj-task':''") && hw.includes("(zh?'找人送我':'Get a ride')") && hw.includes("item.car?(zh?'拼车 · ':'Car pool · ')") && hw.split("item.car?(item.car.mode==='together'?'friends':'carpool')").length === 3);
  const p = c.parse('Car pool · Get a ride: Dorm area → Taicang Station · Fri 11 Dec 22:20 · car or e-bike · 1 person');
  assert.deepEqual([p.from, p.to, p.when, p.vehicle, p.seats], ['Dorm area', 'Taicang Station', 'Fri 11 Dec 22:20', 'car or e-bike', '1 person']);
}
assert.ok(j.includes("free=!!(a.car&&a.carMode==='together'),validPrice=free||") && j.includes('sum=free?0:'), 'Go together: no price, total ¥0');
assert.ok(j.includes("postLabel:free&&validTitle&&deadlineReady&&a.agreed?(zh?'免费发布':'Post for free')"));
assert.ok(j.includes("price:a.car&&a.carMode==='together'?0:") && j.includes("if(a.car&&a.carMode==='together')orderData.free=true;"));
assert.ok(j.includes("if(a.carMode==='together'&&!require('../../utils/feature-flags').carpoolFree)return ui.toast("), 'held behind the switch');
assert.equal(require('../utils/feature-flags').carpoolFree, true, 'the server accepts free Go together posts now');
{ // 2026-12-13 (user): Go together is coming soon, like Group buy; the switch opens it
  const flags = require('../utils/feature-flags');
  flags.carpoolFree = false; assert.deepEqual(c.modes('take', false).map(m => m.soon), [false, true]);
  flags.carpoolFree = true; assert.deepEqual(c.modes('take', false).map(m => m.soon), [false, false]);
  assert.ok(j.includes("if(c.soon(m)){ui.toast(") && w.includes("{{item.soon?'sh-soon':''}}") && w.includes('<view wx:if="{{item.soon}}" class="sh-soon-text">'));
}
assert.ok(w.includes("<view wx:if=\"{{car && carMode==='together'}}\" class=\"flow-card tp-card cp-free\">") && w.includes('<view wx:else class="flow-card task-fee-card tp-card">'), 'free card replaces the price card');
assert.ok(fs.readFileSync('utils/xp-orders.js', 'utf8').includes('if (data.free === true) { body.price_cents = 0; body.unit_reward_cents = 0; body.free = true; }'));
assert.ok(fs.existsSync('docs/carpool-server.md'));
// 2026-12-13 (user): rides on campus, off campus and between the campuses: Dorms / Campus / Off campus, per campus
assert.deepEqual(c.groups('campus', false).map(g => g.label + (g.on ? '*' : '')), ['Dorms', 'Campus*', 'Off campus']);
for (const g of c.groups('dorm', false)) assert.ok(fs.existsSync('assets/icons3d/' + g.icon + '.svg'), g.icon); // 2026-12-13 (user): an icon on each tab
const names = (campus, g, zh) => c.tiles(campus, g, campus, '', '', zh).map(p => p.label);
assert.deepEqual(names('taicang', 'dorm', false), ['Building 1', 'Building 2', 'Building 3', 'Building 4', 'Building 5', 'Building 6', 'Building 7']);
assert.deepEqual(names('taicang', 'campus', false), ['Building A', 'Building B', 'Building C', 'Building D', 'Building E', 'Building F', 'Building G', 'Building H']);
assert.deepEqual(names('taicang', 'off', false), ['SIP campus', 'Taicang Station', 'Taicang South Station', 'Suzhou Center', 'Shanghai Hongqiao']);
assert.deepEqual(names('sip', 'off', true), ['太仓校区', '苏州中心', '上海虹桥'], 'SIP students get the Taicang campus, not its stations');
assert.deepEqual(names('sip', 'dorm', false), ['Wenyuan', 'Wenxing', 'Wencui', 'Wenhui']);
for (const campus of ['sip', 'taicang']) { const ids = c.places(campus).map(p => p[0]); assert.equal(new Set(ids).size, ids.length, 'no duplicate places'); }
assert.deepEqual([c.dormPlace('3号楼', false), c.dormPlace('3号楼', true), c.dormPlace('D01', false), c.dormPlace('D01', true), c.dormPlace('', false)], ['Building 3', '3号楼', 'Wenyuan D01', '文缘 D01', '']);
assert.deepEqual([c.relabel('3号楼', false), c.relabel('Building D', true), c.relabel('文缘 D01', false), c.relabel('Campus gate', true), c.relabel('Dorm area', true), c.relabel('My aunt', true)], ['Building 3', 'D栋', 'Wenyuan D01', '校门口', '宿舍区', 'My aunt']);
assert.deepEqual([c.far('taicang', 'Building 3', 'Building D'), c.far('taicang', 'Building 3', 'SIP campus'), c.far('sip', '太仓校区', ''), c.far('sip', 'Wenyuan', 'Suzhou Center')], [false, true, true, false], 'a long trip is by car');
{ const n = Date.parse('2026-12-13T15:21:30+08:00'); assert.equal(c.nowAt(n), Date.parse('2026-12-13T15:35:00+08:00'), 'Now: at least 10 minutes away, on a 5-minute mark'); }
assert.ok(/or choose Now$/.test(c.check(c.days(false)[0].key, '0000', false).error));
{ // tapping a place: fills the first empty box, then the next; tapping it again clears it
  const page = { data: { carMode: 'take', carCampus: 'taicang', carFrom: '', carTo: '', zh: false }, _carFocus: '', setData(o, cb) { Object.assign(this.data, o); cb && cb(); }, carTitle() {} };
  const src = j.split('\n').find(l => l.startsWith(' carPick(e){')).trim().replace(/^carPick\(e\)/, 'function(e)').replace(/,$/, '');
  const pick = new Function('require', 'return ' + src)(p => require(p.replace('../../', '../')));
  const tap = id => pick.call(page, { currentTarget: { dataset: { value: id } } }), got = () => [page.data.carFrom, page.data.carTo];
  tap('d3'); tap('bD'); assert.deepEqual(got(), ['Building 3', 'Building D']);
  tap('d3'); assert.deepEqual(got(), ['', 'Building D'], 'tap again clears');
  tap('sip'); assert.deepEqual(got(), ['SIP campus', 'Building D'], 'fills the empty box');
  page._carFocus = 'carFrom'; tap('d5'); assert.deepEqual(got(), ['Building 5', 'Building D'], 'a tapped box is changed even when it is filled');
  tap('hq'); assert.deepEqual(got(), ['Building 5', 'Shanghai Hongqiao'], 'then the destination');
  tap('hq'); tap('north'); assert.deepEqual(got(), ['Building 5', 'North gate, SIP campus'], 'a gate on the other campus says so');
  tap('north'); tap('wenyuan'); assert.deepEqual(got(), ['Building 5', 'Wenyuan'], 'a dorm does not (user)');
  tap('wenyuan'); assert.deepEqual(got(), ['Building 5', ''], 'and can be cleared');
}
{ // 2026-12-13 (user): Dorms and Campus ask SIP or TC before the places show
  assert.deepEqual([c.tiles('taicang', 'dorm', '', '', '', false).length, c.tiles('taicang', 'campus', '', '', '', false).length, c.tiles('taicang', 'off', '', '', '', false).length], [0, 0, 5]);
  assert.deepEqual(c.sides('taicang', false).map(x => x.label + (x.on ? '*' : '')), ['SIP campus', 'TC campus*']);
  assert.deepEqual(c.tiles('taicang', 'campus', 'sip', 'Building 3', 'North gate, SIP campus', false).map(p => p.label + p.role), ['North gateto', 'South gate', 'East gate']);
  for (const own of ['sip', 'taicang']) for (const side of ['sip', 'taicang']) for (const g of ['dorm', 'campus']) for (const zh of [true, false]) for (const p of c.tiles(own, g, side, '', '', zh)) { const v = c.value(own, p.id, zh); assert.equal(c.place(v), v, 'fits the box: ' + v); assert.equal(c.relabel(c.relabel(v, !zh), zh), v, 'both languages: ' + v); }
  assert.deepEqual([c.far('taicang', 'Building 3', 'Wenyuan, SIP campus'), c.far('taicang', 'Wenyuan, SIP campus', 'North gate, SIP campus'), c.far('sip', '文缘 D01', '太仓校区 D栋'), c.far('taicang', 'Building 3', 'Wenxing'), c.far('taicang', 'Wenxing', 'North gate, SIP campus')], [true, false, true, true, false]);
  const r = (from, to, campusId) => ({ campusId, title: c.title({ from, to, at, seats: 1 }, false) });
  assert.ok(c.betweenCampuses(r('Building 3', 'Wenyuan, SIP campus', 'taicang')) && c.betweenCampuses(r('Wenyuan D01', 'Building D, TC campus', 'sip')) && c.betweenCampuses(r('Building 3', 'Wenxing', 'taicang')) && c.betweenCampuses(r('Wenyuan D01', 'Building 3', 'sip')) && !c.betweenCampuses(r('Wenxing', 'North gate', 'sip')) && !c.betweenCampuses(r('Building 3', 'Building D, TC campus', 'taicang')));
  assert.equal(c.seenFrom('Wenyuan, SIP campus', 'taicang', 'sip', true), '园区校区 文缘');
  assert.ok(w.includes('bindtap="carSidePick"') && j.includes('\n carSidePick(e){'));
}
assert.ok(w.includes('bindtap="carGroupPick"') && w.includes('data-value="now" bindtap="carNowPick"') && w.includes('data-value="later" bindtap="carNowPick"') && j.includes('\n carGroupPick(e){') && j.includes('\n carNowPick(e){'));
assert.ok(j.includes('if(this.data.car&&this.data.carNow){const c=') && j.includes('if(a.car&&!a.carNow){const r='), 'Now is worked out again on posting');
{ // 2026-12-13 (user): rides between SIP and Taicang show in both campuses' Jobs
  const every = require('../utils/every-campus'), flags = require('../utils/feature-flags');
  const ride = (from, to, campusId, zh, mode) => ({ category: 'task', taskMode: 'offline', campusId, title: c.title({ mode, from, to, at, seats: 1 }, zh) });
  for (const r of [ride('Building 3', 'SIP campus', 'taicang'), ride('SIP campus', 'Building 3', 'taicang'), ride('文缘 D01', '太仓校区', 'sip', true), ride('SIP campus', 'TC campus', 'sip', false, 'together')]) assert.equal(every(r), true, r.title);
  for (const r of [ride('Building 3', 'Building D', 'taicang'), ride('Building 3', 'Taicang Station', 'taicang'), ride('Wenyuan D01', 'SIP campus', 'sip'), { category: 'task', taskMode: 'offline', campusId: 'sip', title: 'Go to TC campus for me' }, { category: 'parcel', campusId: 'sip', title: '' }]) assert.equal(every(r), false, r.title);
  assert.equal(every({ category: 'task', taskMode: 'online', campusId: 'sip', title: 'x' }), true, 'online tasks as before');
  flags.carpoolBothCampuses = false; assert.equal(every(ride('Building 3', 'SIP campus', 'taicang')), false); flags.carpoolBothCampuses = true;
  assert.deepEqual([c.seenFrom('Building 3', 'taicang', 'sip', false), c.seenFrom('Building 3', 'taicang', 'sip', true), c.seenFrom('SIP campus', 'taicang', 'sip', false), c.seenFrom('Building 3', 'taicang', 'taicang', false), c.seenFrom('文缘 D01', 'sip', 'taicang', false), c.seenFrom('Building D', 'taicang', 'sip', false)], ['Building 3', '3号楼', 'SIP campus', 'Building 3', 'Wenyuan D01', 'Building D, TC campus']);
}
console.log('carpool ok');

// 2026-12-10 (user): Take me to: by car, by e-bike, or either. An e-bike carries one person.
{
  const c = require('../utils/carpool'), at = Date.parse('2026-12-10T15:30:00+08:00');
  assert.equal(c.title({ mode: 'take', vehicle: 'car', from: 'A', to: 'B', at, seats: 3 }, false), 'Car pool · Get a ride: A → B · Thu 10 Dec 15:30 · by car · 3 people');
  assert.ok(c.title({ mode: 'take', vehicle: 'ebike', from: 'A', to: 'B', at, seats: 3 }, false).endsWith(' · by e-bike · 1 person'), 'e-bike: one person');
  assert.ok(c.title({ mode: 'take', from: 'A', to: 'B', at, seats: 1 }, true).endsWith(' · 汽车或电动车 · 1 人'), 'Either is the default');
  assert.ok(!c.title({ mode: 'together', vehicle: 'car', from: 'A', to: 'B', at, seats: 2 }, false).includes('by car'), 'Go together has no vehicle');
  assert.deepEqual([c.maxSeats('take', 'car'), c.maxSeats('take', 'ebike'), c.maxSeats('take', 'either'), c.maxSeats('together', 'car')], [4, 1, 1, 3]);
  const p = c.parse(c.title({ mode: 'take', vehicle: 'ebike', from: 'A', to: 'B', at, seats: 1 }, false));
  assert.deepEqual([p.when, p.vehicle, p.seats], ['Thu 10 Dec 15:30', 'by e-bike', '1 person']);
  assert.deepEqual(c.vehicles('', false).map(v => v.label + (v.on ? '*' : '')), ['Car', 'E-bike', 'Either*']);
  const fs = require('fs'), w = fs.readFileSync('pages/task-post/index.wxml', 'utf8'), j = fs.readFileSync('pages/task-post/index.js', 'utf8');
  assert.ok(w.includes(`<view wx:if="{{carMode!=='together'}}" class="cp-ride">`) && w.includes('bindtap="carVehiclePick"'));
  // the tile says how many people it takes; the counter shows only for Car (and Go together)
  assert.deepEqual(c.vehicles('car', false).map(v => v.cap), ['Up to 4', '1 person', '1 person']);
  assert.ok(w.includes(`<view wx:if="{{carMode==='together' || carVehicle==='car'}}" class="cp-seats">`) && w.includes('class="cp-ride-cap">{{item.cap}}') && w.includes('class="cp-ride-tick"'));
  assert.ok(j.includes("carInit(){this._carVehicleSet=false;this._carFocus='';this.setData({car:true,carMode:'take',carVehicle:'either',") && j.includes('\n carVehiclePick(e){'));
  // 2026-12-10 (user): 3D icon tiles; Either shows the car and the e-bike together
  assert.ok(w.includes('class="cp-rides"') && w.includes("src=\"/assets/icons3d/{{item.id==='car'?'carpool':'ebike'}}.svg\"") && w.includes('cp-ride-a') && w.includes('cp-ride-b'));
  assert.ok(fs.existsSync('assets/icons3d/ebike.svg') && !fs.existsSync('assets/icons3d/steering.svg'));
  assert.ok(j.includes('carMax:c.maxSeats(a.carMode,a.carVehicle)'));
  console.log('vehicle ok');
}
