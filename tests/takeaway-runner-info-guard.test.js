const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const storage = {};
const toasts = [];
global.wx = {showActionSheet:o=>o.success({tapIndex:0}),
  getStorageSync: (k) => (Object.prototype.hasOwnProperty.call(storage, k) ? storage[k] : ''),
  setStorageSync: (k, v) => { storage[k] = v; },
  removeStorageSync: (k) => { delete storage[k]; },
  showToast: (o) => toasts.push(o),
  showModal: () => {},
  setNavigationBarTitle: () => {},
  redirectTo: () => {},
  reLaunch: () => {},
  navigateTo: () => {},
  getSystemInfoSync: () => ({ platform: 'ios', windowHeight: 800 }),
};

let def = null;
global.Page = (d) => { def = d; };

const store = require('../utils/store');
const orders = require('../utils/orders');
const savedRoutes = require('../utils/saved-routes');
store.reset();
store.update((s) => {
  s.language = 'zh';
  s.profile = { ...s.profile, accountId: 'u1', campusId: 'sip', name: 'Student', phone: '13800138000', dorm: 'D02', room: '1612' };
  s.routes = [];
});
const route = savedRoutes.save({
  name: 'My dorm', destinationType: 'dorm', station: 'Takeaway pickup',
  dorm: 'D02', room: '1612', owner: 'Student', phone: '13800138000',
});

let postedPayloads = [];
orders.sync = async () => ({});
orders.upload = async (p) => (p ? 'https://pararouter.cn/uploads/orders/' + p.split('/').pop() : '');
orders.act = async (action, payload) => {
  if (action === 'create') postedPayloads.push(payload.data);
  return { id: 'xp-888' };
};

require('../pages/takeaway/index');
function makePage(opts = {}) {
  const p = {
    ...def,
    data: structuredClone(def.data),
    setData(patch) { Object.assign(this.data, patch); },
  };
  p.onLoad(opts);
  p.applyRoute(route);
  if (!opts.night) p.pickLocker({ detail: { value: 0 } });
  else p.setData({ shop: '南门夜市 王姐烤冷面' });
  return p;
}

(async () => {
  // 1. Takeaway with NO photo and NO note => allowed (photo & note are optional for takeaway)
  toasts.length = 0;
  postedPayloads = [];
  let p = makePage();
  p.setData({ orderPictures: [], riderPhoto: '', note: '' });
  await p.post();
  assert.equal(postedPayloads.length, 1, 'takeaway with neither photo nor note must be allowed');

  // 2. Takeaway with placeholder note like "无", "没有", "none", "---" and NO photo => allowed
  for (const text of ['无', '没有', '暂无', '无备注', 'none', 'N/A', '---', '。']) {
    toasts.length = 0;
    postedPayloads = [];
    p = makePage();
    p.setData({ orderPictures: [], riderPhoto: '', note: text });
    await p.post();
    assert.equal(postedPayloads.length, 1, `takeaway with note "${text}" and no photo must be allowed`);
  }

  // 3. Takeaway with note ONLY (no photo) => allowed
  postedPayloads = [];
  p = makePage();
  p.setData({ orderPictures: [], riderPhoto: '', note: '美团3号柜，尾号8000' });
  await p.post();
  assert.equal(postedPayloads.length, 1, 'takeaway with real note must be allowed');

  // 4. Takeaway with photo ONLY (no note) => allowed
  postedPayloads = [];
  p = makePage();
  p.setData({ orderPictures: ['wxfile://food.jpg'], riderPhoto: '', note: '' });
  await p.post();
  assert.equal(postedPayloads.length, 1, 'takeaway with photo and empty note must be allowed');
  assert.deepEqual(postedPayloads[0].orderPictures, ['https://pararouter.cn/uploads/orders/food.jpg']);

  // 5. Night market manual order still requires photo/note/mealCode; mealCode only => allowed
  postedPayloads = [];
  p = makePage({ night: '1' });
  p.setData({ orderPictures: [], note: '', mealCode: '' });
  await p.post();
  assert.equal(postedPayloads.length, 0, 'night market with no photo, note or meal code must be blocked');

  p.setData({ mealCode: 'A23' });
  await p.post();
  assert.equal(postedPayloads.length, 1, 'night market with meal code must be allowed');

  // 6. WXML marks takeaway runner info as optional while keeping night market badge
  const wxml = fs.readFileSync(path.join(__dirname, '../pages/takeaway/index.wxml'), 'utf8');
  assert.ok(wxml.includes("night?(zh?'图片或备注至少填一项':'Photo or note required'):(zh?'选填':'Optional')"), 'WXML must mark takeaway photo/note as optional');

  console.log('Takeaway runner-info guard tests passed');
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
