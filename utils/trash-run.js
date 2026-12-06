// 2026-12-06: Trash run post form (Taicang service grid, switch: feature-flags tcTrashForm).
// The runner only needs the building and room, so the form asks for those plus an optional photo and note.
// No new order fields: building and room travel as the order's dorm/room (delivery_location), the title carries
// them too so runners see them on the job card before taking it, and the note goes in description.
const tc = require('./taicang-campus'), campus = require('./campus');
const enabled = serviceId => !!require('./feature-flags').tcTrashForm && serviceId === 'trash';
function buildings(zh) {
  const codes = tc.isTaicang() ? tc.buildings() : campus.buildings();
  return codes.map(code => ({ code, label: campus.buildingLabel(code, zh ? 'zh' : 'en'), num: String(code).replace(/\D/g, '') || campus.buildingLabel(code, zh ? 'zh' : 'en') }));
}
// the student's default saved dorm on this campus, if any
function savedSpot() {
  try {
    const list = require('./saved-routes').list().filter(r => r.destinationType !== 'place' && r.dorm);
    const r = list.find(x => x.default) || list[0];
    return r ? { dorm: r.dorm, room: r.room || '' } : null;
  } catch (_) { return null; }
}
const cleanRoom = room => String(room || '').replace(/\s/g, '').slice(0, 6);
const validRoom = room => /^[A-Za-z0-9-]{1,6}$/.test(cleanRoom(room));
function title(code, room, zh) {
  const r = cleanRoom(room);
  return zh ? '扔垃圾 · ' + code + ' ' + r + '室' : 'Trash run · ' + campus.buildingLabel(code, 'en') + ' · Room ' + r;
}
// 2026-12-06 (user chose "use title for now"): the server has no service field yet (order type is 'other' for every task),
// so a Trash run is recognised by the title this form writes ("Trash run · …" / "扔垃圾 · …"; older posts "Trash run: …").
// Replace with the server's own field once it exists. Off with tcTrashForm.
const isTrash = t => !!require('./feature-flags').tcTrashForm && /^\s*(Trash run|扔垃圾)\s*[·:：]/i.test(String(t || ''));
module.exports = { enabled, buildings, savedSpot, cleanRoom, validRoom, title, isTrash };
