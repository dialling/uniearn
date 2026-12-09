// 2026-12-09 (user): Car pool post page: pick-up spot, where to go, the time, and seats
const assert = require('assert'), fs = require('fs');
const c = require('../utils/carpool');
assert.equal(c.enabled('carpool'), true); assert.equal(c.enabled('task'), false);
const at = Date.now() + 3 * 3600000;
const t = c.title({ from: 'Campus gate', to: 'Shanghai Hongqiao', at, seats: 2 }, false);
assert.ok(t.startsWith('Car pool: Campus gate → Shanghai Hongqiao · ') && t.endsWith(' · 2 seats'), t);
assert.ok(c.title({ from: '校门口', to: '太仓站', at, seats: 1 }, true).startsWith('拼车：校门口 → 太仓站 · '));
assert.equal(c.title({ from: 'A', to: '', at, seats: 1 }, false), '', 'no title until both stops and a time');
assert.equal(c.title({ from: 'A', to: 'B', at: 0, seats: 1 }, false), '');
assert.equal(c.missing({ from: '', to: 'B' }, false), 'Add a pick-up spot');
assert.equal(c.missing({ from: 'A', to: '' }, false), 'Add where you are going');
assert.equal(c.missing({ from: 'A', to: 'B' }, false), 'Choose a time');
assert.deepEqual([c.seats(0), c.seats(9), c.seats(3)], [1, 4, 3]);
assert.equal(c.place(' Gate · A → B: x '), 'Gate A B x', 'title separators are stripped from typed places');
const p = c.parse(t); assert.deepEqual([p.from, p.to, p.seats], ['Campus gate', 'Shanghai Hongqiao', '2 seats']);
assert.equal(c.chips(c.TO, 'Taicang Station', false).filter(x => x.on).length, 1);
// the page: route card, time card, seats, note; the generic task box and service tile are hidden
const w = fs.readFileSync('pages/task-post/index.wxml', 'utf8'), j = fs.readFileSync('pages/task-post/index.js', 'utf8');
assert.ok(w.includes('<block wx:elif="{{car}}">'));
for (const bit of ['class="cp-field cp-from', 'class="cp-field cp-to', 'bindtap="carSwap"', 'class="cp-picks cp-picks-from"', 'class="cp-picks cp-picks-to"', 'bindtap="carDayPick"', 'bindinput="inputCarTime"', 'data-step="-1" bindtap="carSeat"', 'data-step="1" bindtap="carSeat"', 'bindtap="carNoteAdd"'])
  assert.ok(w.includes(bit), bit);
assert.ok(w.includes("!buy && !car}}\" class=\"tp-service\""), 'no service tile');
assert.equal((w.match(/icons3d\/carpool\.svg/g) || []).length, 1, 'the car icon once');
assert.ok(j.includes("if(sv&&require('../../utils/carpool').enabled(sv.id))this.carInit();"));
assert.ok(j.includes("if(a.car)orderData.dueAt=a.carAt;"), 'the ride time is the due time');
assert.ok(j.includes("a.car?(zh?'发布拼车 · ¥':'Post car pool · ¥')"));
// handlers bound in the template exist
for (const h of ['carField', 'carPick', 'carSwap', 'carSeat', 'carNoteAdd', 'carDayPick', 'startCarTime', 'inputCarTime', 'blurCarTime']) assert.ok(j.includes('\n ' + h + '('), h);
console.log('carpool ok');
