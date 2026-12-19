const china=require('./china-time'),location=require('./hall-location'),rc=require('./runner-copy'),lockers=require('./takeaway-lockers'),post=require('./post-copy'),d=require('./domain');
// Construct a display model from public hall fields. Never spread a full order into it.
function view(r,language='zh'){
 if(!r)return null;
 const zh=language!=='en',food=r.category==='takeout',task=r.category==='task',ret=r.category==='parcel'&&!!r.parcelReturn,loc=location.detail(r,language);
 /* 2026-12-07: a Laundry job reads as laundry in the runnerʼs preview: programs, pickup time and what the runner keeps */const wash=task&&r.service==='laundry'?require('./laundry').parse(r.title,zh,r.reward):null;
 /* 2026-12-15 (user): a Survey reads as a survey; one for many people shows the places left, not "1 task" */const survey=task&&r.service==='survey',pool=survey&&r.pool;
 const type=wash?(zh?'洗衣服':'Laundry'):survey?(zh?'填问卷':'Survey'):task?(zh?'其他任务':'Task'):food?(r.night?(zh?'夜市代买':'Night market'):(zh?'外卖代取':'Takeaway')):ret?(zh?'快递退件':'Parcel return'):(zh?'快递代取':'Parcels');
 const status={waiting:['待接单','Waiting for a runner'],taken:['已接单','Taken'],collected:['配送中','On the way'],delivered:['已送达 · 待确认','Delivered · awaiting confirmation'],confirmed:['已完成','Completed'],cancelled:['已取消','Cancelled'],refunded:['已退款','Refunded'],disputed:['审核中','Under review']}[r.status]||[zh?'状态已更新':'Status updated', 'Status updated'];
 const dormDest=loc.showDorm?[loc.area,loc.building].filter(Boolean).join(' '):(zh?'其他地址 · 接单后可见':'Other address · visible after acceptance');
 const stationName=food&&!r.night?lockers.label(r.pickupPoint,language):task?'':(require('./taicang-campus').parcelStationLabel(r.station,language)||rc.name(r.station,language));
 const pickup=ret?dormDest:stationName,destination=ret?(stationName||(zh?'驿站':'Station')):dormDest;
 const nightCount=food&&r.night&&r.nightOrder&&Number(r.nightOrder.item_count)||0,advCents=Math.max(0,Number(r.advanceCents)||0);
 const count=task?1:(nightCount||d.boxes(r)),unit=task?(zh?'个任务':'task'):(nightCount?(zh?'份':count===1?'item':'items'):food?(zh?'袋':count===1?'bag':'bags'):(zh?'件':count===1?'parcel':'parcels'));
 const fields=[],add=(label,value)=>{if(value!==undefined&&value!==null&&String(value).trim())fields.push({label,value:String(value)});};
 add(zh?'任务类型':'Type',type);if(pool){add(zh?'剩余名额':'Places left',zh?pool.left+' / '+pool.target:pool.left+' of '+pool.target);}else add(zh?'数量':'Quantity',count?count+' '+unit:(zh?'未填写':'Not set'));
 if(wash){add(zh?'程序':'Programs',wash.lines.map(x=>x.label).join(zh?'、':', '));add(zh?'机器费':'Machines',(zh?'¥'+wash.machineFeeText+' 由跑手先付 · 跑手至少得 ¥':'¥'+wash.machineFeeText+' paid by the runner · runner keeps at least ¥')+wash.keepText);}
 if(task&&!wash&&!survey)add(zh?'帮助方式':'Help type',r.taskMode==='online'?(zh?'线上帮助':'Online help'):(zh?'线下帮助':'Offline help'));
 if(!task){add(zh?'取件点':'Pickup point',pickup||(zh?'未填写':'Not set'));add(zh?'送达地点':'Destination',destination);if(loc.showDorm)add(zh?'宿舍类型':'Dorm type',loc.gender||(zh?'未填写':'Not set'));}
 if(food&&r.night){add(zh?'店铺':'Shop',r.shop);if(advCents>0){add(zh?'跑腿费 · 本单收入':'Delivery fee · earnings','¥'+(Number(r.reward)||0).toFixed(2));add(zh?'菜品垫付金 · 到店需先付':'Food advance · pay at stall','¥'+(advCents/100).toFixed(2));add(zh?'结单合计入账':'Total payout on settle','¥'+((Math.round(Number(r.reward||0)*100)+advCents)/100).toFixed(2));}else add(zh?'下单状态':'Food order',r.purchaseStatus==='needs_purchase'?(zh?'未下单 · 需跑手垫付':'Not ordered · runner pays upfront'):(zh?'已下单':'Already ordered'));}
 if(food&&!r.night)add(zh?'外卖到达状态':'Food arrival',r.arrived?(zh?'外卖已到':'Food is at the pickup point'):r.arrivalAt?(zh?'预计 ':'Expected ')+china.dateTime(r.arrivalAt):(zh?'暂未到达':'Not yet arrived'));
 if(food&&r.deliverBy)add(zh?'期望送达':'Deliver by',r.deliverBy);
 if(!food&&!task&&r.deadline)add(zh?'送达要求':'Deliver by',r.deadline);
 if(task&&r.dueAt)add(wash?(zh?'上门取洗衣篮':'Pick up the basket'):(zh?'完成截止':'Complete by'),china.dateTime(r.dueAt));
 if(r.closesAt)add(zh?'接单截止':'Accept by',china.dateTime(r.closesAt));
 if(r.createdAt)add(zh?'发布时间':'Posted at',china.dateTime(r.createdAt));
 const flags=[];if(r.soup)flags.push(zh?'含汤或饮料':'Soup or drinks');if(r.fragile)flags.push(zh?'易碎 · 请轻拿轻放':'Fragile · handle with care');if(Number(r.raised)>0)flags.push((zh?'已加价 ¥':'Offer raised ¥')+Number(r.raised).toFixed(2));
 const step=(zhName,enName,at)=>({name:zh?zhName:enName,at:at?china.dateTime(at):'—',done:!!at});
 const steps=[step('已发布','Posted',r.createdAt),step('已由认证学生接单','Taken by a verified student',r.takenAt)];
 if(!task)steps.push(step('已取件','Picked up',r.collectedAt));
 steps.push(step(task?'任务已完成 · 已提交凭证':'已送达 · 已提交凭证',task?'Task completed · proof submitted':'Delivered · proof submitted',r.deliveredAt),step('已确认','Confirmed',r.confirmedAt));
 const routeFrom=task?'':((food&&r.night&&r.shop)?String(r.shop):(pickup||type));const routeTo=task?'':destination;
 return {id:String(r.id||''),category:r.category,status:r.status,statusLabel:status[zh?0:1],type,fields,flags,steps,note:'',pickupPointDisplay:food&&!r.night?pickup:'',rewardText:Number.isFinite(Number(r.reward))?Number(r.reward).toFixed(2):'—',label:task?(location.roomHidden(r)?location.stripRoom(r.title||type):String(r.title||type)):ret?(dormDest+' → '+post.label(r.station,language)):(post.label(r.station,language)+' → '+destination),routeFrom,routeTo};
}
module.exports={view};
