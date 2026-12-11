// Chart interpolation reused from the supplied wallet package; CloudBase test API adapter.
const api = require('../../utils/wallet');
const store = require('../../utils/store');
const copy = require('../../utils/wallet-copy');
const yuan = cents => (Number(cents || 0) / 100).toFixed(2);
const cnTime = at => { const n = Number(at); if (!Number.isFinite(n)) return ''; return new Date(n + 28800000).toISOString().replace('T', ' ').slice(0, 16); };
function tracePath(ctx, xs, ys) {
  const n = xs.length;
  ctx.moveTo(xs[0], ys[0]);
  if (n < 3) { for (let i = 1; i < n; i++) ctx.lineTo(xs[i], ys[i]); return; }
  const d = [], m = new Array(n);
  for (let i = 0; i < n - 1; i++) d.push((ys[i + 1] - ys[i]) / (xs[i + 1] - xs[i]));
  m[0] = d[0]; m[n - 1] = d[n - 2];
  for (let i = 1; i < n - 1; i++) m[i] = d[i - 1] * d[i] <= 0 ? 0 : (d[i - 1] + d[i]) / 2;
  for (let i = 0; i < n - 1; i++) {
    if (d[i] === 0) { m[i] = 0; m[i + 1] = 0; continue; }
    const a = m[i] / d[i], b = m[i + 1] / d[i], h = a * a + b * b;
    if (h > 9) { const t = 3 / Math.sqrt(h); m[i] = t * a * d[i]; m[i + 1] = t * b * d[i]; }
  }
  for (let i = 0; i < n - 1; i++) {
    const dx = (xs[i + 1] - xs[i]) / 3;
    ctx.bezierCurveTo(xs[i] + dx, ys[i] + m[i] * dx, xs[i + 1] - dx, ys[i + 1] - m[i + 1] * dx, xs[i + 1], ys[i + 1]);
  }
}



