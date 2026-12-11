const api = require('../../utils/api');
const tc = require('../../utils/taicang-campus');
const store = require('../../utils/store');

function isEn() {
  try { return (store.get() || {}).language === 'en'; } catch (_) { return false; }
}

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

const CN_OFFSET_MS = 8 * 3600 * 1000;

function isWithinBusinessHours(hoursStr, nowMs = Date.now()) {
  const raw = String(hoursStr || '').trim();
  if (!raw || /24\s*小时|全天/.test(raw)) return true;
  const cn = new Date(nowMs + CN_OFFSET_MS);
  const nowMin = cn.getUTCHours() * 60 + cn.getUTCMinutes();
  const segments = raw.split(/[,，、;；/]/).map(s => s.trim()).filter(Boolean);
  let matchedAny = false;
  for (const seg of segments) {
    const m = seg.match(/(\d{1,2})\s*[:：]\s*(\d{2})\s*[–—\-~～至]+\s*(?:至\s*)?(次日)?\s*(\d{1,2})\s*[:：]\s*(\d{2})/);
    if (!m) continue;
    matchedAny = true;
    const sh = Number(m[1]), sm = Number(m[2]), nextDay = !!m[3], eh = Number(m[4]), em = Number(m[5]);
    if (sh > 24 || sm > 59 || eh > 24 || em > 59) continue;
    const startMin = sh * 60 + sm;
    const endMin = eh * 60 + em;
    if (nextDay || endMin <= startMin) {
      if (nowMin >= startMin || nowMin < endMin) return true;
    } else {
      if (nowMin >= startMin && nowMin < endMin) return true;
    }
  }
  return matchedAny ? false : true;
}

function formatHoursEn(hoursStr) {
  const s = String(hoursStr || '').trim();
  if (!s) return '20:00–02:00 (+1d)';
  return s
    .replace(/24\s*小时|全天/g, 'Open 24h')
    .replace(/\s*[-–—~～至]+\s*(?:至\s*)?次日\s*(\d{1,2}:\d{2})/g, '–$1 (+1d)')
    .replace(/次日\s*/g, '+1d ')
    .replace(/至/g, '–');
}

function normalizeSpecGroups(raw) {
  return (Array.isArray(raw) ? raw : []).map(g => ({
    ...g,
    name: String((g && g.name) || ''),
    nameEn: String((g && (g.name_en || g.nameEn || g.name)) || ''),
    options: (Array.isArray(g && g.options) ? g.options : []).map(o => ({
      ...o,
      name: String((o && o.name) || ''),
      nameEn: String((o && (o.name_en || o.nameEn || o.name)) || ''),
      price_cents: Number(o && o.price_cents) || 0,
    })),
  }));
}

function normalizeShop(raw, nowMs = Date.now()) {
  if (!raw || typeof raw !== 'object') return null;
  const pack = Number(raw.packing_fee_cents) || 0;
  const hours = String(raw.business_hours || '');
  const hoursEn = String(raw.business_hours_en || '') || formatHoursEn(hours);
  const status = raw.status || 'open';
  const isOpen = typeof raw.is_open === 'boolean'
    ? raw.is_open
    : (status === 'open' && isWithinBusinessHours(hours, nowMs));
  const closedReason = String(raw.closed_reason || (status !== 'open' ? 'paused' : (!isOpen ? 'out_of_hours' : '')));
  const name = String(raw.name || '');
  const stallAddress = String(raw.stall_address || '');
  const intro = String(raw.intro || '');
  return {
    id: Number(raw.id) || 0,
    campus: raw.campus || 'sip',
    name,
    nameEn: String(raw.name_en || name),
    stallAddress,
    stallAddressEn: String(raw.stall_address_en || stallAddress),
    businessHours: hours,
    businessHoursEn: hoursEn,
    intro,
    introEn: raw.intro_en !== undefined ? String(raw.intro_en || '') : intro,
    cover: mediaUrl(raw.cover),
    packingFeeCents: pack,
    packingFeeYuan: (pack / 100).toFixed(2),
    categories: Array.isArray(raw.categories) ? raw.categories : [],
    categoriesEn: raw.categories_en && typeof raw.categories_en === 'object' ? raw.categories_en : {},
    shopOptions: normalizeSpecGroups(raw.shop_options),
    status,
    isOpen,
    closedReason,
    dishCount: Number(raw.dish_count) || 0,
    onSaleCount: Number(raw.on_sale_count) || 0,
  };
}

