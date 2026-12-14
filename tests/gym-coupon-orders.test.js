// 2026-12-06: Gym coupon orders outside the Jobs hall. My orders (poster and runner cards) and the task page use the coupon
// icon and the shared booking slip (utils/gym-slip.wxml), and the runner finishes the job only with the booking QR code.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const root=path.join(__dirname,'..'),read=f=>fs.readFileSync(path.join(root,f),'utf8');
global.wx={getStorageSync:()=>null,setStorageSync(){},showToast(){}};
const g=require('../utils/gym-coupon'),booking={centre:'tc',sport:'badminton',day:'2026-12-07',times:[18,19]};
const title=g.title(booking,false),dueAt=g.startAt(booking);

// the shared slip template and its styles
const slip=read('utils/gym-slip.wxml');
assert.ok(slip.includes('<template name="gym-slip">'));
for(const bit of ['src="{{gym.icon}}"','{{gym.sport}}','{{gym.centre}}','{{gym.day}}','{{gym.time}}'])assert.ok(slip.includes(bit),'slip has '+bit);
assert.ok(read('utils/gym-slip.wxss').includes('.gj-slip{'));
for(const [wxml,wxss] of [['pages/jobs/index.wxml','pages/jobs/index.wxss'],['pages/requests/index.wxml','pages/requests/index.wxss'],['pages/task/index.wxml','pages/task/index.wxss']]){
 assert.ok(read(wxml).includes('<import src="../../utils/gym-slip.wxml"/>'),wxml+' imports the slip');
 assert.ok(read(wxss).includes('@import "../../utils/gym-slip.wxss";'),wxss+' imports the slip styles');
}
assert.ok(read('pages/requests/runner-card.wxml').includes('<import src="../../utils/gym-slip.wxml"/>'));

// My orders, runner card: coupon icon, "Gym coupon" and the slip instead of the long title
const {card}=require('../utils/runner-trip-card');
const runnerCard=card({id:'trip',category:'task',phase:'collect'},[{id:'g1',category:'task',service:'gym',status:'taken',title,dueAt,reward:3}],'en',Date.now());
assert.equal(runnerCard.service,'gym');assert.equal(runnerCard.type,'Gym coupon','short title; "Help book" goes on the status line');assert.equal(card({id:'trip',category:'task',phase:'collect'},[{id:'g1',category:'task',service:'gym',status:'taken',title,dueAt,reward:3}],'zh',Date.now()).type,'健身券');
assert.deepEqual(runnerCard.items[0].gym,{sport:'Badminton',icon:'/assets/sports/badminton.svg',centre:'Taicang Sports Centre',code:'TC',day:'Mon 7 Dec',time:'18:00–20:00',hours:2});
assert.equal(card({id:'t',category:'task',phase:'collect'},[{id:'x',category:'task',status:'taken',title:'Bring a drink please',reward:3}],'en',Date.now()).items[0].gym,null,'other tasks keep their title');
const runnerWxml=read('pages/requests/runner-card.wxml');
assert.ok(runnerWxml.includes(`item.service==='gym'?'gym':item.service==='survey'?'survey':item.category==='task'?'task'`));
assert.ok(runnerWxml.includes('<view wx:if="{{order.gym}}" class="nr-gym"><template is="gym-slip" data="{{gym:order.gym}}"/></view>'));
assert.ok(runnerWxml.includes('<text wx:if="{{!order.gym}}" class="runner-destination nr-dest">'));

