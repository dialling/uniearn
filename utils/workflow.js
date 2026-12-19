const d=require('./domain'),c=require('./catalog'),route=require('./trip-route');
const HOUR=3600000,MIN=60000;
function clock(ts){if(!ts)return '—';const t=new Date(ts+8*HOUR);return String(t.getUTCHours()).padStart(2,'0')+':'+String(t.getUTCMinutes()).padStart(2,'0');}
function todayAt(value,now=Date.now()){const parts=String(value).split(':').map(Number);if(parts.length!==2||parts[0]<0||parts[0]>23||parts[1]<0||parts[1]>59||parts.some(x=>!Number.isInteger(x)))throw Error('Choose a valid time');const date=new Date(now+8*HOUR).toISOString().slice(0,10);return Date.parse(date+'T'+String(parts[0]).padStart(2,'0')+':'+String(parts[1]).padStart(2,'0')+':00+08:00');}
function fee(r){return Number(r.serviceFee===undefined?d.serviceFee(d.boxes(r)):r.serviceFee);}
function total(r){const adv=Math.max(0,Number(r.advanceCents)||0)/100;return Math.max(0,Math.round((r.reward+fee(r)-Number(r.discount||0)+adv)*100)/100);}
function hours(r){return r&&r.service==='survey'?require('./survey').AUTO_HOURS:2;}
function reviewHours(){return 24;}
function event(r,label,at=Date.now()){(r.history||(r.history=[])).push({label,at});}
function migrate(s){
 s.installationId=s.installationId||('local-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2));
 s.routes=s.routes||[];
 if(!s.deliveryAddressesUnified){
  const owner=s.profile.accountId||'',routes=s.routes.map(x=>({...x,accountId:x.accountId||owner}));
  for(const address of s.parcelRoutes||[]){
   const x={...address,accountId:address.accountId||owner};
   const same=routes.find(r=>r.accountId===x.accountId&&r.destinationType===x.destinationType&&r.dorm===x.dorm&&r.room===x.room&&r.deliveryAddress===x.deliveryAddress&&r.owner===x.owner&&r.phone===x.phone);
   if(same){if(!same.deliveryNote)same.deliveryNote=x.deliveryNote||'';continue;}
   routes.push({...x,default:false});
  }
  for(const accountId of new Set(routes.map(x=>x.accountId))){const own=routes.filter(x=>x.accountId===accountId);const preferred=own.find(x=>x.default)||own[0];own.forEach(x=>x.default=x===preferred);}
  s.routes=routes;delete s.parcelRoutes;s.deliveryAddressesUnified=true;
 }
 s.profile.marks=s.profile.marks||[];s.agreements=s.agreements||{};return s;
}
function expire(s,now=Date.now()){
 let changed=false;
 for(const r of s.requests){
  if(r.status==='waiting'&&r.closesAt&&now>=r.closesAt){r.status='refunded';r.refundAmount=total(r);r.refundedAt=now;event(r,'Closed · no runner · refunded',now);changed=true;}
  if(r.status==='delivered'&&r.deliveredAt&&now>=r.deliveredAt+hours(r)*HOUR){d.confirm(s,r.id);r.confirmedAt=now;r.autoConfirmed=true;event(r,'Automatically confirmed',now);changed=true;}
  // 2026-11-14: a disputed order stays frozen until the customer resolves it or the team decides; the review time only marks it overdue.
  if(r.status==='disputed'){const hold=r.settle_hold_until||(r.dispute&&r.dispute.at&&r.dispute.at+reviewHours()*HOUR);if(hold&&now>=hold&&!r.reviewOverdue){r.reviewOverdue=true;event(r,'Review time passed · waiting for the team',now);changed=true;}}
 }
 return changed;
}
function createTakeaway(s,data,now=Date.now()){
 const arrivalAt=data.arrived?now:todayAt(data.arrivalTime,now);
 if(!data.arrived&&arrivalAt<now)throw Error('Choose an arrival time later today');
 if(!String(data.owner||'').trim())throw Error('Add the name on your order');
 const closeAt=arrivalAt+30*MIN;let deliverBy='';if(data.arrived&&data.deliverBy){let at=data.deliverAt===undefined?todayAt(data.deliverBy,now):Number(data.deliverAt);if(data.deliverAt===undefined&&at<now-60000)at+=24*3600000;if(!Number.isSafeInteger(at)||at<=now||at>now+65*60000)throw Error('Choose a future delivery time within 1 hour');deliverBy=clock(at);}
 const r=d.createRequest(s,{...data,deliverBy,category:'takeout',small:Number(data.bags),big:0,codes:[],pricePerBox:Number(data.price),deadline:clock(closeAt),arrivalAt,arrived:!!data.arrived,closesAt:closeAt,soup:!!data.soup,lobbyPickupAllowed:!!data.lobbyPickupAllowed,riderPhoto:data.riderPhoto||''});
 r.createdAt=now;r.baseReward=r.reward;event(r,'Posted',now);return r;
}
function raise(s,id,amount){const r=s.requests.find(x=>x.id===id);if(!r||r.status!=='waiting')throw Error('This offer can no longer be increased');if(typeof amount!=='number'||!Number.isFinite(amount)||amount<0.01||amount>100.88||Math.abs(Math.round(amount*100)-amount*100)>1e-6)throw Error('Enter ¥0.01–100, up to 2 decimal places');if(Math.round((r.raised||0)*100)+Math.round(amount*100)>10088)throw Error('Offer increase limit reached.');r.reward=Math.round((r.reward+amount)*100)/100;r.raised=(r.raised||0)+amount;event(r,'Offer raised by ¥'+amount);return r;}
function cancelReason(r,reason,now=Date.now()){
 if(r.status!=='taken'||r.collected.length)throw Error('Only an uncollected order can be cancelled');
 if(!['missing','quantity','personal','mismatch','coupon'].includes(reason))throw Error('Choose a reason');
 /* 2026-12-06: "Not enough coupons" (Gym coupon) gives the job back without a mark, like "Not as described" */if(c.category(r)==='task')return !['mismatch','coupon'].includes(reason);
 if(r.etaChangedAfterAccept&&reason==='personal')return false;
 if(r.etaChangedAfterAccept&&reason==='personal')return false;
 return reason==='personal'&&(c.category(r)!=='takeout'||!r.arrivalAt||now>r.arrivalAt-15*MIN);
}
function runnerCancel(s,id,reason,now=Date.now()){
 migrate(s);const r=s.requests.find(x=>x.id===id);if(!r)throw Error('Order not found');const mark=cancelReason(r,reason,now),t=s.trips.find(x=>x.id===r.runnerId);
 if(!t)throw Error('Trip not found');
 const previousRunner=t.runnerName||s.profile.name||'Runner';
 if(mark)s.profile.marks.push({at:now,requestId:id,reason:'Late cancellation'});
 require('./task-tip').returnTaskTip(r,now);
 event(r,'Returned to the board: '+reason,now);r.cancellation={reason,at:now,runner:previousRunner,mark};r.status='waiting';r.runnerId=null;r.collected=[];delete r.takenAt;delete r.etaChangedAfterAccept;if(r.closesAt&&r.closesAt<=now)r.closesAt=now+30*MIN;
 t.requestIds=t.requestIds.filter(x=>x!==id);(t.cancelledRequests||(t.cancelledRequests=[])).push(id);
 if(!t.requestIds.length&&!t.joinUntil)t.cancelled=true;
 else if(t.requestIds.length&&t.requestIds.every(rid=>s.requests.find(x=>x.id===rid).status==='collected'))t.phase='deliver';
 expire(s,now);return mark;
}
function pickup(s,id){const r=s.requests.find(x=>x.id===id);if(!r||r.status!=='taken')throw Error('This order cannot be picked up');if(c.category(r)==='takeout')while(r.status==='taken')d.collect(s,id);else d.collect(s,id);if(r.status==='collected')event(r,'Picked up');const t=s.trips.find(x=>x.id===r.runnerId);if(t&&t.joinUntil>Date.now())t.phase='collect';}
function deliver(s,id,photo,location){d.deliver(s,id,photo);const r=s.requests.find(x=>x.id===id);r.deliveryLocation=location||'';event(r,'Delivered · photo');}
function report(s,id,reason,photo,note,now=Date.now()){const r=s.requests.find(x=>x.id===id);if(!r||r.status!=='delivered')throw Error('Only a delivered order can be reported');if(!r.deliveredAt||now>=r.deliveredAt+hours(r)*HOUR)throw Error('Report problems within '+hours(r)+' hours of delivery.');if(!['Not received','Wrong bag','Spilled or damaged','Something else'].includes(reason))throw Error('Choose a reason');if(reason==='Spilled or damaged'&&!photo)throw Error('Add a photo of the damage');if(reason==='Something else'&&!String(note||'').trim())throw Error('Describe the issue');r.status='disputed';r.settle_hold_until=Math.max((r.deliveredAt||now)+reviewHours()*HOUR,now+reviewHours()*HOUR);r.dispute={reason,photo:photo||'',note:note||'',at:now};event(r,'Issue reported · settlement paused',now);}
function candidates(s,t,now=Date.now()){
 return s.requests.filter(r=>{const pickup=c.category(r)==='takeout'?(r.pickupPoint||r.station):r.station;return r.status==='waiting'&&!r.parcelReturn&&c.category(r)===t.category&&r.campusId===t.campusId&&pickup===t.station&&route.destinationMatches(r,t)&&route.categoryMatches(r,t)&&(!r.closesAt||r.closesAt>now)&&(!r.closesAt||r.closesAt>t.departAt)&&(!r.arrivalAt||r.arrivalAt<=t.departAt);});
}
function plan(s,cfg,now=Date.now()){
 if(!['takeout','parcel','other'].includes(cfg.category||'takeout'))throw Error('Choose a pickup category');
 const station=String(cfg.station||'').trim(),destinationType=cfg.destinationType==='place'?'place':cfg.destinationType==='dorm'?'dorm':undefined,deliveryAddress=String(cfg.deliveryAddress||'').trim(),pickupAddress=String(cfg.pickupAddress||'').trim(),waypoint=String(cfg.waypoint||'').trim();
 if(!station||station.length>200||pickupAddress.length>200||waypoint.length>200)throw Error('Add a pickup location under 200 characters');
 if(destinationType==='place'&&(!deliveryAddress||deliveryAddress.length>500))throw Error('Add a delivery address under 500 characters');
 // 2026-11-21: a dorm trip may go to several buildings (cfg.dorms); the first one is kept as trip.dorm for older clients.
 const wanted=destinationType==='place'?[]:(Array.isArray(cfg.dorms)&&cfg.dorms.length?cfg.dorms:[cfg.dorm]).map(x=>String(x||'').trim()).filter(Boolean),dorms=Array.from(new Set(wanted));
 if(dorms.length>10||dorms.some(x=>x.length>100))throw Error('Choose up to 10 buildings');
 const dorm=destinationType==='place'?route.placeDorm(deliveryAddress):(dorms[0]||'');
 const capacity=Number(cfg.capacity);if(!Number.isInteger(capacity)||capacity<1||capacity>(cfg.category==='takeout'?5:12))throw Error('Choose a capacity between 1 and 12');
 if(!station||!dorm||dorm.length>100)throw Error('Choose a pickup point and destination');
 const later=cfg.when==='later',duration=cfg.duration===undefined||cfg.duration===null||cfg.duration===''?10:Number(cfg.duration);if(!later&&(!Number.isInteger(duration)||duration<1||duration>30))throw Error('Choose a duration between 1 and 30 minutes');
 const departAt=later?todayAt(cfg.time,now):now+duration*MIN;
 if(later&&departAt<=now+10*MIN)throw Error('Choose a departure more than 10 minutes from now');
 return {campusId:s.profile.campusId,universityId:s.profile.universityId,category:cfg.category||'takeout',station,pickupAddress,waypoint,dorm,...(destinationType==='place'?{}:{dorms:dorms.length?dorms:[dorm]}),destinationType,deliveryAddress:destinationType==='place'?deliveryAddress:'',capacity,departAt,depart:clock(departAt),joinUntil:later?departAt-10*MIN:departAt,remindAt:later?departAt-15*MIN:0,phase:'collect',requestIds:[],cancelled:false,runnerName:s.profile.name||'You',runnerJobs:s.profile.jobsDone||0};
}
function matchingTripOrders(s,cfg,now=Date.now()){
 const t=plan(s,cfg,now);
 return candidates(s,t,now).sort((a,b)=>(a.arrivalAt||0)-(b.arrivalAt||0));
}
function previewTrip(s,cfg,now=Date.now()){
 const t=plan(s,cfg,now),ids=[];let boxes=0,reward=0;
 if(Object.prototype.hasOwnProperty.call(cfg,'requestIds')){
  if(!Array.isArray(cfg.requestIds)||cfg.requestIds.length>12||cfg.requestIds.some(id=>typeof id!=='string')||new Set(cfg.requestIds).size!==cfg.requestIds.length)throw Error('Choose up to 12 different orders');
  const available=new Map(candidates(s,t,now).map(r=>[r.id,r]));
  const selected=cfg.requestIds.map(id=>available.get(id));
  if(selected.some(r=>!r))throw Error('A selected order changed. Refresh and choose again.');
  // Validate on copies: preview must never accept or change the real orders.
  d.assign({...s,requests:selected.map(r=>({...r}))},{...t,requestIds:[]},cfg.requestIds);
  return {trip:t,ids:cfg.requestIds.slice(),boxes:selected.reduce((n,r)=>n+d.boxes(r),0),reward:selected.reduce((n,r)=>n+r.reward,0)};
 }
 for(const r of candidates(s,t,now).sort((a,b)=>(a.arrivalAt||0)-(b.arrivalAt||0))){if(boxes+d.boxes(r)<=t.capacity&&(c.category(r)!=='takeout'||boxes+d.boxes(r)<=5)&&reward+r.reward<=d.limit(s.profile)){const first=ids.length&&s.requests.find(x=>x.id===ids[0]);if(first&&(r.destinationKey||'')!==(first.destinationKey||''))continue;if(t.category==='other'&&first&&c.category(r)!==c.category(first))continue;if((t.category==='takeout'||first&&c.category(first)==='takeout')&&first&&Math.abs(r.arrivalAt-first.arrivalAt)>15*MIN)continue;ids.push(r.id);boxes+=d.boxes(r);reward+=r.reward;}}
 return {trip:t,ids,boxes,reward};
}
function startTrip(s,cfg,now=Date.now()){const p=previewTrip(s,cfg,now),t={...p.trip,id:'t'+s.nextId++};d.assign(s,t,p.ids);s.trips.unshift(t);return t;}
function join(s,tripId,make,now=Date.now()){
 const copy=JSON.parse(JSON.stringify(s)),t=copy.trips.find(x=>x.id===tripId);
 if(!t||t.cancelled||t.phase!=='collect'||!t.joinUntil||now>=t.joinUntil)throw Error('This trip is closed to new orders');
 const r=make(copy);if(r.arrivalAt&&r.arrivalAt>t.departAt)throw Error('Your food arrives after this runner leaves');
 d.assign(copy,t,[r.id]);Object.assign(s,copy);return r;
}
function owned(s,r){return r.isMine===true&&String(r.ownerId)===String(s.profile.accountId);}   // 服务端 id 是数字，本地 profile 是字符串，严格相等会把自接单漏掉
function status(r){if(r.feedbackOpen)return 'Issue reported · under review';return {waiting:r.cancellation?'Finding another runner':'Waiting for a runner',taken:'Runner accepted',collected:'On the way',delivered:c.category(r)==='task'?'Finished · please check':r.parcelReturn?'Dropped off · please check':'Delivered · please check',confirmed:'Confirmed',cancelled:r.cancelReason==='expired'?'No runner in 1 hour · cancelled':'Cancelled · refunded',refunded:'No runner · refunded',disputed:'Issue reported · under review'}[r.status]||r.status;}
// Pass language 'zh' for Chinese labels; without it the labels stay in English.
function view(r,language){const out=baseView(r);const hold=r.settle_hold_until||(r.dispute&&r.dispute.at&&r.dispute.at+reviewHours()*HOUR)||0;out.reviewHours=reviewHours();out.holdTime=hold?clock(hold):'';out.settleHoldUntil=hold;const lang=language==='zh'?'zh':'en';out.reportNoticeText=require('./report-notice').text(r.reportNotice,!!r.isMine,lang==='zh');out.cancelReasonLabel=require('./customer-cancel-reasons').label(r.cancel_reason||r.cancelReason,lang==='zh');out.pickupDisplay=require('./route-label').pickup({...r,category:c.category(r)},lang);if(r.parcelReturn){out.pickupDisplay=r.destinationType==='place'?r.deliveryAddress:r.dorm+(r.room?(lang==='zh'?' · '+r.room+' 室':' · Room '+r.room):'');out.destinationDisplay=require('./route-label').destination(r,lang);}if(c.category(r)==='takeout')out.pickupPointDisplay=require('./takeaway-lockers').label(r.pickupPoint,language==='zh'?'zh':'en');if(c.category(r)==='takeout'&&r.night&&r.purchaseStatus==='needs_purchase')out.arrivalLabel=(language==='zh'?'期待送达 ':'Expected delivery ')+(r.deliverBy||clock(r.closesAt));if(language!=='zh')return out;const t=require('./order-copy').translate;return {...out,destinationDisplay:r.parcelReturn?out.destinationDisplay:r.destinationType==='place'?r.deliveryAddress:(!r.isMine&&require('./hall-location').roomHidden(r)?r.dorm:r.dorm+' · '+r.room+' 室'),statusLabel:t(out.statusLabel,language),arrivalLabel:t(out.arrivalLabel,language),sizeLabel:t(out.sizeLabel,language),history:out.history.map(e=>({...e,label:t(e.label,language)}))};}
function baseView(r){r=require('./order-feedback-state').view(r);const urls=require('./orders'),riderPhotos=(Array.isArray(r.riderPhotos)?r.riderPhotos:(r.riderPhoto?[r.riderPhoto]:[])).map(path=>urls.photoURL(path)).filter(Boolean),receiptPhotos=(Array.isArray(r.receiptPhotos)?r.receiptPhotos:[]).map(path=>urls.photoURL(path)).filter(Boolean),advCents=Math.max(0,Number(r.advanceCents)||0),foodCents=Math.max(0,Number(r.foodCents)||0),packCents=Math.max(0,Number(r.packingFeeCents)||0),nightOrder=r.nightOrder&&typeof r.nightOrder==='object'?{...r.nightOrder,items:Array.isArray(r.nightOrder.items)?r.nightOrder.items.map(it=>({...it,specText:Array.isArray(it.specs)?it.specs.join(' / '):'',priceYuan:((Number(it.price_cents)||0)/100).toFixed(2),subtotalYuan:((Number(it.subtotal_cents)||0)/100).toFixed(2)})):[]}:null;const refundAmount=(r.status==='refunded'||r.status==='cancelled')?(r.refundAmount!==undefined&&r.refundAmount!==''?Number(r.refundAmount).toFixed(2):(r.paymentStatus==='unpaid'?'0.00':total(r).toFixed(2))):r.refundAmount;return {...r,...(refundAmount!==undefined?{refundAmount}:{}),nightOrder,hasAdvance:advCents>0,advanceCents:advCents,advanceYuan:(advCents/100).toFixed(2),foodYuan:(foodCents/100).toFixed(2),packingFeeYuan:(packCents/100).toFixed(2),totalPayoutText:((Math.round(Number(r.reward||0)*100)+advCents)/100).toFixed(2),receiptPhotos,destinationDisplay:r.destinationType==='place'?r.deliveryAddress:(!r.isMine&&require('./hall-location').roomHidden(r)?require('./campus').buildingLabel(r.dorm,'en'):require('./campus').buildingLabel(r.dorm,'en')+' · Room '+r.room),photo:urls.photoURL(r.photo),riderPhoto:riderPhotos[0]||'',riderPhotos,orderPictures:(r.orderPictures||[]).map(path=>urls.photoURL(path)).filter(Boolean),noticePhoto:urls.photoURL(r.noticePhoto),category:c.category(r),unit:c.category(r)==='task'?'task':c.category(r)==='takeout'?'bags':'boxes',boxes:d.boxes(r),fee:fee(r).toFixed(2),total:total(r).toFixed(2),taskTipText:Number(r.taskTip||0).toFixed(2),taskBaseText:((Math.round(r.reward*100)-Math.round(Number(r.taskTip||0)*100))/100).toFixed(2),rewardText:r.reward.toFixed(2),earnedText:(r.reward+Number(r.runnerBonus||0)).toFixed(2),statusLabel:status(r),arrivalLabel:r.arrived?(r.deliverBy?'Food is there · door by '+r.deliverBy:'Food is there now'):'Arrives '+clock(r.arrivalAt),closeTime:clock(r.closesAt),phoneLast4:(r.phone||'').replace(/\s/g,'').slice(-4),autoHours:hours(r),autoTime:r.deliveredAt?clock(r.deliveredAt+hours(r)*HOUR):'',sizeLabel:c.category(r)==='task'?'Task':c.label(r),deliveredTime:clock(r.deliveredAt),history:(r.history||[]).map(e=>({...e,time:clock(e.at)}))};}
module.exports={clock,todayAt,fee,total,hours,reviewHours,event,migrate,expire,createTakeaway,raise,cancelReason,runnerCancel,pickup,deliver,report,matchingTripOrders,previewTrip,startTrip,join,owned,status,view};
