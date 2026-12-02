const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

(async () => {
  let def;
  global.Page = (d) => { def = d; };
  global.getApp = () => ({ globalData: {} });
  global.wx = {
    getStorageSync: () => null,
    setStorageSync: () => {},
    showToast: () => {},
    setNavigationBarTitle: () => {},
    chooseMedia: ({ success }) => success({ tempFiles: [{ tempFilePath: 'wxfile://tmp/p.png' }] }),
    compressImage: ({ src, success }) => success({ tempFilePath: src.replace('.png', '.jpg') }),
  };

  const store = require('../utils/store');
  const xpOrders = require('../utils/xp-orders');

  // 1. toRequest builds parcelItems from size_items so repeat restores parcel sizes
  const req = xpOrders.toRequest({
    id: 501,
    type: 'express',
    status: 'completed',
    reward: 700,
    size: 'medium',
    size_items: { small: 1, medium: 1 },
    pickup_location: '翰林兔喜',
    delivery_location: 'D01 201',
    pickup_code: '11-1,22-2',
    created_at: '2026-12-02 10:00:00',
  }, { defaultMine: true });
  assert.equal(req.parcelItems.length, 2);
  assert.deepEqual(req.parcelItems.map((x) => x.size), ['small', 'medium']);

  store.update((s) => { s.requests = [req]; });

  delete require.cache[require.resolve('../pages/create/index')];
  require('../pages/create/index');
  const mkPage = () => ({
    ...def,
    data: structuredClone(def.data),
    setData(patch) { Object.assign(this.data, patch); },
  });

  // 2. Normal load starts at 0 parcels / ¥0.00 (no phantom high-floor ¥1.00 when 0 parcels)
  const p = mkPage();
  p.onLoad({ mode: 'request', category: 'parcel' });
  p.applyAddress({ id: 'r1', name: 'My dorm', dorm: 'D01', room: '601', area: 'wenyuan', floor: 6, owner: 'A', phone: '13800138000' });
  assert.equal(p.data.parcelCount, 0);
  assert.equal(p.data.offer, '0.00', '0 parcels must stay ¥0.00 even on a high floor');
  assert.equal(p.data.total, '0.00');

  // 3. Tapping a size row selects 1 parcel; tapping again when already >0 does not double-increment
  p.tapSizeRow({ currentTarget: { dataset: { size: 'medium' } } });
  assert.equal(p.data.parcelCount, 1);
  assert.equal(p.data.baseOffer, '4.00');
  p.tapSizeRow({ currentTarget: { dataset: { size: 'medium' } } });
  assert.equal(p.data.parcelCount, 1, 'tapping selected row should not accidentally increment again');

  // 4. Switching address from high floor to low floor updates totals immediately
  p.applyAddress({ id: 'r2', name: 'Low', dorm: 'D01', room: '101', area: 'wenyuan', floor: 1, owner: 'A', phone: '13800138000' });
  assert.equal(p.data.offer, '4.00');

  // 5. Uploading a screenshot when 0 parcels are selected auto-selects Small x 1
  const p2 = mkPage();
  p2.onLoad({ mode: 'request', category: 'parcel' });
  assert.equal(p2.data.parcelCount, 0);
  p2.openParcelScreenshot();
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(p2.data.scanImages.length, 1);
  assert.equal(p2.data.parcelCount, 1, 'uploading a screenshot when 0 parcels selected should select 1 small parcel');
  assert.equal(p2.data.offer, '3.00');

  // 6. Repeating a parcel order restores parcel counts instead of 0
  const p3 = mkPage();
  p3.onLoad({ mode: 'request', category: 'parcel', repeat: req.id });
  assert.equal(p3.data.parcelCount, 2);
  assert.equal(p3.data.baseOffer, '7.00');

  // 7. Submit button has explicit is-disabled class for iOS styling
  const xml = fs.readFileSync(path.join(__dirname, '../pages/create/index.wxml'), 'utf8');
  assert(xml.includes("'is-disabled'"), 'submit button must bind is-disabled class');

  console.log('Parcel zero-price guards: tapSizeRow, screenshot auto-select, repeat restore, address totals and disabled styling passed.');
})().catch((e) => { console.error(e); process.exitCode = 1; });