// My orders, poster card
const reqJs=read('pages/requests/index.js'),reqWxml=read('pages/requests/index.wxml');
assert.ok(reqJs.includes(`v.gym=v.category==='task'&&v.service==='gym'?require('../../utils/gym-coupon').parse(v.title,zh,v.dueAt):null;v.icon=v.category==='task'?(v.service==='trash'?'trash':v.service==='laundry'?'laundry':v.gym?'gym':v.service==='survey'?'survey':'task')`));
assert.ok(reqWxml.includes(`{{item.gym?(zh?'健身券':'Gym coupon'):item.category==='task'?item.title:item.pickupLabel}}`));
assert.ok(reqWxml.includes('<view wx:if="{{item.gym}}" class="no-gym"><template is="gym-slip" data="{{gym:item.gym}}"/></view>'));
// 2026-12-07: the Completed card uses the short title too, with Help book on its sub line
assert.ok(reqWxml.includes(`{{item.gym?(zh?'健身券':'Gym coupon')+' · '+item.gym.sport+' · '+item.gym.day:item.category==='task'?item.title:`));
assert.ok(reqWxml.includes(`<view wx:else class="hint">{{item.gym?(zh?'帮订场 · ':'Help book · '):''}}{{item.boxes}}`));

// 2026-12-06 (user request, like the Jobs hall): short title "Gym coupon", and "Help book" on the status or sub line,
// so nobody reads it as coupons for sale
for(const f of ['pages/requests/index.wxml','pages/requests/runner-card.wxml','pages/task/index.wxml','pages/task-post/index.wxml','utils/runner-trip-card.js'])assert.ok(!read(f).includes(`'Help book · Gym coupon'`),f+' uses the short title');
assert.ok(reqWxml.includes(`<text wx:if="{{item.gym}}" class="hint">{{zh?'帮订场':'Help book'}}</text>`),'poster card: Help book under the title');
assert.ok(runnerWxml.includes(`<text>{{order.gym?(zh?'帮订场 · ':'Help book · '):''}}{{order.status}}</text>`),'runner card: Help book · status');
const taskX=read('pages/task/index.wxml'),postX=read('pages/task-post/index.wxml');
assert.ok(taskX.includes(`gymSlip?(zh?'健身券 · 帮订场':'Gym coupon · Help book')`),'task page head, like "Task · Offline help"');
assert.ok(taskX.includes(`<view class="task-ticket-type"><image class="task-ticket-type-icon" mode="aspectFit" src="/assets/icons3d/{{serviceIcon}}.svg"/>{{buyInfo?buyInfo.name:laundryInfo?(zh?'洗衣服':'Laundry'):trashPlate?(zh?'扔垃圾':'Trash run'):gymSlip?(zh?'帮订场':'Help book')`));
assert.ok(taskX.includes(`gymSlip?(zh?'健身券':'Gym coupon'):surveyInfo?(zh?'填问卷':'Survey'):ui.badge`));
assert.ok(postX.includes(`gym?(zh?'健身券':'Gym coupon'):survey?(zh?'填问卷':'Survey'):ui.title`)&&postX.includes(`'Help book · Out of coupons?`),'post form: short title, Help book in the line under it');
// task page: slip instead of the title, no free-text edit (it would break the booking), and the QR code finish
const taskWxml=read('pages/task/index.wxml');
assert.equal(taskWxml.split('<template is="gym-slip" data="{{gym:gymSlip}}"/>').length-1,2,'waiting ticket and task details');
assert.ok(taskWxml.includes(`wx:if="{{request.isMine && request.status==='waiting' && !gymSlip && !laundryInfo && !buyInfo && !surveyInfo}}" class="tk-brief-edit"`));
assert.ok(taskWxml.includes(`<view wx:if="{{request.isRunner && request.status==='taken' && gymSlip}}" class="task-completion gq">`));
assert.ok(taskWxml.includes(`<view wx:if="{{request.isRunner && request.status==='taken' && !trashPlate && !gymSlip && !surveyInfo}}" class="task-completion">`),'the plain finish step is not shown for a booking');
const qr=taskWxml.slice(taskWxml.indexOf('class="task-completion gq"'),taskWxml.indexOf('class="task-completion">'));
for(const bit of ['bindtap="handleQr"','disabled="{{sending || !photo}}" bindtap="done"','data-field="note" bindinput="field"','class="tt-cancel" hover-class="tt-cancel-press" bindtap="openCancelJob"'])assert.ok(qr.includes(bit),'QR finish has '+bit);
assert.ok(!qr.includes('giveBack'),'one Cancel job button, like Trash run and takeaway');
// the cancel sheet (shared with Trash run) adds "Not enough coupons" for a booking
assert.ok(taskWxml.includes(`<block wx:if="{{cancelJobOpen && (trashPlate || gymSlip || surveyInfo) && request.isRunner && request.status==='taken'}}">`));
assert.ok(taskWxml.includes(`<view wx:if="{{gymSlip}}" class="soft" data-value="coupon" bindtap="pickCancelJob">`));
// the order engine takes the new reason, with no mark on the runner's record
const wf=require('../utils/workflow');
assert.equal(wf.cancelReason({status:'taken',collected:[],category:'task'},'coupon'),false,'no mark for not enough coupons');
assert.equal(wf.cancelReason({status:'taken',collected:[],category:'task'},'personal'),true);
assert.ok(taskWxml.includes(`mode="{{gymSlip||surveyInfo?'aspectFit':'aspectFill'}}"`),'the poster sees the whole QR code, not a crop');

