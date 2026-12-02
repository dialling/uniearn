// 2026-12-03: "Online help" tasks showed "Offline help" on the job board and task page with the team server
// (merge mode). The task-post page sends taskMode, but bodyOf never sent it and toRequest never read it back, so
// every task came back as offline. The server keeps only known order fields, so an online task also carries the
// marker 线上 in pickup_location (tasks have no pickup place); task_mode is sent too for when the server stores it.
const assert = require('node:assert/strict');
global.getApp = () => ({ globalData: {} });
global.wx = { getStorageSync: () => null, setStorageSync() {}, removeStorageSync() {}, request({ success }) { success({ statusCode: 200, data: { ok: true } }); } };
const xp = require('../utils/xp-orders.js');

const online = xp.bodyOf({ category: 'task', taskMode: 'online', title: '帮我约个羽毛球场', price: 5, phone: '13800000000' });
assert.equal(online.task_mode, 'online', 'the help type is sent');
assert.equal(online.pickup_location, '线上', 'an online task is marked in a field the server keeps');
const offline = xp.bodyOf({ category: 'task', taskMode: 'offline', title: '借个充电器', price: 3, phone: '13800000000' });
assert.equal(offline.task_mode, 'offline');
assert.equal(offline.pickup_location, '', 'an offline task keeps an empty pickup place');
const food = xp.bodyOf({ category: 'takeout', station: '丰食汇KFC外卖柜', dorm: 'Wenyuan D01', room: '302', bags: 1, price: 4 });
assert.equal(food.task_mode, undefined, 'only tasks carry a help type');

const base = { id: 7, type: 'other', title: '帮我约个羽毛球场', delivery_location: '', status: 'pending', price_cents: 500, created_at: '2026-12-03 10:00:00' };
// what the server sends back today: only the marker survives
let r = xp.toRequest({ ...base, pickup_location: '线上' });
assert.equal(r.taskMode, 'online', 'an online task reads back as online');
assert.equal(r.station, '', 'the marker never shows as a pickup place');
assert.equal(r.pickupPoint, '');
// once the server stores task_mode
assert.equal(xp.toRequest({ ...base, pickup_location: '', task_mode: 'online' }).taskMode, 'online');
assert.equal(xp.toRequest({ ...base, pickup_location: '' }).taskMode, 'offline', 'tasks without a help type stay offline');
assert.equal(xp.toRequest({ ...base, type: 'food', pickup_location: '线上' }).station, '线上', 'non-task orders are untouched');
console.log('Online and offline help types survive the team server');
