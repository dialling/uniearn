// Localized navigation-bar titles + the global language toggle.
// Every page gets a bilingual title here so the top bar never stays English in
// Chinese mode (and never stays Chinese in English mode).
const store=require('./store');
const MAP={
  welcome:['欢迎','Welcome'],
  campus:['选择校区','Choose campus'],
  guide:['新手引导','Guide'],
  jobs:['接单大厅','Jobs'],
  job:['选择快递','Choose parcels'],
  requests:['我的订单','My orders'],
  request:['订单详情','Order details'],
  'order-feedback':['联系 Uniearn','Chat with Uniearn'],
  posted:['已发布','Posted'],
  'public-job':['订单公开详情','Public order details'],
  create:['发布代取','Request a parcel pickup'],
  takeaway:['发布外卖代取','Request a takeaway pickup'],
  'night-market':['夜市代买','Night market'],
  'task-post':['发布任务','Post a task'],
  task:['任务详情','Task'],
  'trip-start':['发起行程','Start a trip'],
  trip:['取件与送达','Pick up & deliver'],
  join:['加入行程','Join a trip'],
  'sms-scan':['读取取件短信','Read pickup SMS'],
  messages:['我的消息','My messages'],
  'student-check':['跑手申请','Runner application'],
  admin:['管理后台','Admin'],
  earnings:['收益','Earnings'],
  wallet:['我的钱包','My wallet'],
  levels:['等级成长','Level journey'],
  rewards:['动态','News'],
  routes:['常用路线','Saved routes'],
  'route-edit':['路线详情','Route details'],
  'address':['我的常用地址','My addresses'],
  'address-add':['新增常用地址','New address'],
  'address-edit':['编辑常用地址','Edit address'],
  'coupon-pick':['选择优惠券','Choose a coupon'],
  coupons:['优惠券','Coupons'],
  invite:['邀请同学','Invite a classmate'],
  chat:['聊天','Chat'],
  'support-chat':['联系客服','Support chat'],
  info:['平台规则','Platform rules'],
  help:['帮助与支持','Help & support'],
  'notify-guide':['微信通知设置','WeChat notifications'],
  terms:['用户协议与隐私','Terms & privacy'],
  profile:['我的','Me'],
  'profile-name':['修改昵称','Edit display name'],
  yuni:['Yuni','Yuni']
};
function lang(){return store.get().language==='en'?'en':'zh';}
// The page stack can hand back a route as a string, a {path} object or nothing at all.
function routeOf(page){const r=page&&page.route;const pick=x=>typeof x==='string'?x.replace(/^\/+/,''):'';if(typeof r==='string')return pick(r);if(r&&typeof r.path==='string')return pick(r.path);if(page&&typeof page.__route__==='string')return pick(page.__route__);return '';}
function keyOf(page){const route=routeOf(page);const parts=route.split('/');return parts[1]||'';}
function titleOf(page){
  const key=keyOf(page),entry=MAP[key];
  if(!entry)return '';
  // The saved-routes page has two modes; keep its own wording.
  if(key==='routes'&&page&&page.data&&page.data.parcel)return lang()==='en'?'Saved parcel addresses':'常用快递地址';
  // Screenshot scanning has three modes, each with its own heading.
  if(key==='sms-scan'){
    const mode=(page&&page.data&&page.data.mode)||'';
    if(lang()==='en')return mode==='sms'?'Read pickup SMS':mode==='list'?'Read pending pickup list':'Read parcel details';
    return mode==='sms'?'读取取件短信':mode==='list'?'读取待取件列表':'读取包裹详情';
  }
  // Night market subpackage has 3 pages: index (stalls), menu (shop name), checkout.
  if(key==='night-market'){
    const route=routeOf(page);
    if(/\/menu$/.test(route)){
      const s=page&&page.data&&page.data.shop;
      const nm=s?(lang()==='en'?(s.nameEn||s.name):s.name):'';
      return nm||(lang()==='en'?'Menu':'选择菜品');
    }
    if(/\/checkout$/.test(route))return lang()==='en'?'Checkout':'确认订单';
  }
  return lang()==='en'?entry[1]:entry[0];
}
function current(){if(typeof getCurrentPages!=='function')return null;const pages=getCurrentPages()||[];for(let i=pages.length-1;i>=0;i--){if(routeOf(pages[i]))return pages[i];}return pages[pages.length-1]||null;}
function apply(page){
  const title=titleOf(page);
  if(title&&typeof wx!=='undefined'&&wx.setNavigationBarTitle)wx.setNavigationBarTitle({title});
  return title;
}
// Re-run the page's own localization, in preference order.
function relocalize(page){
  if(!page)return false;
  for(const name of ['localize','refresh','onShow']){
    if(typeof page[name]==='function'){try{page[name]();}catch(e){console.error('relocalize',name,e);}return true;}
  }
  return false;
}
function toggle(page){require('./onboarding').toggle();apply(page);relocalize(page);}
// Component attachment may still see the previous page in getCurrentPages().
// Page lifecycle hooks have the actual destination instance and run again once ready.
function install(){
 if(typeof Page!=='function'||Page._uniearnPageTitle)return;
 const original=Page,wrapped=function(options){
  const show=options.onShow,ready=options.onReady;
  const paint=page=>{const top=current();if(!top||top===page||routeOf(top)===routeOf(page))apply(page);};
  options.onShow=function(...args){const result=show&&show.apply(this,args);paint(this);return result;};
  options.onReady=function(...args){const result=ready&&ready.apply(this,args);require('./nav').pageReady(this);paint(this);return result;};
  return original(options);
 };
 wrapped._uniearnPageTitle=true;wrapped._uniearnAnalytics=original._uniearnAnalytics;wrapped._uniearnMotion=original._uniearnMotion;Page=wrapped;
}
module.exports={MAP,lang,titleOf,apply,relocalize,toggle,current,install};
