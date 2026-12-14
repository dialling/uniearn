// 2026-12-06: Trash run post form. No Offline/Online choice and no deadline; the student picks a saved dorm address
// (gender, building, room), which the runner gets as title + dorm/room + dorm type,
// and the student's photo and note are optional. The note travels as the order description and shows on the task page.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const root=path.join(__dirname,'..'),tr=require('../utils/trash-run'),flags=require('../utils/feature-flags');
assert.equal(flags.tcTrashForm,true);assert.equal(tr.enabled('trash'),true);assert.equal(tr.enabled('laundry'),false);
assert.equal(tr.validRoom('512'),true);assert.equal(tr.validRoom(' 5 12 '),true);assert.equal(tr.validRoom(''),false);assert.equal(tr.validRoom('房间'),false);
assert.equal(tr.title('3号楼','512',false),'Trash run · Building 3 · Room 512');assert.equal(tr.title('3号楼','512',true),'扔垃圾 · 3号楼 512室');
assert.ok(tr.title('7号楼','A-1203',false).length<=40,'the title fits the 40-character order title');

// template: every handler and field the trash cards use exists, and the help-type switch is only in the other branch
const wxml=fs.readFileSync(path.join(root,'pages/task-post/index.wxml'),'utf8');
const trash=wxml.slice(wxml.indexOf('<block wx:if="{{trash||laundry||buy}}">'),wxml.indexOf('<block wx:elif="{{gym}}">'));
assert.ok(trash.includes('wx:for="{{trashAddrs}}"')&&trash.includes('data-id="{{item.id}}" bindtap="trashPick"'),'saved dorm addresses, tap to choose');
assert.ok(trash.includes('bindtap="trashAdd"')&&trash.includes('class="tr-change" role="button" bindtap="trashManage"')&&trash.includes('{{item.place}}')&&trash.includes('{{item.genderLabel}}'));
assert.ok(!wxml.includes('deadline-card'),'no deadline card on any task (removed 2026-12-08)');
assert.ok(trash.includes('data-field="note" bindinput="text"')&&trash.includes('bindtap="handlePhoto"'));
assert.ok(!trash.includes('setTaskMode'),'no Offline/Online choice on the trash form');
assert.ok(wxml.includes('<view wx:else class="flow-card tp-card">'),'the normal task card stays for other tasks');
const view=fs.readFileSync(path.join(root,'pages/task/index.wxml'),'utf8');
assert.equal((view.match(/wx:if="\{\{(?:surveyInfo\?surveyInfo\.note:)?request\.note\}\}" class="tk-brief-note"/g)||[]).length,2,'the runner and the poster see the note');

// page: prefilled from the saved dorm, building/room required, and the order carries dorm, room, note and the title
let def;global.Page=x=>{def=x;};global.getApp=()=>({globalData:{}});
const storage={};global.wx={getStorageSync:k=>storage[k],setStorageSync:(k,v)=>{storage[k]=v;},removeStorageSync:k=>{delete storage[k];},redirectTo(o){global.wx.last=o.url;},showToast(){},getSystemInfoSync:()=>({})};
const store=require('../utils/store');store.reset();
store.update(s=>{s.language='en';s.profile={...s.profile,onboarded:true,loggedOut:false,campusId:'taicang',universityId:'xjtlu',accountId:'a1',phone:'13800000001',name:'Mia'};
 s.routes=[{id:'r1',accountId:'a1',campusId:'taicang',default:true,name:'My dorm',station:'x',dorm:'2号楼',room:'305',dormGender:'male',destinationType:'dorm'},{id:'r2',accountId:'a1',campusId:'taicang',name:'Friend',station:'x',dorm:'3号楼',room:'512',dormGender:'female',destinationType:'dorm'},{id:'r3',accountId:'a1',campusId:'taicang',name:'Library',station:'x',deliveryAddress:'Library gate',destinationType:'place'}];});
