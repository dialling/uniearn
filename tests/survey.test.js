// 2026-12-14 (user): Survey, a Taicang service: another student fills in your questionnaire and sends the finish page
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
global.wx = { getStorageSync: () => null, setStorageSync() {}, removeStorageSync() {}, showToast() {} };
const v = require('../utils/survey'), flags = require('../utils/feature-flags');
// 2026-12-19: the server supports surveys for many people and the switch is on; the single-answer form is still checked with it off
assert.equal(flags.surveyPool, true, 'server ready (docs/survey-server.md)'); flags.surveyPool = false;
const read = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
assert.equal(flags.tcSurveyForm, true); assert.equal(v.enabled('survey'), true); assert.equal(v.enabled('gym'), false);

// the link is picked out of whatever was pasted
assert.equal(v.link('https://www.wjx.cn/vm/abc123.aspx'), 'https://www.wjx.cn/vm/abc123.aspx');
assert.equal(v.link('【问卷星】校园餐饮调查，点击填写：https://www.wjx.cn/vm/abc123.aspx，谢谢'), 'https://www.wjx.cn/vm/abc123.aspx');
assert.equal(v.link('wjx.cn/vm/abc'), 'https://wjx.cn/vm/abc');
assert.equal(v.link('my survey'), ''); assert.equal(v.linkOk('https://x.cn/' + 'a'.repeat(200)), false, 'the server keeps 200 characters');

// titles and reading them back
const o = { topic: 'Food on campus', link: 'https://wjx.cn/vm/abc', questions: '6–10' };
assert.equal(v.title(o, false), 'Survey · Food on campus · 6–10 questions');
assert.equal(v.title({ ...o, topic: '校园餐饮' }, true), '填问卷 · 校园餐饮 · 6–10 道题');
assert.equal(v.title({ ...o, link: '', qr: 'a.jpg' }, false).startsWith('Survey'), true, 'a QR code is enough');
for (const bad of [{ topic: '' }, { link: '' }, { link: 'hello' }, { questions: '' }]) assert.equal(v.title({ ...o, ...bad }, false), '', JSON.stringify(bad));
assert.equal(v.missing({ ...o, link: '' }, false), 'Add a link or a picture'); assert.equal(v.missing({ ...o, link: 'hello' }, false), 'Check your survey link');
assert.equal(v.missing({ ...o, questions: '' }, false), 'Choose how many questions');
const desc = v.describe(o.link, 'Please answer Q5 carefully'), p = v.parse(v.title(o, false), true, desc);
assert.equal(desc, 'https://wjx.cn/vm/abc\nPlease answer Q5 carefully');
assert.deepEqual([p.topic, p.size, p.link, p.note], ['Food on campus', '6–10 道题', 'https://wjx.cn/vm/abc', 'Please answer Q5 carefully']);
assert.equal(v.parse('Survey · A · 31+ questions', false, 'Just a note').note, 'Just a note', 'no link: the whole description is the note');
assert.ok(v.describe('https://x.cn/' + 'a'.repeat(150), 'n'.repeat(200)).length <= 200, 'never longer than the server keeps');
assert.equal(v.isSurvey('Help with my survey'), false); assert.equal(v.parse('Other task', false), null);

// it is an online task, so both campuses see it
assert.equal(require('../utils/every-campus')({ category: 'task', taskMode: 'online', campusId: 'taicang', title: v.title(o, false) }), true);
const form = read('pages/task-post/index.js'), w = read('pages/task-post/index.wxml'), t = read('pages/task/index.js'), tw = read('pages/task/index.wxml'), hall = read('pages/jobs/index.wxml');
assert.ok(form.includes("survey:true,taskMode:'online',"));
for (const h of w.slice(w.indexOf('wx:elif="{{survey}}"'), w.indexOf('Car pool: the two stops')).match(/bind(?:tap|input|blur)="(\w+)"/g)) { const name = h.match(/"(\w+)"/)[1]; assert.ok(new RegExp('(^|[ ,{\\n])(async )?' + name + '\\(').test(form), name + ' exists'); }
assert.ok(tw.includes('bindtap="copySurvey"') && t.includes('copySurvey(){'));
assert.ok(t.includes("if(this.data.surveyInfo&&!photo)return ui.toast("), 'finished only with a screenshot');
assert.equal(hall.split("item.survey?'survey'").length - 1, 2, 'job cards and Done rows use the survey icon');
assert.ok(fs.existsSync(path.join(__dirname, '../assets/icons3d/survey.svg')));

