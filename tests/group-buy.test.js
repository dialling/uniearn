// 2026-12-08 (user): Shopping = Group buy + Buy for me. Group buy v1: fixed prices, ¥2 runner fee per run, pay up front.
const assert = require('assert'), fs = require('fs'), path = require('path');
const g = require('../utils/group-buy');
const svc = require('../utils/campus-services');
assert.equal(svc.service('market', false).label, 'Shopping');
assert.equal(svc.service('market', true).label, '购物');
assert.equal(svc.service('market', false).start, 'Buy for me: ');
assert.ok(g.enabled('market') && !g.enabled('laundry'));

let cart = {};
assert.equal(g.totals(g.runs(cart, false)).count, 0);
assert.equal(g.totals(g.runs(cart, false)).total, '0.00');
cart = g.step(cart, 'rtmart', 'water', 1); cart = g.step(cart, 'rtmart', 'water', 1); cart = g.step(cart, 'rtmart', 'orange', 1);
let t = g.totals(g.runs(cart, false));
assert.deepEqual([t.count, t.items, t.fee, t.total], [3, '51.00', '2.00', '53.00'], 'one run: one ¥2 fee');
cart = g.step(cart, 'fruit', 'berry', 1);
t = g.totals(g.runs(cart, false));
assert.deepEqual([t.items, t.fee, t.total], ['70.90', '4.00', '74.90'], 'two runs: a fee each');
cart = g.step(cart, 'rtmart', 'orange', -1); cart = g.step(cart, 'rtmart', 'orange', -1);
assert.equal(g.runs(cart, false)[0].items.find(x => x.id === 'orange').qty, 0, 'never below 0');
for (let i = 0; i < 20; i++) cart = g.step(cart, 'fruit', 'apple', 1);
assert.equal(g.runs(cart, false)[1].items.find(x => x.id === 'apple').qty, g.MAX_QTY, 'capped');
assert.deepEqual(g.step(cart, 'nope', 'water', 1), cart, 'unknown run ignored');
assert.deepEqual(g.step(cart, 'rtmart', 'water', 5), cart, 'only ±1');
assert.equal(g.runs({}, true)[0].shop, '大润发');

// the page: the buttons are bound to the handlers that exist, with non-empty data
const w = fs.readFileSync(path.join(__dirname, '../pages/task-post/index.wxml'), 'utf8');
const js = fs.readFileSync(path.join(__dirname, '../pages/task-post/index.js'), 'utf8');
for (const h of ['gbStep', 'shopModePick', 'gbPay']) { assert.ok(w.includes('bindtap="' + h + '"'), h + ' bound'); assert.ok(js.includes(' ' + h + '(') || js.includes('async ' + h + '('), h + ' defined'); }
assert.ok(w.includes('data-run="{{run.id}}" data-item="{{item.id}}" data-delta="1"'));
assert.ok(fs.existsSync(path.join(__dirname, '../assets/icons3d/groupbuy.svg')));
// Group buy hides the single-order cards; Buy for me keeps them
assert.ok(w.includes('<view wx:if="{{!gb}}" class="flow-card task-fee-card tp-card">'));
assert.ok(w.includes('<view wx:elif="{{!gb}}" class="flow-card tp-card">'));
console.log('group-buy ok');
