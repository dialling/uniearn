const store = require('./store');
const {ensureCloud} = require('./cloud');
function ms(v){const n=Number(v);if(Number.isFinite(n)&&n>1e11)return n;const t=Date.parse(String(v||'').replace(' ','T')+'Z');return Number.isFinite(t)?t:0;}
async function overview() {
  if (require('./merge-mode').enabled) {
    const api = require('./api');
    await require('./account').call('status');
    const res = await api.get('/api/wallet?intraday=1&_t=' + Date.now());   // 防微信 GET 缓存，提现后必须拿到新余额
    if (!res || res.ok === false) throw Error((res && res.message) || '钱包暂时无法加载，请重试。');
    const cents = Number(res.balance_cents || 0);
    store.update((st) => {
      st.walletSummary = { balance_cents: cents, pending_cents: Number(res.pending_cents || 0) };
      st.profile = { ...(st.profile || {}), walletBalance: (cents / 100).toFixed(2) };
    });
    return {
      mode: 'test',
      balance_cents: cents,
      balance_yuan: (cents / 100).toFixed(2),
      pending_cents: Number(res.pending_cents || 0),
      pending_yuan: (Number(res.pending_cents || 0) / 100).toFixed(2),
      pending: res.pending || [],
      debt_cents: 0,
      total_income_cents: Number(res.total_income_cents || 0),
      today_income_cents: Number(res.today_income_cents || 0),
      // 服务端返回 'YYYY-MM-DD HH:MM:SS'（UTC）；页面按毫秒时间戳格式化，先转成 ms。
      transactions: (res.transactions || []).map((t) => ({
        id: t.id, kind: t.kind, amount_cents: t.amount_cents, balance_after: t.balance_after,
        remark: t.remark, created_at: ms(t.created_at), order_no: t.order_id,
      })),
      withdrawals: (res.withdrawals || []).map((w) => {
        const state = w.state || w.transfer_state || '';
        const status = withdrawalStatus(w);
        return {
          ...w,
          state,
          status,
          canConfirm: status === 'wait_confirm' && !!(w.can_confirm || w.package_info),
          canCancel: status === 'wait_confirm' || !!w.can_cancel,
          created_at: ms(w.created_at),
        };
      }),
      series: res.series || [],
      rules: (res.rules && typeof res.rules === 'object') ? res.rules : null,
      mchId: res.mch_id || '', appId: res.app_id || '',
      source: res,
      // 同步到全局摘要，「我的」页等位置直接读它，避免显示上一次的余额
      __syncStore: true,
    };
  }
  await require('./account').call('status');
  const actor = store.get().profile.accountId;
  if (!actor || store.get().profile.loggedOut) throw Error(store.get().language === 'en' ? 'Log in to open your wallet.' : '请先登录再查看钱包。');
  const {result} = await ensureCloud().callFunction({name: 'orderService', data: {action: 'wallet', lang: store.get().language}});
  if (!result || !result.ok) throw Error(result && result.error || '钱包暂时无法加载，请重试。');
  if (store.get().profile.accountId !== actor || store.get().profile.loggedOut) throw Error('Account changed. Reopen your wallet.');
  if (!result.snapshot || result.snapshot.accountId !== actor) throw Error('Wallet account does not match. Reopen your wallet.');
  const value = result.value;
  if (!value || value.mode !== 'test') throw Error('请先部署包含测试钱包的 orderService 云函数。');
  store.update(s => {s.walletSummary = result.snapshot.walletSummary;});
  return value;
}
const api = require('./api');

function withdrawalStatus(row) {
  if (!row) return 'processing';
  if (row.status === 'rejected') return 'rejected';
  const state = row.state || row.transfer_state || '';
  if (state === 'SUCCESS' || (row.status === 'approved' && !row.out_bill_no && !state)) return 'approved';
  if (state === 'WAIT_USER_CONFIRM') return 'wait_confirm';
  return 'processing';
}

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

async function finishWithdrawal(wallet, transfer) {
  let current = transfer;
  const wid = (transfer && (transfer.withdrawal_id || transfer.id)) || '';
  if (transfer && transfer.package_info && wx.requestMerchantTransfer && wallet && wallet.mchId) {
    const answer = await new Promise((resolve) => wx.requestMerchantTransfer({
      mchId: wallet.mchId, appId: wallet.appId, package: transfer.package_info, complete: resolve,
    }));
    const errMsg = String((answer && (answer.errMsg || answer.errmsg)) || '');
    const explicitCancel = /cancel/i.test(errMsg) || (errMsg && !/ok/i.test(errMsg));
    current = await api.get('/api/wallet/withdrawals/' + wid + '/status').catch(() => transfer);
    if (!explicitCancel) {
      for (let attempt = 0; attempt < 2 && current && (current.state || current.transfer_state) === 'WAIT_USER_CONFIRM'; attempt++) {
        await wait(800);
        current = await api.get('/api/wallet/withdrawals/' + wid + '/status').catch(() => current);
      }
    }
    // 用户在微信收款页明确取消或拉起失败且仍在待确认态：立即撤销并把余额退回
    if (explicitCancel && current && (current.state || current.transfer_state) === 'WAIT_USER_CONFIRM') {
      const cancelled = await api.post('/api/wallet/withdrawals/' + wid + '/cancel', {}).catch(() => null);
      if (cancelled && cancelled.ok) {
        current = { ...current, status: 'rejected', state: 'CANCELLED' };
      }
      await overview().catch(() => null);
    }
  }
  const state = (current && (current.state || current.transfer_state)) || '';
  return { withdrawal: {
    id: (current && (current.withdrawal_id || current.id)) || wid,
    status: withdrawalStatus(current),
    state,
    package_info: (current && current.package_info) || (transfer && transfer.package_info) || '',
    canConfirm: state === 'WAIT_USER_CONFIRM' && !!((current && current.package_info) || (transfer && transfer.package_info)),
  } };
}

async function confirmWithdrawal(wallet, withdrawal) {
  const wid = withdrawal && (withdrawal.id || withdrawal.withdrawal_id);
  if (!wid) throw Error('提现记录无效');
  const latest = await api.get('/api/wallet/withdrawals/' + wid + '/status').catch(() => withdrawal);
  const transfer = {
    ...withdrawal,
    ...latest,
    withdrawal_id: wid,
    package_info: (latest && latest.package_info) || (withdrawal && withdrawal.package_info) || '',
  };
  if ((transfer.state || transfer.transfer_state) !== 'WAIT_USER_CONFIRM') {
    return { withdrawal: { id: wid, status: withdrawalStatus(transfer), state: transfer.state || transfer.transfer_state || '', canConfirm: false } };
  }
  return finishWithdrawal(wallet, transfer);
}

async function cancelWithdrawal(id) {
  if (!id) throw Error('提现记录无效');
  const res = await api.post('/api/wallet/withdrawals/' + id + '/cancel', {});
  if (!res || res.ok === false) throw Error((res && res.message) || '撤销失败，请刷新重试');
  return res;
}

async function withdraw(amount) {
  if (require('./merge-mode').enabled) {
    const wallet = await overview();
    const transfer = await api.post('/api/wallet/withdraw', {amount_cents: Number(amount)});
    return finishWithdrawal(wallet, transfer);
  }
  // Existing order queue persists the operation ID across response loss and retries.
  return require('./orders').act('walletWithdraw', {amount_cents: amount});
}
module.exports = {overview, withdraw, confirmWithdrawal, cancelWithdrawal};
