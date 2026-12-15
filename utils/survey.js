// 2026-12-14 (user): Survey, a Taicang service: a student posts a questionnaire, another student fills it in and sends a
// screenshot of the finish page. Switch: feature-flags tcSurveyForm. It is an online task, so both campuses' Jobs show it.
// No new order fields: the topic and how many questions travel in the title, like the other services
// ("Survey · Food on campus · 6–10 questions" / "填问卷 · 校园餐饮 · 6–10 道题"); the link is the first line
// of the description and a QR code is the order's picture.
// 2026-12-14 (user): one post can ask for many people with one budget (feature-flags surveyPool, docs/survey-server.md): ¥10 for
// 10 people pays ¥1 to each one who finishes, each student can take it once, and it stays open until all of them are done.
// The post is the parent order; each runner who takes it gets an order of their own (parent_order_id), so the runner's page, the
// screenshot, the chat, the confirmation and reports work like any other order.
const poolOn = () => !!require('./feature-flags').surveyPool;
const PEOPLE = [5, 10, 20, 50], PEOPLE_MAX = 200, MIN_EACH_CENTS = 20, MIN_BUDGET = 3; // 2026-12-14 (user): at least ¥3 in all and ¥0.20 for each person
const people = n => Math.min(PEOPLE_MAX, Math.max(1, Math.floor(Number(n)) || 1));
const minBudget = (n, campusMin) => Math.max(MIN_BUDGET, Number(campusMin) || 0, people(n) * MIN_EACH_CENTS / 100);
// Everyone gets the same whole number of fen. What cannot be shared equally is not charged: ¥10 for 3 people is ¥3.33 each, ¥9.99.
function split(budget, n) {
  const count = people(n), cents = Math.max(0, Math.round((Number(budget) || 0) * 100)), each = Math.floor(cents / count);
  return { people: count, eachCents: each, each: (each / 100).toFixed(2), total: each * count / 100, uneven: each * count !== cents };
}
// coins under the budget: one for each person, at most ten, then how many more
const coins = n => { const c = people(n); return { list: Array.from({ length: c > 10 ? 9 : c }, (_, i) => i), more: c > 10 ? c - 9 : 0 }; };
// the server's fields on the post (parent) order
function poolOf(o) {
  const target = Math.floor(Number(o && o.target_count) || 0);
  if (target < 2) return null;
  const n = k => Math.max(0, Math.floor(Number(o[k]) || 0)), taken = Math.min(target, n('taken_count')), done = Math.min(target, n('done_count'));
  // 2026-12-14 (user): the poster can finish early: nobody new can take it and the places left are refunded
  const ended = !!o.ended_early_at;
  return { target, taken, done, ended, left: ended ? 0 : target - taken, shareCents: n('share_cents'), share: (n('share_cents') / 100).toFixed(2), joined: !!o.joined_by_me, refundCents: n('refund_cents') };
}
// The post page of a survey for many people: everyone who sent a screenshot comes first (the ones to check on top), then who is still
// answering. Tapping a name opens that person's screenshot in place.
function poolView(r, rows, zh) {
  const p = r && r.pool;
  if (!p) return null;
  const order = { delivered: 0, disputed: 1, taken: 2, collected: 2, confirmed: 3 };
  const answers = (rows || []).filter(x => x.parentId === r.id && order[x.status] !== undefined)
    .sort((a, b) => order[a.status] - order[b.status] || (b.deliveredAt || b.takenAt || 0) - (a.deliveredAt || a.takenAt || 0))
    .map(x => ({ id: x.id, name: x.runnerName || (zh ? '跑手' : 'Runner'), tone: x.feedbackOpen ? 'issue' : x.status === 'delivered' ? 'check' : x.status === 'confirmed' ? 'done' : x.status === 'disputed' ? 'issue' : 'on',
      initial: (Array.from(String(x.runnerName || '').trim())[0] || (zh ? '跑' : 'R')).toUpperCase(), avatar: x.runnerAvatar || '', photo: x.photo || (x.deliveryPhotos || [])[0] || '', note: x.completionNote || '',
      sent: !['taken', 'collected'].includes(x.status), sentText: Number(x.deliveredAt) > 0 ? require('./china-time').dateTime(x.deliveredAt) : '', auto: x.status === 'delivered' && !x.feedbackOpen ? autoText(x, zh) : '',
      label: x.feedbackOpen ? (zh ? '处理中' : 'In review') : x.status === 'delivered' ? (zh ? '去查看' : 'Check') : x.status === 'confirmed' ? (zh ? '已付 ¥' : 'Paid ¥') + p.share : x.status === 'disputed' ? (zh ? '处理中' : 'In review') : (zh ? '正在填写' : 'Answering') }));
  const toCheck = answers.filter(a => a.tone === 'check').length, review = answers.filter(a => a.tone === 'issue').length, sent = answers.filter(a => a.sent), writing = answers.filter(a => !a.sent), got = Math.min(p.target, p.done + sent.filter(a => a.tone !== 'done').length);
  const yuan = n => (n * p.shareCents / 100).toFixed(2), busy = Math.max(0, p.taken - p.done - toCheck - review), closed = r.status === 'confirmed', refund = (p.refundCents / 100).toFixed(2);
  const back = p.ended && p.refundCents ? (zh ? '¥' + refund + ' 已退回给你。' : '¥' + refund + ' came back to you.') : '';
  // 2026-12-15 (user): after finishing early only the places already taken count, so it reads 1 of 2, not 1 of 5
  const of = p.ended && p.taken ? p.taken : p.target;
  return { ...p, review, of, writingPct: Math.round(Math.max(0, p.taken - got) / of * 100), answers, checkMoney: yuan(toCheck), sent, writing, got, gotPct: Math.round(got / of * 100), gotTitle: zh ? '已收到 ' + got + ' / ' + of + ' 份回答' : got + ' of ' + of + ' answers in', toCheck, busy, untaken: p.ended ? Math.round(p.refundCents / (p.shareCents || 1)) : p.left, closed, refund: p.ended ? refund : '', paid: yuan(p.done), leftMoney: yuan(p.left), canFinish: r.status === 'waiting' && p.left > 0,
    pct: Math.round(p.done / p.target * 100), busyPct: Math.round((p.taken - p.done) / p.target * 100),
    title: zh ? p.done + ' / ' + p.target + ' 人已完成' : p.done + ' of ' + p.target + ' people finished',
    sub: toCheck ? (zh ? '有 ' + toCheck + ' 份回答等你确认，每份 24 小时后自动确认。' : toCheck + (toCheck === 1 ? ' answer is' : ' answers are') + ' waiting for you to check. Each one confirms itself after 24 hours.')
      // 2026-12-15 (user): a reported answer is not "still answering": say the team is looking at it
      : review && !busy && (p.ended || !p.left) ? (zh ? '有 ' + review + ' 份回答在处理中，团队一般 24 小时内回复。' : review + (review === 1 ? ' answer is' : ' answers are') + ' in review. The team usually replies within 24 hours.')
      : p.done >= p.target ? (zh ? '人数已满，问卷结束。' : 'Everyone has finished. This survey is closed.')
      : p.ended ? (closed ? (zh ? '你提前结束了问卷。' : 'You finished it early. ') : (zh ? '不再接受新的回答，等 ' + busy + ' 位同学填完。' : 'Closed to new answers. Waiting for ' + busy + (busy === 1 ? ' student' : ' students') + ' to finish. ')) + back
      : p.left ? (zh ? '还有 ' + p.left + ' 个名额，满 ' + p.target + ' 人完成后自动结束。' : p.left + (p.left === 1 ? ' place' : ' places') + ' left. It stays open until ' + p.target + ' people finish.')
      : (zh ? '名额已接满，等他们填完。' : 'Every place is taken. Waiting for them to finish.') };
}
// 2026-12-14 (user): a survey ends in two ways: the target is reached, or the poster finishes it. Finishing refunds the places nobody
// took; students who already took it keep their place and are paid as usual. Used by My orders and the task page.
async function finish(id, zh) {
  const s = require('./store').get(), ui = require('./ui'), r = (s.requests || []).find(x => x.id === id), p = poolView(r, s.requests, zh);
  if (!p || !p.canFinish) return false;
  const open = p.taken - p.done;
  const text = zh ? '剩余 ' + p.left + ' 个名额的 ¥' + p.leftMoney + ' 会退给你。' + (open ? '已接单的 ' + open + ' 位同学填完后仍会得到赏金。' : '之后不能再接单。')
    : '¥' + p.leftMoney + ' for the ' + p.left + (p.left === 1 ? ' place' : ' places') + ' left comes back to you. ' + (open ? open + (open === 1 ? ' student who' : ' students who') + ' already took it still get' + (open === 1 ? 's' : '') + ' paid.' : 'Nobody else can take it after that.');
  if (!await ui.confirm(zh ? '结束这份问卷？' : 'Finish this survey?', text, { confirmText: zh ? '结束' : 'Finish', cancelText: zh ? '先不' : 'Back' })) return false;
  await require('./orders').act('finishSurvey', { id });
  return p.leftMoney;
}
// 2026-12-14 (user): a survey answer confirms itself 24 hours after the screenshot is sent, not 2, so the student has time to look
// in their survey results. The server does the real confirming (docs/survey-server.md); the app shows the same time.
const AUTO_HOURS = 24;
const autoAt = r => (r && r.service === 'survey' && Number(r.deliveredAt) > 0 ? Number(r.deliveredAt) + AUTO_HOURS * 3600000 : 0);
// "tomorrow at 21:10" / "明天 21:10", to read inside a sentence
const autoText = (r, zh, now) => { const s = require('./laundry').when(autoAt(r), zh, now); return zh ? s : s.replace(/^(Today|Tomorrow)/, d => d.toLowerCase()).replace(/ (\d\d:\d\d)$/, ' at $1'); };
const enabled = serviceId => !!require('./feature-flags').tcSurveyForm && serviceId === 'survey';
const TOPIC_MAX = 40, DESC_MAX = 200; // the server keeps 200 characters of description
const QUESTIONS = ['1–5', '6–10', '11–20', '21–30', '31+']; // 2026-12-14 (user): how many questions, in place of how many minutes
const HEAD = /^\s*(Survey|填问卷)\s*·\s*/;
const isSurvey = t => HEAD.test(String(t || ''));
const clean = (s, max) => String(s || '').replace(/[·\n\r]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
const questions = sel => QUESTIONS.map(n => ({ id: n, label: n, on: sel === n }));
const sizeText = (n, zh) => n + (zh ? ' 道题' : ' questions');
// The link inside whatever was pasted (survey apps add text around it); "wjx.cn/vm/abc" gets its https://
function link(text) {
  const s = String(text || ''), m = s.match(/https?:\/\/[^\s，。；、"'<>）)】]+/i);
  if (m) return m[0];
  const bare = s.trim().match(/^(?:[a-z0-9-]+\.)+[a-z]{2,}\/[^\s，。；、"'<>）)】]+$/i);
  return bare ? 'https://' + bare[0] : '';
}
// the link takes part of the description, the note gets the rest
const noteMax = l => Math.max(0, DESC_MAX - (l ? l.length + 1 : 0));
const linkOk = text => { const l = link(text); return !!l && l.length <= DESC_MAX; };
const describe = (text, note) => { const l = linkOk(text) ? link(text) : '', n = String(note || '').trim().slice(0, noteMax(l)); return [l, n].filter(Boolean).join('\n'); };
function title(o, zh) {
  const topic = clean(o.topic, TOPIC_MAX), m = o.questions;
  if (topic.length < 2 || !QUESTIONS.includes(m) || !(linkOk(o.link) || o.qr)) return '';
  return (zh ? ['填问卷', topic, sizeText(m, zh)] : ['Survey', topic, sizeText(m, zh)]).join(' · ');
}
function missing(o, zh) {
  if (clean(o.topic, TOPIC_MAX).length < 2) return zh ? '写下问卷主题' : 'Add what your survey is about';
  if (!linkOk(o.link) && !o.qr) {
    if (link(o.link)) return zh ? '链接太长，请改用二维码图片' : 'That link is too long. Add its QR code';
    return String(o.link || '').trim() ? (zh ? '请检查问卷链接' : 'Check your survey link') : (zh ? '添加问卷链接或图片' : 'Add a link or a picture');
  }
  return zh ? '选一下有多少道题' : 'Choose how many questions';
}
// for cards and pages, in the reader's language (the topic stays as written)
function parse(t, zh, description) {
  if (!isSurvey(t)) return null;
  const p = String(t).replace(HEAD, '').split(' · '), n = (String(p[1] || '').match(/^\s*(\d+(?:–\d+|\+)?)\s*(?:questions|道题)/) || [])[1] || '';
  const lines = String(description || '').split('\n'), l = link(lines[0]);
  return {
    topic: (p[0] || '').trim(), questions: n, size: n ? sizeText(n, zh) : '',
    link: l, note: (l ? lines.slice(1) : lines).join('\n').trim()
  };
}
module.exports = { finish, AUTO_HOURS, autoAt, autoText, poolOn, PEOPLE, PEOPLE_MAX, people, minBudget, split, coins, poolOf, poolView, enabled, isSurvey, TOPIC_MAX, QUESTIONS, questions, link, linkOk, noteMax, describe, title, missing, parse };
