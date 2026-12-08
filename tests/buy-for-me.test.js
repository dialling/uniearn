// 2026-12-08 (user): Shopping → Buy for me is the default; Group buy says coming soon.
// The price is only the runner fee; the list, shop and item estimate travel in the title; the door is dorm/room like Laundry.
const assert = require('assert'), fs = require('fs'), path = require('path');
const b = require('../utils/buy-for-me');
const svc = require('../utils/campus-services');
assert.equal(svc.service('market', false).label, 'Shopping');
assert.equal(svc.service('market', true).label, '购物');
assert.ok(b.enabled('market') && !b.enabled('laundry'));

// 2026-12-08 (user, option C): a spend limit paid up front, a sold-out rule, receipt split at confirm
const sel = { shop: 'family', items: [{ name: ' Nongfu  water ', qty: 2 }, { name: '', qty: 3 }, { name: 'Bread', qty: 1 }], limit: '20', soldOut: 'similar' };
const en = b.title(sel, false), zhT = b.title({ ...sel, shopName: '', soldOut: 'ask' }, true);
assert.equal(en, 'Buy for me · FamilyMart: Nongfu water ×2, Bread ×1 · spend up to ¥20 · if sold out: similar is fine');
assert.equal(zhT, '帮我买 · 全家：Nongfu water ×2、Bread ×1 · 最多花 ¥20 · 缺货：问我');
assert.equal(b.title({ ...sel, limit: '' }, false), '', 'no limit, no title');
assert.equal(b.title({ ...sel, shop: '' }, false), '', 'no shop, no title');
assert.equal(b.title({ ...sel, items: [{ name: ' ' }] }, false), '', 'no item, no title');
assert.equal(b.limit('12.5'), 12.5); assert.equal(b.limit(''), 0); assert.equal(b.limit('301'), -1); assert.equal(b.limit('abc'), -1); assert.equal(b.limit('1.234'), -1);
assert.equal(b.items([{ name: 'x', qty: 99 }])[0].qty, b.MAX_QTY);
assert.equal(b.items([{ name: 'a, b、c' }])[0].name, 'a b c', 'commas would split the list');
assert.equal(b.missing({ shop: '' }, true, false), 'Choose a shop');
assert.equal(b.missing({ shop: 'seven', items: [] }, true, false), 'Add something to buy');
assert.equal(b.missing({ shop: 'seven', items: [{ name: 'a' }], limit: '' }, true, false), 'Set how much they can spend');
assert.equal(b.missing({ shop: 'seven', items: [{ name: 'a' }], limit: '999' }, true, false), 'Spend limit must be ¥1–300');
assert.equal(b.missing({ shop: 'seven', items: [{ name: 'a' }], limit: '5' }, false, false), 'Add your dorm address');
assert.equal(b.missing({ shop: 'seven', items: [{ name: 'a' }], limit: '5' }, true, false), '');
// read back in either language, with the fee = order price − limit
const p = b.parse(en, true, 22);
assert.deepEqual([p.shop, p.items.map(x => x.name + x.qty).join('|'), p.limit, p.fee, p.soldOut, p.soldOutText], ['全家', 'Nongfu water2|Bread1', 20, 2, 'similar', '买类似的']);
assert.equal(b.parse(zhT, false, 23.5).feeText, '3.50');
assert.equal(b.parse('Buy for me · 7-Eleven: Water ×1 · items about ¥15, paid back by receipt', false, 2), null, 'older estimate posts stay plain tasks');
assert.equal(b.parse('Trash run · Building 1 · Room 2', false, 2), null);
// the receipt travels in the completion note; the split
assert.equal(b.readReceipt(b.receiptNote(17.4, 'thanks', false)), 17.4);
assert.equal(b.readReceipt(b.receiptNote(9, '', true)), 9);
assert.deepEqual(b.settle(p, 17.4), { spentText: '17.40', backText: '2.60', back: true, runnerText: '19.40' });
assert.deepEqual(b.settle(p, 20), { spentText: '20', backText: '0', back: false, runnerText: '22' });
assert.equal(b.settle(p, 0), null);
assert.equal(b.amount('25', 20), -1, 'receipt over the limit is refused');

