// 2026-11-29: parcels can be posted with only a screenshot (no typed pickup code). The runner's trip page used to
// draw one row per code, so such an order showed an empty card with no "Got it" button.
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path');
const js = fs.readFileSync(path.join(__dirname, '..', 'pages/trip/index.js'), 'utf8');
const wxml = fs.readFileSync(path.join(__dirname, '..', 'pages/trip/index.wxml'), 'utf8');

const src = js.match(/function codesOf\(r\)\{[^\n]*\}/)[0];
assert.ok(!/\br\.codes\b/.test(js.replace(src, '')), 'the trip page reads codes through codesOf(r), never r.codes directly');
const codesOf = new Function(src + ';return codesOf;')();
assert.deepEqual(codesOf({ category: 'parcel', codes: [], small: 2, big: 1 }), ['', '', ''], 'one row per box when no code was typed');
assert.deepEqual(codesOf({ category: 'parcel', codes: [], small: 0, big: 0 }), [''], 'at least one row');
assert.deepEqual(codesOf({ category: 'parcel', codes: ['8-3-7279'], small: 1 }), ['8-3-7279'], 'typed codes stay as they are');
assert.deepEqual(codesOf({ category: 'takeout', codes: [] }), [], 'takeaway unchanged');
assert.ok(wxml.includes("{{box.code||(zh?'见截图':'See photo')}}"), 'an empty code reads "See photo"');
assert.ok(wxml.includes("item.category==='parcel' && item.codes.length"), 'no empty "Pickup codes" box on the delivery step');
console.log('Parcels posted without a code still show on the runner trip card');

// ...but the post page needs at least one pickup code or one screenshot before a parcel can be posted
const create = fs.readFileSync(path.join(__dirname, '..', 'pages/create/index.js'), 'utf8');
assert.ok(create.includes("Add a pickup code or upload a screenshot") && create.includes('请填写取件码或上传取件截图'),
  'posting a parcel with no code and no screenshot is blocked, in English and Chinese');
console.log('A parcel needs a pickup code or a screenshot to post');