// the student can report a fake answer, like Gym coupon, Laundry and Shopping
assert.ok(tw.includes('surveyInfo?surveyCanReport:') && t.includes("surveyCanReport:r.service==='survey'&&r.status==='delivered'&&Date.now()<require('../../utils/survey').autoAt(r)"));
assert.deepEqual(require('../utils/report-reasons').list({ service: 'survey', category: 'task', status: 'delivered' }, false, false).map(r => r.label).slice(0, 2), ['No answer received', 'Not a real answer']);

// the whole form: fill it in, and the next post starts from this one
const store = require('../utils/store'); store.reset(); store.update(s => { s.language = 'en'; s.profile = { ...s.profile, campusId: 'taicang' }; });
let def; global.Page = x => { def = x; }; global.getApp = () => ({ globalData: {} }); require('../pages/task-post/index');
const open = () => { const f = { ...def, data: structuredClone(def.data), setData(x, cb) { Object.assign(this.data, x); cb && cb(); } }; f.onLoad({ service: 'survey' }); return f; };
const f = open(), inp = (field, value) => f.surveyField({ currentTarget: { dataset: { field } }, detail: { value } });
assert.equal(f.data.survey, true); assert.equal(f.data.taskMode, 'online'); assert.equal(f.data.validTitle, false); assert.equal(f.data.postLabel, 'Add what your survey is about');
inp('surveyTopic', 'Food on campus'); inp('surveyLink', 'Survey: https://wjx.cn/vm/abc thanks'); f.surveyLinkBlur(); assert.equal(f.data.surveyLink, 'https://wjx.cn/vm/abc');
f.surveySize({ currentTarget: { dataset: { value: '6–10' } } }); assert.equal(f.data.postLabel, 'Post survey · ¥3.00');
store.update(s => { s.surveyLast = { topic: 'Food on campus', link: 'https://wjx.cn/vm/abc', questions: '6–10' }; });
const again = open(); assert.equal(again.data.surveyAgain, true); assert.equal(again.data.validTitle, true); again.surveyClear(); assert.equal(again.data.validTitle, false);

// 2026-12-14 (user): one post for many people, one budget shared equally, each student once (needs the server, so it is off until then)
assert.equal(flags.surveyPool, false, 'checked here with the switch off');
assert.equal(f.data.surveyPool, false); assert.ok(!('targetCount' in f.data));
assert.deepEqual([v.split(10, 10).each, v.split(10, 10).total], ['1.00', 10], '¥10 for 10 people is ¥1 each');
assert.deepEqual([v.split(10, 3).each, v.split(10, 3).total, v.split(10, 3).uneven], ['3.33', 9.99, true], 'nobody pays for what cannot be shared');
assert.equal(v.minBudget(50, 2), 10, 'at least ¥0.20 for each person'); assert.equal(v.minBudget(15, 2), 3); assert.equal(v.minBudget(1, 2), 3, 'at least ¥3 in all'); assert.equal(v.people(999), 200); assert.equal(v.people(''), 1);
flags.surveyPool = true;
const g = open(); g.surveyClear(); const gi = (field, value) => g.surveyField({ currentTarget: { dataset: { field } }, detail: { value } });
gi('surveyTopic', 'Food on campus'); gi('surveyLink', 'https://wjx.cn/vm/abc'); g.surveySize({ currentTarget: { dataset: { value: '6–10' } } });
assert.deepEqual([g.data.surveyPeople, g.data.surveyEach, g.data.postLabel], [10, '1.00', 'Post survey · ¥10.00']);
g.surveyPeoplePick({ currentTarget: { dataset: { value: 50 } } }); assert.deepEqual([g.data.surveyEach, g.data.postLabel], ['0.20', 'Post survey · ¥10.00']); g.priceInput({ detail: { value: '9' } }); assert.equal(g.data.postLabel, 'Budget for 50 people: ¥10–500'); g.priceInput({ detail: { value: '10' } });
g.surveyPeopleInput({ detail: { value: '' } }); assert.equal(g.data.surveyPeopleText, ''); g.surveyPeopleBlur(); assert.equal(g.data.surveyPeopleText, '1');
g.surveyPeopleInput({ detail: { value: '3' } }); assert.equal(g.data.postLabel, 'Post survey · ¥9.99');
// the server's post and answers, read back by the student and by a runner
const x = require('../utils/xp-orders'), post = { id: 7, type: 'other', status: 'pending', title: v.title(o, false), task_mode: 'online', price_cents: 1000, target_count: 10, share_cents: 100, taken_count: 2, done_count: 1, publisher_id: 1 };
const pool = v.poolOf(post); assert.deepEqual([pool.left, pool.share, pool.joined], [8, '1.00', false]); assert.equal(v.poolOf({ target_count: 1 }), null);
if (x.toRequest) { assert.equal(x.toRequest({ ...post, is_mine: true }).reward, 10); assert.equal(x.toRequest({ ...post, is_mine: false }).reward, 1, 'a runner sees one share'); assert.equal(x.toRequest({ ...post, id: 8, parent_order_id: 7 }).parentId, 'xp-7'); }
{ const b = x.bodyOf({ category: 'task', campusId: 'taicang', title: v.title(o, false), price: 10, targetCount: 10, taskMode: 'online' }); assert.deepEqual([b.price_cents, b.target_count, b.share_cents], [1000, 10, 100]); assert.equal(x.bodyOf({ category: 'task', title: 'abcde', price: 5 }).target_count, undefined); }
const pv = v.poolView({ id: 'xp-7', pool }, [{ id: 'a', parentId: 'xp-7', status: 'confirmed', runnerName: 'Leo' }, { id: 'b', parentId: 'xp-7', status: 'delivered', runnerName: 'Mei' }, { id: 'c', parentId: 'xp-9', status: 'delivered' }], false);
assert.deepEqual([pv.title, pv.sub, pv.answers.map(a => a.id).join()], ['1 of 10 people finished', '1 answer is waiting for you to check. Each one confirms itself after 24 hours.', 'b,a']);
const cv = require('../utils/customer-cancel').view; assert.equal(cv({ status: 'waiting', isMine: true, pool }, false).canCancel, false, 'a survey for many people is finished, not cancelled');
// 2026-12-14 (user): it ends when the target is reached or when the poster finishes it; the places nobody took are refunded
{ const ends = v.poolOf({ ...post, taken_count: 3, done_count: 1, ended_early_at: '2026-12-14T10:00:00Z', refund_cents: 700 }); assert.deepEqual([ends.ended, ends.left], [true, 0], 'nobody new can take it');
  const open = v.poolView({ id: 'xp-7', status: 'waiting', pool }, [], false), shut = v.poolView({ id: 'xp-7', status: 'waiting', pool: ends }, [], false), done = v.poolView({ id: 'xp-7', status: 'confirmed', pool: { ...ends, taken: 1 } }, [], false);
  assert.deepEqual([open.canFinish, open.leftMoney, open.paid], [true, '8.00', '1.00']); assert.deepEqual([shut.canFinish, shut.refund, shut.untaken], [false, '7.00', 7]); assert.equal(done.sub, 'You finished it early. ¥7.00 came back to you.');
  const rq = read('pages/requests/index.wxml'), rj = read('pages/requests/index.js'); assert.ok(rq.includes('data-id="{{item.id}}" catchtap="finishSurvey"') && rj.includes('async finishSurvey(e)') && rj.includes('.finish(e.currentTarget.dataset.id,zh)'));
  assert.ok(tw.includes('bindtap="finishSurvey"') && t.includes('async finishSurvey()')); assert.ok(read('utils/xp-orders.js').includes("'/finish'")); }
