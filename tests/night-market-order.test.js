const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

global.wx = { getStorageSync: () => null, setStorageSync: () => {}, removeStorageSync: () => {} };

const nm = require('../pages/night-market/api');
const xp = require('../utils/xp-orders');
const flow = require('../utils/workflow');
const publicOrder = require('../utils/public-order');
const walletCopy = require('../utils/wallet-copy');

// 1. Cart summary with food + packing fee
const shop = nm.normalizeShop({
  id: 4,
  name: '小胖烧烤',
  stall_address: '文星夜市烧烤十号摊',
  packing_fee_cents: 200,
  status: 'open',
  shop_options: [{ name: '辣度', required: true, min: 1, max: 1, options: [{ name: '微辣', price_cents: 0 }] }],
});
const dish = nm.normalizeDish({
  id: 101,
  shop_id: 4,
  name: '羊肉串',
  price_cents: 400,
  status: 'on_sale',
  spec_groups: [{ name: '加料', required: false, min: 0, max: 2, options: [{ name: '加孜然', price_cents: 100 }] }],
});
assert.equal(nm.dishGroups(shop, dish).length, 2, 'merges shop options + dish spec groups');
const summary = nm.cartSummary([
  { dishId: 101, name: '羊肉串', priceCents: 400, qty: 4 },
], shop);
assert.equal(summary.itemCount, 4);
assert.equal(summary.foodCents, 1600);
assert.equal(summary.packingFeeCents, 200);
assert.equal(summary.advanceCents, 1800);
assert.equal(summary.advanceYuan, '18.00');

// 2. xp-orders bodyOf + toRequest roundtrip
const body = xp.bodyOf({
  category: 'takeout',
  night: true,
  nightShopId: 4,
  nightItems: [{ dish_id: 101, qty: 4, specs: [{ group: '辣度', options: ['微辣'] }] }],
  shop: '小胖烧烤',
  price: 4,
  dorm: 'D01',
  room: '612',
  phone: '13800138000',
  note: '不要香菜',
});
assert.equal(body.type, 'night');
assert.equal(body.night_shop_id, 4);
assert.equal(body.night_items.length, 1);
assert.equal(body.unit_reward_cents, 400);

const req = xp.toRequest({
  id: 999,
  type: 'night',
  status: 'accepted',
  shop: '小胖烧烤',
  pickup_location: '小胖烧烤 · 文星夜市烧烤十号摊',
  delivery_location: '文缘 D01 612',
  reward: 400,
  food_cents: 1600,
  packing_fee_cents: 200,
  advance_cents: 1800,
  night_shop_id: 4,
  night_order: {
    shop_id: 4,
    shop_name: '小胖烧烤',
    stall_address: '文星夜市烧烤十号摊',
    item_count: 4,
    food_cents: 1600,
    packing_fee_cents: 200,
    advance_cents: 1800,
    items: [{ dish_id: 101, name: '羊肉串', qty: 4, specs: ['微辣'], price_cents: 400, subtotal_cents: 1600 }],
  },
  receipt_photos: ['/uploads/proofs/receipt_1.jpg'],
});
assert.equal(req.night, true);
assert.equal(req.reward, 4);
assert.equal(req.advanceCents, 1800);
assert.equal(req.nightOrder.item_count, 4);
assert.equal(req.receiptPhotos.length, 1);

// 3. workflow total & baseView reflect ¥18 advance + ¥4 delivery = ¥22 total
const v = flow.view(req, 'zh');
assert.equal(v.total, '22.00', 'customer total = advance ¥18 + delivery ¥4');
assert.equal(v.advanceYuan, '18.00');
assert.equal(v.rewardText, '4.00');
assert.equal(v.totalPayoutText, '22.00');
assert.equal(v.nightOrder.items[0].specText, '微辣');

// 4. public-order exposes both earnings & advance upfront
const pub = publicOrder.view(req, 'zh');
assert(pub.fields.some(f => f.label === '跑腿费 · 本单收入' && f.value === '¥4.00'));
assert(pub.fields.some(f => f.label === '菜品垫付金 · 到店需先付' && f.value === '¥18.00'));
assert(pub.fields.some(f => f.label === '结单合计入账' && f.value === '¥22.00'));

// 5. wallet-copy includes advance_refund label
assert.equal(walletCopy('zh', true).advance_refund, '夜市垫付款返还');
assert.equal(walletCopy('en', true).advance_refund, 'Night market reimbursement');

// 6. Templates wire dual amount card in jobs, checklist + receipts in trip, and breakdown in request
const jobsWxml = fs.readFileSync(path.join(__dirname, '../pages/jobs/index.wxml'), 'utf8');
assert(jobsWxml.includes('跑腿费 · 本单收入'));
assert(jobsWxml.includes('菜品垫付金 · 到店需先付'));
const tripWxml = fs.readFileSync(path.join(__dirname, '../pages/trip/index.wxml'), 'utf8');
assert(tripWxml.includes('nm-checklist'));
assert(tripWxml.includes('uploadReceipt'));
const reqWxml = fs.readFileSync(path.join(__dirname, '../pages/request/index.wxml'), 'utf8');
assert(reqWxml.includes('nm-req-card'));
assert(reqWxml.includes('previewReceipt'));

console.log('Night market ordering, dual-fee hall display, immutable snapshot, receipts, and wallet labels passed.');
