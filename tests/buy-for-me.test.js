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
assert.equal(b.missing({ shop: '' }, true, false), 'Choose or type a shop');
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
assert.ok(js.includes('a.buy?Math.round((a.price+(Number(a.buyLimitNum)||0))*100)/100:a.survey&&a.surveyPool?'), 'Buy for me price = runner fee + spend limit (option C)');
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

// 2026-12-08 (user): first Convenience store or Campus shop, then a named shop; the name box stays editable
assert.deepEqual(b.kinds('', false).map(x => x.label), ['Convenience store', 'Campus shop']);
assert.deepEqual(b.shops('store', '', false).map(x => x.label), ['7-Eleven', 'FamilyMart', 'Century Hualian']);
// 2026-12-13 (user): the supermarket is 世纪华联 and the three convenience shops show their logo
assert.deepEqual(b.shops('store', '世纪华联', true).map(x => [x.label, x.on, x.logo]), [['7-11', false, '/assets/shops/seven.svg'], ['全家', false, '/assets/shops/family.svg'], ['世纪华联', true, '/assets/shops/hualian.svg']]);
for (const s of b.shops('store', '', false)) assert.ok(require('fs').existsSync('.' + s.logo), s.logo);
assert.deepEqual(b.shops('campus', '', true).map(x => x.logo), ['/assets/shops/molly.svg', '/assets/shops/mcd.svg']);
for (const s of b.shops('campus', '', false)) assert.ok(require('fs').existsSync('.' + s.logo), s.logo);
assert.deepEqual(b.shops('campus', '', true).map(x => x.label), ['茉莉奶白', '麦当劳']);
assert.deepEqual(b.shops('', '', false), [], 'no list before a kind is chosen');
assert.deepEqual(b.shops('campus', " mcdonald's ", false).map(x => x.on), [false, true], 'typing a listed name lights its chip');
assert.equal(b.title({ shopName: 'Molly Tea', items: [{ name: 'Tea' }], limit: '15' }, true), '帮我买 · 茉莉奶白：Tea ×1 · 最多花 ¥15 · 缺货：不买', 'a listed shop shows in the reader language');
const typed = b.title({ shopName: 'Luckin: SIP, 2F', items: [{ name: 'Latte' }], limit: '20' }, false);
assert.equal(typed, 'Buy for me · Luckin SIP 2F: Latte ×1 · spend up to ¥20 · if sold out: skip it', 'a typed shop loses colons and commas');
assert.equal(b.parse(typed, false, 22).shop, 'Luckin SIP 2F');
assert.equal(b.missing({ shopName: '  ' }, true, false), 'Choose or type a shop');
{
  const w = fs.readFileSync('pages/task-post/index.wxml', 'utf8'), js = fs.readFileSync('pages/task-post/index.js', 'utf8');
  assert.ok(w.includes('bindtap="buyKindPick"') && w.includes('bindtap="buyShopPick"') && w.includes('data-field="buyShopName" bindinput="buyField"'));
  assert.ok(js.includes(' buyKindPick(') && js.includes('buyShopName:name'), 'a chip fills the name box');
  let cap; const keepPage = global.Page, keepWx = global.wx, pp = require.resolve('../pages/task-post/index');
  global.Page = o => { cap = o; }; global.wx = global.wx || { getStorageSync() { return ''; }, setStorageSync() {}, removeStorageSync() {} };
  delete require.cache[pp]; require(pp); global.Page = keepPage; global.wx = keepWx;
  const pg = { ...cap, data: { zh: false, buy: true, buyKind: '', buyShopName: '', trashDorm: 'D1', trashRoom: '101', buyItems: [] }, setData(p, cb) { Object.assign(this.data, p); cb && cb(); }, trashTitle() {}, handleTotal() {} };
  pg.buyKindPick({ currentTarget: { dataset: { value: 'campus' } } });
  pg.buyShopPick({ currentTarget: { dataset: { value: 'mcd' } } });
  assert.equal(pg.data.buyShopName, "McDonald's");
  pg.buyKindPick({ currentTarget: { dataset: { value: 'store' } } });
  assert.equal(pg.data.buyShopName, '', 'switching kind clears a picked shop');
  pg.buyField({ currentTarget: { dataset: { field: 'buyShopName' } }, detail: { value: 'Campus bakery' } });
  pg.buyKindPick({ currentTarget: { dataset: { value: 'campus' } } });
  assert.equal(pg.data.buyShopName, 'Campus bakery', 'but keeps a typed one');
}
console.log('shops ok');

