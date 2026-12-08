// 2026-12-08 (user): Shopping → Buy for me (Group buy is coming soon). The student picks the kind of shop, writes a short
// list with how many of each, says about how much the items cost, and picks their door (the Trash run / Laundry address).
// Money: the order's price is only the runner fee. The runner pays at the shop first and is paid back for the items by the
// receipt at handover (the server has no item-money field yet; README rule 4: no client workaround, so it stays outside).
// No new order fields: the list, shop and estimate travel in the title, the door as dorm/room like Laundry.
const enabled = serviceId => serviceId === 'market';
const SHOPS = [
  ['campus', '校内超市', 'Campus shop'],
  ['store', '便利店', 'Convenience store'],
  ['super', '大超市', 'Supermarket'],
  ['pharmacy', '药店', 'Pharmacy']
];
const MAX_ITEMS = 10, MAX_QTY = 20, EST_MAX = 300, BIG = 100, MAX_PHOTOS = 3;
const cleanName = s => String(s || '').replace(/\s+/g, ' ').trim().slice(0, 30);
const cleanQty = q => Math.max(1, Math.min(MAX_QTY, Math.floor(Number(q) || 1)));

function shops(sel, zh) { return SHOPS.map(([id, z, e]) => ({ id, label: zh ? z : e, on: id === sel })); }
function shopLabel(id, zh) { const s = SHOPS.find(x => x[0] === id); return s ? (zh ? s[1] : s[2]) : ''; }
// the rows the student filled in (empty rows are left out)
// 2026-12-08 (user): a row may have a photo of the product (up to 3 in all); a photo without a name is not sent
function items(list) { let n = 0; return (list || []).map(x => ({ name: cleanName(x && x.name), qty: cleanQty(x && x.qty), photo: x && x.photo ? String(x.photo) : '' })).filter(x => x.name).slice(0, MAX_ITEMS).map(x => x.photo && n < MAX_PHOTOS ? { ...x, pic: ++n } : { ...x, photo: '', pic: 0 }); }
// the estimate: whole or .5 yuan up to ¥300; anything else is not valid
function est(v) { const s = String(v == null ? '' : v).trim(); if (!s) return 0; const n = Number(s); return Number.isFinite(n) && n > 0 && n <= EST_MAX && Math.abs(Math.round(n * 100) - n * 100) < 1e-6 ? n : -1; }
const money = n => { const s = (Math.round(n * 100) / 100).toFixed(2); return s.endsWith('.00') ? s.slice(0, -3) : s; };

function title(sel, zh) {
  const list = items(sel && sel.items), e = est(sel && sel.est), shop = shopLabel(sel && sel.shop, zh);
  if (!shop || !list.length || e <= 0) return '';
  const name = cleanName(sel.shopName), where = name ? (zh ? shop + '（' + name + '）' : shop + ' (' + name + ')') : shop;
  const what = list.map(x => x.name + ' ×' + x.qty + (x.pic ? (zh ? '（图' + x.pic + '）' : ' (photo ' + x.pic + ')') : '')).join(zh ? '、' : ', ');
  return zh ? '帮我买 · ' + where + '：' + what + ' · 商品约 ¥' + money(e) + '，按小票结算'
    : 'Buy for me · ' + where + ': ' + what + ' · items about ¥' + money(e) + ', paid back by receipt';
}
function missing(sel, hasDoor, zh) {
  if (!shopLabel(sel && sel.shop, zh)) return zh ? '选一种商店' : 'Choose a kind of shop';
  if (!items(sel.items).length) return zh ? '写下要买什么' : 'Add something to buy';
  const e = est(sel.est);
  if (e < 0) return zh ? '商品金额在 ¥1–' + EST_MAX + ' 之间' : 'Items must cost ¥1–' + EST_MAX;
  if (!e) return zh ? '写下商品大概多少钱' : 'Say about how much the items cost';
  if (!hasDoor) return zh ? '先添加宿舍地址' : 'Add your dorm address';
  return '';
}
module.exports = { enabled, SHOPS, MAX_ITEMS, MAX_QTY, EST_MAX, BIG, MAX_PHOTOS, shops, shopLabel, items, est, title, missing, money };
