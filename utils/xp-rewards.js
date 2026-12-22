// 优惠券：REST 拉取后写进 store.rewards，页面仍然是原来的渲染逻辑。
const api = require('./api'), store = require('./store');
async function load() {
  // 没登录时服务端会回 401，直接跳过，别在启动日志里刷红字
  if (!require('./util').getToken()) return [];
  try {
    const all = await api.get('/api/coupons');
    const rows = (all && all.list) || [];
    const coupons = rows.map(c => {
      const isUsable = c.status === 'available' || c.status === 'unused' || (!c.status && !c.used_at);
      const isPct = c.discount_type === 'percentage';
      const pct = isPct ? Math.round(100 - (Number(c.pay_rate_bps) || 10000) / 100) : 0;
      const max = isPct
        ? (Number(c.max_discount_cents) > 0 ? Number(c.max_discount_cents) / 100 : 20)
        : (Number(c.discount_cents || c.max_discount_cents || 0) || 0) / 100;
      const rawTitle = c.title || c.name || 'Coupon';
      return {
      id: String(c.id),
      title: rawTitle,
      titleZh: c.title_zh || c.name || c.title || '优惠券',
      kind: isPct ? 'deliveryPercent' : (c.scope === 'order' ? 'amount' : 'delivery'),
      // 服务端返回 pay_rate_bps（用户实付比例，1 = 几乎免单），页面要的是「折扣百分比」
      percent: pct,
      max,
      stored: false,
      balance: 0,
      expiresAt: c.expires_at ? Date.parse(String(c.expires_at).replace(' ', 'T')) || null : null,
      usable: isUsable,
      status: c.status || (isUsable ? 'available' : 'expired'),
      description: c.description || '',
      short: rawTitle
    };
    });
    const rawCampaigns = Array.isArray(all && all.campaigns) ? all.campaigns : null;
    const campaigns = rawCampaigns ? rawCampaigns.map(c => {
      const isPct = c.discount_type === 'percentage';
      const pct = isPct ? Math.round(100 - (Number(c.pay_rate_bps) || 10000) / 100) : 0;
      const val = isPct ? (pct + '% off') : ('¥' + ((Number(c.discount_cents) || 0) / 100).toFixed(2));
      const valZh = isPct ? (((100 - pct) / 10).toFixed(1).replace(/\.0$/, '') + '折') : ('立减 ¥' + ((Number(c.discount_cents) || 0) / 100).toFixed(2));
      return {
        id: String(c.id),
        title: c.name || val,
        titleZh: c.name || valZh,
        description: c.description || val,
        descriptionZh: c.description || valZh,
        start: c.starts_at || '',
        end: c.expires_at || '',
        eligible: !c.claimed,
        collected: !!c.claimed,
      };
    }) : undefined;
    store.update(s => { s.rewards = { ...(s.rewards || {}), coupons, couponHistory: coupons, ...(campaigns ? { campaigns } : {}) }; });
    return coupons;
  } catch (e) { return []; }
}
module.exports = { load };
