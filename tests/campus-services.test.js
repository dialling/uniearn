// 2026-12-06: Taicang Jobs service grid. Only on Taicang with the switch on; every tile opens a real page;
// the task form starts with the service name and still asks for 5 characters of the student's own text.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const root=path.join(__dirname,'..'),svc=require('../utils/campus-services'),flags=require('../utils/feature-flags');
const app=JSON.parse(fs.readFileSync(path.join(root,'app.json'),'utf8'));
const pages=new Set(app.pages.concat(...(app.subpackages||[]).map(s=>s.pages.map(p=>s.root+'/'+p))));
assert.equal(flags.tcServiceGrid,true);
assert.equal(svc.enabled('taicang'),true);assert.equal(svc.enabled('sip'),false);
for(const zh of [true,false]){const t=svc.tiles(zh);assert.equal(t.length,8);
 for(const s of t){assert.ok(s.label,s.id);assert.ok(fs.existsSync(path.join(root,s.icon)),s.icon);assert.ok(pages.has(s.url.split('?')[0].slice(1)),s.url);}}
assert.deepEqual(svc.tiles(false).map(s=>s.id),['takeout','parcel','trash','gym','laundry','market','carpool','task']);
for(const id of ['trash','gym','laundry','market','carpool'])for(const zh of [true,false]){const s=svc.service(id,zh);assert.ok(s&&s.start&&s.hint&&s.label,id);}
assert.equal(svc.service('takeout',false),null);
// the Jobs template shows the grid only when there are tiles and taps the real handler
const wxml=fs.readFileSync(path.join(root,'pages/jobs/index.wxml'),'utf8');
assert.match(wxml,/wx:if="\{\{services\.length\}\}" class="svc-grid"/);assert.match(wxml,/data-url="\{\{svc\.url\}\}" bindtap="openService"/);
let def;global.Page=x=>{def=x;};global.wx={getStorageSync:()=>null,setStorageSync(){},removeStorageSync(){}};global.getApp=()=>({globalData:{}});
require('../pages/jobs/index');assert.equal(typeof def.openService,'function');
// the service name alone is not enough text to post
const store=require('../utils/store');store.reset();store.update(s=>{s.language='en';});
delete require.cache[require.resolve('../pages/task-post/index')];require('../pages/task-post/index');
const form={...def,data:structuredClone(def.data),setData(v){Object.assign(this.data,v);}};
form.onLoad({service:'trash'});
assert.equal(form.data.title,'Trash run: ');assert.equal(form.data.validTitle,false);
form.setData({title:'Trash run: two bags at 305'});form.handleTotal();assert.equal(form.data.validTitle,true);
console.log('Taicang service grid: 8 tiles open real pages, Taicang only, service text still needs the student\'s words.');
