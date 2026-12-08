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
// 2026-12-07 (user): the menʼs / womenʼs dorm comes from the saved address only. Nothing fills it in for an older address
// saved without it; the student is asked when they post (utils/dorm-gender-ask).
function dorms(zh) {
  let list = [];
  try { list = require('./saved-routes').list(); } catch (_) { return []; }
  return list.filter(r => r.destinationType !== 'place' && r.dorm && validRoom(r.room)).map(r => ({
    id: r.id, dorm: r.dorm, room: cleanRoom(r.room), gender: r.dormGender || '', default: !!r.default,
    label: r.name && !['My dorm', '我的宿舍'].includes(r.name) ? r.name : (zh ? '我的宿舍' : 'My dorm'),
    place: zh ? campus.buildingLabel(r.dorm, 'zh') + ' ' + cleanRoom(r.room) + '室' : campus.buildingLabel(r.dorm, 'en') + ', Room ' + cleanRoom(r.room),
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
// 2026-12-06: the runner's door plaque on pages/task: building, room, floor and dorm type from the order's own fields.
// No room (older title-only posts) → room '' and the page shows the title instead. Not a Trash run → null.
function plate(r, zh, hideRoom) {
  // 2026-12-07: Laundry is collected from and returned to the same door, so it shows the same plaque
  if (!r || !['trash', 'laundry', 'buy'].includes(r.service)) return null; // 2026-12-08: Buy for me is brought to the same door
  const room = !hideRoom && validRoom(r.room) ? cleanRoom(r.room) : '';
  const floor = Number(r.floor) || campus.floorOfRoom(room) || 0;
  const out = {
    building: r.dorm ? campus.buildingLabel(r.dorm, zh ? 'zh' : 'en') : '',
    room: r.dorm ? room : '',
    floor: floor ? (zh ? floor + ' 楼' : 'Floor ' + floor) : '',
    gender: GENDER[r.dormGender] ? GENDER[r.dormGender][zh ? 0 : 1] : ''
  };
  // 2026-12-06: shown as one address row (like the post form): "Building 1, Room 942" over "Floor 9, Men's dorm"
  // 2026-12-07: Taicang hides the room until a runner accepts (hall-location.roomHidden): the plate then shows the building only
  out.place = out.room ? (zh ? out.building + ' ' + out.room + '室' : out.building + ', Room ' + out.room) : (hideRoom && out.building ? out.building : '');
  out.detail = [out.floor, out.gender].filter(Boolean).join(zh ? '，' : ', ');
  return out;
}
// 2026-12-06: cards already say "Trash run" as the type, so the title drops it for display (the saved title keeps it; isTrash needs it)
// 2026-12-07: the short title without the room ("Building 1 · Room 942" → "Building 1"), for open Taicang cards
const noRoom = t => short(t).replace(/\s*[·,]?\s*Room\s*[A-Za-z0-9-]+\s*$/i, '').replace(/\s*[A-Za-z0-9-]+\s*室\s*$/, '').trim();
const short = t => isTrash(t) ? String(t).replace(/^\s*(Trash run|扔垃圾)\s*[·:：]\s*/i, '') : String(t || '');
module.exports = { enabled, dorms, cleanRoom, validRoom, title, isTrash, plate, short, noRoom };