// 2026-12-08 (user): no repeated cart icon. Buy for me keeps the cart, Which shop? has the map, the kinds have a storefront and a bag
{
  const w = fs.readFileSync('pages/task-post/index.wxml', 'utf8');
  assert.ok(w.includes(`icons3d/store.svg"/><text>{{zh?'去哪家店？':'Which shop?'}}`), 'Which shop? uses the storefront icon');
  assert.deepEqual(b.kinds('', false).map(x => x.icon), ['snacks', 'takeout']);assert.ok(fs.existsSync('assets/icons3d/snacks.svg'));
  assert.ok(fs.existsSync('assets/icons3d/store.svg'));
  assert.equal((w.match(/icons3d\/market\.svg/g) || []).length, 1, 'the cart appears once on the form');
  console.log('shop icons ok');
}

// 2026-12-08 (user): shorter form. Shop folds to one line, spend limit sits in the Payment card, note behind + Add, one-row sold-out
{
  const w = fs.readFileSync('pages/task-post/index.wxml', 'utf8'), js = fs.readFileSync('pages/task-post/index.js', 'utf8');
  assert.deepEqual(b.badge('familymart', 'store', false), { mark: 'F', tint: 'b', logo: '/assets/shops/family.svg', label: 'FamilyMart', kind: 'Convenience store' });
  assert.deepEqual(b.badge('Luckin', 'campus', true), { mark: 'L', tint: 'b', logo: '', label: 'Luckin', kind: '校内商店' });
  assert.equal(b.badge('  ', 'store', false), null);
  assert.ok(w.includes('wx:if="{{buyBadge && !buyShopOpen}}" class="by-picked"') && w.includes('bindtap="buyShopEdit"') && w.includes('bindblur="buyShopBlur"'));
  assert.ok(!w.includes("最多花多少钱？"), 'no separate spend-limit card');
  const pay = w.indexOf('class="flow-card task-fee-card tp-card"');
  assert.ok(w.indexOf('class="by-pay-input" type="digit" value="{{buyLimit}}" data-field="buyLimit" bindinput="buyField"') > pay, 'spend limit inside the Payment card');
  assert.ok(w.includes('bindtap="buyNoteAdd"') && w.includes('<textarea wx:if="{{!buy || note || buyNoteOpen}}"'));
  assert.ok(w.includes('class="by-sold"') && w.includes('bindtap="buySoldOutPick"'));
  let cap; const keepPage = global.Page, keepWx = global.wx, pp = require.resolve('../pages/task-post/index');
  global.Page = o => { cap = o; }; global.wx = global.wx || { getStorageSync() { return ''; }, setStorageSync() {}, removeStorageSync() {} };
  delete require.cache[pp]; require(pp); global.Page = keepPage; global.wx = keepWx;
  const pg = { ...cap, data: { zh: false, buyKind: 'store', buyShopName: '', buyShopOpen: true, buyNoteOpen: false }, setData(p, cb) { Object.assign(this.data, p); cb && cb(); }, trashTitle() {} };
  pg.buyShopPick({ currentTarget: { dataset: { value: 'family' } } });
  assert.equal(pg.data.buyShopOpen, false, 'a pick folds the card');
  pg.buyShopEdit(); assert.equal(pg.data.buyShopOpen, true, 'Change opens it');
  pg.data.buyShopName = ''; pg.buyShopBlur(); assert.equal(pg.data.buyShopOpen, true, 'an empty name keeps it open');
  pg.data.buyShopName = 'Luckin'; pg.buyShopBlur(); assert.equal(pg.data.buyShopOpen, false, 'a typed name folds on blur');
  pg.buyNoteAdd(); assert.equal(pg.data.buyNoteOpen, true);
  console.log('shorter form ok');
}