// 2026-12-07: no 1-hour timer for a booking; it stays up until the booking time, then leaves the Jobs hall
assert.equal(g.past({service:'gym',dueAt:Date.now()+60000}),false);assert.equal(g.past({service:'gym',dueAt:Date.now()-1}),true,'booking time gone');
assert.equal(g.past({service:'',dueAt:Date.now()-1}),false,'other tasks are not affected');assert.equal(g.past({service:'gym',dueAt:0}),false);
{// the booked day AND time (China time): Fri 11 Dec 16:00 is not "past" at 17:00 on an earlier day
 const due=g.startAt({centre:'sip',sport:'badminton',day:'2026-12-11',times:[16,17]}),at=s=>Date.parse(s+'+08:00'),gone=now=>g.past({service:'gym',dueAt:due},now);
 assert.equal(gone(at('2026-12-07T17:00')),false,'same clock time on another day does not count');
 assert.equal(gone(at('2026-12-11T15:59')),false);assert.equal(gone(at('2026-12-11T16:00')),true,'booked day, booked time');assert.equal(gone(at('2026-12-12T09:00')),true);}
assert.equal(g.until(g.parse(title,false,dueAt)),'Mon 7 Dec 18:00');assert.equal(g.until(null),'');
assert.ok(read('pages/jobs/index.js').includes(`open=mergedRows.filter(r=>r.status==='waiting'&&inCampus(r)&&!require('../../utils/gym-coupon').past(r)`));
assert.ok(reqJs.includes(`:v.status==='waiting'&&gymUntil?`)&&reqJs.includes(`const gymUntil=v.gym&&v.dueAt&&!(v.closesAt&&v.closesAt<v.dueAt)`),'poster card: until the booking time, unless the server says earlier');
assert.ok(taskWxml.includes(`<text class="hint" wx:if="{{gymUntil}}">`)&&taskWxml.includes(`<text class="hint" wx:elif="{{request.closesAt}}">`));
assert.ok(read('docs/gym-coupon-expiry-server.md').includes('task_due_at'),'server note');
// 2026-12-07: booked online in the XJTLU app, so it is an online task and both campuses' Jobs halls show it
assert.ok(read('pages/task-post/index.js').includes(`gymInit(){/* 2026-12-07 (user request): the booking is done online in the XJTLU app, so it is an online task and every campus's Jobs hall shows it */this.setData({gym:true,taskMode:'online',`));
{// the server cancels at the booking time and refunds what the student paid; the app shows it as refunded
 global.getApp=()=>({globalData:{}});const xp=require('../utils/xp-orders'),reasons=require('../utils/customer-cancel-reasons');
 const r=xp.toRequest({id:9031,publisher_id:7,type:'other',title,status:'cancelled',payment_status:'refunded',cancel_reason:'超时无人接单',price_cents:300,pay_amount_cents:300,task_due_at:dueAt,created_at:'2026-12-07 10:00:00'});
 assert.equal(r.status,'refunded');assert.equal(r.service,'gym');assert.equal(r.refundAmount,'3.00','full refund of what was paid');
 assert.equal(reasons.label(r.cancelReason,false),'No runner in time · auto-cancelled');
 assert.ok(read('docs/gym-coupon-expiry-server.md').includes('一定要退款'),'the server note asks for the refund');}

