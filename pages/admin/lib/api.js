// Request helpers for the XP mobile admin pages.
const util = require('./util');
const GET_RETRY_DELAY_MS = 400;
const HUGE_UPLOAD_BYTES = 3 * 1024 * 1024;

function unauthorized() {
  util.clearAuth();
  return { code: 'UNAUTHORIZED', message: '登录已失效，请重新登录管理员账号' };
}

function request(method, path, data, attempt, opts) {
  attempt = attempt || 1;
  opts = opts || {};
  const token = opts.noAuth ? '' : util.getToken();
  return new Promise((resolve, reject) => {
    wx.request({
      url: util.config.baseUrl + path,
      method,
      data: data || {},
      header: Object.assign({ 'Content-Type': 'application/json' }, token ? { Authorization: 'Bearer ' + token } : {}),
      success(res) {
        const d = res.data || {};
        if (res.statusCode === 401 && !opts.noAuth) { reject(unauthorized()); return; }
        if (res.statusCode < 200 || res.statusCode >= 300 || d.ok === false) {
          reject({ code: d.error || 'ERROR', message: d.message || ('请求失败（' + res.statusCode + '）') });
          return;
        }
        resolve(d);
      },
      fail(err) {
        if (method === 'GET' && attempt === 1) {
          setTimeout(() => { request(method, path, data, 2, opts).then(resolve, reject); }, GET_RETRY_DELAY_MS);
          return;
        }
        reject({ code: 'NETWORK', message: '网络异常：' + ((err && err.errMsg) || '') });
      },
    });
  });
}

function compressImage(filePath, quality, maxSide) {
  if (!filePath || typeof wx.compressImage !== 'function') return Promise.resolve(filePath);
  const attempt = (opts) => new Promise((resolve) => {
    let done = false;
    const ok = (p) => { if (!done) { done = true; resolve(p || ''); } };
    try {
      wx.compressImage(Object.assign({ src: filePath, quality }, opts, { success: (r) => ok(r && r.tempFilePath), fail: () => ok('') }));
      setTimeout(() => ok(''), 5000);
    } catch (_) { ok(''); }
  });
  const size = () => new Promise((resolve) => {
    if (typeof wx.getImageInfo !== 'function') return resolve(null);
    wx.getImageInfo({ src: filePath, success: (r) => resolve(r && r.width && r.height ? r : null), fail: () => resolve(null) });
  });
  return size().then((info) => {
    if (!info) return {};
    const scale = Math.min(1, maxSide / Math.max(info.width, info.height));
    return scale >= 1 ? {} : { compressedWidth: Math.round(info.width * scale), compressedHeight: Math.round(info.height * scale) };
  }).then((dims) => attempt(dims)).then((p) => p || attempt({})).then((p) => p || filePath).catch(() => filePath);
}

function fileSize(filePath) {
  try { const s = wx.getFileSystemManager().statSync(filePath); return Number((s && (s.size || (s.stats && s.stats.size))) || 0) || 0; }
  catch (_) { return 0; }
}

module.exports = {
  login(username, password) {
    return request('POST', '/api/auth/admin-login', { username, password }, 1, { noAuth: true });
  },
  get: (path, params) => {
    const qs = Object.keys(params || {}).filter((k) => params[k] !== '' && params[k] != null)
      .map((k) => k + '=' + encodeURIComponent(params[k])).join('&');
    return request('GET', path + (qs ? '?' + qs : ''));
  },
  post: (path, data) => request('POST', path, data || {}),
  put: (path, data) => request('PUT', path, data || {}),
  del: (path) => request('DELETE', path),
  upload(path, name, filePath) {
    const send = (p) => new Promise((resolve, reject) => {
      const token = util.getToken();
      wx.uploadFile({
        url: util.config.baseUrl + path, filePath: p, name,
        header: token ? { Authorization: 'Bearer ' + token } : {},
        success(res) {
          let d;
          try { d = JSON.parse(res.data || ''); } catch (_) { d = {}; }
          if (res.statusCode === 401) { reject(unauthorized()); return; }
          if (res.statusCode === 413) { reject({ code: 'TOO_LARGE', message: '图片太大，请换一张更小的图片' }); return; }
          if (res.statusCode < 200 || res.statusCode >= 300 || d.ok === false) {
            reject({ code: d.error || 'UPLOAD_FAILED', message: d.message || ('上传失败（服务器返回 ' + res.statusCode + '）') });
            return;
          }
          resolve(d);
        },
        fail: (e) => reject({ code: 'NETWORK', message: '上传失败：' + ((e && e.errMsg) || '网络异常') }),
      });
    });
    return compressImage(filePath, 70, 1280)
      .then((p) => (fileSize(p) > HUGE_UPLOAD_BYTES ? compressImage(p, 50, 1000) : p))
      .then(send);
  },
};
