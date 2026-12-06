// 2026-12-06: Trash run post form (Taicang service grid, switch: feature-flags tcTrashForm).
// The runner needs the dorm: the student picks one of their saved dorm addresses (gender, building and room are
// all in it), then may add a photo and note. No deadline, no help type.
// No new order fields: building and room travel as the order's dorm/room (delivery_location), gender as dorm_type,
// the title carries building and room so runners see them on the job card, and the note goes in description.
const campus = require('./campus');
const enabled = serviceId => !!require('./feature-flags').tcTrashForm && serviceId === 'trash';
const GENDER = { male: ['男生宿舍', 'Men\'s dorm'], female: ['女生宿舍', 'Women\'s dorm'] };
const cleanRoom = room => String(room || '').replace(/\s/g, '').slice(0, 6);
const validRoom = room => /^[A-Za-z0-9-]{1,6}$/.test(cleanRoom(room));
// the student's saved dorm addresses on this campus (not "other" places: trash is collected from the room)
function dorms(zh) {
  let list = [];
  try { list = require('./saved-routes').list(); } catch (_) { return []; }
  return list.filter(r => r.destinationType !== 'place' && r.dorm && validRoom(r.room)).map(r => ({
    id: r.id, dorm: r.dorm, room: cleanRoom(r.room), gender: r.dormGender || '', default: !!r.default,
    label: r.name && !['My dorm', '我的宿舍'].includes(r.name) ? r.name : (zh ? '我的宿舍' : 'My dorm'),
    place: zh ? campus.buildingLabel(r.dorm, 'zh') + ' ' + cleanRoom(r.room) + '室' : campus.buildingLabel(r.dorm, 'en') + ' · Room ' + cleanRoom(r.room),
    genderLabel: GENDER[r.dormGender] ? GENDER[r.dormGender][zh ? 0 : 1] : ''
  }));
}
function title(code, room, zh) {
  const r = cleanRoom(room);
  return zh ? '扔垃圾 · ' + code + ' ' + r + '室' : 'Trash run · ' + campus.buildingLabel(code, 'en') + ' · Room ' + r;
}
// 2026-12-06 (user chose "use title for now"): the server has no service field yet (order type is 'other' for every task),
// so a Trash run is recognised by the title this form writes ("Trash run · …" / "扔垃圾 · …"; older posts "Trash run: …").
// Replace with the server's own field once it exists. Off with tcTrashForm.
const isTrash = t => !!require('./feature-flags').tcTrashForm && /^\s*(Trash run|扔垃圾)\s*[·:：]/i.test(String(t || ''));
module.exports = { enabled, dorms, cleanRoom, validRoom, title, isTrash };
