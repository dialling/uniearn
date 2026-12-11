const nm = require('./api');
const draft = require('./draft');
const store = require('../../utils/store');
const ui = require('../../utils/ui');
const tc = require('../../utils/taicang-campus');
const nav = require('../../utils/nav');

Page({
  data: {
    ...require('../../utils/motion').data(),
    zh: true,
    thumbIndex: 2,
    shops: [],
    filteredShops: [],
    shopQuery: '',
    shopsLoading: true,
    shopsError: '',
    couponId: '',
  },

  onLoad(o = {}) {
    if (tc.isTaicang()) {
      wx.redirectTo({ url: '/pages/takeaway/index' });
      return;
    }
    const startIdx = o.from === 'takeout' ? 0 : o.from === 'parcel' ? 1 : 2;
    this.setData({ thumbIndex: startIdx, couponId: o.coupon || '' });
    if (o.coupon) draft.setCoupon(o.coupon);
    this.localize();
    this.loadShops();
    if (o.shopId) {
      nav.navigateTo({ url: '/pages/night-market/menu?shopId=' + encodeURIComponent(String(o.shopId)) });
    }
  },

  onReady() {
    if (this.data.thumbIndex !== 2) {
      this._thumbTimer = setTimeout(() => this.setData({ thumbIndex: 2 }), 30);
    }
  },

  onShow() {
    this._tabSwitching = false;
    this.localize();
    if (this.data.thumbIndex !== 2) this.setData({ thumbIndex: 2 });
    if (!this.data.shopsLoading && this.data.shops.length) {
      this.loadShops(true);
    }
  },

  onUnload() {
    clearTimeout(this._thumbTimer);
    clearTimeout(this._tabTimer);
  },

  localize() {
    const zh = store.get().language !== 'en';
    this.setData({ zh }, () => this.filterShops());
    if (wx.setNavigationBarTitle) {
      wx.setNavigationBarTitle({ title: zh ? '夜市代买' : 'Night market' });
    }
  },

  goTakeaway() {
    if (this._tabSwitching) return;
    this._tabSwitching = true;
    this.setData({ thumbIndex: 0 });
    const url = '/pages/takeaway/index?coupon=' + encodeURIComponent(this.data.couponId || '');
    const delay = this.data.motionEnabled ? 150 : 0;
    this._tabTimer = setTimeout(() => {
      this._tabSwitching = false;
      if (wx.redirectTo) {
        wx.redirectTo({ url, fail: () => nav.navigateTo({ url }) });
      } else {
        nav.navigateTo({ url });
      }
    }, delay);
  },

  goParcels() {
    if (this._tabSwitching) return;
    this._tabSwitching = true;
    this.setData({ thumbIndex: 1 });
    const url = '/pages/create/index?mode=request&category=parcel&coupon=' + encodeURIComponent(this.data.couponId || '');
    const delay = this.data.motionEnabled ? 150 : 0;
    this._tabTimer = setTimeout(() => {
      this._tabSwitching = false;
      if (wx.redirectTo) {
        wx.redirectTo({ url, fail: () => nav.navigateTo({ url }) });
      } else {
        nav.navigateTo({ url });
      }
    }, delay);
  },

  goCustomNightOrder() {
    // 使用 navigateTo 保留页面栈：点返回可自然回到夜市店铺列表页，并自带原生滑动衔接动画
    nav.navigateTo({ url: '/pages/takeaway/index?night=1&coupon=' + encodeURIComponent(this.data.couponId || '') });
  },

  async loadShops(silent = false) {
    const isSilent = silent === true;
    if (!isSilent) this.setData({ shopsLoading: true, shopsError: '' });
    try {
      const shops = await nm.listShops();
      this.setData({ shops, shopsLoading: false, shopsError: '' }, () => this.filterShops());
    } catch (e) {
      if (!isSilent) {
        this.setData({ shopsLoading: false, shopsError: (e && e.message) || (this.data.zh ? '加载失败，请重试' : 'Could not load stalls') });
      }
    }
  },

  onShopSearch(e) {
    this.setData({ shopQuery: e.detail.value || '' }, () => this.filterShops());
  },

  clearShopSearch() {
    this.setData({ shopQuery: '' }, () => this.filterShops());
  },

  filterShops() {
    const zh = this.data.zh;
    const q = String(this.data.shopQuery || '').trim().toLowerCase();
    const list = (this.data.shops || [])
      .filter(s =>
        !q ||
        s.name.toLowerCase().includes(q) ||
        (s.nameEn || '').toLowerCase().includes(q) ||
        s.stallAddress.toLowerCase().includes(q) ||
        (s.stallAddressEn || '').toLowerCase().includes(q) ||
        s.intro.toLowerCase().includes(q) ||
        (s.introEn || '').toLowerCase().includes(q)
      )
      .map(s => {
        const t = nm.shopText(s, zh);
        return {
          ...s,
          displayName: t.name,
          displayAddress: t.address,
          displayHours: t.hours,
          displayIntro: t.intro,
          statusText: nm.statusText(s, zh),
        };
      });
    // Open stalls first, otherwise the server's order.
    this.setData({ filteredShops: list.filter(x => x.isOpen).concat(list.filter(x => !x.isOpen)) });
  },

  openShop(e) {
    const id = Number(e && e.currentTarget && e.currentTarget.dataset && e.currentTarget.dataset.id);
    if (!id) return;
    const hit = (this.data.shops || []).find(s => s.id === id);
    if (hit && !hit.isOpen && !hit.onSaleCount) {
      ui.toast(this.data.zh ? '该店铺当前休息中，暂未上架菜品' : 'This stall is closed with no dishes listed yet');
      return;
    }
    if (hit) draft.setShop(hit);
    nav.navigateTo({ url: '/pages/night-market/menu?shopId=' + encodeURIComponent(String(id)) });
  },
});
