// 2026-12-01: regression tests for order photo URL resolution and broken/empty image hiding.
// - Server returns relative /uploads/... paths in order.images and order.rider_photos; both must resolve to full HTTPS URLs.
// - Blank/null items in order.images must be dropped so neither runner trip nor poster details shows an empty/ghost box.
// - Broken images firing binderror on trip (parcel card) and request (order details) must collapse cleanly.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const storage = { token: 't', user: { id: 10, nickname: 'Runner' } };
global.getApp = () => ({ globalData: {} });
global.wx = {
  getStorageSync: k => storage[k] ?? null,
  setStorageSync: (k, v) => { storage[k] = v; },
  removeStorageSync: k => { delete storage[k]; },
  showShareMenu() {},
  setNavigationBarTitle() {},
  showToast() {},
};

const pages = {};
global.Page = (cfg) => { pages.current = cfg; };

const config = require('../utils/config');
const store = require('../utils/store');
const xp = require('../utils/xp-orders');
const orders = require('../utils/orders');

// 1. toRequest resolves relative /uploads/... paths in images & rider_photos and strips blanks
const reqWithRel = xp.toRequest({
  id: 1395,
  publisher_id: 7,
  runner_id: 10,
  type: 'express',
  pickup_location: '翰林妈妈驿站',
  delivery_location: '文缘 D04 1218',
  pickup_code: '376-3-708',
  status: 'accepted',
  price_cents: 300,
  created_at: '2026-12-01 11:54:48',
  images: ['/uploads/orders/1395.jpg', '', null, '   '],
  rider_photos: ['/uploads/orders/rider1.jpg'],
});

assert.deepEqual(
  reqWithRel.orderPictures,
  [config.baseUrl + '/uploads/orders/1395.jpg'],
  'relative order.images paths resolve to full baseUrl and drop empty values'
);
assert.deepEqual(
  reqWithRel.riderPhotos,
  [config.baseUrl + '/uploads/orders/rider1.jpg'],
  'relative rider_photos paths resolve to full baseUrl'
);

// 2. Empty/null images array leaves orderPictures empty (no ghost card)
const reqEmpty = xp.toRequest({
  id: 1396,
  publisher_id: 7,
  type: 'express',
  pickup_location: '翰林妈妈驿站',
  delivery_location: '文缘 D04 1218',
  pickup_code: '111-2-333',
  status: 'accepted',
  price_cents: 300,
  created_at: '2026-12-01 12:00:00',
  images: ['', null],
});
assert.deepEqual(reqEmpty.orderPictures, [], 'blank image entries never create a phantom photo');

// 3. orders.photoURL also normalizes stale cached /uploads/... paths in merge mode while keeping /assets/ local
assert.equal(orders.photoURL('/uploads/orders/stale.jpg'), config.baseUrl + '/uploads/orders/stale.jpg');
assert.equal(orders.photoURL('/assets/yuni-happy.png'), '/assets/yuni-happy.png');
assert.equal(orders.photoURL(''), '');

// 4. Verify pages/trip parcel card resolves stale relative URL and hides broken image via pickupPhotoError
const tripWxml = fs.readFileSync(path.join(__dirname, '../pages/trip/index.wxml'), 'utf8');
assert.match(tripWxml, /class="parcel-picture"[^>]*data-source="orderPictures"[^>]*data-photo="\{\{picture\}\}"[^>]*binderror="pickupPhotoError"/, 'parcel picture binds data-source and data-photo for pickupPhotoError');

require('../pages/trip/index.js');
function instantiate(cfg) {
  const inst = {
    ...cfg,
    data: JSON.parse(JSON.stringify(cfg.data || {})),
    setData(patch) { Object.assign(this.data, patch); },
  };
  return inst;
}

store.update(s => {
  s.language = 'zh';
  s.profile = { ...s.profile, accountId: '10', name: 'ALIS', jobsDone: 1, marks: [] };
  s.requests = [{
    ...reqWithRel,
    isRunner: true,
    isMine: false,
    runnerId: 'xp-trip-1395',
    orderPictures: ['/uploads/orders/cached-relative.jpg'],
  }];
  s.trips = [{
    id: 'xp-trip-1395',
    campusId: 'sip',
    universityId: 'xjtlu',
    category: 'parcel',
    station: '翰林妈妈驿站',
    dorm: 'D04',
    capacity: 1,
    depart: 'Now',
    phase: 'collect',
    requestIds: ['xp-1395'],
    cancelled: false,
    createdAt: Date.now(),
  }];
});

const tripPage = instantiate(pages.current);
tripPage.onLoad({ id: 'xp-trip-1395' });
tripPage.refresh();
assert.deepEqual(
  tripPage.data.parcelGroups[0].pictures,
  [config.baseUrl + '/uploads/orders/cached-relative.jpg'],
  'runner parcel collect card receives full HTTPS image URL even from stale relative cache'
);
tripPage.pickupPhotoError({
  currentTarget: {
    dataset: {
      id: 'xp-1395',
      index: 0,
      source: 'orderPictures',
      photo: config.baseUrl + '/uploads/orders/cached-relative.jpg',
    },
  },
});
assert.deepEqual(
  tripPage.data.parcelGroups[0].pictures,
  [],
  'pickupPhotoError hides a broken parcel photo instead of leaving a gray placeholder'
);

// 5. Verify pages/request order details resolves URL and collapses card on orderPictureError
const reqWxml = fs.readFileSync(path.join(__dirname, '../pages/request/index.wxml'), 'utf8');
assert.match(reqWxml, /class="order-picture"[^>]*data-photo="\{\{picture\}\}"[^>]*binderror="orderPictureError"/, 'request order picture binds data-photo and orderPictureError');

require('../pages/request/index.js');
store.update(s => {
  s.requests[0].isMine = true;
});
const reqPage = instantiate(pages.current);
reqPage.onLoad({ id: 'xp-1395' });
reqPage.refresh();
assert.deepEqual(
  reqPage.data.request.orderPictures,
  [config.baseUrl + '/uploads/orders/cached-relative.jpg'],
  'poster order details receives full HTTPS image URL'
);
reqPage.orderPictureError({
  currentTarget: {
    dataset: {
      photo: config.baseUrl + '/uploads/orders/cached-relative.jpg',
    },
  },
});
assert.deepEqual(
  reqPage.data.request.orderPictures,
  [],
  'orderPictureError collapses broken order photo card instead of showing blank white box'
);

console.log('Order picture URL resolution and error fallback passed');