const DAY = 86400000, OFFSET = 28800000;
const cnDay = at => new Date(Number(at) + OFFSET).toISOString().slice(0, 10);
// 最近 7 天的每日入账 / 提现，用于余额卡下方的柱形图
function weekStats(transactions, zh, now = Date.now()) {
  const days = Array.from({ length: 7 }, (_, i) => cnDay(now - (6 - i) * DAY));
  // 退款/撤销流水（withdraw_refund）不是收入也不是支出：之前按正负号统计，
  // 每取消一次提现，「已入账」「已提现」两边各涨一次。
  const rows = Array.from(transactions || [], t => ({
    day: cnDay(t.created_at),
    cents: Number(t.amount_cents) || 0,
    kind: String(t.kind || ''),
  }));
  const isIncome = r => (r.kind ? r.kind === 'payout' : r.cents > 0);
  // 提现失败/取消退回（withdraw_refund）应抵扣对应的提现金额，保证已入账与净提现口径一致
  const paidDelta = r => {
    if (r.kind === 'withdraw') return Math.abs(r.cents);
    if (r.kind === 'withdraw_refund') return -Math.abs(r.cents);
    if (!r.kind && r.cents < 0) return Math.abs(r.cents);
    return 0;
  };
  const income = days.map(d => rows.filter(r => r.day === d && isIncome(r)).reduce((n, r) => n + r.cents, 0));
  const paid = days.map(d => rows.filter(r => r.day === d).reduce((n, r) => n + paidDelta(r), 0));
  const max = Math.max.apply(null, income.concat([1]));
  const labels = ['日', '一', '二', '三', '四', '五', '六'];
  return {
    bars: income.map(c => Math.max(0, Math.round((c / max) * 100))),
    labels: days.map((d, i) => (i === days.length - 1 ? (zh ? '今天' : 'Today') : (zh ? '周' : '') + labels[new Date(d + 'T00:00:00Z').getUTCDay()])),
    count: rows.filter(r => days.includes(r.day)).length,
    income: income.reduce((n, c) => n + c, 0),
    paid: Math.max(0, paid.reduce((n, c) => n + c, 0))
  };
}
Page({
 data: {...require('../../utils/motion').data(),ui: copy('zh', require('../../utils/merge-mode').enabled), language: 'zh', rulesCollapsed: false, loading: true, chartReady: false, withdrawing: false, rulesVisible: false, hideAmount: false, balance: '0.00', balanceCents: 0, todayIncome: '0.00', totalIncome: '0.00', pendingCents: 0, pendingYuan: '0.00', debt: '0.00', debtCents: 0, chartMax: '', chartStart: '', rules: {}, transactions: [], withdrawals: [], pending: [], error: ''},
 onLoad() { this._visible = true; },
 onShow() { this._visible = true;
  this.setData({ withdrawing: false, error: '' });
  this.load();
 },
 onHide() { this._visible = false; this._loadId = (this._loadId || 0) + 1; },
 onUnload() { this.onHide(); },
 onReady() { this._ready = true; this.drawChart(); },
 onPullDownRefresh() { this.load().finally(() => wx.stopPullDownRefresh()); },
 openRules() { this.setData({rulesVisible: true}); },
 toggleRules() { this.setData({rulesCollapsed: !this.data.rulesCollapsed}); },
 closeRules() { this.setData({rulesVisible: false}); },
 noop() {},
 earnings() { require('../../utils/nav').navigateTo({url:'/pages/earnings/index'}); },
 toggleHide() {
  const hide = !this.data.hideAmount, actor = store.get().profile.accountId;
  wx.setStorageSync('wallet_hide_amount:' + actor, hide);
  this.setData({hideAmount: hide}, () => this.drawChart());
 },
 clearWallet() { this._series = []; this.setData({balance:'0.00',balanceCents:0,todayIncome:'0.00',totalIncome:'0.00',pendingCents:0,pendingYuan:'0.00',debt:'0.00',debtCents:0,transactions:[],withdrawals:[],pending:[],chartMax:'',chartStart:'',rules:{scope:'最低 ¥0.01 起提；单笔为账户当前可用余额',limit_text:'每日不限次数',time_window:'7×24 小时随时可提',arrive:'确认收款后实时到账微信零钱',channel:'仅支持本人微信零钱',fee:'免费',notice:'未确认会自动退回'},rulesVisible:false,chartReady:false}); },
 async load() {
  const request = this._loadId = (this._loadId || 0) + 1, language = store.get().language === 'en' ? 'en' : 'zh', ui = copy(language, require('../../utils/merge-mode').enabled);
  const actor = store.get().profile.accountId;
  this.setData({loading:true,chartReady:false,error:'',ui,language});
  if (store.get().profile.loggedOut || this._actor && actor !== this._actor) this.clearWallet();
  try {
   const res = await api.overview();
   if (request !== this._loadId || !this._visible) return;
   this._actor = store.get().profile.accountId;
   this._mchId = res.mchId || '';
   this._appId = res.appId || '';
   this._rawWithdrawals = Array.from(res.withdrawals || []);
   const week = weekStats(res.transactions, language !== 'en'); this._weekBars = week.bars;
   this._series = Array.from(res.series || [], p => Number(p.cents) || 0);
   if (!this._series.length) this._series = [res.balance_cents || 0];
   this.setData({weekBars:week.bars,weekLabels:week.labels,weekCount:week.count,weekIn:yuan(week.income),weekOut:yuan(Math.abs(week.paid))});
   const max = Math.max(...this._series), min = Math.min(...this._series);
   this.setData({loading:false,balanceCents:res.balance_cents,balance:res.balance_yuan,todayIncome:yuan(res.today_income_cents),totalIncome:yuan(res.total_income_cents),pendingCents:res.pending_cents,pendingYuan:res.pending_yuan,debtCents:res.debt_cents,debt:yuan(res.debt_cents),rules:res.rules||{scope:'最低 ¥0.01 起提，无其他门槛；单笔提现金额为账户当前可用余额，不收手续费',limit_text:'每日不限次数；每次可提金额＝账户当前可用余额',time_window:'7×24 小时随时可提，无固定提现时段',arrive:'在微信中确认收款后实时到账微信零钱（通常 1 分钟内）；未确认或失败会自动退回余额',channel:'仅支持提现到本人微信零钱',fee:'免费',notice:'未确认收款会自动退回账户余额'},
    hideAmount:!!wx.getStorageSync('wallet_hide_amount:' + this._actor), chartMax:max > min ? yuan(max) : '',chartStart:(res.series && res.series[0] && res.series[0].date) ? String(res.series[0].date).slice(5).replace('-', '/') : '',
    transactions:Array.from(res.transactions || [], t => ({id:t.id,kindText:ui[t.kind] || t.kind,created_at:cnTime(t.created_at),positive:t.amount_cents >= 0,amountYuan:yuan(Math.abs(t.amount_cents))})),
    withdrawals:Array.from(res.withdrawals || [], w => ({
      id: w.id, amountYuan: yuan(w.amount_cents), status: w.status,
      statusText: ui[w.status] || ui.processing,
      hint: w.status === 'wait_confirm' ? (ui.waitConfirmHint || '') : '',
      canConfirm: !!w.canConfirm,
      canCancel: !!w.canCancel,
      reject_reason: w.status === 'rejected' ? (w.reject_reason && language !== 'en' ? w.reject_reason : ui.failed) : '',
      created_at: cnTime(w.created_at),
    })),
    pending:Array.from(res.pending || [], p => ({id:p.order_id,title:p.type==='parcel'?(language==='en'?'Parcel pickup':'快递代取'):p.type==='task'?(language==='en'?'Campus task':'校园任务'):p.night?(language==='en'?'Request a night market purchase':'夜市代买'):(language==='en'?'Takeaway pickup':p.title),amount:yuan(p.amount_cents),detail:p.disputed?ui.disputed:ui.auto+' '+cnTime(p.auto_settle_at)}))
   }, () => this.drawChart());
  } catch (e) { if (request === this._loadId && this._visible) { if (store.get().profile.loggedOut || this._actor && store.get().profile.accountId !== this._actor) this.clearWallet(); console.log('[wallet] load failed', e && (e.stack || e.message));
    this.setData({loading:false,error:e.message || (language === 'en' ? 'Could not load your wallet.' : '钱包加载失败，请重试。')}); } }
 },
  drawChart() {
    if (!this._ready || !this._visible || this.data.loading || this.data.error || !this._series?.length || typeof wx.createSelectorQuery !== 'function') return;
    const values = this._series.slice(), request = this._loadId, draw = this._drawId = (this._drawId || 0) + 1;
    wx.createSelectorQuery().select('#assetChart').fields({ node: true, size: true }).exec((r) => {
      // Canvas queries can return after a refresh or navigation has invalidated this draw.
      if (request !== this._loadId || draw !== this._drawId || !this._visible || this.data.loading || this.data.error) return;
      const hit = r && r[0];
      if (!hit || !hit.node || !(hit.width > 0) || !(hit.height > 0)) return;
      const canvas = hit.node;
      const ctx = canvas.getContext('2d');
      let dpr = 2;
      try { dpr = (wx.getWindowInfo ? wx.getWindowInfo() : wx.getSystemInfoSync()).pixelRatio || 2; } catch (_) {}
      const W = hit.width, H = hit.height;
      canvas.width = W * dpr; canvas.height = H * dpr;
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, W, H);

      // Last 7 days as a smooth line with a soft fill; today's point is the solid dot (2026-11-16).
      const padT = 14, padB = 12, padX = 14;
      const pts = Array.from(this._weekBars || [], v => Math.max(0, Math.min(100, Number(v) || 0)));
      while (pts.length < 7) pts.unshift(0);
      const base = H - padB, step = (W - padX * 2) / 6;
      const xy = pts.map((pct, i) => [padX + step * i, base - (base - padT) * (pct / 100)]);
      ctx.setLineDash([2, 4]); ctx.strokeStyle = 'rgba(11,122,85,.16)'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(padX, base); ctx.lineTo(W - padX, base); ctx.stroke(); ctx.setLineDash([]);
      const curve = () => { ctx.moveTo(xy[0][0], xy[0][1]); for (let i = 1; i < xy.length; i++) { const [x0, y0] = xy[i - 1], [x1, y1] = xy[i], mx = (x0 + x1) / 2; ctx.bezierCurveTo(mx, y0, mx, y1, x1, y1); } };
      const fill = ctx.createLinearGradient ? ctx.createLinearGradient(0, padT, 0, base) : null;
      if (fill) { fill.addColorStop(0, 'rgba(11,122,85,.22)'); fill.addColorStop(1, 'rgba(11,122,85,0)'); }
      ctx.beginPath(); curve(); ctx.lineTo(xy[xy.length - 1][0], base); ctx.lineTo(xy[0][0], base); ctx.closePath(); ctx.fillStyle = fill || 'rgba(11,122,85,.12)'; ctx.fill();
      ctx.beginPath(); curve(); ctx.strokeStyle = '#0b7a55'; ctx.lineWidth = 2.5; ctx.lineJoin = 'round'; ctx.lineCap = 'round'; ctx.stroke();
      xy.forEach(([x, y], i) => { const today = i === xy.length - 1; ctx.beginPath(); ctx.arc(x, y, today ? 5 : 3, 0, Math.PI * 2); ctx.fillStyle = today ? '#0b7a55' : '#fff'; ctx.fill(); if (!today) { ctx.lineWidth = 1.5; ctx.strokeStyle = '#0b7a55'; ctx.stroke(); } });
      this.setData({chartReady:true});
    });
  },

 async withdraw() {
  console.log('[wallet] withdraw tapped', this.data.withdrawing, this.data.balanceCents, this.data.loading);
  if (this.data.withdrawing) return;
  const ui = this.data.ui || {}, bal = Number(this.data.balanceCents) || 0;
  if (!(bal > 0)) { wx.showToast({ title: ui.noBalance || '没有可提现余额', icon: 'none' }); this.load(); return; }
  this.setData({ withdrawing: true, error: '' });
  return new Promise((resolve) => {
    const done = (ok) => { this.setData({ withdrawing: false }); resolve(ok); };
    try {
      wx.showModal({
        title: ui.confirmTitle || '提现',
        content: String(ui.confirmText || '将可用余额 ¥{n} 提现，1–3 个工作日内处理。').replace('{n}', this.data.balance),
        confirmText: String(ui.confirm || '提现').slice(0, 4),   // 微信要求 ≤4 个汉字
        cancelText: String(ui.cancel || '取消').slice(0, 4),
        success: (r) => {
          console.log('[wallet] modal answer', r && r.confirm);
          if (!r || !r.confirm) return done(false);
          api.withdraw(bal).then((result) => {
            const wd = result && result.withdrawal;
            const st = wd && wd.status;
            console.log('[wallet] withdraw result', JSON.stringify(wd || result).slice(0, 160));
            if (st === 'wait_confirm' && wd && wd.id) {
              this.load().finally(() => {
                this.promptUnconfirmed(wd, yuan(bal)).finally(() => done(true));
              });
              return;
            }
            const title = st === 'approved' ? (ui.success || '已到账')
              : st === 'processing' ? (ui.processing || '处理中')
              : (ui.failed || '提现失败');
            wx.showToast({ title, icon: 'none' });
            this.load().finally(() => done(true));
          }).catch((e) => {
            console.log('[wallet] withdraw error', e && (e.message || e.errMsg || e));
            this.setData({ error: (e && e.message) || '提现失败' });
            this.load().finally(() => done(false));
          });
        },
        fail: (e) => { console.log('[wallet] modal fail', e && e.errMsg); done(false); },
      });
    } catch (err) { console.log('[wallet] modal threw', err && (err.message || err)); done(false); }
  });
 },
 promptUnconfirmed(wd, amountYuan) {
  const ui = this.data.ui || {};
  return new Promise((resolve) => {
    wx.showModal({
      title: ui.unconfirmedTitle || '未完成收款确认',
      content: String(ui.unconfirmedText || '尚未在微信页面点击「确认收款」，¥{n} 暂未到账。点击「继续收款」重新确认，或「退回余额」立即退回钱包。').replace('{n}', amountYuan || this.data.balance),
      confirmText: String(ui.continueConfirmBtn || '继续收款').slice(0, 4),
      cancelText: String(ui.returnBalanceBtn || '退回余额').slice(0, 4),
      success: (r) => {
        if (r && r.confirm) {
          api.confirmWithdrawal({ mchId: this._mchId, appId: this._appId }, wd).then((res) => {
            const st = res && res.withdrawal && res.withdrawal.status;
            wx.showToast({ title: st === 'approved' ? (ui.success || '已到账微信零钱') : (ui.waitConfirmToast || '请在微信中确认收款'), icon: 'none' });
          }).catch((err) => {
            wx.showToast({ title: (err && err.message) || '操作失败', icon: 'none' });
          }).finally(() => this.load().finally(() => resolve()));
          return;
        }
        api.cancelWithdrawal(wd.id).then(() => {
          wx.showToast({ title: ui.cancelSuccess || '已撤回，余额已退回钱包', icon: 'none' });
        }).catch((err) => {
          wx.showToast({ title: (err && err.message) || '撤销失败，请刷新重试', icon: 'none' });
        }).finally(() => this.load().finally(() => resolve()));
      },
      fail: () => resolve(),
    });
  });
 },
 async confirmWithdraw(e) {
  if (this.data.withdrawing) return;
  const id = e && e.currentTarget && e.currentTarget.dataset && e.currentTarget.dataset.id;
  const raw = (this._rawWithdrawals || []).find((w) => String(w.id) === String(id));
  if (!raw) return;
  const ui = this.data.ui || {};
  this.setData({ withdrawing: true, error: '' });
  try {
    const result = await api.confirmWithdrawal({ mchId: this._mchId, appId: this._appId }, raw);
    const st = result && result.withdrawal && result.withdrawal.status;
    const title = st === 'approved' ? (ui.success || '已到账')
      : st === 'wait_confirm' ? (ui.waitConfirmToast || '请在微信中确认收款')
      : st === 'processing' ? (ui.processing || '处理中')
      : (ui.failed || '提现已退回');
    wx.showToast({ title, icon: 'none' });
  } catch (err) {
    wx.showToast({ title: (err && err.message) || '操作失败', icon: 'none' });
  } finally {
    await this.load().catch(() => {});
    this.setData({ withdrawing: false });
  }
 },
 async cancelWithdraw(e) {
  if (this.data.withdrawing) return;
  const id = e && e.currentTarget && e.currentTarget.dataset && e.currentTarget.dataset.id;
  const item = (this.data.withdrawals || []).find((w) => String(w.id) === String(id));
  if (!item) return;
  const ui = this.data.ui || {};
  this.setData({ withdrawing: true, error: '' });
  return new Promise((resolve) => {
    const done = (ok) => { this.setData({ withdrawing: false }); resolve(ok); };
    wx.showModal({
      title: ui.confirmCancelTitle || '撤回提现',
      content: String(ui.confirmCancelText || '撤销这笔未确认的 ¥{n} 提现，余额将立即退回钱包？').replace('{n}', item.amountYuan),
      confirmText: String(ui.cancelBtn || '撤回余额').slice(0, 4),
      cancelText: String(ui.cancel || '取消').slice(0, 4),
      success: (r) => {
        if (!r || !r.confirm) return done(false);
        api.cancelWithdrawal(item.id).then(() => {
          wx.showToast({ title: ui.cancelSuccess || '已撤回，余额已退回钱包', icon: 'none' });
          this.load().finally(() => done(true));
        }).catch((err) => {
          wx.showToast({ title: (err && err.message) || '撤销失败，请刷新重试', icon: 'none' });
          this.load().finally(() => done(false));
        });
      },
      fail: () => done(false),
    });
  });
 }
});
