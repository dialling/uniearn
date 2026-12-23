// 2026-12-06: Jobs service grid, Taicang (8 tiles) and since 2026-12-23 SIP (5 tiles), each with its own switch; every tile opens a real page;
// the task form starts with the service name and still asks for 5 characters of the student's own text.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const root=path.join(__dirname,'..'),svc=require('../utils/campus-services'),flags=require('../utils/feature-flags');
const app=JSON.parse(fs.readFileSync(path.join(root,'app.json'),'utf8'));
const pages=new Set(app.pages.concat(...(app.subpackages||[]).map(s=>s.pages.map(p=>s.root+'/'+p))));
assert.equal(flags.tcServiceGrid,true);
assert.equal(svc.enabled('taicang'),true);assert.equal(flags.sipServiceGrid,true);assert.equal(svc.enabled('sip'),true);
// 2026-12-23 (user): SIP starts with takeaway, parcels, night market, gym coupon and shopping; the other services stay on Taicang
assert.deepEqual(svc.tiles(false,'sip').map(s=>s.id),['takeout','parcel','night','gym','market']);assert.ok(!svc.tiles(false,'taicang').some(s=>s.id==='night'));
for(const s of svc.tiles(false,'sip')){assert.ok(fs.existsSync(path.join(root,s.icon)),s.icon);assert.ok(pages.has(s.url.split('?')[0].slice(1)),s.url);}
assert.equal(svc.tiles(false,'sip').find(s=>s.id==='night').url,'/pages/night-market/index');
// five tiles: takeaway and parcels wide on top, three below; Taicang's eight are all the same size
assert.deepEqual(svc.tiles(false,'sip').filter(s=>s.wide).map(s=>s.id),['takeout','parcel']);assert.ok(!svc.tiles(false,'taicang').some(s=>s.wide));
// one switch takes SIP back to the old Jobs page and leaves Taicang alone
flags.sipServiceGrid=false;for(const k of ['enabled','bannerOn','compactDone']){assert.equal(svc[k]('sip'),false,k);assert.equal(svc[k]('taicang'),true,k);}flags.sipServiceGrid=true;
for(const zh of [true,false]){const t=svc.tiles(zh);assert.equal(t.length,8);
 for(const s of t){assert.ok(s.label,s.id);assert.ok(fs.existsSync(path.join(root,s.icon)),s.icon);assert.ok(pages.has(s.url.split('?')[0].slice(1)),s.url);}}
assert.deepEqual(svc.tiles(false).map(s=>s.id),['takeout','parcel','trash','gym','laundry','market','carpool','survey']);/* 2026-12-14 (user): Other task is under the + button only */assert.ok(fs.readFileSync(path.join(root,'components/nav/index.wxml'),'utf8').includes('id="csTask"'));
for(const id of ['trash','gym','laundry','market','carpool','survey'])for(const zh of [true,false]){const s=svc.service(id,zh);assert.ok(s&&s.start&&s.hint&&s.label,id);}
assert.equal(svc.service('takeout',false),null);
// Parcels opens the parcel post form straight away, not the "What do you want to do?" chooser (2026-12-06)
assert.equal(svc.tiles(false).find(s=>s.id==='parcel').url,'/pages/create/index?mode=request&category=parcel');
// the Jobs template shows the grid only when there are tiles and taps the real handler
const wxml=fs.readFileSync(path.join(root,'pages/jobs/index.wxml'),'utf8');
assert.match(wxml,/wx:if="\{\{services\.length\}\}" class="svc-grid[ "]/);assert.match(wxml,/data-url="\{\{svc\.url\}\}" bindtap="openService"/);
let def;global.Page=x=>{def=x;};global.wx={getStorageSync:()=>null,setStorageSync(){},removeStorageSync(){}};global.getApp=()=>({globalData:{}});
require('../pages/jobs/index');const jobs=def;assert.equal(typeof jobs.openService,'function');
// the service name alone is not enough text to post
const store=require('../utils/store');store.reset();store.update(s=>{s.language='en';});
delete require.cache[require.resolve('../pages/task-post/index')];require('../pages/task-post/index');
const form={...def,data:structuredClone(def.data),setData(v){Object.assign(this.data,v);}};
form.onLoad({service:'trash'});
assert.equal(form.data.title,'Trash run: ');assert.equal(form.data.validTitle,false);
form.setData({title:'Trash run: two bags at 305'});form.handleTotal();assert.equal(form.data.validTitle,true);
// banner space: shows the server's News banner, falls back to the Uniearn card when none is set
assert.equal(flags.tcBanner,true);assert.equal(svc.bannerOn('taicang'),true);assert.equal(svc.bannerOn('sip'),true);
assert.match(wxml,/wx:if="{{tcBanner&&banner}}" class="tc-banner"[^>]*bindtap="openBanner"/);assert.match(wxml,/binderror="bannerImageError"/);assert.match(wxml,/wx:elif="{{tcBanner}}" class="tc-banner tc-banner-own"/);
assert.equal(typeof jobs.openBanner,'function');assert.equal(typeof jobs.bannerImageError,'function');
assert.ok(fs.existsSync(path.join(root,'assets/yuni-deliver.png')));
(async()=>{const news=require('../utils/news'),real=news.call,page={data:{},setData(v){Object.assign(this.data,v);}};
 news.call=async()=>({banner:{id:'b1',image:'https://pararouter.cn/u/ad.png',titleZh:'广告',titleEn:'Ad'},bannerConfigured:true});
 await svc.loadBanner(page,false);assert.equal(page.data.banner.imageURL,'https://pararouter.cn/u/ad.png');assert.equal(page.data.banner.title,'Ad');
 news.call=async()=>({banner:null,bannerConfigured:false});await svc.loadBanner(page,false);assert.equal(page.data.banner,null);
 news.call=async()=>{throw Error('offline');};page.data.banner={imageURL:'x'};await svc.loadBanner(page,false);
 news.call=real;console.log('Taicang banner: server banner shows, none set shows the Uniearn card, offline keeps what was there.');})();
