// 2026-12-22: 回归测试 — 接通全部未接入服务端的动作与字段修复
const assert = require('node:assert/strict');
const storage = { token: 'tok-77', user: { id: 77, nickname: 'Tester' } };
let modalResult = null;
let lastToast = '';
global.getApp = () => ({ globalData: {} });
global.wx = {
  getStorageSync: (k) => (Object.prototype.hasOwnProperty.call(storage, k) ? storage[k] : null),
  setStorageSync: (k, v) => { storage[k] = v; },
  removeStorageSync: (k) => { delete storage[k]; },
  showToast: (o) => { lastToast = (o && o.title) || ''; },
  showModal: (o) => { if (o.success) o.success(modalResult); },
};
const api = require('../utils/api');
const store = require('../utils/store');
const xp = require('../utils/xp-orders');
const xpRewards = require('../utils/xp-rewards');
const customOffer = require('../utils/custom-offer');

store.reset();
store.update((s) => {
  s.language = 'zh';
  s.profile = { ...s.profile, accountId: '77', onboarded: true, loggedOut: false };
});

const calls = [];
api.post = async (url, body) => {
  calls.push({ method: 'POST', url, body });
  if (url === '/api/loyalty/invite') return { ok: true, points: 20 };
  if (url === '/api/coupons/campaigns/9/claim') return { ok: true, coupon_id: 55 };
  if (url === '/api/orders/close-mine') return { ok: true, counts: { orders: 2, pendingRefunds: 0, remaining: 0 } };
  if (url === '/api/auth/close-account') return { ok: true, counts: { requests: 3, trips: 1 } };
  if (url === '/api/orders/81/food-arrived') return { ok: true, id: 81 };
  if (url === '/api/orders/81/seal-broken') return { ok: true, id: 81 };
  if (url === '/api/orders/82/missing-parcel') return { ok: true, review_required: false };
  if (url === '/api/orders/81/rider-photos') return { ok: true, id: 81, photos: body.photos };
  if (url === '/api/loyalty/sync') return { ok: true, progression: { points: 20 } };
  return { ok: true };
};
api.get = async (url) => {
  calls.push({ method: 'GET', url });
  if (url.startsWith('/api/orders/mine')) {
    return {
      ok: true,
      rider_photos_supported: true,
      rider_photos_append_supported: true,
      published: [
        { id: 81, publisher_id: 77, type: 'food', status: 'accepted', reward: 400, food_arrival_at: Date.now() + 3600000, rider_photos: [], seal_reported_at: 1700000000000 },
      ],
      accepted: [],
    };
  }
  if (url === '/api/coupons') {
    return {
      ok: true,
      list: [{ id: 55, name: '活动券', discount_type: 'fixed', discount_cents: 200, status: 'available', expires_at: '2027-01-01 00:00:00' }],
      campaigns: [{ id: 9, name: '开学立减', discount_type: 'fixed', discount_cents: 200, starts_at: '2026-12-01T00:00:00Z', expires_at: '2027-01-01T00:00:00Z', claimed: 0 }],
    };
  }
  return { ok: true, list: [] };
};

