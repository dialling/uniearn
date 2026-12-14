// 2026-12-14 (user): Survey, a Taicang service: a student posts a questionnaire, another student fills it in and sends a
// screenshot of the finish page. Switch: feature-flags tcSurveyForm. It is an online task, so both campuses' Jobs show it.
// No new order fields: the topic, the time it takes and who can answer travel in the title, like the other services
// ("Survey · Food on campus · 5 min · any student" / "填问卷 · 校园餐饮 · 约 5 分钟 · 所有同学"); the link is the first line
// of the description and a QR code is the order's picture.
// One post is one answer: an order has one runner (docs/survey-server.md asks the server for more than one).
const enabled = serviceId => !!require('./feature-flags').tcSurveyForm && serviceId === 'survey';
const TOPIC_MAX = 40, WHO_MAX = 30, DESC_MAX = 200; // the server keeps 200 characters of description
const MINUTES = [2, 5, 10, 15, 20];
const HEAD = /^\s*(Survey|填问卷)\s*·\s*/;
const isSurvey = t => HEAD.test(String(t || ''));
const clean = (s, max) => String(s || '').replace(/[·\n\r]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
const minutes = (sel, zh) => MINUTES.map(n => ({ id: n, label: zh ? n + ' 分钟' : n + ' min', on: Number(sel) === n }));
const whoText = (who, zh) => clean(who, WHO_MAX) || (zh ? '所有同学' : 'any student');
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
  const topic = clean(o.topic, TOPIC_MAX), m = Number(o.minutes);
  if (topic.length < 2 || !MINUTES.includes(m) || !(linkOk(o.link) || o.qr) || (o.some && !clean(o.who, WHO_MAX))) return '';
  return (zh ? ['填问卷', topic, '约 ' + m + ' 分钟', whoText(o.some ? o.who : '', zh)] : ['Survey', topic, m + ' min', whoText(o.some ? o.who : '', zh)]).join(' · ');
}
function missing(o, zh) {
  if (clean(o.topic, TOPIC_MAX).length < 2) return zh ? '写下问卷主题' : 'Add what your survey is about';
  if (!linkOk(o.link) && !o.qr) {
    if (link(o.link)) return zh ? '链接太长，请改用二维码' : 'That link is too long. Use a QR code';
    return String(o.link || '').trim() ? (zh ? '请检查问卷链接' : 'Check your survey link') : (zh ? '添加问卷链接或二维码' : 'Add a link or a QR code');
  }
  if (!MINUTES.includes(Number(o.minutes))) return zh ? '选一下大概要多久' : 'Choose how long it takes';
  return zh ? '写下谁可以填' : 'Say who can answer';
}
// for cards and pages, in the reader's language (the topic and a typed "who" stay as written)
function parse(t, zh, description) {
  if (!isSurvey(t)) return null;
  const p = String(t).replace(HEAD, '').split(' · '), n = (String(p[1] || '').match(/\d+/) || [''])[0], any = !p[2] || /^(any student|所有同学)$/.test(p[2].trim());
  const lines = String(description || '').split('\n'), l = link(lines[0]);
  return {
    topic: (p[0] || '').trim(), minutes: n, time: n ? (zh ? '约 ' + n + ' 分钟' : 'About ' + n + ' min') : '', any,
    who: any ? (zh ? '所有同学都可以填' : 'Any student can answer') : (zh ? '仅限：' : 'Only: ') + p[2].trim(),
    link: l, note: (l ? lines.slice(1) : lines).join('\n').trim()
  };
}
module.exports = { enabled, isSurvey, TOPIC_MAX, WHO_MAX, MINUTES, minutes, link, linkOk, noteMax, describe, title, missing, parse };
