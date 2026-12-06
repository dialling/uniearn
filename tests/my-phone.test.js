// 2026-12-06: the last valid phone typed in any form is the default phone in every form.
const assert = require('node:assert/strict'), fs = require('fs');
const mem = {};
global.wx = { getStorageSync: k => mem[k] || null, setStorageSync: (k, v) => { mem[k] = v; }, showToast() {}, navigateTo() {}, redirectTo() {} };
const store = require('../utils/store'), MP = require('../utils/my-phone');
store.reset();
store.update(s => { s.profile = { ...s.profile, accountId: 'a1', phone: '', wechatPhone: '' }; s.routes = []; s.taskPhones = {}; s.myPhones = {}; });
assert.equal(MP.get(), '', 'nothing saved yet');

// fallbacks: saved address phone, then profile phone, then a task phone
store.update(s => { s.routes = [{ id: 'r1', accountId: 'a1', phone: '13900000009', default: true }]; });
assert.equal(MP.get(), '13900000009');
store.update(s => { s.profile.phone = '13700000007'; });
assert.equal(MP.get(), '13700000007', 'profile phone beats an address phone');
store.update(s => { s.taskPhones = { a1: '13600000006' }; });
assert.equal(MP.get(), '13600000006', 'last task phone beats the profile');

// typed phone wins; partial or invalid numbers are ignored
assert.equal(MP.remember('1380000'), false);
assert.equal(MP.remember('23800000001'), false);
assert.equal(MP.get(), '13600000006');
assert.equal(MP.remember('138 0000 0001'), true);
assert.equal(MP.get(), '13800000001');
assert.equal(MP.remember('13500000005'), true);
assert.equal(MP.get(), '13500000005', 'the most recent valid number wins');

// kept per account
store.update(s => { s.profile.accountId = 'b2'; s.profile.phone = ''; });
assert.equal(MP.get(), '', 'another account does not see a1 numbers');
store.update(s => { s.profile.accountId = 'a1'; });
assert.equal(MP.get(), '13500000005');

// every phone input in the app remembers what is typed, and every phone default reads the shared number
const read = f => fs.readFileSync(require.resolve('../' + f), 'utf8');
const files = ['pages/create/index.js', 'pages/takeaway/index.js', 'pages/route-edit/index.js', 'pages/student-check/index.js', 'pages/task-post/index.js', 'pages/profile-name/index.js', 'utils/address-form.js'];
for (const f of files) {
  const src = read(f);
  assert.match(src, /my-phone'\)\.remember\(/, f + ' remembers typed phones');
  assert.match(src, /my-phone'\)\.get\(\)/, f + ' prefills the shared phone');
}
// an address saved without a phone still fills the shared phone
assert.ok(read('pages/takeaway/index.js').includes("phone:a.phone||require('../../utils/my-phone').get()"));
assert.ok(read('pages/create/index.js').includes("phone:r.phone||require('../../utils/my-phone').get()"));

// page check: the Trash run / task form picks up a number typed elsewhere
let def; global.Page = v => def = v; global.getApp = () => ({ globalData: {} });
require('../pages/task-post/index');
const page = { ...def, data: structuredClone(def.data), setData(v) { Object.assign(this.data, v); } };
assert.equal(page.savedPhone(), '13500000005');
page.text({ currentTarget: { dataset: { field: 'phone' } }, detail: { value: '13300000003' } });
assert.equal(MP.get(), '13300000003', 'typing in the task form updates the shared phone');
console.log('Shared phone: remember/get order, invalid numbers ignored, per account, wired into every phone form passed.');
