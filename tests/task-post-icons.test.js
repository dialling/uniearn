// 2026-11-17: Post a task uses 3D icon headings (task, clock, coin) like the takeaway and parcel pages, not numbers.
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const xml = fs.readFileSync(path.join(__dirname, '..', 'pages/task-post/index.wxml'), 'utf8');
for (const [icon, title] of [['task', 'ui.need']]) assert.match(xml, new RegExp('class="tp-head-icon" mode="aspectFit" src="/assets/icons3d/' + icon + '\.svg"/><text>\{\{' + title.replace('.', '\.') + '\}\}</text>'), icon + ' heading');
assert.doesNotMatch(xml, /class="step tp-step"/, 'no number badges');
assert.doesNotMatch(xml, /deadline-card/, '2026-12-08 (user): Acceptance deadline card removed');
console.log('Post a task: icon headings');

// 2026-12-08 (user): the price heading keeps the coin; Buy for me calls it Payment
assert.ok(xml.includes(`src="/assets/icons3d/coin.svg"/><text>{{buy?(zh?'付款':'Payment'):surveyPool?(zh?'总预算':'Total budget'):ui.price}}</text>`), 'coin heading');
