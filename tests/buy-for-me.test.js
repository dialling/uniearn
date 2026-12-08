// 2026-12-08 (user): Shopping → Buy for me is the default; Group buy says coming soon.
// The price is only the runner fee; the list, shop and item estimate travel in the title; the door is dorm/room like Laundry.
const assert = require('assert'), fs = require('fs'), path = require('path');
const b = require('../utils/buy-for-me');
const svc = require('../utils/campus-services');
assert.equal(svc.service('market', false).label, 'Shopping');
assert.equal(svc.service('market', true).label, '购物');
assert.ok(b.enabled('market') && !b.enabled('laundry'));

const sel = { shop: 'store', shopName: 'FamilyMart', items: [{ name: ' Nongfu  water ', qty: 2 }, { name: '', qty: 3 }, { name: 'Bread', qty: 1 }], est: '15' };
assert.equal(b.title(sel, false), 'Buy for me · Convenience store (FamilyMart): Nongfu water ×2, Bread ×1 · items about ¥15, paid back by receipt');
assert.equal(b.title({ ...sel, shopName: '' }, true), '帮我买 · 便利店：Nongfu water ×2、Bread ×1 · 商品约 ¥15，按小票结算');
assert.equal(b.title({ ...sel, est: '' }, false), '', 'no estimate, no title');
assert.equal(b.title({ ...sel, shop: '' }, false), '', 'no shop, no title');
assert.equal(b.title({ ...sel, items: [{ name: ' ' }] }, false), '', 'no item, no title');
assert.equal(b.est('12.5'), 12.5); assert.equal(b.est(''), 0); assert.equal(b.est('301'), -1); assert.equal(b.est('abc'), -1); assert.equal(b.est('1.234'), -1);
assert.equal(b.items([{ name: 'x', qty: 99 }])[0].qty, b.MAX_QTY);
assert.equal(b.missing({ shop: '' }, true, false), 'Choose a kind of shop');
assert.equal(b.missing({ shop: 'store', items: [] }, true, false), 'Add something to buy');
assert.equal(b.missing({ shop: 'store', items: [{ name: 'a' }], est: '' }, true, false), 'Say about how much the items cost');
assert.equal(b.missing({ shop: 'store', items: [{ name: 'a' }], est: '999' }, true, false), 'Items must cost ¥1–300');
assert.equal(b.missing({ shop: 'store', items: [{ name: 'a' }], est: '5' }, false, false), 'Add your dorm address');
assert.equal(b.missing({ shop: 'store', items: [{ name: 'a' }], est: '5' }, true, false), '');

// the page: every button is bound to a handler that exists, with its index filled in
const w = fs.readFileSync(path.join(__dirname, '../pages/task-post/index.wxml'), 'utf8');
const js = fs.readFileSync(path.join(__dirname, '../pages/task-post/index.js'), 'utf8');
for (const h of ['buyShopPick', 'buyField', 'buyItemInput', 'buyQty', 'buyItemAdd', 'buyItemRemove', 'groupSoon']) { assert.ok(w.includes('="' + h + '"'), h + ' bound'); assert.ok(js.includes(' ' + h + '('), h + ' defined'); }
assert.ok(w.includes('data-index="{{index}}" data-delta="1" bindtap="buyQty"') && w.includes('data-index="{{index}}" bindinput="buyItemInput"'));
assert.ok(w.includes('<view class="tp-mode on" role="radio" aria-checked="true"><image src="/assets/icons3d/market.svg"'), 'Buy for me is on');
assert.ok(w.includes('bindtap="groupSoon"') && w.includes("'Coming soon'"), 'Group buy says coming soon');
assert.ok(!/\bgbStep\b|\bgbPay\b/.test(w + js), 'no group-buy order screens yet');
// the switch sits outside the hidden service banner
const banner = w.indexOf('class="tp-service">'), bannerEnd = w.indexOf('\n', banner);
assert.ok(w.indexOf('class="tp-modes sh-modes"') > bannerEnd, 'switch is its own row');
// the door goes on the order like Laundry; the price is the runner fee only
assert.ok(js.includes("dorm:a.trash||a.laundry||a.buy?a.trashDorm:''"));
assert.ok(js.includes('price:a.laundry?Math.round((a.price+(Number(a.laundryFee)||0))*100)/100:a.price'), 'Buy for me price = runner fee');
console.log('buy-for-me ok');

// 2026-12-08 (user): a product photo on each list row, up to 3 in all; the order's photos follow the list order
{
  const rows = b.items([{ name: 'a', photo: 'p1' }, { name: '', photo: 'lost' }, { name: 'b' }, { name: 'c', photo: 'p2' }, { name: 'd', photo: 'p3' }, { name: 'e', photo: 'p4' }]);
  assert.deepEqual(rows.map(x => x.pic), [1, 0, 2, 3, 0], 'numbered in order, a nameless row and a 4th photo are dropped');
  assert.equal(b.title({ shop: 'store', items: [{ name: 'Water', qty: 1, photo: 'p' }, { name: 'Bread' }], est: '5' }, false), 'Buy for me · Convenience store: Water ×1 (photo 1), Bread ×1 · items about ¥5, paid back by receipt');
  assert.ok(w.includes('data-index="{{index}}" bindtap="buyPhoto"') && w.includes('data-index="{{index}}" catchtap="buyPhotoRemove"') && w.includes('data-index="{{index}}" bindtap="buyPhotoView"'), 'photo buttons bound with their row');
  assert.ok(w.includes('<view wx:if="{{!buy && !photos.length}}" class="tp-photo-add tr-photo-add"'), 'no second photo button in the note card');
  // tap the camera on row 2 with a stubbed photo picker: the photo lands on that row and in the orderʼs photos
  const uiPath = require.resolve('../utils/ui'), pagePath = require.resolve('../pages/task-post/index.js');
  const realUi = require.cache[uiPath];
  require.cache[uiPath] = { id: uiPath, filename: uiPath, loaded: true, exports: { ...require('../utils/ui'), photos: async () => ['tmp/pic.jpg'], toast() {} } };
  let captured; const keepPage = global.Page, keepWx = global.wx;
  global.Page = o => { captured = o; }; global.wx = global.wx || { getStorageSync() { return ''; }, setStorageSync() {}, removeStorageSync() {} };
  delete require.cache[pagePath]; require(pagePath);
  global.Page = keepPage; global.wx = keepWx;
  if (realUi) require.cache[uiPath] = realUi; else delete require.cache[uiPath];
  assert.ok(captured, 'page loaded');
  const pg = { ...captured, data: { zh: false, buy: true, buyShop: 'store', buyEst: '5', buyPicLeft: 3, trashDorm: '', trashRoom: '', buyItems: [{ id: 1, name: 'Water', qty: 1 }, { id: 2, name: 'Bread', qty: 1 }] }, setData(p, cb) { Object.assign(this.data, p); cb && cb(); }, handleTotal() {} };
  pg.buyPhoto({ currentTarget: { dataset: { index: 1 } } }).then(() => {
    assert.equal(pg.data.buyItems[1].photo, 'tmp/pic.jpg'); assert.deepEqual(pg.data.photos, ['tmp/pic.jpg']); assert.equal(pg.data.buyPicLeft, 2);
    pg.buyPhotoRemove({ currentTarget: { dataset: { index: 1 } } });
    assert.equal(pg.data.buyItems[1].photo, ''); assert.deepEqual(pg.data.photos, []); assert.equal(pg.data.buyPicLeft, 3);
    console.log('buy-for-me photos ok');
  }).catch(e => { console.error(e); process.exit(1); });
}
