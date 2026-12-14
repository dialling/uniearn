// 2026-12-06: Gym coupon post form. The student picks the sports centre first (SIP or Taicang, each with its own sports),
// then sport, day and time. No new order fields: the title carries centre, sport, day and time, the session start is the
// task deadline (task_due_at), and the note is the description. The runner books it in the XJTLU app with their coupon.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const root=path.join(__dirname,'..'),g=require('../utils/gym-coupon'),flags=require('../utils/feature-flags');
assert.equal(flags.tcGymForm,true);assert.equal(g.enabled('gym'),true);assert.equal(g.enabled('trash'),false);

// each centre has its own sports, as in the XJTLU sports app
const sip=g.sports('sip',false).map(s=>s.label),tc=g.sports('tc',false).map(s=>s.label);
assert.equal(sip.length,16);assert.equal(tc.length,18);
assert.ok(sip.includes('Climbing')&&sip.includes('Rowing machine')&&!sip.includes('Swimming'));
assert.ok(tc.includes('Swimming')&&tc.includes('Pickleball')&&!tc.includes('Climbing'));
assert.deepEqual(g.sports('',false),[],'no sports before a centre is chosen');
assert.equal(g.sports('tc',true)[1].label,'羽毛球');
// 2026-12-06: the centre picker shows just SIP and TC, side by side
assert.deepEqual(g.centres(false).map(c=>c.code),['SIP','TC']);assert.deepEqual(g.centres(true).map(c=>c.code),['SIP','TC']);
// 2026-12-06: every sport has its own icon file, shown 8 per swipe page (4 × 2) like the XJTLU sports app
for(const c of ['sip','tc'])for(const x of g.sports(c,false)){assert.equal(x.icon,'/assets/sports/'+x.id+'.svg');assert.ok(fs.existsSync(path.join(root,x.icon)),'icon for '+x.id);}
assert.deepEqual(g.pages(g.sports('sip',false)).map(p=>p.length),[8,8]);assert.deepEqual(g.pages(g.sports('tc',false)).map(p=>p.length),[8,8,2]);

// days and slots in China time: 10:00–21:00, 30 minutes' notice, a 2-hour booking must end by 21:00
const now=Date.parse('2026-12-06T22:59:00+08:00');
// 2026-12-06: today is always listed first (greyed out once no hour is left), then 6 more days, all in one row
const days=g.days(false,now);assert.equal(days.length,7);assert.equal(days[0].key,'2026-12-06');assert.equal(days[0].top,'Today');assert.equal(days[0].open,false,'tonight has no slot left');
assert.equal(days[1].top,'Mon');assert.equal(days[1].num,'7');assert.equal(days[1].open,true);assert.equal(g.days(true,now)[0].top,'今天');
assert.equal(g.slots('2026-12-07',1,now)[0].end,'11:00');
const morning=Date.parse('2026-12-07T09:45:00+08:00');
assert.deepEqual(g.slots('2026-12-07',1,morning).filter(s=>s.open).map(s=>s.hour)[0],11,'10:00 is only 15 minutes away');
assert.equal(g.slots('2026-12-07',2,now).find(s=>s.hour===20).open,false,'20:00 + 2 hours runs past closing');
assert.equal(g.slots('2026-12-07',1,now).find(s=>s.hour===20).open,true);

// title, slip and start time
const o={centre:'tc',sport:'badminton',day:'2026-12-07',hour:18,hours:1};
assert.equal(g.title(o,false),'Gym coupon · Badminton · Taicang · Mon 7 Dec 18:00–19:00');
assert.equal(g.title({...o,centre:'sip',hours:2},true),'健身券 · 羽毛球 · SIP · 12月7日 周一 18:00–20:00');
assert.equal(g.title({...o,sport:''},false),'','nothing until every choice is made');
assert.deepEqual(g.slip(o,false),{sport:'Badminton',centre:'Taicang Sports Centre',day:'Mon 7 Dec',time:'18:00–19:00'});
assert.equal(g.startAt(o),Date.parse('2026-12-07T18:00:00+08:00'));
const many={centre:'sip',sport:'badminton',day:'2026-12-07',times:[19,12,18]};
assert.deepEqual(g.hoursOf(many),[12,18,19]);assert.equal(g.title(many,false),'Gym coupon · Badminton · SIP · Mon 7 Dec 12:00–13:00, 18:00–20:00');assert.equal(g.slip(many,true).time,'12:00–13:00、18:00–20:00');
assert.equal(g.startAt(many),Date.parse('2026-12-07T12:00:00+08:00'),'the runner must book before the first hour');assert.equal(g.title({...many,times:[]},false),'');