// 2026-12-07: a finished booking confirms itself when the booked session ends (not 2 hours after the QR code)
{const b={centre:'sip',sport:'badminton',day:'2026-12-09',times:[11,12,16]},t=g.title(b,false),due=g.startAt(b),at=s=>Date.parse(s+'+08:00');
 assert.equal(g.endAt({service:'gym',title:t,dueAt:due}),at('2026-12-09T17:00'),'end of the last booked hour, on the booked day');
 assert.equal(g.autoAt({service:'gym',title:t,dueAt:due,deliveredAt:at('2026-12-08T20:00')}),at('2026-12-09T17:00'));
 assert.equal(g.autoAt({service:'gym',title:t,dueAt:due,deliveredAt:at('2026-12-09T18:00')}),at('2026-12-09T20:00'),'QR code after the session: the usual 2 hours');
 assert.equal(g.autoAt({service:'',title:'Bring a drink',dueAt:due,deliveredAt:at('2026-12-09T18:00')}),0,'other tasks keep their own rule');
 assert.equal(g.at(at('2026-12-09T17:00'),false),'Wed 9 Dec 17:00');assert.equal(g.at(at('2026-12-09T17:00'),true),'12月9日 周三 17:00');}
// "Something's wrong", like takeaway: reasons named for a booking (same server ids)
{const rr=require('../utils/report-reasons'),order={category:'task',service:'gym',status:'delivered'};
 assert.deepEqual(rr.list(order,false,false).map(x=>x.id),['Task not completed','Result differs','Something else'],'server ids unchanged');
 assert.deepEqual(rr.list(order,false,false).map(x=>x.label),['The QR code doesnʼt work','Wrong booking','Something else']);
 assert.equal(rr.label('Task not completed',false,order),'The QR code doesnʼt work');assert.equal(rr.label('Task not completed',false),'Task not completed','other tasks keep their words');
 assert.deepEqual(rr.list({category:'task',service:'gym',status:'taken'},true,false).map(x=>x.label),['Student not responding','Something else'],'the runner keeps runner reasons');}