// the page: every button is bound to a handler that exists, with its index filled in
const w = fs.readFileSync(path.join(__dirname, '../pages/task-post/index.wxml'), 'utf8');
const js = fs.readFileSync(path.join(__dirname, '../pages/task-post/index.js'), 'utf8');
for (const h of ['buyShopPick', 'buySoldOutPick', 'buyField', 'buyItemInput', 'buyQty', 'buyItemAdd', 'buyItemRemove', 'groupSoon']) { assert.ok(w.includes('="' + h + '"'), h + ' bound'); assert.ok(js.includes(' ' + h + '('), h + ' defined'); }
assert.ok(w.includes('data-index="{{index}}" data-delta="1" bindtap="buyQty"') && w.includes('data-index="{{index}}" bindinput="buyItemInput"'));
assert.ok(w.includes('<view class="tp-mode on" role="radio" aria-checked="true"><image src="/assets/icons3d/market.svg"'), 'Buy for me is on');
assert.ok(w.includes('bindtap="groupSoon"') && w.includes("'Coming soon'"), 'Group buy says coming soon');
assert.ok(!/\bgbStep\b|\bgbPay\b/.test(w + js), 'no group-buy order screens yet');
// the switch sits outside the hidden service banner
const banner = w.indexOf('class="tp-service">'), bannerEnd = w.indexOf('\n', banner);
assert.ok(w.indexOf('class="tp-modes sh-modes"') > bannerEnd, 'switch is its own row');
// the door goes on the order like Laundry; the price is the runner fee only
assert.ok(js.includes("dorm:a.trash||a.laundry||a.buy?a.trashDorm:''"));
assert.ok(js.includes('a.buy?Math.round((a.price+(Number(a.buyLimitNum)||0))*100)/100:a.price'), 'Buy for me price = runner fee + spend limit (option C)');
console.log('buy-for-me ok');

// 2026-12-08 (user): a product photo on each list row, up to 3 in all; the order's photos follow the list order
{
  const rows = b.items([{ name: 'a', photo: 'p1' }, { name: '', photo: 'lost' }, { name: 'b' }, { name: 'c', photo: 'p2' }, { name: 'd', photo: 'p3' }, { name: 'e', photo: 'p4' }]);
  assert.deepEqual(rows.map(x => x.pic), [1, 0, 2, 3, 0], 'numbered in order, a nameless row and a 4th photo are dropped');
  assert.equal(b.title({ shop: 'seven', items: [{ name: 'Water', qty: 1, photo: 'p' }, { name: 'Bread' }], limit: '5' }, false), 'Buy for me · 7-Eleven: Water ×1 (photo 1), Bread ×1 · spend up to ¥5 · if sold out: skip it');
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
  const pg = { ...captured, data: { zh: false, buy: true, buyShop: 'seven', buyLimit: '5', buyPicLeft: 3, trashDorm: '', trashRoom: '', buyItems: [{ id: 1, name: 'Water', qty: 1 }, { id: 2, name: 'Bread', qty: 1 }] }, setData(p, cb) { Object.assign(this.data, p); cb && cb(); }, handleTotal() {} };
  pg.buyPhoto({ currentTarget: { dataset: { index: 1 } } }).then(() => {
    assert.equal(pg.data.buyItems[1].photo, 'tmp/pic.jpg'); assert.deepEqual(pg.data.photos, ['tmp/pic.jpg']); assert.equal(pg.data.buyPicLeft, 2);
    pg.buyPhotoRemove({ currentTarget: { dataset: { index: 1 } } });
    assert.equal(pg.data.buyItems[1].photo, ''); assert.deepEqual(pg.data.photos, []); assert.equal(pg.data.buyPicLeft, 3);
    console.log('buy-for-me photos ok');
  }).catch(e => { console.error(e); process.exit(1); });
}

// the order page: service, list, receipt step and the student's split
{
  const tw = fs.readFileSync(path.join(__dirname, '../pages/task/index.wxml'), 'utf8'), tj = fs.readFileSync(path.join(__dirname, '../pages/task/index.js'), 'utf8');
  assert.ok(fs.readFileSync(path.join(__dirname, '../utils/xp-orders.js'), 'utf8').includes("require('./buy-for-me').isBuy(order.title) ? 'buy'"));
  assert.ok(fs.readFileSync(path.join(__dirname, '../utils/xp-orders.js'), 'utf8').includes('completionNote: String(order.completion_note'));
  assert.ok(tw.includes('<import src="../../utils/buy-list.wxml"/>') && tw.includes('<template is="buy-list" data="{{b:buyInfo,mine:request.isMine,zh}}"/>'));
  assert.ok(tw.includes('bindinput="buyReceiptInput"') && tj.includes(' buyReceiptInput('), 'receipt total bound');
  assert.ok(tj.includes("if(bi&&!photo)return ui.toast"), 'receipt photo required');
  assert.ok(tj.includes('note:st?bf.receiptNote(rc,note,zh):note'), 'receipt total sent in the note');
  assert.ok(tw.includes('{{ui.confirmPre}}{{buySettle?buySettle.runnerText:request.rewardText}}'), 'confirm shows what the runner gets');
  const tr = require('../utils/trash-run');
  assert.ok(tr.plate({ service: 'buy', dorm: '1号楼', room: '942' }, false), 'door plaque for Buy for me');
}
console.log('buy-for-me option C ok');

// 2026-12-08 (user): only 7-Eleven, FamilyMart and the one supermarket; no free-text shop name
assert.deepEqual(b.shops('', false).map(x => x.label), ['7-Eleven', 'FamilyMart', 'Supermarket']);
assert.deepEqual(b.shops('', true).map(x => x.label), ['7-11', '全家', '超市']);
assert.ok(!fs.readFileSync('pages/task-post/index.wxml', 'utf8').includes('data-field="buyShopName"'));
console.log('shops ok');