// 2026-12-06: job cards read the booking back from the title, in the runner's language (the day comes from the deadline)
const zhTitle=g.title(many,true),due=g.startAt(many);
assert.deepEqual(g.parse(zhTitle,false,due),{sport:'Badminton',icon:'/assets/sports/badminton.svg',centre:'SIP Sports Centre',code:'SIP',day:'Mon 7 Dec',time:'12:00–13:00, 18:00–20:00',hours:3});
assert.deepEqual(g.parse(g.title(o,false),true,g.startAt(o)),{sport:'羽毛球',icon:'/assets/sports/badminton.svg',centre:'太仓体育馆',code:'TC',day:'12月7日 周一',time:'18:00–19:00',hours:1});
assert.equal(g.parse(g.title(o,false),false).day,'Mon 7 Dec','no deadline: the day as written');
assert.equal(g.isGym(g.title(o,false)),true);assert.equal(g.isGym('Gym coupon: selling 2 coupons, ¥30 each'),false,'old free-text posts stay plain tasks');assert.equal(g.isGym('Bring a drink please'),false);
global.wx={getStorageSync:()=>null};const xp=require('../utils/xp-orders');
assert.equal(xp.toRequest({id:21,type:'other',title:g.title(o,false),status:'pending'}).service,'gym');
assert.equal(xp.toRequest({id:22,type:'food',title:g.title(o,false),status:'pending'}).service,'','only tasks');
assert.equal(xp.toRequest({id:23,type:'other',title:'Trash run · Building 3 · Room 512',status:'pending'}).service,'trash');
// the Jobs hall card: coupon icon, "Gym coupon" type and a booking slip instead of the one long title line
const hallWxml=fs.readFileSync(path.join(root,'pages/jobs/index.wxml'),'utf8'),hallJs=fs.readFileSync(path.join(root,'pages/jobs/index.js'),'utf8');
assert.equal(hallWxml.split(`item.gym?'gym':item.survey?'survey':item.category==='task'?'task'`).length-1,2,'job cards and Done rows use the coupon icon');
assert.ok(fs.existsSync(path.join(root,'assets/icons3d/gym.svg')));
assert.ok(hallWxml.includes(`item.gym?(zh?'健身券':'Gym coupon'):item.survey?(zh?'填问卷':'Survey'):item.type`));/* 2026-12-06: the job card keeps the short name; the status line says it is a booking to help with */assert.ok(hallWxml.includes(`<text class="nj-sub">{{item.gym?(zh?'帮订场 · ':'Help book · '):item.car?(zh?'拼车 · ':'Car pool · '):''}}{{tab==='done'?`));
assert.ok(hallWxml.includes('<block wx:if="{{item.gym}}"><template is="gym-slip" data="{{gym:item.gym}}"/></block>'),'job card shows the shared booking slip (utils/gym-slip.wxml)');
assert.ok(hallWxml.indexOf('is="gym-slip"')<hallWxml.indexOf(`<block wx:elif="{{item.category==='task'}}"><view class="nj-task-line {{item.trash?'is-door':''}}"><text class="job-task-title">`),'other tasks keep the title line');
assert.ok(hallJs.includes(`gym=task&&rs.length===1&&rs[0].service==='gym'?require('../../utils/gym-coupon').parse(rs[0].title,zh,rs[0].dueAt):null`)&&hallJs.includes('*/gym,laundry,'));

