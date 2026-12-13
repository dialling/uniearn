// 2026-12-08 (user): Shopping → Buy for me (Group buy is coming soon).
// Money, option C (user chose it 2026-12-08): the student sets "spend up to ¥X" and pays it with the runner fee when posting;
// the runner pays at the shop with their own money, then finishes with a photo of the receipt and the receipt total; on
// confirm the runner should get the receipt total + the fee and the student the rest back.
// SERVER STILL NEEDED (README rule 4): the server pays the whole order price to the runner and cannot refund the unspent part
// yet. Until it can, the receipt total travels in the runner's completion note and the refund is only shown, not made.
// No new order fields: shop, list, limit and the sold-out rule travel in the title; the door as dorm/room like Laundry.
const enabled = serviceId => serviceId === 'market';
// 2026-12-08 (user): first the kind of shop, then a named shop from the list; the name box stays editable so any
// other shop can be typed. Convenience stores: the two chains and the one supermarket. Campus shops: places that sell
// takeaway on campus.
const KINDS = [
  ['store', '便利店', 'Convenience store', [['seven', '7-11', '7-Eleven'], ['family', '全家', 'FamilyMart'], ['super', '世纪华联', 'Century Hualian']]],
  ['campus', '校内商店', 'Campus shop', [['molly', '茉莉奶白', 'Molly Tea'], ['mcd', '麦当劳', "McDonald's"]]]
];
const KIND_ICON = { store: 'snacks', campus: 'takeout' };
const MARK = { seven: ['7', 'g'], family: ['F', 'b'], super: ['H', 'o'], molly: ['M', 'g'], mcd: ['M', 'y'] };
// 2026-12-13 (user): listed shops show their logo; a typed shop keeps its letter. Molly Tea: the black flower is
// the user's choice (2026-12-13), knowing Louis Vuitton won a first trademark ruling against it in July 2026
const LOGO = { seven: 'seven', family: 'family', super: 'hualian', molly: 'molly', mcd: 'mcd' };
const logo = id => LOGO[id] ? '/assets/shops/' + LOGO[id] + '.svg' : '';
const SHOPS = KINDS.reduce((all, k) => all.concat(k[3]), []);
// what the runner does if something is sold out
const SOLD_OUT = [
  ['skip', '不买', 'skip it'],
  ['similar', '买类似的', 'similar is fine'],
  ['ask', '问我', 'message me']
];
const MAX_ITEMS = 10, MAX_QTY = 20, LIMIT_MAX = 300, BIG = 100, MAX_PHOTOS = 3;
const cleanName = s => String(s || '').replace(/[,，、·]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 30);
const cleanQty = q => Math.max(1, Math.min(MAX_QTY, Math.floor(Number(q) || 1)));
const money = n => { const s = (Math.round(n * 100) / 100).toFixed(2); return s.endsWith('.00') ? s.slice(0, -3) : s; };
const cents = n => Math.round(Number(n) * 100);

