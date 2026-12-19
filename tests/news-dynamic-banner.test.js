const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

(async () => {
  // 1. Verify utils/news.js resolves /uploads/... URLs, populates _id, and parses dynamic banner
  const responses = [
    {
      ok: true,
      bannerConfigured: true,
      banner: {
        id: 'banner-1',
        image: '/uploads/news/banner_xhs_yuni_20261201.jpg',
        titleZh: '快来小红书关注 Yuni 吧！',
        titleEn: 'Follow Yuni on Xiaohongshu now!',
        updatedAt: 1796130000000,
      },
      items: [
        { id: 'oa', permanent: 'oa', titleZh: '关注服务号', titleEn: 'Follow OA', bodyZh: '正文', bodyEn: 'Body', cover: '', publishedAt: 4102444800000 },
        { id: 42, titleZh: '新活动', titleEn: 'New event', bodyZh: '详情', bodyEn: 'Details', cover: '/uploads/news/cover_42.jpg', publishedAt: 1796130000000 },
      ],
    },
    {
      ok: true,
      bannerConfigured: true,
      banner: null,
      items: [],
    },
  ];
  let cloudCalls = 0;
  const api = { get: async () => responses.shift() };
  const cloud = { getTempFileURL: async () => { cloudCalls++; return { fileList: [] }; } };
  const util = { config: { baseUrl: 'https://pararouter.cn' } };
  const timers = [];
  const ctx = {
    require: (name) => (name === './api' ? api : name === './util' ? util : { ensureCloud: () => cloud }),
    module: { exports: {} },
    Date,
    setTimeout: (fn) => { timers.push(fn); return timers.length; },
    clearTimeout: () => {},
  };
  vm.runInNewContext(fs.readFileSync(require.resolve('../utils/news'), 'utf8'), ctx);
  const newsMod = ctx.module.exports;

  const seen = [];
  const stop = newsMod.subscribe((items, meta) => seen.push({ items, meta }), (e) => { throw e; }, true);
  await new Promise((r) => setImmediate(r));

  assert.equal(seen.length, 1);
  assert.equal(cloudCalls, 0, 'Relative /uploads/ paths should not invoke wx.cloud.getTempFileURL');
  assert.equal(seen[0].meta.bannerConfigured, true);
  assert.equal(seen[0].meta.banner.imageURL, 'https://pararouter.cn/uploads/news/banner_xhs_yuni_20261201.jpg');
  assert.equal(seen[0].meta.banner.title, '快来小红书关注 Yuni 吧！');
  assert.equal(seen[0].items[0]._id, 'oa');
  assert.equal(seen[0].items[0].date, '', 'Permanent pinned OA item must not display fake 2100-01-01 date');
  assert.equal(seen[0].items[1]._id, '42');
  assert.equal(seen[0].items[1].date, '2026-12-01', 'Normal news item keeps formatted date');
  assert.equal(seen[0].items[1].coverURL, 'https://pararouter.cn/uploads/news/cover_42.jpg');

  // Second poll: admin hid the banner (bannerConfigured=true, banner=null)
  timers.shift()();
  await new Promise((r) => setImmediate(r));
  stop();
  assert.equal(seen.length, 2);
  assert.equal(seen[1].meta.bannerConfigured, true);
  assert.equal(seen[1].meta.banner, null);

  // 2. Verify pages/rewards/index.wxml & index.js wiring
  const xml = fs.readFileSync(path.join(__dirname, '../pages/rewards/index.wxml'), 'utf8');
  assert.equal((xml.match(/class="news-hero-banner"/g) || []).length, 2, 'Dynamic hero banner shown in both home and Uniearn screens');
  assert(xml.includes('bindtap="previewBanner"'));
  assert(xml.includes('show-menu-by-longpress="{{true}}"'));
  assert(xml.includes('wx:if="{{!heroBanner && roadshow}}"'));
  assert(xml.includes('wx:if="{{item.date}}"'));
  assert(xml.includes('wx:if="{{selectedNews.date}}"'));

  // 3. Verify page handlers previewBanner and openArticle with _id/id
  let def;
  const storage = {};
  const previewCalls = [];
  global.Page = (d) => { def = d; };
  global.wx = {
    getStorageSync: (k) => storage[k],
    setStorageSync: (k, v) => { storage[k] = v; },
    removeStorageSync: (k) => { delete storage[k]; },
    previewImage: (opts) => previewCalls.push(opts),
    showToast: () => {},
    pageScrollTo: () => {},
  };
  delete require.cache[require.resolve('../pages/rewards/index')];
  require('../pages/rewards/index');
  const page = {
    ...def,
    data: structuredClone(def.data),
    setData(patch, cb) { Object.assign(this.data, patch); if (cb) cb(); },
  };
  page.data.heroBanner = seen[0].meta.banner;
  page.previewBanner();
  assert.equal(previewCalls.length, 1);
  assert.deepEqual(previewCalls[0], {
    urls: ['https://pararouter.cn/uploads/news/banner_xhs_yuni_20261201.jpg'],
    current: 'https://pararouter.cn/uploads/news/banner_xhs_yuni_20261201.jpg',
  });

  page.data.news = seen[0].items;
  page.openArticle({ currentTarget: { dataset: { id: '42' } } });
  assert.equal(page.data.screen, 'article');
  assert.equal(page.data.selectedNews.coverURL, 'https://pararouter.cn/uploads/news/cover_42.jpg');

  // 4. Verify local disk cache for hero banner and error fallback
  const files = {};
  global.wx.env = { USER_DATA_PATH: '/user-data' };
  global.wx.getFileSystemManager = () => ({
    copyFileSync: (src, dst) => { files[dst] = files[src] || 'img'; },
    accessSync: (p) => { if (!files[p]) throw new Error('ENOENT'); },
  });
  global.wx.downloadFile = ({ url, success }) => {
    files['/tmp/dl.img'] = url;
    success({ statusCode: 200, tempFilePath: '/tmp/dl.img' });
  };
  delete require.cache[require.resolve('../utils/news')];
  const liveNews = require('../utils/news');
  const cachedPath = await liveNews.cacheBannerImage('https://pararouter.cn/uploads/news/banner_xhs_yuni_20261201.jpg');
  assert.equal(cachedPath, '/user-data/ue_news_banner.img');
  liveNews.writeCachedBanner(seen[0].meta.banner);
  const cachedBanner = liveNews.readCachedBanner(true);
  assert.equal(cachedBanner.localURL, '/user-data/ue_news_banner.img');

  page.data.heroBanner = { ...cachedBanner };
  page.bannerImageError();
  assert.equal(page.data['heroBanner.localURL'], '');

  console.log('Dynamic news banner: /uploads URL resolution, _id mapping, local disk cache, banner preview, and fallback rules passed.');
})().catch((e) => { console.error(e); process.exitCode = 1; });
