const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

(async () => {
  const compressed = [];
  const uploadedFiles = [];
  const sizes = {
    'wxfile://tmp/screenshot.png': 900 * 1024,
    'wxfile://tmp/big_photo.jpg': 600 * 1024,
    'wxfile://tmp/small_photo.jpg': 120 * 1024,
  };
  global.wx = {
    getStorageSync: (k) => (k === 'token' ? 'tok-1' : ''),
    setStorageSync: () => {},
    getFileSystemManager: () => ({
      statSync: (p) => ({ size: sizes[p] || 0 }),
    }),
    compressImage({ src, success }) {
      compressed.push(src);
      success({ tempFilePath: src.replace(/\.(png|jpg)$/i, '.compressed.jpg') });
    },
    uploadFile({ filePath, success }) {
      uploadedFiles.push(filePath);
      success({ statusCode: 200, data: JSON.stringify({ ok: true, url: '/uploads/orders/ok.jpg' }) });
    },
  };
  global.getApp = () => ({ globalData: {} });

  const xpOrders = require('../utils/xp-orders');

  // 1. Large PNG screenshot must be compressed before upload
  await xpOrders.upload('wxfile://tmp/screenshot.png');
  assert.equal(compressed.length, 1);
  assert.equal(uploadedFiles[0], 'wxfile://tmp/screenshot.compressed.jpg');

  // 2. Large >250KB JPEG must be compressed before upload
  await xpOrders.upload('wxfile://tmp/big_photo.jpg');
  assert.equal(compressed.length, 2);
  assert.equal(uploadedFiles[1], 'wxfile://tmp/big_photo.compressed.jpg');

  // 3. Already-compressed <=250KB JPEG must NOT be double-compressed
  await xpOrders.upload('wxfile://tmp/small_photo.jpg');
  assert.equal(compressed.length, 2, 'Small compressed JPEG should skip re-compression');
  assert.equal(uploadedFiles[2], 'wxfile://tmp/small_photo.jpg');

  // 4. Static checks: parcel screenshot handlers compress, and takeaway/night share ui.photos
  const createJs = fs.readFileSync(path.join(__dirname, '../pages/create/index.js'), 'utf8');
  assert(createJs.includes('images.chooseImage([\'album\',\'camera\']).then(path=>images.compress(path))'), 'openParcelScreenshot must compress');
  assert(createJs.includes('images.compress(await images.chooseImage([\'album\',\'camera\']))'), 'scan must compress');

  const takeawayJs = fs.readFileSync(path.join(__dirname, '../pages/takeaway/index.js'), 'utf8');
  assert(takeawayJs.includes('ui.photos(['), 'takeaway & night-market photo picker uses ui.photos (compressed)');

  console.log('Parcel & universal upload image compression checks passed.');
})().catch((e) => { console.error(e); process.exitCode = 1; });
