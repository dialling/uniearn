const nm = require('./api');
const draft = require('./draft');
const store = require('../../utils/store');
const ui = require('../../utils/ui');
const nav = require('../../utils/nav');

function cartKey(dishId, specs) {
  const names = (specs || []).map(x => (typeof x === 'string' ? x : (x.group + ':' + (x.options || []).join(',')))).join('|');
  return dishId + '::' + names;
}

Page({
  data: {
    ...require('../../utils/motion').data(),
    zh: true,
    shop: null,
    dishes: [],
    categories: [],
    activeCategory: '',
    dishQuery: '',
    visibleDishes: [],
    menuLoading: true,
    menuError: '',
    cart: [],
    cartCount: 0,
    foodYuan: '0.00',
    packingFeeCents: 0,
    packingFeeYuan: '0.00',
    cartOpen: false,
    specDish: null,
    specGroups: [],
    specQty: 1,
    specUnitYuan: '0.00',
    specLineYuan: '0.00',
  },

  onLoad(o = {}) {
    const id = Number(o.shopId) || draft.get().shopId;
    this._shopId = id;
    const d = draft.get();
    if (d.shop && d.shop.id === id) {
      this.setData({ shop: d.shop, cart: d.cart || [] });
    }
    this.localize();
    this.reloadMenu();
  },

  onShow() {
    this.localize();
    const d = draft.get();
    if (d.shopId === this._shopId) {
      this.setData({ cart: d.cart || [] }, () => this.syncCartAndMenu());
    }
  },

  localize() {
    const zh = store.get().language !== 'en';
    this.setData({ zh });
    if (wx.setNavigationBarTitle) {
      wx.setNavigationBarTitle({ title: (this.data.shop && this.data.shop.name) || (zh ? '选择菜品' : 'Menu') });
    }
  },

  backToShops() {
    if (getCurrentPages().length > 1) wx.navigateBack({ delta: 1 });
    else wx.redirectTo({ url: '/pages/night-market/index' });
  },

  async reloadMenu() {
    if (!this._shopId) return this.backToShops();
    this.setData({ menuLoading: true, menuError: '' });
    try {
      const { shop, dishes } = await nm.getShopMenu(this._shopId);
      draft.setShop(shop);
      const allLabel = this.data.zh ? '全部' : 'All';
      const cats = [allLabel].concat((shop.categories || []).filter(Boolean));
      this.setData({
        shop,
        dishes,
        categories: cats,
        activeCategory: cats[0],
        cart: draft.get().cart || [],
        menuLoading: false,
      }, () => {
        this.localize();
        this.syncCartAndMenu();
      });
    } catch (e) {
      this.setData({ menuLoading: false, menuError: (e && e.message) || (this.data.zh ? '菜单加载失败' : 'Could not load menu') });
    }
  },

  pickCategory(e) {
    this.setData({ activeCategory: e.currentTarget.dataset.cat }, () => this.syncCartAndMenu());
  },

  onDishSearch(e) {
    this.setData({ dishQuery: e.detail.value || '' }, () => this.syncCartAndMenu());
  },

  clearDishSearch() {
    this.setData({ dishQuery: '' }, () => this.syncCartAndMenu());
  },

  syncCartAndMenu() {
    const shop = this.data.shop;
    const cart = (this.data.cart || []).filter(x => Number(x.qty) > 0).map(x => ({
      ...x,
      subtotalYuan: nm.yuan(Math.round(Number(x.priceCents) || 0) * Number(x.qty || 0)),
    }));
    draft.setCart(cart);
    const qtyByDish = {};
    for (const item of cart) qtyByDish[item.dishId] = (qtyByDish[item.dishId] || 0) + item.qty;

    const q = String(this.data.dishQuery || '').trim().toLowerCase();
    const allLabel = this.data.zh ? '全部' : 'All';
    const cat = this.data.activeCategory;
    const visibleDishes = (this.data.dishes || [])
      .filter(d => {
        if (q) return d.name.toLowerCase().includes(q) || d.description.toLowerCase().includes(q);
        return !cat || cat === allLabel || d.category === cat;
      })
      .map(d => ({
        ...d,
        hasSpecs: nm.dishGroups(shop, d).length > 0,
        cartQty: qtyByDish[d.id] || 0,
      }));

    const summary = nm.cartSummary(cart, shop);
    this.setData({
      cart,
      visibleDishes,
      cartCount: summary.itemCount,
      foodYuan: summary.foodYuan,
      packingFeeCents: summary.packingFeeCents,
      packingFeeYuan: summary.packingFeeYuan,
      ...(summary.itemCount === 0 ? { cartOpen: false } : {}),
    });
  },

  quickStep(e) {
    if (this.data.shop && !this.data.shop.isOpen) {
      return ui.toast(this.data.zh ? '当前休息中，暂不可下单' : 'Currently closed');
    }
    const id = Number(e.currentTarget.dataset.id);
    const delta = Number(e.currentTarget.dataset.delta);
    const dish = (this.data.dishes || []).find(d => d.id === id);
    if (!dish || !dish.onSale) return;
    const key = cartKey(dish.id, []);
    const cart = (this.data.cart || []).slice();
    const idx = cart.findIndex(x => x.key === key);
    if (idx >= 0) {
      const next = cart[idx].qty + delta;
      if (next <= 0) cart.splice(idx, 1);
      else cart[idx] = { ...cart[idx], qty: Math.min(99, next) };
    } else if (delta > 0) {
      cart.push({
        key,
        dishId: dish.id,
        name: dish.name,
        priceCents: dish.priceCents,
        specs: [],
        specText: '',
        qty: 1,
      });
    }
    this.setData({ cart }, () => this.syncCartAndMenu());
  },

  openSpecPicker(e) {
    if (this.data.shop && !this.data.shop.isOpen) {
      return ui.toast(this.data.zh ? '当前休息中，暂不可下单' : 'Currently closed');
    }
    const id = Number(e.currentTarget.dataset.id);
    const dish = (this.data.dishes || []).find(d => d.id === id);
    if (!dish || !dish.onSale) return;
    const groups = nm.dishGroups(this.data.shop, dish).map(g => ({
      ...g,
      options: (g.options || []).map((o, i) => ({
        ...o,
        priceText: nm.yuan(o.price_cents).replace(/\.00$/, ''),
        selected: g.required && i === 0,
      })),
    }));
    this.setData({ specDish: dish, specGroups: groups, specQty: 1 }, () => this.recalcSpecPrice());
  },

  closeSpecPicker() {
    this.setData({ specDish: null, specGroups: [] });
  },

  toggleSpecOption(e) {
    const gi = Number(e.currentTarget.dataset.gi);
    const optName = e.currentTarget.dataset.opt;
    const groups = (this.data.specGroups || []).map((g, idx) => {
      if (idx !== gi) return g;
      const curCount = g.options.filter(o => o.selected).length;
      if (g.max === 1) {
        return {
          ...g,
          options: g.options.map(o => ({
            ...o,
            selected: o.name === optName ? (g.required ? true : !o.selected) : false,
          })),
        };
      }
      const target = g.options.find(o => o.name === optName);
      if (!target) return g;
      if (!target.selected && curCount >= g.max) {
        ui.toast(this.data.zh ? `${g.name}最多选 ${g.max} 项` : `Pick up to ${g.max} for ${g.name}`);
        return g;
      }
      if (target.selected && g.required && curCount <= (g.min || 1)) {
        ui.toast(this.data.zh ? `${g.name}至少选 ${g.min || 1} 项` : `Pick at least ${g.min || 1} for ${g.name}`);
        return g;
      }
      return {
        ...g,
        options: g.options.map(o => (o.name === optName ? { ...o, selected: !o.selected } : o)),
      };
    });
    this.setData({ specGroups: groups }, () => this.recalcSpecPrice());
  },

  changeSpecQty(e) {
    const delta = Number(e.currentTarget.dataset.delta);
    this.setData({ specQty: Math.max(1, Math.min(99, (this.data.specQty || 1) + delta)) }, () => this.recalcSpecPrice());
  },

  recalcSpecPrice() {
    const dish = this.data.specDish;
    if (!dish) return;
    let extra = 0;
    for (const g of (this.data.specGroups || [])) {
      for (const o of (g.options || [])) {
        if (o.selected) extra += Number(o.price_cents) || 0;
      }
    }
    const unit = dish.priceCents + extra;
    this.setData({
      specUnitYuan: nm.yuan(unit),
      specLineYuan: nm.yuan(unit * (this.data.specQty || 1)),
    });
  },

  confirmSpecAdd() {
    const dish = this.data.specDish;
    if (!dish) return;
    const specs = [];
    const labels = [];
    let extra = 0;
    for (const g of (this.data.specGroups || [])) {
      const chosen = (g.options || []).filter(o => o.selected);
      if (g.required && chosen.length < (g.min || 1)) {
        ui.toast(this.data.zh ? `请选择${g.name}` : `Choose ${g.name}`);
        return;
      }
      if (chosen.length) {
        specs.push({ group: g.name, options: chosen.map(o => o.name) });
        for (const o of chosen) {
          extra += Number(o.price_cents) || 0;
          labels.push(o.price_cents > 0 ? `${o.name}(+¥${o.priceText})` : o.name);
        }
      }
    }
    const priceCents = dish.priceCents + extra;
    const key = cartKey(dish.id, specs);
    const cart = (this.data.cart || []).slice();
    const idx = cart.findIndex(x => x.key === key);
    if (idx >= 0) {
      cart[idx] = { ...cart[idx], qty: Math.min(99, cart[idx].qty + (this.data.specQty || 1)) };
    } else {
      cart.push({
        key,
        dishId: dish.id,
        name: dish.name,
        priceCents,
        specs,
        specText: labels.join(' / '),
        qty: this.data.specQty || 1,
      });
    }
    this.setData({ cart, specDish: null, specGroups: [] }, () => this.syncCartAndMenu());
  },

  toggleCartDrawer() {
    if (this.data.cartCount > 0) this.setData({ cartOpen: !this.data.cartOpen });
  },

  closeCartDrawer() {
    this.setData({ cartOpen: false });
  },

  stepCartItem(e) {
    const key = e.currentTarget.dataset.key;
    const delta = Number(e.currentTarget.dataset.delta);
    const cart = (this.data.cart || []).slice();
    const idx = cart.findIndex(x => x.key === key);
    if (idx < 0) return;
    const next = cart[idx].qty + delta;
    if (next <= 0) cart.splice(idx, 1);
    else cart[idx] = { ...cart[idx], qty: Math.min(99, next) };
    this.setData({ cart }, () => this.syncCartAndMenu());
  },

  clearCart() {
    this.setData({ cart: [], cartOpen: false }, () => this.syncCartAndMenu());
  },

  goCheckout() {
    if (this.data.shop && !this.data.shop.isOpen) {
      return ui.toast(this.data.zh ? '当前休息中，暂不可下单' : 'Currently closed');
    }
    if (!this.data.cartCount) return;
    draft.setShop(this.data.shop);
    draft.setCart(this.data.cart);
    nav.navigateTo({ url: '/pages/night-market/checkout' });
  },
});
