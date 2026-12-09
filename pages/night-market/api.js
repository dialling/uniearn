const api = require('../../utils/api');
const tc = require('../../utils/taicang-campus');

function mediaUrl(raw) {
  const u = String(raw || '').trim();
  if (!u) return '';
  if (/^(https?:|wxfile:|data:)/i.test(u)) return u;
  if (u.startsWith('/')) {
    let base = '';
    try { base = (require('../../utils/config') || {}).baseUrl || ''; } catch (_) {}
    if (!base) base = 'https://pararouter.cn';
    return base.replace(/\/+$/, '') + u;
  }
  return '';
}

function normalizeShop(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const pack = Number(raw.packing_fee_cents) || 0;
  return {
    id: Number(raw.id) || 0,
    campus: raw.campus || 'sip',
    name: String(raw.name || ''),
    stallAddress: String(raw.stall_address || ''),
    businessHours: String(raw.business_hours || ''),
    intro: String(raw.intro || ''),
    cover: mediaUrl(raw.cover),
    packingFeeCents: pack,
    packingFeeYuan: (pack / 100).toFixed(2),
    categories: Array.isArray(raw.categories) ? raw.categories : [],
    shopOptions: Array.isArray(raw.shop_options) ? raw.shop_options : [],
    status: raw.status || 'open',
    isOpen: raw.status === 'open',
    dishCount: Number(raw.dish_count) || 0,
    onSaleCount: Number(raw.on_sale_count) || 0,
  };
}

function normalizeDish(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const cents = Number(raw.price_cents) || 0;
  const specGroups = Array.isArray(raw.spec_groups) ? raw.spec_groups : [];
  return {
    id: Number(raw.id) || 0,
    shopId: Number(raw.shop_id) || 0,
    category: String(raw.category || ''),
    name: String(raw.name || ''),
    description: String(raw.description || ''),
    image: mediaUrl(raw.image),
    priceCents: cents,
    priceYuan: (cents / 100).toFixed(2),
    isFromPrice: !!raw.is_from_price,
    specGroups,
    status: raw.status || 'on_sale',
    onSale: raw.status === 'on_sale',
  };
}

async function listShops(campus) {
  const c = tc.normalizeCampusId(campus || tc.currentCampus(), 'sip');
  const res = await api.get('/api/night-market/shops?campus=' + encodeURIComponent(c));
  if (!res || res.ok === false) throw Error((res && res.message) || '加载夜市店铺失败');
  return (res.shops || []).map(normalizeShop).filter(Boolean);
}

async function getShopMenu(shopId) {
  const res = await api.get('/api/night-market/shops/' + encodeURIComponent(String(shopId)));
  if (!res || res.ok === false) throw Error((res && res.message) || '加载店铺菜单失败');
  return {
    shop: normalizeShop(res.shop),
    dishes: (res.dishes || []).map(normalizeDish).filter(Boolean),
  };
}

function dishGroups(shop, dish) {
  return [...((shop && shop.shopOptions) || []), ...((dish && dish.specGroups) || [])];
}

function yuan(cents) {
  return (Math.max(0, Math.round(Number(cents) || 0)) / 100).toFixed(2);
}

function cartSummary(cart, shop) {
  const items = Array.isArray(cart) ? cart.filter(x => Number(x.qty) > 0) : [];
  const itemCount = items.reduce((n, x) => n + Number(x.qty || 0), 0);
  const foodCents = items.reduce((n, x) => n + Math.round(Number(x.priceCents || 0)) * Number(x.qty || 0), 0);
  const packingFeeCents = itemCount > 0 ? Math.max(0, Math.round(Number(shop && shop.packingFeeCents) || 0)) : 0;
  const advanceCents = foodCents + packingFeeCents;
  return {
    itemCount,
    foodCents,
    foodYuan: yuan(foodCents),
    packingFeeCents,
    packingFeeYuan: yuan(packingFeeCents),
    advanceCents,
    advanceYuan: yuan(advanceCents),
  };
}

module.exports = {
  mediaUrl,
  normalizeShop,
  normalizeDish,
  listShops,
  getShopMenu,
  dishGroups,
  cartSummary,
  yuan,
};