// template: every Gym handler exists on the page and every tap carries its data
const wxml=fs.readFileSync(path.join(root,'pages/task-post/index.wxml'),'utf8');
const gym=wxml.slice(wxml.indexOf('<block wx:elif="{{gym}}">'),wxml.indexOf('<!-- 1 What -->'));
assert.ok(gym.length>0&&wxml.indexOf('<block wx:if="{{trash}}">')<wxml.indexOf('<block wx:elif="{{gym}}">'),'Gym follows the Trash run block in one if/elif/else chain');
for(const bit of ['wx:for="{{gymCentres}}"','data-field="centre" data-value="{{item.id}}" bindtap="gymPick"','wx:if="{{gymCentre}}"','wx:for="{{gymSportPages}}"','wx:for="{{sportPage}}"','src="{{item.icon}}"','bindscroll="gymSportScroll"','paging-enabled',`class="gy-dot {{gymSportPage===index?'on':''}}"`,'data-field="sport" data-value="{{item.id}}" bindtap="gymPick"','wx:if="{{gymSport}}"','data-field="day" data-value="{{item.key}}" bindtap="gymPick"','class="gy-days" role="radiogroup"','class="gy-hours"','{{item.end}}','role="checkbox" aria-checked="{{item.on}}"','data-hour="{{item.hour}}" bindtap="gymPickTime"','class="gy-slip"','{{gymSlip.time','data-field="note" bindinput="text"'])assert.ok(gym.includes(bit),'gym form has '+bit);
assert.ok(!gym.includes('+1')&&!gym.includes('data-field="hours"')&&!gym.includes('scroll-view scroll-x enhanced show-scrollbar="{{false}}" class="gy-days"'),'no 1 hour / 2 hours switch and no sideways day scroll');
assert.ok(!gym.includes('setTaskMode')&&!gym.includes('handlePhoto'),'no Offline/Online switch and no photos on the gym form');
assert.ok(wxml.indexOf('wx:if="{{gymCentre}}" class="flow-card')<wxml.indexOf('wx:if="{{gymSport}}"'),'the centre comes before the sport');