// 2026-12-08 (user): the list row button shows a picture icon, not a camera
{
  const w = fs.readFileSync('pages/task-post/index.wxml', 'utf8');
  assert.ok(w.includes('bindtap="buyPhoto"><image class="by-pic-cam" src="/assets/icons/image-add-soft.svg"'), 'pale picture icon (2026-12-08)');
  assert.ok(fs.existsSync('assets/icons/image-add-soft.svg'));
  assert.ok(w.includes('<input always-embed class="by-item"') && !w.includes('<input always-embed class="by-name" value="{{item.name}}"'), 'item box no longer shares the shop name box style');
  console.log('picture icon ok');
}

// 2026-12-08 (user): + Add item sits on the right of the list footer
{
  const w = fs.readFileSync('pages/task-post/index.wxml', 'utf8'), f = w.indexOf('class="by-foot"');
  assert.ok(f > 0 && w.indexOf('class="by-pic-left"', f) < w.indexOf('class="by-add"', f), 'pictures count left, Add item right');
  console.log('add item right ok');
}

// 2026-12-08 (user): the Buy for me card in the Jobs hall, and the posted pop-up
{
  const jw = fs.readFileSync('pages/jobs/index.wxml', 'utf8'), jj = fs.readFileSync('pages/jobs/index.js', 'utf8');
  assert.ok(jj.includes("buy=task&&rs.length===1&&rs[0].service==='buy'?require('../../utils/buy-for-me').parse(rs[0].title,zh,rs[0].reward):null"));
  assert.ok(jj.includes("buyFee:buy?Number(buy.fee).toFixed(2):''"), 'the card price is the runner fee');
  assert.ok(jw.includes("{{item.buy?item.buyFee:item.total}}") && jw.includes("{{zh?'先垫最多 ¥'+item.buyLimit+'，会还你':'Pay up to ¥'+item.buyLimit+', get it back'}}") && !jw.includes('+ items up to'), 'fee big, what they pay first under it');
  assert.ok(jw.includes('<block wx:elif="{{item.buy}}"><view class="nj-a"><text class="job-route-origin">{{item.buyShop}}</text><text class="nj-buy-count">{{item.buyCount}}</text></view>'), 'shop to the door route');
  assert.ok(jw.includes('class="nj-buy-list">{{item.buyList}}</view>'));
  assert.equal((jw.match(/item\.buy\?'market':item\.trash\?'trash'/g) || []).length, 2, 'cart icon on the card and the Done row');
  assert.ok(jw.includes("&&!item.laundry&&!item.buy&&!item.car?'nj-task':''"), 'the route keeps its dots');
  const p = b.parse('Buy for me · FamilyMart: Water ×2, Bread ×1, Oreo ×1, Tissues ×1 · spend up to ¥30 · if sold out: similar is fine', false, 32);
  assert.deepEqual([p.shop, p.items.length, p.fee, p.limitText], ['FamilyMart', 4, 2, '30']);
  const tw = fs.readFileSync('pages/task/index.wxml', 'utf8');
  assert.equal(tw.split("(buyInfo?buyInfo.name:laundryInfo?(zh?'洗衣服':'Laundry'):trashPlate?").length - 1, 3, 'posted pop-up says Buy for me, not Trash run');
  console.log('hall card ok');
}