function kinds(sel, zh) { return KINDS.map(([id, z, e]) => ({ id, label: zh ? z : e, icon: KIND_ICON[id], on: id === sel })); }
// the named shops of one kind; a chip is on while the name box says its name (in either language)
function shops(kind, name, zh) { const k = KINDS.find(x => x[0] === kind), n = shopName(name).toLowerCase(); return k ? k[3].map(([id, z, e]) => ({ id, label: zh ? z : e, mark: MARK[id][0], tint: MARK[id][1], logo: logo(id), on: !!n && (n === z.toLowerCase() || n === e.toLowerCase()) })) : []; }
function shopLabel(id, zh) { const s = SHOPS.find(x => x[0] === id); return s ? (zh ? s[1] : s[2]) : ''; }
// what the student typed, safe for the title (no list separators or colons); a known shop shows in the reader's language
function shopName(v) { return String(v || '').replace(/[,，、·:：]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 20); }
function known(name) { const n = shopName(name).toLowerCase(); return n ? SHOPS.find(x => n === x[1].toLowerCase() || n === x[2].toLowerCase()) : null; }
function badge(name, kind, zh) {
  const n = shopName(name); if (!n) return null;
  const k = known(n), kd = KINDS.find(x => k ? x[3].some(s => s[0] === k[0]) : x[0] === kind);
  return { mark: k ? MARK[k[0]][0] : n.charAt(0).toUpperCase(), tint: k ? MARK[k[0]][1] : 'b', logo: k ? logo(k[0]) : '', label: k ? (zh ? k[1] : k[2]) : n, kind: kd ? (zh ? kd[1] : kd[2]) : '' };
}
const pickShop = (sel, zh) => { const n = shopName(sel && sel.shopName), k = known(n); return k ? (zh ? k[1] : k[2]) : n || shopLabel(sel && sel.shop, zh); };
function soldOuts(sel, zh) { return SOLD_OUT.map(([id, z, e]) => ({ id, label: zh ? z : e.charAt(0).toUpperCase() + e.slice(1), on: id === sel })); }
function soldOutLabel(id, zh) { const s = SOLD_OUT.find(x => x[0] === id); return s ? (zh ? s[1] : s[2]) : ''; }
// the rows the student filled in (empty rows are left out); a row may have a photo, up to 3 in all
function items(list) { let n = 0; return (list || []).map(x => ({ name: cleanName(x && x.name), qty: cleanQty(x && x.qty), photo: x && x.photo ? String(x.photo) : '' })).filter(x => x.name).slice(0, MAX_ITEMS).map(x => x.photo && n < MAX_PHOTOS ? { ...x, pic: ++n } : { ...x, photo: '', pic: 0 }); }
// a yuan amount from ¥1 to ¥300 with up to 2 decimals; '' → 0, anything else → -1
function amount(v, max) { const s = String(v == null ? '' : v).trim(); if (!s) return 0; const n = Number(s); return Number.isFinite(n) && n >= 1 && n <= (max || LIMIT_MAX) && Math.abs(Math.round(n * 100) - n * 100) < 1e-6 ? n : -1; }
const limit = v => amount(v, LIMIT_MAX);

// 2026-12-13 (user): Already ordered. The student ordered and paid in the shop's app; the runner only picks it up, so there
// is no spend limit, sold-out rule or receipt. The pickup number never goes in the title (the Jobs hall is public); it
// travels as pickup_code, like a parcel's code.
const code = v => String(v == null ? '' : v).replace(/[,，、\s]+/g, ' ').trim().slice(0, 20);
const isPaid = t => HEAD.test(String(t || '')) && /\s·\s(?:already ordered|已下单)\s*$/.test(String(t || ''));

function title(sel, zh) {
  const list = items(sel && sel.items), l = limit(sel && sel.limit), shop = pickShop(sel, zh), rule = soldOutLabel((sel && sel.soldOut) || 'skip', zh);
  const paid = !!(sel && sel.paid);
  if (!shop || !list.length || (paid ? !code(sel.code) : l <= 0)) return '';
  const where = shop;
  const what = list.map(x => x.name + ' ×' + x.qty + (x.pic ? (zh ? '（图' + x.pic + '）' : ' (photo ' + x.pic + ')') : '')).join(zh ? '、' : ', ');
  if (paid) return jobName(true, zh) + ' · ' + where + (zh ? '：' : ': ') + what + (zh ? ' · 已下单' : ' · already ordered');
  return zh ? '帮我买 · ' + where + '：' + what + ' · 最多花 ¥' + money(l) + ' · 缺货：' + rule
    : 'Buy for me · ' + where + ': ' + what + ' · spend up to ¥' + money(l) + ' · if sold out: ' + rule;
}
function missing(sel, hasDoor, zh) {
  if (!pickShop(sel, zh)) return zh ? '选一家店，或写店名' : 'Choose or type a shop';
  if (!items(sel.items).length) return sel.paid ? (zh ? '写下你点了什么' : 'Add what you ordered') : (zh ? '写下要买什么' : 'Add something to buy');
  if (sel.paid) return !code(sel.code) ? (zh ? '写下取餐号' : 'Add the pickup number') : hasDoor ? '' : (zh ? '先添加宿舍地址' : 'Add your dorm address');
  const l = limit(sel.limit);
  if (l < 0) return zh ? '最多花 ¥1–' + LIMIT_MAX : 'Spend limit must be ¥1–' + LIMIT_MAX;
  if (!l) return zh ? '写下最多花多少钱' : 'Set how much they can spend';
  if (!hasDoor) return zh ? '先添加宿舍地址' : 'Add your dorm address';
  return '';
}

