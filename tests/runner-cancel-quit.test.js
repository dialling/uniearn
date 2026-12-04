const assert = require('node:assert/strict');

const storage = {};
global.wx = {
  getStorageSync: (k) => (Object.prototype.hasOwnProperty.call(storage, k) ? storage[k] : ''),
  setStorageSync: (k, v) => { storage[k] = v; },
  removeStorageSync: (k) => { delete storage[k]; },
  showToast: () => {},
  showModal: (o) => o.success && o.success({ confirm: true }),
  navigateBack: () => {},
  reLaunch: () => {},
};

(async () => {
  const store = require('../utils/store');
  const api = require('../utils/api');
  const util = require('../utils/util');
  const xpOrders = require('../utils/xp-orders');
  const customerCancel = require('../utils/customer-cancel');

  store.reset();
  util.setAuth('tok-runner', { id: 42, nickname: 'Runner', campus: 'sip' });

  // Order accepted 30 minutes ago (well past 3 minutes) and not yet picked up
  const takenAt = Date.now() - 30 * 60 * 1000;
  store.update((s) => {
    s.profile = { ...s.profile, accountId: '42', campusId: 'sip' };
    s.requests = [
      {
        id: 'xp-501',
        xpId: 501,
        campusId: 'sip',
        category: 'takeout',
        status: 'taken',
        isMine: false,
        isRunner: true,
        runnerId: 'xp-trip-1',
        takenAt,
        collected: [],
      },
      {
        id: 'xp-502',
        xpId: 502,
        campusId: 'sip',
        category: 'parcel',
        status: 'taken',
        isMine: false,
        isRunner: true,
        runnerId: 'xp-trip-shared',
        takenAt,
        collected: [],
      },
    ];
    s.trips = [
      { id: 'xp-trip-1', serverTrip: false, isRunner: true, requestIds: ['xp-501'], cancelled: false },
      { id: 'xp-trip-shared', serverTrip: true, isRunner: true, requestIds: ['xp-502'], joinUntil: Date.now() + 600000, cancelled: false },
    ];
  });

  const postCalls = [];
  const origPost = api.post;
  api.post = async (url, body) => {
    postCalls.push({ url, body });
    return { ok: true, order: { id: 501, status: 'pending' } };
  };

  try {
    // 1. Runner cancel calls /api/orders/:id/quit (never /cancel) even 30 min after acceptance
    await xpOrders.act('runnerCancel', { id: 'xp-501', reason: 'personal' });
    assert.equal(postCalls.length, 1);
    assert.equal(postCalls[0].url, '/api/orders/501/quit');
    assert.equal(postCalls[0].body.reason, 'personal');

    const req1 = store.get().requests.find((r) => r.id === 'xp-501');
    assert.equal(req1.status, 'waiting');
    assert.equal(req1.runnerId, null);
    assert.equal(req1.isRunner, false);
    assert.equal(req1.takenAt, 0);
    assert.equal(store.get().trips.find((t) => t.id === 'xp-trip-1').cancelled, true);

    // 2. Open shared trip is NOT cancelled when its only order is released
    await xpOrders.act('runnerCancel', { id: 'xp-502', reason: 'missing' });
    assert.equal(postCalls[1].url, '/api/orders/502/quit');
    assert.equal(postCalls[1].body.reason, 'missing');
    const sharedTrip = store.get().trips.find((t) => t.id === 'xp-trip-shared');
    assert.equal(sharedTrip.requestIds.length, 0);
    assert.equal(sharedTrip.cancelled, false);
  } finally {
    api.post = origPost;
  }

  // 3. Customer 3-minute cancel window remains unchanged
  const now = Date.now();
  const custOrder = { id: 'xp-600', isMine: true, status: 'taken', takenAt: now - 4 * 60 * 1000, collected: [] };
  const custView = customerCancel.view(custOrder, true, now);
  assert.equal(custView.phase, 'ended');
  assert.equal(custView.canCancel, false);

  console.log('Runner cancel (/quit, no time limit before pickup) & customer 3-min window retention passed');
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