// 2026-12-07 (user request): the student's finished step is takeaway's (pages/request): total line, green confirm, "Something's wrong", each with an info button
{const done=taskWxml.slice(taskWxml.indexOf('class="flow-card gq-done"'),taskWxml.indexOf('class="gr-card'));
 assert.ok(taskWxml.includes(`<view wx:if="{{(gymSlip || laundryInfo || buyInfo || surveyInfo) && request.isMine && (request.status==='delivered'||request.status==='disputed')}}" class="flow-card gq-done">`),'student finished card');
 assert.ok(taskWxml.includes(`request.status==='delivered' && !gymSlip && !laundryInfo && !buyInfo && !surveyInfo}}" class="tk-confirm-wrap"`),'no second blue confirm for a booking');
 for(const bit of ["'Total ¥'+request.total+'. Confirming pays ¥'+request.rewardText+' to the runner.'",'class="btn confirm-main" bindtap="confirm"','bindtap="gymConfirmInfo"','class="btn outline report-btn" disabled="{{!(surveyInfo?surveyCanReport:buyInfo?buyCanReport:laundryInfo?laundryCanReport:gymCanReport) || request.feedbackOpen}}" bindtap="openReport"',"'Somethingʼs wrong'",'bindtap="gymReportInfo"','/assets/icons/info-muted.svg'])assert.ok(done.includes(bit),'finished card has '+bit);
 const css=read('pages/task/index.wxss'),ref=read('pages/request/index.wxss');
 for(const c of ['background:#0b7a55','color:#c2410c;border:2rpx solid #f2c4a8','width:64rpx;height:64rpx;border-radius:50%;background:#f0efea'])assert.ok(css.includes(c)&&ref.includes(c),'same look as takeaway: '+c);
 const card=taskWxml.slice(taskWxml.indexOf('class="gr-card'),taskWxml.indexOf('<view class="flow-card tk-details">'));
 assert.ok(taskWxml.includes(`<view wx:if="{{gymSlip && gymAuto.clock && request.status==='delivered' && request.isRunner}}" class="gr-card {{request.feedbackOpen?'gr-paused':''}}">`),'the runner keeps the payout card');
 for(const bit of [`{{request.feedbackOpen?(zh?'暂停':'Paused'):gymAuto.clock}}`,"'Paid when the booking ends'","'Your pay is on hold'",'bindtap="openFeedback"','/assets/icons/flag-orange.svg'])assert.ok(card.includes(bit),'runner card has '+bit);
 assert.ok(!card.includes('openReport'),'the runner card has no student report row');
 assert.ok(!taskWxml.includes('gq-info'),'no loose info buttons');
 assert.deepEqual(g.tile(Date.parse('2026-12-09T19:00:00+08:00'),false,Date.parse('2026-12-09T10:00:00+08:00')),{clock:'19:00',day:'Today'});
 assert.deepEqual(g.tile(Date.parse('2026-12-10T19:00:00+08:00'),false,Date.parse('2026-12-09T10:00:00+08:00')),{clock:'19:00',day:'Tomorrow'});
 assert.deepEqual(g.tile(Date.parse('2026-12-12T09:00:00+08:00'),true,Date.parse('2026-12-09T10:00:00+08:00')),{clock:'09:00',day:'12月12日 周六'});}
 assert.ok(read('pages/order-feedback/index.wxml').includes('{{gymLine?gymLine:request.category===\'task\'?request.title:'),'the report chat names the booking briefly');