// page: centre first, then sport, day and time; the order carries the title, the session start as deadline, and the note
let def;global.Page=x=>{def=x;};global.getApp=()=>({globalData:{}});
const storage={};global.wx={getStorageSync:k=>storage[k],setStorageSync:(k,v)=>{storage[k]=v;},removeStorageSync:k=>{delete storage[k];},redirectTo(o){global.wx.last=o.url;},showToast(){},getSystemInfoSync:()=>({})};
const store=require('../utils/store');store.reset();
store.update(s=>{s.language='en';s.profile={...s.profile,onboarded:true,loggedOut:false,campusId:'taicang',universityId:'xjtlu',accountId:'a1',phone:'13800000001',name:'Mia'};});
require('../utils/util').getToken=()=>'t';
const orders=require('../utils/orders');let sent=null;orders.act=async(action,args)=>{sent={action,...args};return {id:'xp-1'};};orders.upload=async p=>p;
require('../pages/task-post/index');
for(const h of ['gymPick','gymPickTime','gymSportScroll'])assert.equal(typeof def[h],'function',h+' is a page handler');
const page={...def,data:structuredClone(def.data),setData(v,cb){Object.assign(this.data,v);if(cb)cb();}};
page.onLoad({service:'gym'});
assert.equal(page.data.gym,true);assert.equal(page.data.trash,false);assert.equal(page.data.gymCentre,'','no centre is chosen for the student');
// 2026-12-06: Gym coupon starts from ¥3, even on Taicang where other tasks start from ¥2
assert.equal(page.data.minPrice,3);assert.equal(page.data.priceText,'3');assert.deepEqual(page.data.prices,[3,5,8,15]);
page.handlePrice({currentTarget:{dataset:{value:2}}});assert.equal(page.data.validPrice,false,'¥2 is below the gym minimum');page.priceBlur();assert.equal(page.data.priceText,'3');
assert.equal(page.data.gymCentres.length,2);assert.equal(page.data.validTitle,false);assert.equal(page.data.postLabel,'Choose a sports centre');
const tap=(field,value)=>page.gymPick({currentTarget:{dataset:{field,value}}});
tap('centre','sip');assert.equal(page.data.gymSports.length,16);assert.equal(page.data.gymSportPages.length,2);assert.equal(page.data.gymSportPage,0);
page.gymSportScroll({detail:{scrollLeft:315,scrollWidth:630}});assert.equal(page.data.gymSportPage,1,'the dots follow the swipe');
page.gymSportScroll({detail:{scrollLeft:5000,scrollWidth:630}});assert.equal(page.data.gymSportPage,1,'never past the last page');assert.equal(page.data.postLabel,'Choose a sport');
tap('sport','climbing');assert.equal(page.data.postLabel,'Choose a time');assert.equal(page.data.gymDay,page.data.gymDays.find(d=>d.open).key,'the first day with open hours is already picked');
assert.equal(page.data.gymDays[0].top,'Today');
const day=page.data.gymDays[1].key;tap('day',day);assert.equal(page.data.gymSlots.length,11,'10:00 to 20:00 tomorrow');assert.ok(page.data.gymSlots.every(x=>x.open),'only bookable hours are listed');
const hourTap=h=>page.gymPickTime({currentTarget:{dataset:{hour:h}}}),row=h=>page.data.gymSlots.find(x=>x.hour===h);
hourTap(19);assert.equal(page.data.validTitle,true);assert.match(page.data.postLabel,/^Post booking · ¥/);assert.deepEqual(page.data.gymTimes,[19]);assert.equal(row(19).on,true);assert.equal(row(20).on,false);
hourTap(20);assert.deepEqual(page.data.gymTimes,[19,20],'a second tap adds another hour');assert.match(page.data.title,/19:00–21:00$/);assert.ok(row(19).lead&&row(20).join,'back-to-back hours join into one block');
hourTap(12);assert.deepEqual(page.data.gymTimes,[12,19,20],'any hours can be picked');assert.match(page.data.title,/12:00–13:00, 19:00–21:00$/);assert.equal(row(12).lead||row(12).join,false);
hourTap(12);assert.deepEqual(page.data.gymTimes,[19,20],'tapping a chosen hour again cancels it');hourTap(20);hourTap(19);assert.deepEqual(page.data.gymTimes,[]);assert.equal(page.data.validTitle,false);assert.equal(page.data.postLabel,'Choose a time');
hourTap(19);hourTap(20);
const before=page.data.gymDay;tap('day',page.data.gymDays.find(d=>!d.open)?.key||'none');assert.equal(page.data.gymDay,before,'a greyed-out day cannot be chosen');
tap('centre','tc');assert.equal(page.data.gymSportPage,0,'a new centre starts on page 1');assert.equal(page.data.gymSportPages.length,3);assert.equal(page.data.gymSport,'','Climbing is not at Taicang, so the sport is cleared');assert.equal(page.data.validTitle,false);
tap('sport','badminton');assert.deepEqual(page.data.gymTimes,[19,20],'day and time stay when only the sport changes');
// 2026-12-06: basketball and golf cost too much for one person, so they book 1 hour only
assert.ok(wxml.includes('<view class="tp-note">{{gymOneHour?gymOneHour:'),'the note says why');assert.equal(g.maxHours('basketball'),1);assert.equal(g.maxHours('golf'),1);assert.equal(g.maxHours('badminton'),0);assert.equal(page.data.gymOneHour,'');
tap('sport','basketball');assert.deepEqual(page.data.gymTimes,[19],'switching to basketball keeps only the first hour');assert.equal(page.data.gymOneHour,'Basketball is 1 hour only, as it costs too much for one person. Tap another hour to switch.');assert.match(page.data.title,/19:00–20:00$/);
hourTap(12);assert.deepEqual(page.data.gymTimes,[12],'a new tap switches the hour instead of adding one');hourTap(12);assert.deepEqual(page.data.gymTimes,[],'tapping it again still cancels');
tap('sport','golf');hourTap(14);hourTap(15);assert.deepEqual(page.data.gymTimes,[15]);assert.match(page.data.gymOneHour,/^Golf is 1 hour only/);
tap('sport','badminton');assert.equal(page.data.gymOneHour,'');hourTap(15);hourTap(19);hourTap(20);assert.deepEqual(page.data.gymTimes,[19,20],'badminton can take several hours again');
(async()=>{
 page.setData({note:'2 players',phone:'13800000001'});await page.post();
 assert.ok(sent,'the order was created');const d=sent.data;
 assert.equal(d.category,'task');assert.equal(d.taskMode,'online','booked online, so both campuses see it (2026-12-07)');
 assert.equal(d.title,'Gym coupon · Badminton · Taicang · '+g.dayLabel(day,false)+' 19:00–21:00');
 assert.equal(d.dueAt,Date.parse(day+'T19:00:00+08:00'),'book it before the session starts');
 assert.equal(d.note,'2 players');assert.deepEqual(d.orderPictures,[]);
 assert.equal(require('../utils/xp-orders').bodyOf(d).task_due_at,d.dueAt,'the start time goes to the server as task_due_at');
 // the plain task form is unchanged
 const other={...def,data:structuredClone(def.data),setData(v,cb){Object.assign(this.data,v);if(cb)cb();}};other.onLoad({service:'market'});/* 2026-12-07: not Laundry, which has its own ¥8 floor for the runner */assert.equal(other.data.gym,false);assert.equal(other.data.minPrice,2,'other Taicang tasks still start from ¥2');
 console.log('Gym coupon form: centre first, its own sports, 10:00–21:00 slots, title + deadline + note on the order passed');
})().catch(e=>{console.error(e);process.exitCode=1;});
