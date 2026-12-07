// 2026-12-07 (user): every address needs menʼs / womenʼs dorms. Addresses saved before that rule may have none, and nothing
// fills it in for them: when the student posts with such a dorm address (any service, any campus) they are asked once,
// the answer is saved to that address and posting continues. No answer → no post.
const ok = g => g === 'male' || g === 'female';
const need = a => !!a && a.destinationType !== 'place' && !!a.dorm && !ok(a.dormGender);
function ask(zh) {
  return new Promise(resolve => wx.showActionSheet({
    alertText: zh ? '这个地址是男寝还是女寝？' : 'Is this a menʼs or womenʼs dorm?',
    itemList: zh ? ['男寝', '女寝'] : ['Menʼs dorms', 'Womenʼs dorms'],
    success: r => resolve(['male', 'female'][r.tapIndex] || ''),
    fail: () => resolve('')
  }));
}
// a: { routeId, destinationType, dorm, dormGender }; routes: the saved-routes module the page uses.
// Returns the dorm gender ('' if the student closed the question; the caller stops posting).
async function ensure(a, routes, zh) {
  if (!need(a)) return a.dormGender || '';
  const g = await ask(zh);
  if (!g) { try { wx.showToast({ title: zh ? '请选择男寝或女寝后再发布' : 'Choose menʼs or womenʼs dorms to post', icon: 'none' }); } catch (_) {} return ''; }
  try { const old = routes.list().find(x => x.id === a.routeId); if (old) routes.save({ ...old, dormGender: g }); } catch (_) {}
  return g;
}
module.exports = { need, ask, ensure };
