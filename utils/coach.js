'use strict';
// 2026-11-21: Post sheet tip titles use the cards' own names (我需要！发布代取 / 其他需求 / 我顺路！发起行程).
// 2026-11-16: first-time tips. One short spotlight (1–3 steps) the first time someone uses a screen, then never again.
// Same look as the Jobs page app guide. "Replay the app guide" (Me › Yuni) resets them.
// target: an element in the screen that holds the tip; "component >>> element" looks inside a component.
const store = require('./store');
const TIPS = {
  post: [
    { target: '#csPickup', pose: 'go', fixed: true, zh: ['我需要！发布代取', '门口的外卖、驿站的快递，跑手帮你送到宿舍。'], en: ['Post a pick-up', 'Food at the gate or a parcel at the station. A runner brings it to your door.'] },
    { target: '#csTask', pose: 'think', fixed: true, zh: ['其他需求', '其他校园小事也可以，时间和价格你来定。'], en: ['Post any task', 'Anything else on campus. You set the time and the price.'] },
    { target: '#csTrip', pose: 'party', fixed: true, zh: ['我顺路！发起行程', '本来就要去？分享路线，顺路帮同学带东西赚零花钱。'], en: ['Start a trip!', 'Going anyway? Share your route and earn by bringing classmatesʼ orders.'] }
  ],
  // 2026-11-17: only the parts people get wrong. Posting is obvious, so no step points at the post button.
  trip: [
    { target: '#tsOther', pose: 'look', zh: ['还想去哪里？', '去超市、便利店或其他商店？选择「其他」，填写出发地、途经地点和目的地，让同路的同学把订单加入你的行程。'], en: ['Where else are you heading?', 'Heading to a supermarket, convenience store or another shop? Choose Other and enter your starting point, stops and destination so classmates along your route can add their orders.'] },
    { target: '.ts-go', pose: 'party', fixed: true, zh: ['分享行程', '发到宿舍群。顺路的同学把订单加进来，由你决定接哪一单。'], en: ['Share your trip', 'Send it to your dorm group. Classmates on your route add their orders, and you choose which to take.'] }
  ],
  takeaway: [
    { target: '.arrival-card', pose: 'think', zh: ['外卖还没到？', '选「未送达」，填外卖平台显示的最晚送达时间。外卖到了跑手再去取；如果提前送到，可以在订单里改时间。'], en: ['Food not here yet?', 'Pick Not yet and enter the latest time your delivery app shows. The runner collects it after it arrives. If it comes early, change the time in your order.'] }
  ],
  // 2026-11-17: Night market: what "Already ordered" and "Not ordered" mean
  night: [
    { target: '.purchase-status-card', pose: 'think', zh: ['已经下单了吗？', '已下单：你已在店里或 App 付好钱，跑手只需帮你取。未下单：跑手帮你买并先垫付，请在备注写清要买什么，接单后和跑手确认垫付金额。'], en: ['Already ordered or not?', 'Already ordered: youʼve paid at the stall or in the app, so the runner just collects it. Not ordered: the runner buys it and pays first. Write what to buy in your note, then agree the amount with your runner once they accept.'] }
  ],
  // 2026-12-13 (user): no parcel tip; the screenshot button only uploads a picture and needs no explaining
  // 2026-12-13 (user): Taicang's service pages. Each tip explains the one thing people could misread, never the post button.
  trash: [
    { target: '#tipTrashNote', pose: 'look', zh: ['让跑手认出你的垃圾', '拍张照片或写一句备注，二选一就行。垃圾已经放在门外？勾选照片下面那一行就行。'], en: ['Help your runner find the bags', 'Add a photo or a short note. One is enough. Bags already outside? Just tick the line under the photo button.'] }
  ],
  laundry: [
    { target: '#tipLaundry', pose: 'think', zh: ['先洗，再烘干', '洗衣选一个，烘干可以多选。标的价格是洗衣机和烘干机的费用，跑腿费在下面另外填。'], en: ['Pick a wash, then a dry', 'Choose one wash and as many dry programs as you need. The prices are for the machines. You set your runnerʼs pay further down.'] }
  ],
  gym: [
    { target: '#tipGym', pose: 'think', zh: ['帮你订场，不是卖券', '选体育馆、运动和时间。还有券的同学在西浦 App 帮你订好，再把预约二维码发给你。'], en: ['You get a booking, not a coupon', 'Choose the centre, sport and time. A student with coupons left books it in the XJTLU app and sends you the QR code.'] }
  ],
  buy: [
    { target: '.by-paid', pose: 'think', zh: ['已经下单了吗？', '跑手去买：写好清单和商品最多花多少。我已下单：你已在店里的 App 付过钱，填上取餐号，跑手只需帮你取。'], en: ['Already ordered or not?', 'Runner buys it: write your list and the most to spend on it. Already ordered: you paid in the shopʼs app, so add the pickup number and the runner just collects it.'] }
  ],
  survey: [
    { target: '#tipSurvey', pose: 'think', get zh() { return require('./survey').poolOn() ? ['一次找多位同学', '填好人数和总预算，预算会平分。例如 ¥10 找 10 人，每人完成得 ¥1。每人只能填一次，人数满了才结束。'] : ['一单一份回答', '一位同学接单，帮你填一份，再发来截图。需要更多回答？再发一次就行，内容会自动填好。']; }, get en() { return require('./survey').poolOn() ? ['One post, many people', 'Set how many people you need and one budget to share. ¥10 for 10 people pays ¥1 to each one who finishes. Each student can answer once.'] : ['One post, one answer', 'One student takes your post, answers once and sends a screenshot. Need more answers? Post it again: your details are filled in for you.']; } }
  ],
  carpool: [
    { target: '.cp-groups', pose: 'go', zh: ['点一下就能选地点', '选宿舍、校内或校外，再点一个地点，它会填进空的格子。宿舍和校内要先选园区或太仓校区。'], en: ['Tap to choose your places', 'Pick Dorms, Campus or Off campus, then tap a place to fill the empty box. For dorms and campus, choose SIP or TC first.'] },
    { target: '.cp-when', pose: 'wave', zh: ['现在走，还是晚点走？', '「现在」大约 10 分钟后来接你。想晚点走，选日期再输入时间。'], en: ['Leaving now or later?', 'Now means a pickup in about 10 minutes. To leave later, pick a day and type the time.'] }
  ]
};
const who = () => { const p = store.get().profile || {}; return p.accountId || 'local'; };
// Bump a version when a tip set changes so everyone sees the new one once.
const VERSION = { night: 1, trip: 2, takeaway: 2 }, key = n => VERSION[n] ? n + '@' + VERSION[n] : n;
function seen(name) { return ((store.get().coachSeen || {})[who()] || []).includes(key(name)); }
function mark(name) { const k = key(name); store.update(s => { const id = who(), all = { ...(s.coachSeen || {}) }; all[id] = (all[id] || []).filter(n => n !== k).concat(k); s.coachSeen = all; }); }
function reset() { store.update(s => { const all = { ...(s.coachSeen || {}) }; delete all[who()]; s.coachSeen = all; }); }
function steps(name, language) { const zh = language !== 'en'; return (TIPS[name] || []).map(t => ({ target: t.target, pose: t.pose, fixed: !!t.fixed, title: (zh ? t.zh : t.en)[0], text: (zh ? t.zh : t.en)[1] })); }
module.exports = { steps, seen, mark, reset, names: Object.keys(TIPS) };
