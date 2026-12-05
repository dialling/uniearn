const assert = require('node:assert/strict');

const storage = { token: 't-runner', user: { id: 88, nickname: 'RunnerB', campus: 'sip' } };
global.getApp = () => ({ globalData: {} });
global.wx = {
  getStorageSync: (k) => storage[k] ?? null,
  setStorageSync: (k, v) => { storage[k] = v; },
  removeStorageSync: (k) => { delete storage[k]; },
  showToast() {},
  setNavigationBarTitle() {},
};
let pageDef = null;
global.Page = (def) => { pageDef = def; };

const store = require('../utils/store');
const api = require('../utils/api');
const xp = require('../utils/xp-orders');

(async () => {
  store.update((s) => {
    s.profile = { ...s.profile, accountId: '88', campusId: 'sip', loggedOut: false, onboarded: true };
    s.language = 'zh';
    s.requests = [];
    s.publicJobs = [{ id: 'xp-1615', xpId: 1615, campusId: 'sip', category: 'takeout', station: '文缘夜市门口外卖柜', dorm: 'D06', reward: 5, status: 'waiting' }];
    // Pre-existing stale local ghost trip (¥0.00 / 0单)
    s.trips = [{ id: 'xp-trip-9999', campusId: 'sip', category: 'takeout', station: '文缘夜市门口外卖柜', dorm: '', requestIds: ['xp-9999'], phase: 'collect', cancelled: false }];
  });

  const origGet = api.get;
  const origPost = api.post;
  let mineAccepted = [];
  let statusPosts = [];
  let acceptMode = 'taken_by_other';

  api.get = async (url) => {
    if (url.startsWith('/api/orders/mine')) return { ok: true, published: [], accepted: mineAccepted };
    if (url.startsWith('/api/trips')) return { ok: true, mine: [], offers: [], public_trips: [] };
    return { ok: true, list: [] };
  };
  api.post = async (url, body) => {
    if (url.endsWith('/accept')) {
      if (acceptMode === 'taken_by_other') {
        const err = new Error('该订单已被接单或不可接');
        err.code = 'NOT_PENDING';
        err.status = 400;
        throw err;
      }
      if (acceptMode === 'double_tap_self') {
        const err = new Error('ALREADY_ACCEPTED');
        err.code = 'ALREADY_ACCEPTED';
        err.status = 409;
        throw err;
      }
    }
    if (url.endsWith('/status')) {
      statusPosts.push({ url, body });
      return { ok: true, order: { id: 1615, status: body.status } };
    }
    return { ok: true };
  };

  try {
    // 1. Existing stale ghost local trip must NOT show up in My orders -> I'm running
    delete require.cache[require.resolve('../pages/requests/index')];
    require('../pages/requests/index');
    const reqPage = { ...pageDef, data: { ...pageDef.data }, setData(p) { Object.assign(this.data, p); } };
    reqPage.refresh();
    assert.equal(reqPage.data.running.length, 0, 'Non-server 0-item ghost trip must not render in I am running');

    // 2. Losing an accept race must throw, purge stale ghost trips, and NOT create a ¥0.00 local trip
    let threw = false;
    try {
      await xp.act('accept', { ids: ['xp-1615'] });
    } catch (e) {
      threw = true;
    }
    assert.equal(threw, true, 'Accept race loss must throw instead of succeeding');
    assert.equal((store.get().trips || []).length, 0, 'No ghost trip created and stale ghost trip cleaned on mine()');

    // 3. Genuine double-tap by the winning runner succeeds when mine() confirms isRunner
    acceptMode = 'double_tap_self';
    mineAccepted = [{ id: 1615, campus: 'sip', type: 'food', title: '外卖代取', pickup_location: '文缘夜市门口外卖柜', delivery_location: '文缘 D06 902', reward: 500, status: 'accepted', publisher_id: 100, acceptor_id: 88, is_runner: true }];
    const okRes = await xp.act('accept', { ids: ['xp-1615'] });
    assert.equal(okRes.ok, true);
    assert.equal((store.get().trips || []).length, 1);

    // 4. Multi-box pickup & repeat deliver are idempotent without hitting duplicate status transitions
    statusPosts = [];
    await xp.act('pickup', { id: 'xp-1615' });
    await xp.act('pickup', { id: 'xp-1615' });
    assert.equal(statusPosts.filter((x) => x.body.status === 'picked_up').length, 1, 'Second pickup on already collected order must not re-send picked_up');

    await xp.act('deliver', { id: 'xp-1615', photo: '' });
    await xp.act('deliver', { id: 'xp-1615', photo: '' });
    assert.equal(statusPosts.filter((x) => x.body.status === 'completed').length, 1, 'Repeat deliver on already delivered order must not re-send completed');

    console.log('XP accept race, ghost trip cleanup and idempotent status tests passed');
  } finally {
    api.get = origGet;
    api.post = origPost;
  }
})().catch((e) => { console.error(e); process.exit(1); });