function normalizeDish(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const cents = Number(raw.price_cents) || 0;
  const name = String(raw.name || '');
  const description = String(raw.description || '');
  const category = String(raw.category || '');
  return {
    id: Number(raw.id) || 0,
    shopId: Number(raw.shop_id) || 0,
    category,
    categoryEn: String(raw.category_en || category),
    name,
    nameEn: String(raw.name_en || name),
    description,
    descriptionEn: raw.description_en !== undefined ? String(raw.description_en || '') : description,
    image: mediaUrl(raw.image),
    priceCents: cents,
    priceYuan: (cents / 100).toFixed(2),
    isFromPrice: !!raw.is_from_price,
    specGroups: normalizeSpecGroups(raw.spec_groups),
    status: raw.status || 'on_sale',
    onSale: raw.status === 'on_sale',
  };
}

function shopText(shop, zh) {
  if (!shop) return { name: '', address: '', hours: '', intro: '' };
  return {
    name: zh ? shop.name : (shop.nameEn || shop.name),
    address: zh ? (shop.stallAddress || '夜市摊位') : (shop.stallAddressEn || shop.stallAddress || 'Night market'),
    hours: zh ? (shop.businessHours || '20:00–次日02:00') : (shop.businessHoursEn || formatHoursEn(shop.businessHours)),
    intro: zh ? (shop.intro || '') : (shop.introEn || ''),
  };
}

// Plain open/close wording shared by the stall list and menu: "Open until 02:00" / "Opens 20:00".
function hoursOf(hours) {
  const t = String(hours || '').match(/\d{1,2}\s*[:：]\s*\d{2}/g) || [];
  const fix = x => x.replace(/\s/g, '').replace('：', ':').replace(/^(\d):/, '0$1:');
  return { open: t[0] ? fix(t[0]) : '', close: t[1] ? fix(t[1]) : '' };
}

function statusText(shop, zh) {
  if (!shop) return '';
  const raw = String(shop.businessHours || '');
  if (shop.isOpen) {
    if (/24\s*小时|全天/.test(raw)) return zh ? '24 小时营业' : 'Open 24h';
    const { close } = hoursOf(raw);
    return close ? (zh ? '营业至 ' + close : 'Open until ' + close) : (zh ? '营业中' : 'Open');
  }
  if (shop.closedReason === 'paused') return zh ? '今日休息' : 'Closed today';
  const { open } = hoursOf(raw);
  return open ? (zh ? open + ' 开门' : 'Opens ' + open) : (zh ? '休息中' : 'Closed');
}

// Notice for a closed stall, e.g. "Closed now. Opens 20:00. You can look at the menu and order once it opens."
function closedNote(shop, zh) {
  if (!shop) return '';
  const { open } = hoursOf(shop.businessHours);
  if (shop.closedReason === 'paused' || !open) {
    return zh ? '这家店今天休息。可以先看看菜单。' : 'This stall is closed today. You can still look at the menu.';
  }
  return zh
    ? '当前休息中，' + open + ' 开门。可以先看菜单，开门后再下单。'
    : 'Closed now. Opens ' + open + '. You can look at the menu and order once it opens.';
}

function dishText(dish, zh) {
  if (!dish) return { name: '', desc: '', category: '' };
  return {
    name: zh ? dish.name : (dish.nameEn || dish.name),
    desc: zh ? (dish.description || '') : (dish.descriptionEn || ''),
    category: zh ? (dish.category || '') : (dish.categoryEn || dish.category || ''),
  };
}

async function listShops(campus) {
  const c = tc.normalizeCampusId(campus || tc.currentCampus(), 'sip');
  const res = await api.get('/api/night-market/shops?campus=' + encodeURIComponent(c));
  if (!res || res.ok === false) {
    throw Error((!isEn() && res && res.message) || (isEn() ? 'Could not load night market stalls' : '加载夜市店铺失败'));
  }
  return (res.shops || []).map(normalizeShop).filter(Boolean);
}

async function getShopMenu(shopId) {
  const res = await api.get('/api/night-market/shops/' + encodeURIComponent(String(shopId)));
  if (!res || res.ok === false) {
    throw Error((!isEn() && res && res.message) || (isEn() ? 'Could not load stall menu' : '加载店铺菜单失败'));
  }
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
  isWithinBusinessHours,
  formatHoursEn,
  normalizeShop,
  normalizeDish,
  shopText,
  statusText,
  closedNote,
  dishText,
  listShops,
  getShopMenu,
  dishGroups,
  cartSummary,
  yuan,
};