(async () => {
  // 1. arrived & sealReportedAt parsing
  const futureFood = xp.toRequest({ id: 1, type: 'food', status: 'pending', reward: 300, food_arrival_at: Date.now() + 1800000 });
  assert.equal(futureFood.arrived, false, 'future food_arrival_at means not arrived yet');
  const nowFood = xp.toRequest({ id: 2, type: 'food', status: 'pending', reward: 300, food_arrival_at: 0 });
  assert.equal(nowFood.arrived, true, 'food_arrival_at=0 means already arrived');
  const pastFood = xp.toRequest({ id: 3, type: 'food', status: 'pending', reward: 300, food_arrival_at: Date.now() - 60000, seal_reported_at: 1700000000123 });
  assert.equal(pastFood.arrived, true, 'past food_arrival_at means arrived');
  assert.equal(pastFood.sealReportedAt, 1700000000123);

  // 2. invite & collectCoupon & campaigns loading
  await xp.act('invite', { code: 'AB12CD' });
  assert.ok(calls.some((c) => c.url === '/api/loyalty/invite' && c.body.code === 'AB12CD'));
  await xpRewards.load();
  assert.equal(store.get().rewards.campaigns.length, 1);
  assert.equal(store.get().rewards.campaigns[0].eligible, true);
  await xp.act('collectCoupon', { campaignId: '9' });
  assert.ok(calls.some((c) => c.url === '/api/coupons/campaigns/9/claim'));

  // 3. foodArrived, sealBroken, missingParcel
  await xp.mine();
  assert.equal(store.get().orderCapabilities.riderPhotos, true);
  await xp.act('foodArrived', { id: 'xp-81' });
  assert.ok(calls.some((c) => c.url === '/api/orders/81/food-arrived'));
  await xp.act('sealBroken', { id: 'xp-81' });
  assert.ok(calls.some((c) => c.url === '/api/orders/81/seal-broken'));
  await xp.act('missingParcel', { id: 'xp-82', index: 1, expectedCodes: ['1-2-3', '4-5-6'], operationId: 'op-mp-1' });
  const mp = calls.find((c) => c.url === '/api/orders/82/missing-parcel');
  assert.ok(mp);
  assert.equal(mp.body.index, 1);
  assert.deepEqual(mp.body.expected_codes, ['1-2-3', '4-5-6']);
  assert.equal(mp.body.request_key, 'op-mp-1');

  // 4. riderPhoto uses native /api/orders/:id/rider-photos when supported (including clear [])
  await xp.act('riderPhoto', { id: 'xp-81', photos: ['https://pararouter.cn/uploads/orders/pic1.jpg'], replace: true });
  const rp1 = calls.filter((c) => c.url === '/api/orders/81/rider-photos');
  assert.equal(rp1.length, 1);
  assert.deepEqual(rp1[0].body, { photos: ['/uploads/orders/pic1.jpg'], append: false });
  assert.equal(calls.some((c) => c.url.startsWith('/api/messages/order/')), false, 'native rider-photos must not hack order chat');
  await xp.act('riderPhoto', { id: 'xp-81', photos: [], replace: true });
  assert.deepEqual(store.get().requests.find((r) => r.id === 'xp-81').riderPhotos, []);

  // 5. closeMyOrders & deleteAccount
  const closed = await xp.act('closeMyOrders', {});
  assert.equal(closed.counts.orders, 2);
  await assert.rejects(() => xp.act('deleteAccount', {}), /确认注销|Confirm/);
  const delRes = await xp.act('deleteAccount', { confirm: 'DELETE', closeOrders: true });
  assert.equal(delRes.counts.requests, 3);
  const delCall = calls.find((c) => c.url === '/api/auth/close-account');
  assert.deepEqual(delCall.body, { confirm: 'DELETE', account_id: 77 });
  assert.equal(storage.token, undefined, 'token cleared after real account deletion');
  assert.equal(store.get().profile.loggedOut, true);

  // 6. custom-offer cap aligned to ¥100 (not 100.88)
  let raisedAmt = null;
  modalResult = { confirm: true, content: '100.50' };
  customOffer({ data: { zh: true, request: { raised: 0 } }, raise: (e) => { raisedAmt = e.currentTarget.dataset.amount; } });
  assert.equal(raisedAmt, null, '100.50 must be rejected');
  assert.match(lastToast, /100\.00/);
  modalResult = { confirm: true, content: '100' };
  customOffer({ data: { zh: true, request: { raised: 0 } }, raise: (e) => { raisedAmt = e.currentTarget.dataset.amount; } });
  assert.equal(raisedAmt, 100);

  // 7. syncLoyalty must NOT wipe store.rewards.coupons when /api/loyalty/sync returns accountCoupons
  // and used/reserved coupons must carry usedBy so rewards.quote() excludes them from checkout picker
  const merged = xpRewards.mergeLoyaltyRewards(
    { coupons: [{ id: '55', title: '活动券', usable: true }], campaigns: [{ id: '9', title: '开学立减', eligible: true, collected: false }] },
    {
      inviteCode: 'INV77', hasInvitedBy: false,
      accountCoupons: [
        { id: 55, name: '活动券', discount_type: 'fixed', discount_cents: 200, status: 'available', expires_at: '2027-01-01 00:00:00' },
        { id: 56, name: '已用券', discount_type: 'fixed', discount_cents: 200, status: 'used', order_id: 901, expires_at: '2027-01-01 00:00:00' },
      ],
      campaigns: [{ id: 9, name: '开学立减', discount_type: 'fixed', discount_cents: 200, claimed: 0, starts_at: '2026-12-01 00:00:00', expires_at: '2027-01-01 00:00:00' }],
    }
  );
  assert.equal(merged.inviteCode, 'INV77');
  assert.equal(merged.coupons.length, 2);
  assert.equal(merged.coupons[0].id, '55', 'numeric coupon ID kept for user_coupon_id checkout');
  assert.equal(merged.coupons[1].usedBy, '901', 'used coupon marked with usedBy');
  store.update((s) => { s.rewards = merged; });
  const q = require('../utils/rewards').quote(null, 5, 0);
  assert.equal(q.couponCount, 1, 'used coupon excluded from checkout quote');
  assert.equal(q.couponId, '55');
  assert.equal(merged.campaigns[0].id, '9');
  assert.equal(merged.campaigns[0].eligible, true);
  // Also works when loyalty/sync returns no accountCoupons (keeps existing coupons intact)
  const kept = xpRewards.mergeLoyaltyRewards({ coupons: [{ id: '55', usable: true }] }, { inviteCode: 'INV77' });
  assert.equal(kept.coupons.length, 1);

  // 8. create() does not auto-inject create_request_key (avoids key format/replay risks on posting)
  api.post = async (url, body) => { calls.push({ method: 'POST', url, body }); return { ok: true, order: { id: 99, type: 'other', status: 'pending', payment_status: 'paid', reward: 300 } }; };
  await xp.create({ category: 'task', title: 'Plain create test task', price: 3, phone: '13800138000' });
  const c1 = calls.find((c) => c.url === '/api/orders');
  assert.ok(c1 && c1.body.create_request_key === undefined);

  // 9. iOS-safe space-separated date parsing in news-offers
  const offers = require('../utils/news-offers').display(
    [{ id: '9', title: 'Offer', start: '2026-01-01 00:00:00', end: '2029-01-01 00:00:00' }],
    true, Date.parse('2026-12-22T00:00:00Z')
  );
  assert.equal(offers.length, 1);

  console.log('Wired actions & audit fixes (2026-12-22) passed');
})().catch((e) => { console.error(e); process.exit(1); });
