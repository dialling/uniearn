// 2026-11-16: first-time tips: short (at most 3 steps), once per account, replayable; placed on the key screens.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
global.wx={getStorageSync:()=>null,setStorageSync(){}};
const read0=f=>fs.readFileSync(path.join(__dirname,'..',f),'utf8');const store=require('../utils/store'),coach=require('../utils/coach');store.reset();store.update(s=>{s.profile={...s.profile,accountId:'a1',onboarded:true};});
assert.deepEqual(coach.names.sort(),['buy','carpool','gym','laundry','night','post','survey','takeaway','trash','trip']);
for(const n of coach.names){const en=coach.steps(n,'en'),zh=coach.steps(n,'zh');assert.ok(en.length>=1&&en.length<=3,n+' stays short');assert.ok(zh.every(s=>s.title&&s.text),n+' has Chinese');}
// 2026-11-21: Post sheet tip titles are the cards' own names
assert.deepEqual(coach.steps('post','en').map(s=>s.title),['Post a pick-up','Post any task','Start a trip!']);
assert.deepEqual(coach.steps('post','zh').map(s=>s.title),['我需要！发布代取','其他需求','我顺路！发起行程']);
// 2026-11-17: the form tips point only at the confusing part, never at the post button
for(const n of ['trip','takeaway'])assert.ok(!coach.steps(n,'en').some(s=>/post-submit|tp-go/.test(s.target)),n+' skips the post button');
assert.deepEqual(['takeaway'].map(n=>coach.steps(n,'en')[0].target),['.arrival-card']);/* 2026-12-08 (user): deadline card and its task tip removed */assert.equal(coach.steps('task','en').length,0);
assert.equal(coach.steps('night','en')[0].target,'.purchase-status-card');assert.ok(read0('pages/takeaway/index.wxml').includes('<coach-tip name="night" when="{{!tripId && night}}"/>'),'night market has its own tip');
assert.deepEqual(coach.steps('trip','en').map(s=>s.target),['#tsOther','.ts-go']);

assert.match(read0('pages/trip-start/index.wxml'),/id="tsOther"/);
assert.match(read0('pages/jobs/index.js'),/placeGuideCard/,'the job hall guide card moves off its target');
assert.equal(coach.seen('trip'),false);coach.mark('trip');assert.equal(coach.seen('trip'),true,'shown once');
store.update(s=>{s.profile.accountId='a2';});assert.equal(coach.seen('trip'),false,'per account');
store.update(s=>{s.profile.accountId='a1';});coach.reset();assert.equal(coach.seen('trip'),false,'replay resets the tips');
const read=f=>fs.readFileSync(path.join(__dirname,'..',f),'utf8');
assert.match(read('components/nav/index.wxml'),/<coach-tip name="post" when="\{\{showCreateSheet\}\}"\/>/);
for(const id of ['csPickup','csTask','csTrip'])assert.ok(read('components/nav/index.wxml').includes('id="'+id+'"'));
assert.match(read('pages/trip-start/index.wxml'),/<coach-tip name="trip"/);
assert.match(read('pages/takeaway/index.wxml'),/<coach-tip name="takeaway" when="\{\{!tripId && !night\}\}"/,'no tips while joining a trip');
assert.doesNotMatch(read('pages/create/index.wxml'),/<coach-tip/,'no tip on the parcel page (user, 2026-12-13)');assert.doesNotMatch(read('pages/task-post/index.wxml'),/<coach-tip name="task"/);
assert.match(read('app.json'),/"coach-tip": "\/components\/coach\/index"/);
assert.match(read('utils/app-guide.js'),/Start a trip and earn on the way/,'the job hall guide mentions trips');
assert.match(read('pages/yuni/index.js'),/require\('\.\.\/\.\.\/utils\/coach'\)\.reset\(\)/,'Replay the app guide brings the tips back');
// 2026-12-13 (user): one short tip on each Taicang service page, pointing at something that is on the page
{const tw=read('pages/task-post/index.wxml');for(const n of ['trash','laundry','gym','buy','carpool','survey']){assert.ok(tw.includes('name="'+n+'" when="{{true}}"'),n+' tip is on the page');for(const s of coach.steps(n,'en')){assert.ok(s.target[0]==='#'?tw.includes('id="'+s.target.slice(1)+'"'):new RegExp('class="[^"]*'+s.target.slice(1)+'[ "]').test(tw),n+' points at '+s.target);assert.doesNotMatch(s.target,/tp-go|tp-bottom/);}}}
console.log('Coach tips: 11 short first-time tips, once per account, replayable');
