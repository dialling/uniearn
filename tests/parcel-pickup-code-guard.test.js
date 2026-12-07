const assert = require('node:assert/strict');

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
const savedRoutes = require('../utils/saved-routes').forService('parcel');
store.reset();
store.update((s) => {
  s.profile = { ...s.profile, accountId: 'u1', campusId: 'sip', name: 'Student', phone: '13800138000' };
  s.routes = [];
});
const route = savedRoutes.save({
  name: 'My dorm', destinationType: 'dorm', station: '文缘菜鸟驿站',
  dorm: 'D02', room: '1612', owner: 'Student', phone: '13800138000',
});

let postedPayloads = [];
orders.sync = async () => ({});
orders.upload = async (p) => (p ? 'https://pararouter.cn/uploads/orders/' + p.split('/').pop() : '');
orders.act = async (action, payload) => {
  if (action === 'create') postedPayloads.push(payload.data);
  return { id: 'xp-999' };
};

require('../pages/create/index');
function makePage() {
  const p = {
    ...def,
    data: structuredClone(def.data),
    setData(patch) { Object.assign(this.data, patch); },
  };
  p.onLoad({ mode: 'request', category: 'parcel' });
  p.applyAddress(route);
  p.sizeCount({ currentTarget: { dataset: { size: 'small', delta: 1 } } });
  p.pickStation({ currentTarget: { dataset: { i: 0 } }, detail: { value: 2 } }); // 文缘菜鸟驿站
  return p;
}

(async () => {
  // 1. Blank code + no photo => blocked
  toasts.length = 0;
  postedPayloads = [];
  let p = makePage();
  p.setData({ codes: [''], scanImages: [], orderPictures: [] });
  await p.post();
  assert.equal(postedPayloads.length, 0, 'empty code with no photo must be blocked');
  assert.match(toasts.at(-1).title, /取件码/);

  // 2. Placeholder codes like "无", "没有", "暂无", "none", "---", "无取件码" + no photo => blocked!
  for (const bad of ['无', '没有', '暂无', '无取件码', '没有取件码', 'none', 'N/A', '---', '/', '。', '待定']) {
    toasts.length = 0;
    postedPayloads = [];
    p = makePage();
    p.setData({ codes: [bad], scanImages: [], orderPictures: [] });
    await p.post();
    assert.equal(postedPayloads.length, 0, `placeholder "${bad}" with no photo must be blocked`);
    assert.match(toasts.at(-1).title, /有效|取件码/);
  }

  // 3. Placeholder "无" WITH screenshot => allowed (runner has the screenshot!) and all scanImages uploaded
  postedPayloads = [];
  p = makePage();
  p.setData({ codes: ['无'], scanImages: ['wxfile://pic1.jpg', 'wxfile://pic2.jpg'], orderPictures: [] });
  await p.post();
  assert.equal(postedPayloads.length, 1, 'screenshot allows posting even without valid text code');
  assert.equal(postedPayloads[0].noticePhoto, 'https://pararouter.cn/uploads/orders/pic1.jpg');
  assert.deepEqual(postedPayloads[0].orderPictures, ['https://pararouter.cn/uploads/orders/pic2.jpg']);

  // 4. Real pickup codes with no screenshot => allowed
  for (const good of ['261-2-1311', 'A8-4423', '55555-753', '111', 'C1', '没有码在快递站门口了 跟他说：马新直接取']) {
    postedPayloads = [];
    p = makePage();
    p.setData({ codes: [good], scanImages: [], orderPictures: [] });
    await p.post();
    assert.equal(postedPayloads.length, 1, `real code "${good}" must be allowed`);
  }

  console.log('Parcel pickup-code guard tests passed');
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