// 2026-12-10 (user): a second finishing photo, the bag at the door, held behind buyDoorPhoto until the server keeps two photos
{
  const fs = require('fs');
  const flags = require('../utils/feature-flags');
  assert.equal(flags.buyDoorPhoto, false, 'door photo waits for the server (docs/buy-for-me-server.md)');
  const w = fs.readFileSync('pages/task/index.wxml', 'utf8'), j = fs.readFileSync('pages/task/index.js', 'utf8'), x = fs.readFileSync('utils/xp-orders.js', 'utf8');
  assert.ok(w.includes('<view wx:if="{{buyDoor}}" class="by-proof">') && w.includes('bindtap="handleDoorPhoto"') && w.includes('<view wx:if="{{!buyDoor}}" class="tt-proof">'));
  assert.ok(fs.existsSync('assets/receipt.svg') && fs.existsSync('assets/door-drop.svg'));
  assert.ok(j.includes('async handleDoorPhoto(){') && j.includes("Take a photo of the bag at the door too.") && j.includes('photos:[shot,doorShot]'));
  assert.ok(x.includes('...(photos.length > 1 ? { photos } : {})') && x.includes('deliveryPhotos: fullMediaList('));
  assert.ok(w.includes('<view wx:if="{{request.deliveryPhotos.length>1}}" class="by-proofs">') && w.includes('<image wx:elif="{{request.photo}}"'));
  console.log('door photo ok');
}

// 2026-12-13 (user): Already ordered. The student paid the shop, the runner only picks it up
{
  const sel = { shopName: 'Molly Tea', items: [{ name: 'Jasmine milk', qty: 2 }], paid: true, code: ' A128 ', limit: '50' };
  const en = b.title(sel, false), zh = b.title(sel, true);
  assert.equal(en, 'Pick up for me · Molly Tea: Jasmine milk ×2 · already ordered');
  assert.equal(zh, '帮我取 · 茉莉奶白：Jasmine milk ×2 · 已下单');
  assert.ok(!/A128/.test(en + zh), 'the pickup number stays off the public title');
  assert.equal(b.title({ ...sel, code: ' ' }, false), '', 'no number, no post');
  assert.equal(b.missing({ ...sel, code: '' }, true, false), 'Add the pickup number');
  assert.equal(b.missing({ ...sel, items: [] }, true, false), 'Add what you ordered');
  assert.equal(b.missing(sel, false, false), 'Add your dorm address');
  assert.equal(b.missing(sel, true, false), '');
  assert.equal(b.code('12, 34'), '12 34', 'a comma would split the number on the order');
  for (const t of [en, zh]) { const p = b.parse(t, false, 3); assert.ok(b.isBuy(t) && b.isPaid(t)); assert.deepEqual([p.shop, p.items.length, p.paid, p.limit, p.feeText, b.settle(p, 0)], ['Molly Tea', 1, true, 0, '3', null]); }
  assert.deepEqual([b.parse(en, false, 3).name, b.parse(en, true, 3).name, b.parse(en.replace('Pick up', 'Buy'), false, 3).name], ['Pick up for me', '帮我取', 'Pick up for me'], 'posts made before the rename read the same');
  const usual = b.title({ ...sel, paid: false }, false); assert.ok(!b.isPaid(usual)); assert.deepEqual([b.parse(usual, false, 53).paid, b.parse(usual, false, 53).name], [false, 'Buy for me']);
  const w = fs.readFileSync('pages/task-post/index.wxml', 'utf8'), j = fs.readFileSync('pages/task-post/index.js', 'utf8'), tj = fs.readFileSync('pages/task/index.js', 'utf8');
  assert.ok(w.includes('data-value="paid" bindtap="buyPaidPick"') && w.includes('data-field="buyCode" bindinput="buyField"') && j.includes(' buyPaidPick('));
  assert.ok(j.includes('a.buy&&a.buyPaid?{codes:[') && tj.includes('if(paid&&!photo)return ui.toast('), 'number travels as pickup_code; the door photo is required');
  console.log('already ordered ok');
}
