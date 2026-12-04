const assert = require('node:assert/strict');

const storage = {};
global.wx = {
  getStorageSync: (k) => (Object.prototype.hasOwnProperty.call(storage, k) ? storage[k] : ''),
  setStorageSync: (k, v) => { storage[k] = v; },
  removeStorageSync: (k) => { delete storage[k]; },
  showToast: () => {},
  showModal: (o) => o.success && o.success({ confirm: true }),
  setNavigationBarTitle: () => {},
};

let pageDef = null;
global.Page = (def) => { pageDef = def; };

(async () => {
  const store = require('../utils/store');
  const api = require('../utils/api');
  const util = require('../utils/util');
  const xpOrders = require('../utils/xp-orders');

  store.reset();
  util.setAuth('tok-fb', { id: 160, nickname: 'Guitar', campus: 'taicang' });
  store.update((s) => {
    s.language = 'en';
    s.profile = { ...s.profile, accountId: '160', campusId: 'taicang' };
    s.requests = [{
      id: 'xp-1546', xpId: 1546, campusId: 'taicang', category: 'takeout', status: 'collected',
      isMine: false, isRunner: true, pickupPoint: '西交利物浦太仓校区D栋图书馆门口美团外卖柜',
      dorm: '1号楼', room: '1009', small: 1, big: 0, reward: 3, codes: [''], collected: [''],
    }];
    s.supportTickets = [{ id: 'cs', orderId: null, messages: [{ id: 1, text: 'hi cs', mine: true, at: 1000 }] }];
  });

  const calls = [];
  const origGet = api.get;
  const origPost = api.post;
  let ticketMessages = [];
  let ticketStatus = 'open';
  api.post = async (url, body) => {
    calls.push({ method: 'POST', url, body });
    if (url === '/api/reports/order-feedback/1546') {
      ticketMessages.push({ id: ticketMessages.length + 1, direction: 'user', content: body.content, image: body.image || '', created_at: '2026-12-04 15:20:00' });
      return { ok: true, id: 18 };
    }
    if (url === '/api/reports/order-feedback/1546/read') return { ok: true };
    if (url === '/api/reports/order-feedback/1546/resolve') { ticketStatus = 'handled'; return { ok: true, confirm: false }; }
    return { ok: true };
  };
  api.get = async (url) => {
    calls.push({ method: 'GET', url });
    if (url.startsWith('/api/reports/order-feedback')) {
      return {
        ok: true,
        tickets: [{ id: 18, order_id: 1546, reason_key: 'Customer not responding', status: ticketStatus, created_at: '2026-12-04 15:20:00', messages: ticketMessages }],
        unread: [],
        active: ticketStatus === 'open' ? [{ order_id: 1546, mine: true, reason_key: 'Customer not responding', holds_settlement: false }] : [],
      };
    }
    if (url === '/api/cs/messages') return { ok: true, list: [{ id: 1, direction: 'user', content: 'hi cs', created_at: '2026-12-04 15:00:00' }] };
    return { ok: true, list: [] };
  };

  try {
    // 1. Submit order feedback goes to /api/reports/order-feedback/:id (never legacy /api/reports)
    await xpOrders.act('orderFeedbackSubmit', { id: 'xp-1546', reason: 'Customer not responding', note: 'Test report', photo: '' });
    assert.equal(calls.some((c) => c.url === '/api/reports'), false, 'must not call legacy /api/reports');
    assert.equal(calls.some((c) => c.method === 'POST' && c.url === '/api/reports/order-feedback/1546'), true);
    assert.equal(calls.some((c) => c.method === 'GET' && c.url === '/api/reports/order-feedback?order_id=1546'), true);

    // 2. Store has BOTH general CS ticket and the order feedback ticket with message
    const orderTicket = store.get().supportTickets.find((t) => t.orderId === 'xp-1546');
    assert.ok(orderTicket, 'order feedback ticket must be stored');
    assert.equal(orderTicket.messages.length, 1);
    assert.equal(orderTicket.messages[0].text, 'Test report');
    assert.equal(store.get().requests[0].feedbackOpen, true);
    assert.equal(store.get().requests[0].canResolveFeedback, true);

    // 3. loadSupport must NOT wipe out order feedback tickets
    await xpOrders.loadSupport();
    assert.ok(store.get().supportTickets.find((t) => t.orderId === 'xp-1546'), 'loadSupport must preserve order feedback tickets');

    // 4. order-feedback page displays sentAny=true and messages immediately
    delete require.cache[require.resolve('../pages/order-feedback/index')];
    require('../pages/order-feedback/index');
    const page = { ...pageDef, data: structuredClone(pageDef.data), setData(p) { Object.assign(this.data, p); } };
    page.onLoad({ id: 'xp-1546' });
    page.refresh();
    assert.equal(page.data.sentAny, true, 'page must show that user already reported');
    assert.equal(page.data.messages.length, 1);
    assert.equal(page.data.canResolve, true);

    // 5. Follow-up message appends cleanly without duplicate error
    await xpOrders.act('orderFeedbackSubmit', { id: 'xp-1546', reason: '', note: 'Still waiting', photo: '' });
    page.refresh();
    assert.equal(page.data.messages.length, 2);

    // 6. Resolving feedback closes the open report
    await xpOrders.act('orderFeedbackResolve', { id: 'xp-1546' });
    assert.equal(calls.some((c) => c.method === 'POST' && c.url === '/api/reports/order-feedback/1546/resolve'), true);
    assert.equal(store.get().requests[0].feedbackOpen, false);
  } finally {
    api.get = origGet;
    api.post = origPost;
  }

  console.log('XP order feedback: threaded submit, reload, follow-up, loadSupport preservation, and resolve passed');
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
