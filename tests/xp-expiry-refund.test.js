// 2026-12-01: regression tests for order expiry display, refund status, and cancel reason mapping.
const assert = require('node:assert/strict');

const storage = { token: 't', user: { id: 7, nickname: 'Poster' } };
global.getApp = () => ({ globalData: {} });
global.wx = {
  getStorageSync: (k) => storage[k] ?? null,
  setStorageSync: (k, v) => { storage[k] = v; },
  removeStorageSync: (k) => { delete storage[k]; },
};

const xp = require('../utils/xp-orders');
const reasons = require('../utils/customer-cancel-reasons');

// 1. Express order with no server expires_at_ms does NOT fabricate a fake +1h closesAt
const express = xp.toRequest({
  id: 1401,
  publisher_id: 7,
  type: 'express',
  pickup_location: '翰林妈妈驿站',
  delivery_location: '文缘 D04 1218',
  status: 'pending',
  payment_status: 'paid',
  price_cents: 300,
  created_at: '2026-12-01 11:54:48',
  expires_at: '',
  expires_at_ms: 0,
});
assert.equal(express.closesAt, 0, 'express order without server expiry shows no fake 1-hour auto-refund deadline');

// 2. Food order uses exact server expires_at_ms (and handles UTC expires_at string)
const food = xp.toRequest({
  id: 1415,
  publisher_id: 7,
  type: 'food',
  pickup_location: '文缘夜市门口外卖柜',
  delivery_location: '文缘 D01 1701',
  status: 'pending',
  payment_status: 'paid',
  price_cents: 400,
  created_at: '2026-12-01 15:32:43',
  expires_at: '2026-12-01 08:32:54',
  expires_at_ms: 1796113974000,
});
assert.equal(food.closesAt, 1796113974000, 'food order uses exact server expires_at_ms');

// 3. Cancelled + payment_status='refunded' maps to status='refunded' and preserves cancel_reason
const refunded = xp.toRequest({
  id: 1416,
  publisher_id: 7,
  type: 'food',
  pickup_location: '文缘夜市门口外卖柜',
  delivery_location: '文缘 D01 1701',
  status: 'cancelled',
  payment_status: 'refunded',
  cancel_reason: '超时无人接单',
  price_cents: 400,
  created_at: '2026-12-01 15:32:43',
});
assert.equal(refunded.status, 'refunded', 'cancelled+refunded maps to refunded');
assert.equal(refunded.cancelReason, '超时无人接单');
assert.equal(reasons.label(refunded.cancelReason, true), '超时无人接单，已自动取消');

// 4. Cancelled + payment_status='refunding' preserves paymentStatus='refunding'
const refunding = xp.toRequest({
  id: 1417,
  publisher_id: 7,
  type: 'express',
  pickup_location: '翰林妈妈驿站',
  delivery_location: '文缘 D04 1218',
  status: 'cancelled',
  payment_status: 'refunding',
  cancel_reason: '没人接单',
  price_cents: 300,
  created_at: '2026-12-01 15:32:43',
});
assert.equal(refunding.status, 'cancelled');
assert.equal(refunding.paymentStatus, 'refunding');
assert.equal(reasons.label(refunding.cancelReason, true), '没人接单');

console.log('XP order expiry, refund status, and cancel reason mapping passed');