// reading a Buy for me order back (either language), for the runner and the student
const HEAD = /^\s*(?:Buy for me|Pick up for me|帮我买|帮我取)\s*·\s*/;
// 2026-12-13 (user): when the student already ordered, the job is called Pick up for me; the runner buys nothing
const jobName = (paid, zh) => paid ? (zh ? '帮我取' : 'Pick up for me') : (zh ? '帮我买' : 'Buy for me');
const isBuy = t => isPaid(t) || (HEAD.test(String(t || '')) && /(?:spend up to|最多花) ¥\d/.test(String(t || '')));
function parse(t, zh, reward) {
  const s = String(t || '');
  if (!isBuy(s)) return null;
  const body = s.replace(HEAD, '');
  const paid = isPaid(s);
  const m = paid ? body.match(/^(.*?)(?::|：)\s?(.*?)\s·\s(?:already ordered|已下单)\s*$/) : body.match(/^(.*?)(?::|：)\s?(.*?)\s·\s(?:spend up to|最多花) ¥([\d.]+)(?:\s·\s(?:if sold out: |缺货：)(.*))?$/);
  if (!m) return null;
  const shopText = m[1].trim(), l = paid ? 0 : Number(m[3]) || 0;
  const list = m[2].split(/, |、/).map(x => { const r = x.match(/^(.*?) ×(\d+)(?: \(photo (\d)\)|（图(\d)）)?$/); return r ? { name: r[1], qty: Number(r[2]), pic: Number(r[3] || r[4] || 0) } : { name: x, qty: 1, pic: 0 }; }).filter(x => x.name);
  const shopId = (SHOPS.find(x => shopText.startsWith(x[1]) || shopText.startsWith(x[2])) || [])[0] || '';
  const extra = shopId ? shopText.replace(SHOPS.find(x => x[0] === shopId)[1], '').replace(SHOPS.find(x => x[0] === shopId)[2], '').replace(/^\s*[(（]|[)）]\s*$/g, '').trim() : '';
  const ruleId = (SOLD_OUT.find(x => (m[4] || '').trim() === x[1] || (m[4] || '').trim() === x[2]) || SOLD_OUT[0])[0];
  const fee = Number.isFinite(Number(reward)) ? Math.max(0, (cents(reward) - cents(l)) / 100) : 0;
  return {
    shop: shopId ? shopLabel(shopId, zh) + (extra ? (zh ? '（' + extra + '）' : ' (' + extra + ')') : '') : shopText,
    items: list.map((x, i) => ({ ...x, id: i, picText: x.pic ? (zh ? '图' + x.pic : 'Photo ' + x.pic) : '' })),
    count: list.reduce((n, x) => n + x.qty, 0),
    limit: l, limitText: money(l), fee, feeText: money(fee),
    paid, name: jobName(paid, zh), soldOut: paid ? '' : ruleId, soldOutText: paid ? '' : soldOutLabel(ruleId, zh)
  };
}

// the runner's receipt total travels at the start of the completion note
const RECEIPT = /^(?:小票金额|Receipt total) ¥([\d.]+)/;
function receiptNote(total, memo, zh) { const m = String(memo || '').trim(); return (zh ? '小票金额 ¥' : 'Receipt total ¥') + money(total) + (m ? '\n' + m : ''); }
function readReceipt(note) { const m = String(note || '').match(RECEIPT); return m ? Number(m[1]) : 0; }
// what the money looks like once the receipt is in
function settle(info, receipt) {
  if (!info || !(receipt > 0)) return null;
  const spent = Math.min(cents(receipt), cents(info.limit)), back = cents(info.limit) - spent, runner = spent + cents(info.fee);
  return { spentText: money(spent / 100), backText: money(back / 100), back: back > 0, runnerText: money(runner / 100) };
}
module.exports = { enabled, KINDS, SHOPS, kinds, shopName, badge, SOLD_OUT, MAX_ITEMS, MAX_QTY, LIMIT_MAX, BIG, MAX_PHOTOS, shops, shopLabel, soldOuts, soldOutLabel, items, amount, limit, title, missing, code, isPaid, isBuy, parse, receiptNote, readReceipt, settle, money };
