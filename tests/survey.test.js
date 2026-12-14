// 2026-12-14 (user): Survey, a Taicang service: another student fills in your questionnaire and sends the finish page
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
global.wx = { getStorageSync: () => null, setStorageSync() {}, removeStorageSync() {}, showToast() {} };
const v = require('../utils/survey'), flags = require('../utils/feature-flags');
const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
assert.equal(flags.tcSurveyForm, true); assert.equal(v.enabled('survey'), true); assert.equal(v.enabled('gym'), false);

// the link is picked out of whatever was pasted
assert.equal(v.link('https://www.wjx.cn/vm/abc123.aspx'), 'https://www.wjx.cn/vm/abc123.aspx');
assert.equal(v.link('【问卷星】校园餐饮调查，点击填写：https://www.wjx.cn/vm/abc123.aspx，谢谢'), 'https://www.wjx.cn/vm/abc123.aspx');
assert.equal(v.link('wjx.cn/vm/abc'), 'https://wjx.cn/vm/abc');
assert.equal(v.link('my survey'), ''); assert.equal(v.linkOk('https://x.cn/' + 'a'.repeat(200)), false, 'the server keeps 200 characters');

// titles and reading them back
const o = { topic: 'Food on campus', link: 'https://wjx.cn/vm/abc', minutes: 5 };
assert.equal(v.title(o, false), 'Survey · Food on campus · 5 min · any student');
assert.equal(v.title({ ...o, topic: '校园餐饮', some: true, who: '大三商科' }, true), '填问卷 · 校园餐饮 · 约 5 分钟 · 大三商科');
assert.equal(v.title({ ...o, link: '', qr: 'a.jpg' }, false).startsWith('Survey'), true, 'a QR code is enough');
for (const bad of [{ topic: '' }, { link: '' }, { link: 'hello' }, { minutes: 0 }, { some: true, who: ' ' }]) assert.equal(v.title({ ...o, ...bad }, false), '', JSON.stringify(bad));
assert.equal(v.missing({ ...o, link: '' }, false), 'Add a link or a QR code'); assert.equal(v.missing({ ...o, link: 'hello' }, false), 'Check your survey link');
assert.equal(v.missing({ ...o, minutes: 0 }, false), 'Choose how long it takes'); assert.equal(v.missing({ ...o, some: true }, false), 'Say who can answer');
const desc = v.describe(o.link, 'Please answer Q5 carefully'), p = v.parse(v.title(o, false), true, desc);
assert.equal(desc, 'https://wjx.cn/vm/abc\nPlease answer Q5 carefully');
assert.deepEqual([p.topic, p.time, p.who, p.link, p.note], ['Food on campus', '约 5 分钟', '所有同学都可以填', 'https://wjx.cn/vm/abc', 'Please answer Q5 carefully']);
assert.equal(v.parse('Survey · A · 5 min · year 3', false, 'Just a note').note, 'Just a note', 'no link: the whole description is the note');
assert.ok(v.describe('https://x.cn/' + 'a'.repeat(150), 'n'.repeat(200)).length <= 200, 'never longer than the server keeps');
assert.equal(v.isSurvey('Help with my survey'), false); assert.equal(v.parse('Other task', false), null);

// it is an online task, so both campuses see it
assert.equal(require('../utils/every-campus')({ category: 'task', taskMode: 'online', campusId: 'taicang', title: v.title(o, false) }), true);
const form = read('pages/task-post/index.js'), w = read('pages/task-post/index.wxml'), t = read('pages/task/index.js'), tw = read('pages/task/index.wxml'), hall = read('pages/jobs/index.wxml');
assert.ok(form.includes("this.setData({survey:true,taskMode:'online',"));
for (const h of w.slice(w.indexOf('wx:elif="{{survey}}"'), w.indexOf('Car pool: the two stops')).match(/bind(?:tap|input|blur)="(\w+)"/g)) { const name = h.match(/"(\w+)"/)[1]; assert.ok(new RegExp('(^|[ ,{\\n])(async )?' + name + '\\(').test(form), name + ' exists'); }
assert.ok(tw.includes('bindtap="copySurvey"') && t.includes('copySurvey(){'));
assert.ok(t.includes("if(this.data.surveyInfo&&!photo)return ui.toast("), 'finished only with a screenshot');
assert.equal(hall.split("item.survey?'survey'").length - 1, 2, 'job cards and Done rows use the survey icon');
assert.ok(fs.existsSync(path.join(__dirname, '../assets/icons3d/survey.svg')));

// the student can report a fake answer, like Gym coupon, Laundry and Shopping
assert.ok(tw.includes('surveyInfo?surveyCanReport:') && t.includes("surveyCanReport:r.service==='survey'&&r.status==='delivered'"));
assert.deepEqual(require('../utils/report-reasons').list({ service: 'survey', category: 'task', status: 'delivered' }, false, false).map(r => r.label).slice(0, 2), ['No answer received', 'Not a real answer']);

// the whole form: fill it in, and the next post starts from this one
const store = require('../utils/store'); store.reset(); store.update(s => { s.language = 'en'; s.profile = { ...s.profile, campusId: 'taicang' }; });
let def; global.Page = x => { def = x; }; global.getApp = () => ({ globalData: {} }); require('../pages/task-post/index');
const open = () => { const f = { ...def, data: structuredClone(def.data), setData(x, cb) { Object.assign(this.data, x); cb && cb(); } }; f.onLoad({ service: 'survey' }); return f; };
const f = open(), inp = (field, value) => f.surveyField({ currentTarget: { dataset: { field } }, detail: { value } });
assert.equal(f.data.survey, true); assert.equal(f.data.taskMode, 'online'); assert.equal(f.data.validTitle, false); assert.equal(f.data.postLabel, 'Add what your survey is about');
inp('surveyTopic', 'Food on campus'); inp('surveyLink', 'Survey: https://wjx.cn/vm/abc thanks'); f.surveyLinkBlur(); assert.equal(f.data.surveyLink, 'https://wjx.cn/vm/abc');
f.surveyTime({ currentTarget: { dataset: { value: 5 } } }); assert.equal(f.data.postLabel, 'Post survey · ¥2.00');
store.update(s => { s.surveyLast = { topic: 'Food on campus', link: 'https://wjx.cn/vm/abc', minutes: 5 }; });
const again = open(); assert.equal(again.data.surveyAgain, true); assert.equal(again.data.validTitle, true); again.surveyClear(); assert.equal(again.data.validTitle, false);
console.log('Survey: form, link, titles, hall card and finish page');