// compact Done: one-line rows open the same order view; 50 at a time with a count
assert.equal(flags.tcCompactDone,true);assert.equal(svc.compactDone('taicang'),true);assert.equal(svc.compactDone('sip'),true);
assert.match(wxml,/wx:elif="\{\{compactDone && tab==='done'\}\}" class="dn-row[^>]*data-ids="\{\{item\.ids\}\}" bindtap="completedOrder"/);
assert.ok(wxml.includes(`bindtap="earlier">{{zh?'再显示 50 个':'Show 50 more'}}`));assert.equal(typeof jobs.completedOrder,'function');
{const p={data:{compactDone:true,historyLimit:20},setData(v){Object.assign(this.data,v);},refresh(){if(this._pending){this.setData(this._pending);this._pending=null;}}};jobs.earlier.call(p);assert.equal(p.data.historyLimit,100);jobs.earlier.call(p);assert.equal(p.data.historyLimit,150);
 const q={data:{compactDone:false,historyLimit:20},setData(v){Object.assign(this.data,v);},refresh(){if(this._pending){this.setData(this._pending);this._pending=null;}}};jobs.earlier.call(q);assert.equal(q.data.historyLimit,40);}
// no Filter button on Taicang: the type chips stay, and the guide's filter step points at them
assert.equal(flags.tcNoFilter,true);assert.equal(svc.noFilter('taicang'),true);assert.equal(svc.noFilter('sip'),false);
assert.ok(wxml.includes(`<view wx:if="{{!hideFilter && !services.length}}" id="filter" class="filter-trigger`));/* SIP keeps Filter, next to the type chips */assert.match(wxml,/wx:if="\{\{services\.length && !hideFilter\}\}" class="nj-cat nj-cat-all nj-filter[^>]*bindtap="filter"/);assert.ok(wxml.includes(`<view wx:if="{{filtersOpen && !hideFilter}}" class="filter-panel">`));
assert.ok(wxml.includes(`id="type-chips" class="nj-rail"`)&&wxml.includes('bindtap="onTypeFilter"'));
{const steps=require('../utils/app-guide').steps('en',false);assert.equal(steps[1].target,'#filter');
 assert.deepEqual(svc.guideSteps(steps,false,false),steps);const g=svc.guideSteps(steps,true,false);assert.equal(g[1].target,'#type-chips');assert.equal(g[0].target,steps[0].target);assert.ok(svc.guideSteps(steps,true,true)[1].text.includes('外卖'));
 // 2026-12-13: with the service grid the guide points at the grid, and the + step is about trips
 const t=svc.guideSteps(steps,true,false,true);assert.equal(t.length,5);assert.equal(t[1].target,'#svc-grid');assert.match(t[2].text,/start a trip/);const sg=svc.guideSteps(steps,false,false,true,'sip')[1];assert.equal(sg.target,'#svc-grid');assert.match(sg.text,/night market/);assert.doesNotMatch(sg.text,/laundry|car pool|trash/);assert.ok(require('fs').readFileSync(require('path').join(__dirname,'../pages/jobs/index.wxml'),'utf8').includes('id="svc-grid"'));
 // and it never mentions things the app no longer has
 const all=JSON.stringify(['en','zh'].flatMap(l=>[true,false].flatMap(e=>require('../utils/app-guide').steps(l,e))))+JSON.stringify(require('../utils/coach').steps('parcel','en'));assert.doesNotMatch(all,/near me|附近新任务|Nobody has posted|Yuni reads|dorm and room in Me/);}
console.log('Taicang service grid: 8 tiles on Taicang and 5 on SIP open real pages, service text still needs the student\'s words.');
