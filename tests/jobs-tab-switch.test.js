const assert = require('node:assert/strict');
let def;
let lastSaved = null;
global.Page = (x) => { def = x; };
global.wx = { getStorageSync: () => null, setStorageSync(_k, v) { lastSaved = v; }, navigateTo() {} };

const store = require('../utils/store');
const now = Date.now();
const doneOrders = Array.from({ length: 1000 }, (_, i) => ({
  id: 'done-' + i,
  campusId: 'sip',
  category: 'parcel',
  status: 'confirmed',
  station: 'Hanlin Mama station',
  dorm: 'D02',
  small: 1,
  big: 0,
  reward: 3,
  createdAt: now - (i + 2) * 60000,
  deliveredAt: now - (i + 1) * 60000,
  confirmedAt: now - (i + 1) * 60000,
}));
const runningOrders = Array.from({ length: 12 }, (_, i) => ({
  id: 'run-' + i,
  campusId: 'sip',
  category: 'takeout',
  status: 'collected',
  station: 'Takeaway pickup',
  pickupPoint: '文缘夜市门口外卖柜',
  dorm: 'D01',
  small: 1,
  big: 0,
  reward: 3,
  createdAt: now - 300000,
  takenAt: now - 120000,
  collectedAt: now - 60000,
}));

store.reset();
store.update((s) => {
  s.language = 'zh';
  s.profile = { ...s.profile, accountId: 'u1', campusId: 'sip', onboarded: true, dorm: 'D01', room: '101' };
  s.publicJobs = runningOrders.concat(doneOrders);
  s.requests = [];
});

delete require.cache[require.resolve('../pages/jobs/index')];
require('../pages/jobs/index');
const calls = [];
const page = {
  ...def,
  data: structuredClone(def.data),
  setData(patch) {
    Object.assign(this.data, patch);
    calls.push({
      tab: this.data.tab,
      cardsLen: (this.data.cards || []).length,
      hasRunningCard: (this.data.cards || []).some((c) => c.running),
      hasTakenHeading: (this.data.cards || []).some((c) => c.showTakenHeading),
      hasDateHeading: (this.data.cards || []).some((c) => c.showDate),
    });
  },
};

page.refresh();
assert.equal(page.data.tab, 'open');
assert.equal(page.data.takenCount, 12);
assert.equal(page.data.doneCount, 1000);

calls.length = 0;
const t0 = Date.now();
page.handleTab({ currentTarget: { dataset: { value: 'done' } } });
const elapsed = Date.now() - t0;
assert.equal(calls.length, 1, 'Switching to Done must perform exactly one atomic setData');
assert.equal(calls[0].tab, 'done');
assert.equal(calls[0].cardsLen, 50); // 2026-12-23: SIP shows compact Done rows, 50 at a time
assert.equal(calls[0].hasRunningCard, false, 'Done tab must never render running cards in an intermediate frame');
assert.equal(calls[0].hasTakenHeading, false, 'Done tab must never show In-progress heading');
assert.equal(calls[0].hasDateHeading, true);
assert.equal(page.data.hasEarlier, true);
assert.ok(elapsed < 200, 'Switching to Done with 1000 orders must be fast, took ' + elapsed + 'ms');

calls.length = 0;
page.handleTab({ currentTarget: { dataset: { value: 'open' } } });
assert.equal(calls.length, 1, 'Switching back to Open must perform exactly one atomic setData');
assert.equal(calls[0].tab, 'open');
assert.equal(calls[0].cardsLen, 12);
assert.equal(calls[0].hasTakenHeading, true);
assert.equal(calls[0].hasDateHeading, false, 'Open tab must never show Done date heading');

// Verify disk snapshot caps archived completed orders so wx.setStorageSync never exceeds 1MB,
// while preserving exact completedTotal on initial Open tab load (e.g. 1138 even with 60 cached).
store.update((s) => { s.completedTotal = 1138; });
store.flush();
assert.ok(lastSaved, 'store.flush writes snapshot');
assert.equal(lastSaved.completedTotal, 1138, 'persisted snapshot retains exact completedTotal');
assert.equal(lastSaved.publicJobs.filter((r) => r.status === 'confirmed').length, 40, 'persisted snapshot caps completed orders to 40');
assert.equal(lastSaved.publicJobs.filter((r) => r.status !== 'confirmed').length, 12, 'persisted snapshot keeps all running/open orders');

store.update((s) => { s.publicJobs = lastSaved.publicJobs; s.completedTotal = lastSaved.completedTotal; });
page.refresh();
assert.equal(page.data.tab, 'open');
assert.equal(page.data.doneCount, 1138, 'Initial Open tab immediately shows exact server completedTotal 1138');
page.onTypeFilter({ currentTarget: { dataset: { key: 'food' } } });
assert.equal(page.data.doneCount, 0, 'Filtered view uses matchingDone count rather than unfiltered completedTotal');
page.clear();
assert.equal(page.data.doneCount, 1138, 'Clearing filter restores exact completedTotal 1138');

// Cold start / relaunch before first sync completes: even if user has 37 personal completed orders
// and empty publicJobs, never flash "已完成 37" or the empty-hall card while syncing.
const orders = require('../utils/orders');
const origSyncing = orders.isSyncing, origReady = orders.isHallReady;
orders.isSyncing = () => true;
orders.isHallReady = () => false;
try {
  store.update((s) => {
    s.publicJobs = [];
    s.completedTotal = 0;
    s.requests = doneOrders.slice(0, 37).map((r) => ({ ...r, isMine: true }));
  });
  page.refresh();
  assert.equal(page.data.hallLoading, true, 'Cold start with empty publicJobs shows skeleton instead of empty-hall');
  assert.equal(page.data.openCount, '', 'Cold start does not flash openCount 0 while loading');
  assert.equal(page.data.doneCount, '', 'Cold start does not flash personal 37 completed orders as hall total');
} finally {
  orders.isSyncing = origSyncing;
  orders.isHallReady = origReady;
}

console.log('Jobs hall atomic tab switch (1000 done orders in ' + elapsed + 'ms), cold-start skeleton guard and exact completedTotal persistence passed');
