// 2026-12-06: service grid on the Jobs page (Taicang: feature-flags tcServiceGrid).
// 2026-12-23 (user): SIP has it too (sipServiceGrid), starting with takeaway, parcels, night market, gym coupon and shopping.
// Each tile opens its post page. The new services post through Post any task, which starts the text with
// the service name and shows a hint, so runners see what kind of help it is. No new order fields.
const SERVICES = [
  { id: 'takeout', icon: 'takeout', url: '/pages/takeaway/index', zh: '外卖', en: 'Takeaway' },
  { id: 'parcel', icon: 'parcel', url: '/pages/create/index?mode=request&category=parcel', zh: '快递', en: 'Parcels' },
  { id: 'night', icon: 'night', url: '/pages/night-market/index', zh: '夜市', en: 'Night market' }, // SIP only: Taicang has no night market
  { id: 'trash', icon: 'trash', zh: '扔垃圾', en: 'Trash run', startZh: '扔垃圾：', startEn: 'Trash run: ', hintZh: '写清垃圾在哪、有几袋、什么时候拿', hintEn: 'Say where the bags are, how many, and when to collect them' },
  { id: 'gym', icon: 'gym', zh: '健身券', en: 'Gym coupon', startZh: '健身券：', startEn: 'Gym coupon: ', hintZh: '写清要买还是卖、几张、价格', hintEn: 'Say if you are buying or selling, how many, and your price' },
  { id: 'laundry', icon: 'laundry', zh: '洗衣服', en: 'Laundry', startZh: '洗衣服：', startEn: 'Laundry: ', hintZh: '写清衣服在哪、洗完送回哪里', hintEn: 'Say where the clothes are and where to bring them back' },
  { id: 'market', icon: 'market', zh: '购物', en: 'Shopping', startZh: '帮我买：', startEn: 'Buy for me: ', hintZh: '写清要买什么、去哪家店', hintEn: 'List what to buy and which shop' }, // 2026-12-08 (user): was Supermarket; inside are Group buy and Buy for me
  { id: 'carpool', icon: 'carpool', zh: '拼车', en: 'Car pool', startZh: '拼车：', startEn: 'Car pool: ', hintZh: '写清出发地、目的地、时间和人数', hintEn: 'Say from where, to where, when, and how many seats' },
  { id: 'survey', icon: 'survey', zh: '填问卷', en: 'Survey', startZh: '填问卷：', startEn: 'Survey: ', hintZh: '写清问卷主题、链接和大概要多久', hintEn: 'Say what it is about, the link, and how long it takes' } // 2026-12-14 (user); it took the place of Other task, which stays under the + button (Post any task)
];
// the tiles of each campus, in order; add an id here to open one more service on that campus
const CAMPUS_TILES = {
  taicang: ['takeout', 'parcel', 'trash', 'gym', 'laundry', 'market', 'carpool', 'survey'],
  sip: ['takeout', 'parcel', 'night', 'gym', 'market']
};
const WIDE = { sip: ['takeout', 'parcel'] }; // the two everyday services get the wide buttons on top (five tiles: 2 + 3)
const url = s => s.url || '/pages/task-post/index?service=' + s.id;
const sipOn = campusId => campusId === 'sip' && !!require('./feature-flags').sipServiceGrid; // one switch for the grid, banner and compact Done
const enabled = campusId => sipOn(campusId) || (!!require('./feature-flags').tcServiceGrid && campusId === 'taicang');
function tiles(zh, campusId) { return CAMPUS_TILES[campusId === 'sip' ? 'sip' : 'taicang'].map(id => SERVICES.find(s => s.id === id)).map(s => ({ id: s.id, icon: '/assets/icons3d/' + s.icon + '.svg', label: zh ? s.zh : s.en, url: url(s), wide: (WIDE[campusId] || []).includes(s.id) })); }
function service(id, zh) {
  const s = SERVICES.find(x => x.id === id && x.startZh);
  return s ? { id: s.id, icon: '/assets/icons3d/' + s.icon + '.svg', label: zh ? s.zh : s.en, start: zh ? s.startZh : s.startEn, hint: zh ? s.hintZh : s.hintEn } : null;
}
// 2026-12-06: banner space at the top of the Taicang Jobs page (switch: feature-flags tcBanner). It shows the banner set on the
// server for News (/api/news), so one upload appears on News and here. With no banner set it shows a Uniearn card instead.
const bannerOn = campusId => sipOn(campusId) || (!!require('./feature-flags').tcBanner && campusId === 'taicang');
function loadBanner(page, zh) {
  const news = require('./news');
  page.setData({ banner: news.readCachedBanner(zh) });
  return news.call('newsList', { limit: 1 }).then(r => {
    const b = news.displayBanner(r.banner, zh), old = page.data.banner;
    news.writeCachedBanner(b);
    if (!(b && old && old.imageURL === b.imageURL)) page.setData({ banner: b });
  }).catch(() => {});
}
// 2026-12-06: compact Done list on Taicang (switch: feature-flags tcCompactDone). Done jobs show as one-line rows grouped by
// day and load 50 at a time, so 1,000 finished jobs stay quick to scroll. Tapping a row opens the same order view as before.
const compactDone = campusId => sipOn(campusId) || (!!require('./feature-flags').tcCompactDone && campusId === 'taicang');
const thousands = n => { const d = String(Math.floor(Number(n) || 0)); let out = ''; for (let i = 0; i < d.length; i++) out += (i && (d.length - i) % 3 === 0 ? ',' : '') + d[i]; return out; };
// 2026-12-06: no Filter button on Taicang (switch: feature-flags tcNoFilter). Only the type chips choose what shows, so any
// gender, dorm area, building or time filter left over from before is cleared and cannot hide jobs unseen.
// 2026-12-23: SIP keeps Filter (it has many more dorm areas); with the grid it sits in the chip row, next to the list.
const noFilter = campusId => !!require('./feature-flags').tcNoFilter && campusId === 'taicang';
// 2026-12-13: with the service grid, the guide shows the grid (instead of the filter) and what else + can do;
// with no Filter button and no grid, the "find jobs" step points at the type chips
function guideSteps(steps, hideFilter, zh, grid, campusId) {
  if (grid) return steps.map(s => s.target === '#filter'
    ? { ...s, target: '#svc-grid', title: zh ? '需要什么，点一下' : 'Pick what you need', text: campusId === 'sip' ? (zh ? '外卖、快递、夜市、健身券、购物，点一个服务就能发布。' : 'Takeaway, parcels, night market, gym coupon and shopping. Tap a service to post it.') : (zh ? '外卖、快递、扔垃圾、洗衣服、购物、拼车…… 点一个服务就能发布。' : 'Takeaway, parcels, trash, laundry, shopping, car pool and more. Tap a service to post it.') }
    : /nav-plus/.test(s.target)
      ? { ...s, title: zh ? '正好要出门？' : 'Going out anyway?', text: zh ? '点击「＋」发起行程，同学把订单加进来，顺路赚点零花钱。在这里也可以发布代取或其他需求。' : 'Tap + to start a trip. Classmates add their orders and you earn on the way. You can also post a pick-up or any task here.' } : s);
  if (!hideFilter) return steps;
  return steps.map(s => s.target === '#filter' ? { ...s, target: '#type-chips', text: zh ? '点任务类型，只看外卖、快递或其他任务。' : 'Tap a type to see only takeaway, parcels or other tasks.' } : s);
}
module.exports = { SERVICES, tiles, service, enabled, bannerOn, loadBanner, compactDone, thousands, noFilter, guideSteps };