require('../utils/util').getToken=()=>'t';
const orders=require('../utils/orders');let sent=null;orders.act=async(action,args)=>{sent={action,...args};return {id:'xp-1'};};orders.upload=async p=>p;
require('../pages/task-post/index');
const page={...def,data:structuredClone(def.data),setData(v,cb){Object.assign(this.data,v);if(cb)cb();}};
page.onLoad({service:'trash'});
assert.equal(page.data.trash,true);assert.equal(page.data.trashRouteId,'r1');assert.equal(page.data.trashDorm,'2号楼');assert.equal(page.data.trashRoom,'305');assert.equal(page.data.trashGender,'male');assert.equal(page.data.deadlineMode,'none');assert.equal(page.data.deadlineReady,true);
assert.equal(page.data.trashAddrs.length,2,'the Other place is left out');assert.equal(page.data.trashAddrs[0].place,'Building 2, Room 305');assert.equal(page.data.trashAddrs[0].genderLabel,"Men's dorm");
assert.equal(page.data.title,'Trash run · Building 2 · Room 305');assert.equal(page.data.validTitle,true);assert.match(page.data.postLabel,/^Post trash run · ¥/);
page.trashUse(null);assert.equal(page.data.validTitle,false);assert.equal(page.data.postLabel,'Add your dorm address');
page.trashPick({currentTarget:{dataset:{id:'r2'}}});assert.equal(page.data.trashRouteId,'r2');
(async()=>{
 /* 2026-12-06: no photo and no note (or only spaces) → nothing is posted */
 page.setData({note:'   ',photos:[],phone:'13800000001'});await page.post();assert.equal(sent,null,'a Trash run needs a photo or a note');
 assert.ok(wxml.includes('||(trash&&!photos.length&&!note)}}"'),'the post button stays off until a photo or note is added');
 page.setData({note:'2 bags by the door'});await page.post();
 assert.ok(sent,'the order was created');const d=sent.data;
 assert.equal(d.title,'Trash run · Building 3 · Room 512');assert.equal(d.dorm,'3号楼');assert.equal(d.room,'512');assert.equal(d.note,'2 bags by the door');assert.equal(d.dormGender,'female');assert.equal(d.taskMode,'offline');
 // 2026-12-06 icon: a Trash run (guessed from its title until the server stores the kind) shows the trash icon everywhere
 assert.deepEqual(['Trash run · Building 3 · Room 512','扔垃圾 · 3号楼 512室','Trash run: two bags','Bring a drink','My trash run'].map(tr.isTrash),[true,true,true,false,false]);
 const xp=require('../utils/xp-orders');
 assert.equal(xp.toRequest({id:9,type:'other',title:'Trash run · Building 3 · Room 512',status:'pending'}).service,'trash');
 assert.equal(xp.toRequest({id:10,type:'other',title:'Bring a drink please',status:'pending'}).service,'');
 assert.equal(xp.toRequest({id:11,type:'food',title:'Trash run · Building 3 · Room 512',status:'pending'}).service,'','only tasks');
 const jobsWxml=fs.readFileSync(path.join(root,'pages/jobs/index.wxml'),'utf8');
 assert.equal((jobsWxml.match(/item\.trash\?'trash':(item\.laundry\?'laundry':)?(item\.gym\?'gym':)?(item\.survey\?'survey':)?item\.category==='task'\?'task'/g)||[]).length,2,'job cards and Done rows');/* 2026-12-06: Gym coupon sits between Trash run and plain tasks */
 assert.ok(jobsWxml.includes(`{{item.car?(item.car.mode==='together'?(zh?'找人同路':'Go together'):(zh?'找人送我':'Get a ride')):item.buy?item.buyName:item.trash?(zh?'扔垃圾':'Trash run'):`)&&jobsWxml.includes(`:item.type}}</text>`));
 assert.ok(fs.readFileSync(path.join(root,'pages/jobs/index.js'),'utf8').includes('now),trash,items:'),'the job card carries trash');
 assert.ok(fs.readFileSync(path.join(root,'pages/requests/runner-card.wxml'),'utf8').includes(`item.service==='trash'?'trash'`));
 assert.ok(fs.readFileSync(path.join(root,'pages/requests/index.js'),'utf8').includes(`v.service==='trash'?'trash':`));/* 2026-12-06: Gym coupon comes next, then plain tasks */
 assert.ok(fs.readFileSync(path.join(root,'utils/runner-trip-card.js'),'utf8').includes(`service:trashTrip?'trash':`),'runner trip cards carry trash');/* 2026-12-06: then Gym coupon */
 // other tasks are unchanged: no dorm, room or note
 const other={...def,data:structuredClone(def.data),setData(v,cb){Object.assign(this.data,v);if(cb)cb();}};other.onLoad({});assert.equal(other.data.trash,false);
 // 2026-12-06 runner task page: door plaque from the order's own fields, trash-only finish area wired to the real handlers
 assert.deepEqual(tr.plate({service:'trash',dorm:'3号楼',room:'512',floor:5,dormGender:'male'},false),{building:'Building 3',room:'512',floor:'Floor 5',gender:"Men's dorm",place:'Building 3, Room 512',detail:"Floor 5, Men's dorm"});
 assert.deepEqual(tr.plate({service:'trash',dorm:'3号楼',room:'1218',dormGender:'female'},true),{building:'3号楼',room:'1218',floor:'12 楼',gender:'女生宿舍',place:'3号楼 1218室',detail:'12 楼，女生宿舍'});
 assert.equal(tr.plate({service:'trash',title:'Trash run: two bags outside room 305'},false).room,'','older title-only posts have no plaque room');
 assert.equal(tr.plate({service:'',dorm:'3号楼',room:'512'},false),null);
 assert.ok(fs.readFileSync(path.join(root,'pages/task/index.js'),'utf8').includes("trashPlate:require('../../utils/trash-run').plate(r,zh,!r.isMine&&require('../../utils/hall-location').roomHidden(r))"));
 // 2026-12-07 (user): Taicang dorms have lifts, so the room stays off open cards (any service) until a runner accepts; SIP keeps it
 { const hl=require('../utils/hall-location');
   assert.equal(hl.roomHidden({status:'waiting',campusId:'taicang'}),true);
   assert.equal(hl.roomHidden({status:'taken',campusId:'taicang'}),false,'shown once a runner accepts');
   assert.equal(hl.roomHidden({status:'waiting',campusId:'sip'}),false,'SIP unchanged');
   assert.equal(hl.detail({status:'waiting',campusId:'taicang',category:'parcel',dorm:'2号楼',room:'305'},'en').room,'','no room on the open Taicang card');
   assert.equal(tr.noRoom('Trash run · Building 1 · Room 942'),'Building 1');assert.equal(tr.noRoom('扔垃圾 · 1号楼 942室'),'1号楼');
   const p=tr.plate({service:'trash',dorm:'3号楼',room:'512',dormGender:'male'},false,true);assert.equal(p.room,'');assert.equal(p.place,'Building 3','the plate shows the building only');
   assert.ok(fs.readFileSync(path.join(root,'pages/jobs/index.js'),'utf8').includes("route:task?(t=>hallLocation.roomHidden(rs[0])?hallLocation.stripRoom(t):t)("),'open Taicang task cards drop the room from any title');
   assert.equal(hl.stripRoom('Laundry: one bag at Building 2 Room 305, wash cold'),'Laundry: one bag at Building 2, wash cold');assert.equal(hl.stripRoom('和室友一起'),'和室友一起');
   assert.ok(fs.readFileSync(path.join(root,'utils/public-order.js'),'utf8').includes('location.roomHidden(r)?location.stripRoom('),'the job preview panel hides it too'); }
 const plateAt=view.indexOf('<block wx:if="{{trashPlate && !request.contactWaiting}}">'),doneAt=view.indexOf('class="flow-card tt-done"');
 assert.ok(plateAt>0&&doneAt>plateAt);
 const tv=view.slice(plateAt,view.indexOf('class="flow-card completion-card"'));/* finishing is its own card after the task card */assert.ok(view.includes('class="flow-card tt-done"')&&doneAt>view.indexOf('class="row task-reward"'));assert.ok(tv.includes('class="tt-fyi"')&&tv.includes("'Note for you'"),'the student note has its own box');
 for(const bit of ['{{trashPlate.place}}','{{trashPlate.detail}}','{{request.note}}','bindtap="chat"','bindtap="phone"','bindtap="handlePhoto"','data-field="note" bindinput="field"','bindtap="done"','bindtap="openCancelJob"','data-photo="{{item}}" bindtap="preview"'])assert.ok(tv.includes(bit),'trash task view has '+bit);
 assert.ok(view.includes(`wx:if="{{request.isRunner && request.status==='taken' && !trashPlate && !gymSlip && !surveyInfo}}" class="task-completion"`),'the general finish area stays for other tasks');/* 2026-12-06: Gym coupon has its own QR code finish */
 assert.ok(view.includes('wx:if="{{!request.contactWaiting && !trashPlate}}" class="task-card-head"'));
 /* 2026-12-06: cards already say Trash run as the type, so the shown title drops it */
 assert.equal(tr.short('Trash run · Building 1 · Room 942'),'Building 1 · Room 942');assert.equal(tr.short('扔垃圾 · 1号楼 942室'),'1号楼 942室');assert.equal(tr.short('Buy milk'),'Buy milk');
 assert.ok(fs.readFileSync(path.join(root,'pages/jobs/index.js'),'utf8').includes("(trash?require('../../utils/trash-run').short(rs[0].title):laundry?require('../../utils/laundry').short(rs[0].title):survey?survey.topic:rs[0].title):"));
 const tc=require('../utils/runner-trip-card').card({id:'t1',category:'task',station:'',dorm:'1号楼'},[{id:'xp-5',category:'task',service:'trash',title:'Trash run · Building 1 · Room 942',status:'taken',dorm:'1号楼',room:'942',reward:2}],'en');
 assert.equal(tc.items[0].title,'Building 1 · Room 942','runner trip card drops the repeated Trash run');
 /* 2026-12-06: the student confirm is one full-width button outside an empty card */
 assert.ok(view.includes('class="tk-confirm-wrap"><button class="tk-confirm" hover-class="tk-confirm-press" bindtap="confirm">{{ui.confirmPre}}{{request.rewardText}}</button>'));
 /* 2026-12-06: Cancel job sheet sends the chosen reason with the same runnerCancel call */
 require('../pages/task/index');const tk={...def,id:'xp-77',data:{...structuredClone(def.data),zh:false},setData(v){Object.assign(this.data,v);}};
 tk.openCancelJob();assert.equal(tk.data.cancelJobOpen,true);sent=null;await tk.submitCancelJob();assert.equal(sent,null,'nothing is sent before a reason is chosen');
 tk.pickCancelJob({currentTarget:{dataset:{value:'personal'}}});await tk.submitCancelJob();assert.deepEqual({a:sent.action,id:sent.id,r:sent.reason},{a:'runnerCancel',id:'xp-77',r:'personal'});assert.equal(tk.data.cancelJobOpen,false);
 assert.ok(view.includes('bindtap="pickCancelJob"')&&view.includes('data-value="mismatch" bindtap="pickCancelJob"')&&view.includes('bindtap="submitCancelJob"'));
 /* 2026-12-06: offline task cards (Trash run included) show who posted them like takeaway; online help keeps its label */
 const hall=fs.readFileSync(path.join(root,'pages/jobs/index.wxml'),'utf8');
 /* 2026-12-06: Trash run cards show the dorm type tag under the title, like takeaway */
 /* the task title + tag are one wx:if block so the route lines stay in its wx:else (a tag between them showed takeaway route lines on task cards) */
 /* 2026-12-06: a Gym coupon slip comes first in the same chain, so the task block may be a wx:elif */
 {const at=Math.max(hall.indexOf(`<block wx:if="{{item.category==='task'}}"><text class="job-task-title">{{item.route}}</text>`),hall.indexOf(`<block wx:elif="{{item.category==='task'}}"><view class="nj-task-line {{item.trash?'is-door':''}}"><text class="job-task-title">{{item.route}}</text>`)),end=hall.indexOf('</view></view></block><block wx:else><view class="nj-a">',at);/* 2026-12-07: title and dorm badge share one line (nj-task-line) */
  assert.ok(at>0&&end>at&&!hall.slice(at,end).includes('wx:else'),'task title and tag stay inside one block, before the route lines');}
 assert.ok(hall.includes('<view wx:if="{{(item.trash||item.laundry) && item.location.genders.length}}" class="nj-task-genders"><text wx:for="{{item.location.genders}}" wx:for-item="genderBadge" wx:key="key" class="badge hall-gender dorm-{{genderBadge.key}}">{{genderBadge.label}}</text></view>'));
 assert.deepEqual(require('../utils/hall-location').group([{category:'task',dormGender:'male',dorm:'1号楼',room:'942'}],'en').genders,[{key:'male',label:'Menʼs dorm'}]);
 assert.ok(hall.includes('wx:if="{{item.pickupCard || item.night || item.category===\'task\'}}" class="job-poster"')&&hall.includes("<text wx:if=\"{{item.category==='task' && !item.taskOffline && !item.gym && !item.survey}}\" class=\"job-poster-tag\">{{item.taskWhen}}</text>"), 'every task card shows the poster; online help is a tag');
 assert.ok(fs.readFileSync(path.join(root,'pages/jobs/index.js'),'utf8').includes("taskOffline:task&&rs[0].taskMode!=='online'"));
 console.log('Trash run form: building + room for the runner, optional photo and note, no help-type switch.');
})().catch(e=>{console.error(e);process.exit(1);});

