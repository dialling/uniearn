// 优惠券：REST 拉取后写进 store.rewards，页面仍然是原来的渲染逻辑。
const api = require('./api'), store = require('./store');
async function load() {
  // 没登录时服务端会回 401，直接跳过，别在启动日志里刷红字
  if (!require('./util').getToken()) return [];
  try {
    const [all, avail] = await Promise.all([api.get('/api/coupons'), api.get('/api/coupons/available').catch(() => null)]);
    const rows = (all && all.list) || [];
    const usable = avail ? new Set(((avail.list || avail.coupons) || []).map(c => c.id)) : null;
    const coupons = rows.map(c => {
      const isUsable = usable ? usable.has(c.id) : (c.status === 'available' || c.status === 'unused');
      const isPct = c.discount_type === 'percentage';
      const pct = isPct ? Math.round(100 - (Number(c.pay_rate_bps) || 10000) / 100) : 0;
      const max = isPct
        ? (Number(c.max_discount_cents) > 0 ? Number(c.max_discount_cents) / 100 : 999)
        : (Number(c.discount_cents || c.max_discount_cents || 0) || 0) / 100;
      const rawTitle = c.title || c.name || 'Coupon';
      return {
      id: c.id,
      title: rawTitle,
      titleZh: c.title_zh || c.name || c.title || '优惠券',
      kind: isPct ? 'deliveryPercent' : (c.scope === 'order' ? 'amount' : 'delivery'),
      // 服务端返回 pay_rate_bps（用户实付比例，1 = 几乎免单），页面要的是「折扣百分比」
      percent: pct,
      max,
      stored: false,
      balance: 0,
      expiresAt: c.expires_at ? Date.parse(c.expires_at) : null,
      usable: isUsable,
      status: c.status || (isUsable ? 'available' : 'expired'),
      description: c.description || '',
      short: rawTitle
    };
    });
    store.update(s => { s.rewards = { ...(s.rewards || {}), coupons, couponHistory: coupons }; });
    return coupons;
  } catch (e) { return []; }
}
module.exports = { load };