let def,acted=null,confirmed=0,toast='',buttons=null;global.Page=v=>def=v;
const orders=require('../utils/orders'),ui=require('../utils/ui');
orders.act=async(action,args)=>{acted={action,...args};};orders.upload=async p=>'cloud://qr/'+p;ui.confirm=async(t,c,b)=>{confirmed++;buttons=b;return true;};ui.toast=e=>{toast=String(e&&e.message||e);};
let picked=null;ui.photo=async sources=>{picked=sources;return 'qr.png';};
require('../pages/task/index');
for(const h of ['handleQr','done','openCancelJob','pickCancelJob','submitCancelJob','openReport','openFeedback','gymConfirmInfo','gymReportInfo'])assert.equal(typeof def[h],'function',h+' is a page handler');
const page={...def,id:'g1',data:structuredClone(def.data),setData(v){Object.assign(this.data,v);},refresh(){}};
(async()=>{
 page.setData({zh:false,request:{id:'g1',category:'task',service:'gym',isRunner:true,status:'taken',title,reward:3},gymSlip:g.parse(title,false,dueAt),photo:'',note:''});
 await page.done();assert.equal(acted,null,'no QR code, no finish');assert.equal(confirmed,0);assert.match(toast,/QR code/);
 await page.handleQr();assert.deepEqual(picked,['album','camera'],'the screenshot is in the album');assert.equal(page.data.photo,'qr.png');
 page.setData({note:'Court 3'});await page.done();
 assert.equal(confirmed,1);assert.deepEqual(buttons,{confirmText:'Send',cancelText:'Not now'},'buttons in English, not WeChat\'s 取消/确定');assert.equal(acted.action,'taskDone');assert.equal(acted.photo,'cloud://qr/qr.png');assert.equal(acted.note,'Court 3');
 // Cancel job → "Not enough coupons" → back to the job hall
 let back=0;global.wx.navigateBack=()=>{back++;};acted=null;
 page.setData({request:{id:'g1',category:'task',service:'gym',isRunner:true,status:'taken',title,reward:3},gymSlip:g.parse(title,false,dueAt)});page.id='g1';
 page.openCancelJob();assert.equal(page.data.cancelJobOpen,true);page.pickCancelJob({currentTarget:{dataset:{value:'coupon'}}});await page.submitCancelJob();
 assert.deepEqual(acted,{action:'runnerCancel',id:'g1',reason:'coupon'});assert.equal(page.data.cancelJobOpen,false);assert.equal(back,1);assert.match(toast,/job board/);
 acted=null;page.setData({gymSlip:null,cancelJobReason:'coupon'});await page.submitCancelJob();assert.equal(acted,null,'"Not enough coupons" is only for Gym coupon');
 // "Something's wrong" opens the chat with the Uniearn team, only while it can still be reported
 {const nav=require('../utils/nav'),go=nav.navigateTo;let url='';nav.navigateTo=o=>{url=o.url;};
  page.id='g1';page.setData({gymCanReport:true});page.openReport();assert.equal(url,'/pages/order-feedback/index?id=g1');
  url='';page.setData({gymCanReport:false});page.openReport();assert.equal(url,'','closed once the booking is over');nav.navigateTo=go;}
 // other tasks still finish without a photo
 acted=null;page.setData({request:{id:'t1',category:'task',isRunner:true,status:'taken',title:'Bring a drink please',reward:3},gymSlip:null,photo:'',note:''});page.id='t1';await page.done();assert.equal(acted.action,'taskDone');assert.equal(acted.photo,'');
 console.log('Gym coupon orders: coupon icon and booking slip in My orders and on the task page, QR code required to finish passed');
})().catch(e=>{console.error(e);process.exitCode=1;});
// 2026-12-07 (full check): booking wording on the status note, take dialog, My orders hint and the posted pop-up; closed reports stop "waiting"
{const note=read('utils/waiting-ticket.wxml');
 for(const bit of ["request.status==='taken' && request.service==='gym'","request.status==='delivered' && request.service==='gym'","'Show the QR code at the sports centre, then confirm once it gets you in.'","'QR code sent. Waiting for the student to confirm.'"])assert.ok(note.includes(bit),'status note has '+bit);
 assert.ok(note.indexOf("request.service==='gym'")<note.indexOf("request.status==='taken' && request.category==='task'"),'the booking note comes before the general task note');
 assert.ok(read('pages/jobs/index.js').includes("'You earn ¥'+pay+'. Book it in the XJTLU app with your coupon before '+gymBy+', then send the booking QR code.'"),'take dialog says what to book and by when');
 assert.ok(read('pages/requests/index.js').includes("v.status==='delivered'&&v.gym?"),'My orders hint for a sent QR code');
 assert.ok(read('pages/task/index.wxml').includes(`<view class="yuni-route">{{surveyInfo?surveyInfo.topic:gymSlip?(zh?'健身券':'Gym coupon')+' · '+gymSlip.sport+' · '+gymSlip.day:buyInfo?buyInfo.shop+' · '+(zh?buyInfo.items.length+' 样':buyInfo.items.length+(buyInfo.items.length===1?' item':' items')):laundryInfo?laundryInfo.kind+(laundryWhen?' · '+laundryWhen:''):trashPlate&&trashPlate.place?trashPlate.place:request.title}}</view>`),'posted pop-up uses the short title');
 assert.ok(read('pages/order-feedback/index.js').includes("&&!!ticket&&ticket.status!=='closed'"),'a closed report is not waiting for the team');}
