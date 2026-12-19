const assert = require('node:assert/strict');

const storage = {};
global.wx = {
  getStorageSync: (k) => (Object.prototype.hasOwnProperty.call(storage, k) ? storage[k] : ''),
  setStorageSync: (k, v) => { storage[k] = v; },
  removeStorageSync: (k) => { delete storage[k]; },
  showToast: () => {},
  showModal: () => {},
  setNavigationBarTitle: () => {},
  redirectTo: () => {},
  reLaunch: () => {},
  navigateTo: () => {},
  getSystemInfoSync: () => ({ platform: 'ios', windowHeight: 800, pixelRatio: 2 }),
};

let lastDef = null;
global.Page = (d) => { lastDef = d; };
function loadPage(rel) {
  const res = require.resolve('../' + rel);
  delete require.cache[res];
  lastDef = null;
  require(res);
  return {
    ...lastDef,
    data: structuredClone(lastDef.data),
    setData(patch, cb) { Object.assign(this.data, patch); if (cb) cb(); },
  };
}

(async () => {
  const store = require('../utils/store');
  const api = require('../utils/api');
  const util = require('../utils/util');
  const xpOrders = require('../utils/xp-orders');
  const workflow = require('../utils/workflow');
  const publicOrder = require('../utils/public-order');

  store.reset();
  util.setAuth('tok-160', { id: 160, nickname: 'Tester', campus: 'sip' });
  store.update((s) => {
    s.language = 'en';
    s.profile = { ...s.profile, accountId: '160', campusId: 'sip', universityId: 'xjtlu', onboarded: true, loggedOut: false };
  });

  // 1. Refund amount on cancelled/refunded task shows 3.00 (not 0.00)
  const refundedOrder = xpOrders.toRequest({
    id: 1484, type: 'other', title: 'Hrreee', task_mode: 'online', campus: 'sip',
    status: 'cancelled', payment_status: 'refunded', reward: 300, service_fee_cents: 0, coupon_discount_cents: 0,
    publisher_id: 160,
  }, { defaultMine: true });
  assert.equal(refundedOrder.status, 'refunded');
  assert.equal(refundedOrder.refundAmount, '3.00');
  assert.equal(workflow.view(refundedOrder, 'en').refundAmount, '3.00');

  const discountedRefund = xpOrders.toRequest({
    id: 1485, type: 'other', title: 'Discounted task', task_mode: 'online', campus: 'sip',
    status: 'cancelled', payment_status: 'refunded', reward: 300, service_fee_cents: 0, coupon_discount_cents: 150,
    publisher_id: 160,
  }, { defaultMine: true });
  assert.equal(discountedRefund.refundAmount, '1.50');

  const unpaidCancel = xpOrders.toRequest({
    id: 1486, type: 'other', title: 'Unpaid task', task_mode: 'offline', campus: 'sip',
    status: 'cancelled', payment_status: 'unpaid', reward: 300, publisher_id: 160,
  }, { defaultMine: true });
  assert.equal(unpaidCancel.refundAmount, '0.00');

  // 2. Online taskMode sent on create, preserved on toRequest, displayed as Online help, visible across SIP & Taicang
  const posts = [];
  const origPost = api.post;
  const origGet = api.get;
  api.get = async () => ({ ok: true, published: [], accepted: [], list: [] });
  api.post = async (url, body) => {
    posts.push({ url, body });
    if (url === '/api/orders') {
      return {
        ok: true,
        order: {
          id: 1500, type: 'other', campus: 'sip', title: body.title, task_mode: body.task_mode,
          task_due_at: body.task_due_at || 0, reward: 300, status: 'pending', payment_status: 'paid', publisher_id: 160,
        },
      };
    }
    return { ok: true, id: 1500 };
  };
  try {
    const dueAt = Date.now() + 3600000;
    const created = await xpOrders.act('create', {
      data: { category: 'task', taskMode: 'online', title: 'Online help task', price: 3, dueAt, phone: '13800138000' },
    });
    const createReq = posts.find((p) => p.url === '/api/orders');
    assert.equal(createReq.body.task_mode, 'online', 'create must send task_mode=online');
    assert.equal(createReq.body.task_due_at, dueAt, 'create must send task_due_at');
    assert.equal(created.request.taskMode, 'online');
    assert.equal(created.request.dueAt, dueAt);
    const pubDetail = publicOrder.view(created.request, 'en');
    assert.ok(pubDetail.fields.some((f) => f.label === 'Help type' && f.value === 'Online help'), 'public detail must show Online help');

    // Cross-campus visibility: switch viewer to Taicang -> SIP online task MUST remain visible, SIP offline task hidden
    const sipOffline = xpOrders.toRequest({
      id: 1501, type: 'other', campus: 'sip', title: 'Offline SIP task', task_mode: 'offline',
      reward: 300, status: 'pending', payment_status: 'paid', publisher_id: 200,
    });
    store.update((s) => {
      s.profile.campusId = 'taicang';
      s.publicJobs = [created.request, sipOffline];
      s.requests = [created.request];
    });
    const jobs = loadPage('pages/jobs/index');
    jobs.refresh();
    const visibleIds = jobs.data.cards.flatMap((c) => c.ids);
    assert.ok(visibleIds.includes('xp-1500'), 'online task posted in SIP must appear in Taicang hall');
    assert.ok(!visibleIds.includes('xp-1501'), 'offline task posted in SIP must NOT appear in Taicang hall');

    // 3. editTask & changeTaskDeadline work through XP backend
    await xpOrders.act('editTask', { id: 'xp-1500', title: 'Updated online task details' });
    const editReq = posts.find((p) => p.url === '/api/orders/1500/task-title');
    assert.equal(editReq.body.title, 'Updated online task details');
    assert.equal(store.get().requests.find((r) => r.id === 'xp-1500').title, 'Updated online task details');

    const newDue = Date.now() + 7200000;
    await xpOrders.act('changeTaskDeadline', { id: 'xp-1500', dueAt: newDue });
    const dueReq = posts.find((p) => p.url === '/api/orders/1500/task-deadline');
    assert.equal(dueReq.body.due_at, newDue);
    assert.equal(store.get().requests.find((r) => r.id === 'xp-1500').dueAt, newDue);

    // Local cancel sets refundAmount immediately to 3.00
    await xpOrders.act('cancel', { id: 'xp-1500', reason: 'changed mind' });
    assert.equal(store.get().requests.find((r) => r.id === 'xp-1500').refundAmount, '3.00');
  } finally {
    api.post = origPost;
    api.get = origGet;
  }

  // 4. Wallet In/Out stats subtract withdraw_refund from Out so cancelled withdrawals don't inflate Out
  const walletApi = require('../utils/wallet');
  const origOverview = walletApi.overview;
  const now = Date.now();
  const DAY = 86400000;
  walletApi.overview = async () => ({
    balance_cents: 0,
    balance_yuan: '0.00',
    today_income_cents: 600,
    total_income_cents: 900,
    pending_cents: 0,
    pending_yuan: '0.00',
    debt_cents: 0,
    series: [{ date: '2026-12-03', cents: 0 }],
    transactions: [
      { id: 782, kind: 'withdraw', amount_cents: -600, created_at: now - 1000 },
      { id: 781, kind: 'withdraw_refund', amount_cents: 600, created_at: now - 2000 },
      { id: 780, kind: 'withdraw', amount_cents: -600, created_at: now - 3000 },
      { id: 774, kind: 'payout', amount_cents: 300, created_at: now - 4000 },
      { id: 771, kind: 'payout', amount_cents: 300, created_at: now - 5000 },
      { id: 640, kind: 'withdraw', amount_cents: -300, created_at: now - 3 * DAY },
      { id: 636, kind: 'payout', amount_cents: 300, created_at: now - 4 * DAY },
    ],
    withdrawals: [
      { id: 282, amount_cents: 2200, status: 'wait_confirm', state: 'WAIT_USER_CONFIRM', canConfirm: true, canCancel: true, package_info: 'PKG123', created_at: now - 500 },
      { id: 278, amount_cents: 3300, status: 'approved', state: 'SUCCESS', canConfirm: false, canCancel: false, created_at: now - DAY },
    ],
    mchId: '1001317202',
    appId: 'wxf85d5cbdae249978',
    pending: [],
  });
  const origConfirmWd = walletApi.confirmWithdrawal;
  const origCancelWd = walletApi.cancelWithdrawal;
  const origShowModal = global.wx.showModal;
  let confirmedId = null;
  let cancelledId = null;
  walletApi.confirmWithdrawal = async (w, row) => { confirmedId = row.id; return { withdrawal: { id: row.id, status: 'approved' } }; };
  walletApi.cancelWithdrawal = async (id) => { cancelledId = id; return { ok: true, refunded: true }; };
  global.wx.showModal = (opts) => opts.success && opts.success({ confirm: true });
  try {
    const walletPage = loadPage('pages/wallet/index');
    walletPage.onLoad();
    await walletPage.load();
    assert.equal(walletPage.data.weekIn, '9.00');
    assert.equal(walletPage.data.weekOut, '9.00', 'cancelled & refunded withdrawal must not inflate Out');
    const waitRow = walletPage.data.withdrawals.find((w) => w.id === 282);
    const doneRow = walletPage.data.withdrawals.find((w) => w.id === 278);
    assert.equal(waitRow.status, 'wait_confirm');
    assert.notEqual(waitRow.statusText, 'Paid out', 'WAIT_USER_CONFIRM must never display as Paid out');
    assert.equal(waitRow.canConfirm, true);
    assert.equal(waitRow.canCancel, true);
    assert.equal(doneRow.status, 'approved');
    await walletPage.confirmWithdraw({ currentTarget: { dataset: { id: 282 } } });
    assert.equal(confirmedId, 282);
    await walletPage.cancelWithdraw({ currentTarget: { dataset: { id: 282 } } });
    assert.equal(cancelledId, 282);
    // Unconfirmed prompt: choosing Return immediately cancels & returns balance
    cancelledId = null;
    global.wx.showModal = (opts) => opts.success && opts.success({ confirm: false });
    await walletPage.promptUnconfirmed({ id: 282, package_info: 'PKG123' }, '22.00');
    assert.equal(cancelledId, 282, 'Return button on unconfirmed modal must cancel & refund');
  } finally {
    walletApi.overview = origOverview;
    walletApi.confirmWithdrawal = origConfirmWd;
    walletApi.cancelWithdrawal = origCancelWd;
    global.wx.showModal = origShowModal;
  }

  // 2026-12-06: a new task keeps its whole text up to the server's BAD_TITLE limit (4000), like editTask; other titles stay short
  {
    const xp = require('../utils/xp-orders');
    const long = 'Laundry: bag at Building 2 Room 305, bring it back folded before 6pm please';
    assert.equal(xp.bodyOf({ category: 'task', title: long }).title, long, 'task title is not cut at 40');
    assert.equal(xp.bodyOf({ category: 'task', title: 'x'.repeat(4100) }).title.length, 4000);
    assert.equal(xp.bodyOf({ category: 'takeout', title: 'y'.repeat(60) }).title.length, 40);
  }

  console.log('Task refund/online/editTask and wallet net-out tests passed');  // 5. Oversized parcel maps cleanly between frontend 'oversized' and backend 'xlarge'
  const catalog = require('../utils/catalog');
  const oversizedBody = xpOrders.bodyOf({
    category: 'parcel',
    parcelSize: 'oversized',
    parcelItems: [{ size: 'oversized', code: '11', pickupPoint: '翰林妈妈驿站' }],
    station: '翰林妈妈驿站',
    dorm: 'D01',
    room: '301',
    phone: '13800138000',
  });
  assert.equal(oversizedBody.size, 'xlarge');
  assert.deepEqual(oversizedBody.size_items, { xlarge: 1 });

  const fromXlarge = xpOrders.toRequest({
    id: 2013,
    type: 'express',
    campus: 'sip',
    status: 'pending',
    payment_status: 'paid',
    reward: 1000,
    size: 'xlarge',
    size_items: { xlarge: 1 },
    pickup_location: '翰林妈妈驿站',
    delivery_location: 'D01 301',
    pickup_code: '11',
    publisher_id: 160,
  }, { defaultMine: true });
  assert.equal(fromXlarge.parcelSize, 'oversized');
  assert.equal(fromXlarge.big, 1);
  assert.equal(fromXlarge.small, 0);
  assert.equal(fromXlarge.parcelItems.length, 1);
  assert.equal(fromXlarge.parcelItems[0].size, 'oversized');
  assert.equal(catalog.sizeId(fromXlarge), 'oversized');
  assert.equal(catalog.label(fromXlarge), 'Extra large × 1');

  const fromXlargeOnlySize = xpOrders.toRequest({
    id: 2014,
    type: 'express',
    campus: 'sip',
    status: 'pending',
    payment_status: 'paid',
    reward: 1000,
    size: 'xlarge',
    pickup_location: '翰林妈妈驿站',
    delivery_location: 'D01 301',
    publisher_id: 160,
  }, { defaultMine: true });
  assert.equal(fromXlargeOnlySize.parcelSize, 'oversized');
  assert.equal(fromXlargeOnlySize.big, 1);
  assert.equal(fromXlargeOnlySize.parcelItems[0].size, 'oversized');

  console.log('Task refund/online/editTask, wallet net-out, and oversized parcel tests passed');
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
