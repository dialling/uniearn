// 2026-12-06: one phone number for the student across every form. The last full 11-digit number typed in any form
// (order forms, addresses, profile, runner application) becomes the default the next time any form needs a phone.
// Before anything is typed it falls back to the last task phone, the profile phone, the WeChat phone, then saved
// addresses. Kept on this phone per account, like the saved addresses; nothing new is sent to the server.
const store = require('./store');
const clean = p => String(p || '').replace(/\D/g, '');
const valid = p => /^1\d{10}$/.test(clean(p));
const owner = s => ((s && s.profile) || {}).accountId || 'local';
function get() {
  const s = store.get(), pr = s.profile || {}, id = owner(s);
  const routes = (s.routes || []).filter(r => !r.accountId || r.accountId === id);
  const list = [(s.myPhones || {})[id], (s.taskPhones || {})[id], pr.phone, pr.wechatPhone]
    .concat(routes.filter(r => r.default).map(r => r.phone), routes.map(r => r.phone));
  return clean(list.find(valid));
}
function remember(p) {
  if (!valid(p)) return false;
  const phone = clean(p);
  store.update(s => { const id = owner(s); if ((s.myPhones || {})[id] !== phone) s.myPhones = { ...(s.myPhones || {}), [id]: phone }; });
  return true;
}
module.exports = { get, remember, valid, clean };