// 2026-12-07 (user): Trash run quick note: one tap fills "I left the trash outside my door", a second tap takes it out
{
  const fs2 = require('fs'), path2 = require('path');
  const w = fs2.readFileSync(path2.join(__dirname, '../pages/task-post/index.wxml'), 'utf8');
  if (!w.includes('bindtap="trashDoorNoteToggle"')) throw new Error('quick note chip is bound');
  let captured; const keepPage = global.Page; global.Page = o => { captured = o; };
  const keep = global.wx; global.wx = global.wx || { getStorageSync() { return ''; }, setStorageSync() {}, removeStorageSync() {} };
  try { delete require.cache[require.resolve('../pages/task-post/index.js')]; require('../pages/task-post/index.js'); } catch (e) { captured = null; }
  global.wx = keep; global.Page = keepPage;
  if (!captured) throw new Error('task-post page did not load');
  {
    const pg = { ...captured, data: { zh: false, trash: true, note: '' }, setData(p, cb) { Object.assign(this.data, p); cb && cb(); }, handleTotal() {} };
    pg.trashDoorNoteToggle(); if (pg.data.note !== 'I left the trash outside my door' || !pg.data.trashDoorNote) throw new Error('fills the note: ' + pg.data.note);
    pg.trashDoorNoteToggle(); if (pg.data.note !== '' || pg.data.trashDoorNote) throw new Error('second tap clears: ' + pg.data.note);
    pg.data.note = '2 bags'; pg.trashDoorNoteToggle(); if (pg.data.note !== 'I left the trash outside my door. 2 bags') throw new Error('goes in front: ' + pg.data.note);
    pg.trashDoorNoteToggle(); if (pg.data.note !== '2 bags') throw new Error('keeps what was typed: ' + pg.data.note);
  }
}

// 2026-12-13 (user): Trash run is all green, including the parts other forms show in blue
{
 const fs=require('fs'),w=fs.readFileSync('pages/task-post/index.wxml','utf8'),c=fs.readFileSync('pages/task-post/index.wxss','utf8');
 assert.ok(w.includes("tp-page {{trash?'tr-green':''}} {{darkClass}}"));
 for(const part of ['.tp-photo-add{','.tp-round{','.tp-bottom .btn.tp-go:not([disabled]){'])assert.ok(c.includes('.tr-green '+part),part);
 assert.ok(!/1d4ed8|1d3fae/.test(c.split('\n').filter(l=>l.startsWith('.tr-green')).join(''))&&!c.includes('.tr-blue'),'no blue left');
 console.log('trash run colour ok');
}