for (const h of tw.match(/bindtap="openAnswer"/g)) assert.ok(t.includes('openAnswer(e){')); assert.ok(tw.includes('data-id="{{item.id}}" bindtap="openAnswer"'));
// 2026-12-14 (user): Confirm all pays every waiting answer, never a reported one, and one failure does not stop the rest
assert.ok(tw.includes('bindtap="confirmAllAnswers"')); assert.equal(pv.checkMoney, '1.00');
{ const fn = t.match(/async confirmAllAnswers\(\)\{[\s\S]*?\n(?=reportAnswer)/)[0].trim().replace(/,$/, ''), called = [], said = [];
  const page = new Function('orders', 'ui', 'wx', 'return {' + fn + '}')({ act: async (a, o) => { called.push(a + o.id); if (o.id === 'b') throw Error('x'); }, sync: async () => {} }, { toast() {} }, { showToast: o => said.push(o.title) });
  Object.assign(page, { refresh() {}, setData(d) { Object.assign(this.data, d); }, data: { zh: false, answerBusy: '', surveyPool: { shareCents: 100, sent: [{ id: 'a', tone: 'check' }, { id: 'b', tone: 'check' }, { id: 'c', tone: 'check' }, { id: 'd', tone: 'issue' }, { id: 'e', tone: 'done' }] } } });
  Promise.all([page.confirmAllAnswers(), page.confirmAllAnswers()]).then(() => { assert.deepEqual(called, ['confirma', 'confirmb', 'confirmc']); assert.deepEqual(said, ['2 confirmed, 1 failed. Try again']); assert.equal(page.data.answerBusy, ''); }).catch(e => { console.error(e); process.exit(1); }); }
// 2026-12-14 (user): the runner's page is one short card with the two steps side by side
{ const i = tw.indexOf('class="flow-card sr"'), c = tw.slice(i, tw.indexOf('\n</view>\n', i)); assert.ok(i > 0); for (const h of ['preview', 'copySurvey', 'handleQr', 'done', 'openCancelJob', 'chat', 'phone']) assert.ok(c.includes('bindtap="' + h + '"'), 'runner card has ' + h); assert.ok(c.includes('disabled="{{sending || !photo}}"')); }
// 2026-12-14 (user): people who finished come first on the poster's page; tapping a name opens that person's screenshot, with confirm and report
assert.deepEqual([pv.gotTitle, pv.sent.map(a => a.id).join(), pv.writing.length], ['2 of 10 answers in', 'b,a', 0]);
{ const q = v.poolView({ id: 'xp-7', pool }, [{ id: 't', parentId: 'xp-7', status: 'taken' }, { id: 'd', parentId: 'xp-7', status: 'delivered', photo: '/p.jpg', runnerName: 'mei' }], [], false); assert.deepEqual([q.sent[0].id, q.sent[0].photo, q.sent[0].initial, q.writing[0].id], ['d', '/p.jpg', 'M', 't']);
  for (const h of ['toggleAnswer', 'confirmAnswer', 'reportAnswer', 'chatAnswer']) assert.ok(new RegExp('data-id="\\{\\{item\\.id\\}\\}" bindtap="' + h + '"').test(tw) && t.includes(h + '(e){'), h + ' is wired with the answer id');
  assert.ok(!tw.includes('sv-about') && tw.includes('src="{{item.photo}}"')); }
assert.ok(hall.includes('{{item.surveyPlaces}}'));
// 2026-12-14 (user): the survey form asks for a phone number only when none is saved, and the task page has the call button
assert.ok(form.includes('this.setData({phoneAsk:true})') && form.includes("if(!/^1\\d{10}$/.test(phone)){this.setData({phoneError:true})")); assert.equal((tw.match(/<button class="task-icon" bindtap="phone"/g) || []).length, 4);
// 2026-12-15 (user): after sending, the survey runner gets one short card; Confirm all shows for two or more; a reported answer reads 'in review'
assert.ok(tw.includes('class="flow-card sr sr-sent"') && tw.includes('!srSent}}" class="progress-row') && tw.includes('&& !srSent}}" class="flow-card completion-card"') && tw.includes('surveyPool.toCheck>1'));
{ const q = v.poolView({ id: 'xp-8', status: 'waiting', pool: { ...pool, target: 2, taken: 2, done: 1, left: 0 } }, [{ id: 'r', parentId: 'xp-8', status: 'delivered', feedbackOpen: true }], false); assert.equal(q.review, 1); assert.equal(q.busy, 0); assert.ok(/1 answer is in review/.test(q.sub), q.sub); }
{ const po = require('../utils/public-order').view({ id: 'xp-9', category: 'task', service: 'survey', status: 'waiting', title: 'Survey · A · 1–5 questions', pool: { target: 3, left: 2, share: '3.00' } }, 'en'); assert.equal(po.type, 'Survey'); assert.ok(po.fields.some(x => x.label === 'Places left' && x.value === '2 of 3') && !po.fields.some(x => x.label === 'Quantity' || x.label === 'Help type')); }
// 2026-12-14 (user): an answer confirms itself 24 hours after the screenshot; other orders keep 2 hours
{ const H = 3600000, sent = 1e12, w = require('../utils/workflow'); assert.equal(v.autoAt({ service: 'survey', deliveredAt: sent }), sent + 24 * H); assert.equal(v.autoAt({ service: 'survey' }), 0); assert.match(v.autoText({ service: 'survey', deliveredAt: sent }, false, sent), /^tomorrow at \d\d:\d\d$/); assert.match(v.autoText({ service: 'survey', deliveredAt: sent }, true, sent), /^明天 \d\d:\d\d$/); assert.equal(v.autoAt({ service: 'laundry', deliveredAt: sent }), 0);
  assert.ok(read('utils/workflow.js').includes("r.service==='survey'?require('./survey').AUTO_HOURS:2")); assert.ok(tw.includes('surveyInfo && surveyAuto.clock') && tw.includes("'Paid when the student confirms, or after 24 hours'") && tw.includes('surveyInfo && surveyAutoText && !request.feedbackOpen')); }
flags.surveyPool = false;
console.log('Survey: form, link, titles, hall card and finish page');
// 2026-12-15 (user): after finishing early the count is out of the places taken
{ const v2 = require('../utils/survey'); const q = v2.poolView({ id: 'xp-5', status: 'waiting', pool: { target: 5, taken: 2, done: 0, ended: true, left: 0, shareCents: 200, share: '2.00', refundCents: 600 } }, [{ id: 'a', parentId: 'xp-5', status: 'delivered' }, { id: 'b', parentId: 'xp-5', status: 'taken' }], false); assert.equal(q.gotTitle, '1 of 2 answers in'); assert.equal(q.gotPct, 50); }
