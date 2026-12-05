const assert = require('node:assert/strict');

(async () => {
  const requests = [];
  let paymentCalls = 0;
  let couponsReloads = 0;

  global.wx = {
    getStorageSync: (k) => (k === 'token' ? 'tok-123' : k === 'user' ? { id: 160 } : null),
    setStorageSync: () => {},
    requestPayment(opts) {
      paymentCalls++;
      opts.success && opts.success({});
    },
    request({ url, method, data, success }) {
      const path = String(url).replace(/^https?:\/\/[^/]+/, '');
      requests.push({ path, method, data });
      if (path === '/api/coupons' && method === 'GET') {
        couponsReloads++;
        return success({
          statusCode: 200,
          data: {
            ok: true,
            list: [
              { id: 45, name: '8 折券', discount_type: 'percentage', pay_rate_bps: 8000, max_discount_cents: 0, status: 'available' },
            ],
          },
        });
      }
      if (path === '/api/orders' && method === 'POST') {
        const discount = data.user_coupon_id === 45 ? 60 : 0;
        return success({
          statusCode: 200,
          data: {
            ok: true,
            order: {
              id: 901,
              type: data.type || 'food',
              status: 'pending',
              payment_status: 'unpaid',
              reward: 300,
              coupon_discount_cents: discount,
              coupon_name: discount ? '8 折券' : '',
              pay_amount_cents: 300 - discount,
              pickup_location: data.pickup_location || '北门外卖柜',
              delivery_location: data.delivery_location || 'D01 201',
              created_at: '2026-12-02 11:30:00',
            },
          },
        });
      }
      if (path === '/api/pay/prepay' && method === 'POST') {
        return success({
          statusCode: 200,
          data: { ok: true, order_id: data.order_id, pay: { timeStamp: '1', nonceStr: 'n', package: 'prepay_id=p', signType: 'RSA', paySign: 's' } },
        });
      }
      if (path.startsWith('/api/pay/status/') || path.startsWith('/api/orders/901')) {
        return success({
          statusCode: 200,
          data: {
            ok: true,
            order: {
              id: 901, type: 'food', status: 'pending', payment_status: 'paid',
              reward: 300, coupon_discount_cents: 60, coupon_name: '8 折券', pay_amount_cents: 240,
            },
          },
        });
      }
      if (path.startsWith('/api/orders/mine')) {
        return success({ statusCode: 200, data: { ok: true, published: [], accepted: [] } });
      }
      return success({ statusCode: 200, data: { ok: true } });
    },
  };
  global.getApp = () => ({ globalData: {} });

  const xpRewards = require('../utils/xp-rewards');
  const rewards = require('../utils/rewards');
  const xpOrders = require('../utils/xp-orders');
  const workflow = require('../utils/workflow');

  // 1. Coupon loading normalizes numeric ID to string and matches both string & number in rewards.quote()
  const coupons = await xpRewards.load();
  assert.equal(coupons[0].id, '45');
  assert.equal(rewards.quote('45', 3, 0).discount, '0.60');
  assert.equal(rewards.quote(45, 3, 0).discount, '0.60');
  assert.equal(rewards.quote('', 3, 0).discount, '0.00');
  assert.equal(rewards.quote(null, 3, 0).couponId, '45');

  // 2. act('create', { data, couponId: '45' }) sends user_coupon_id: 45 to POST /api/orders
  const reloadsBefore = couponsReloads;
  const created = await xpOrders.act('create', {
    data: {
      category: 'takeout',
      price: 3,
      bags: 1,
      pickupPoint: '北门外卖柜',
      dorm: 'D01',
      room: '201',
      area: 'wenyuan',
      phone: '13800138000',
    },
    couponId: '45',
    tripId: '',
  });
  const postOrder = requests.find((r) => r.path === '/api/orders' && r.method === 'POST');
  assert.ok(postOrder, 'POST /api/orders must be called');
  assert.equal(postOrder.data.user_coupon_id, 45, 'user_coupon_id must be forwarded as positive integer');
  assert.equal(paymentCalls, 1, 'wx.requestPayment must be triggered');
  assert.equal(created.request.discount, '0.60');
  assert.equal(created.request.couponTitle, '8 折券');
  assert.equal(workflow.total({ ...created.request, serviceFee: 0 }), 2.4);
  assert.ok(couponsReloads > reloadsBefore, 'Coupons must reload after creating an order with a coupon');

  // 3. Creating without a coupon omits user_coupon_id
  requests.length = 0;
  await xpOrders.act('create', {
    data: { category: 'takeout', price: 3, bags: 1, pickupPoint: '北门外卖柜', dorm: 'D01', room: '201', area: 'wenyuan', phone: '13800138000' },
    couponId: '',
  });
  const postNoCoupon = requests.find((r) => r.path === '/api/orders' && r.method === 'POST');
  assert.equal(postNoCoupon.data.user_coupon_id, undefined, 'No coupon should omit user_coupon_id');

  console.log('XP coupon checkout: user_coupon_id forwarding, string/number ID matching, discount display and coupon refresh passed.');
})().catch((e) => { console.error(e); process.exitCode = 1; });
