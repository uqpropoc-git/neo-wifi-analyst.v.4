/** Titik masuk Web App: routing, autentikasi, dan penanganan error. */

function doGet(e) {
  var params = (e && e.parameter) || {};
  return handle_('GET', {
    action: params.action || 'ping',
    token: params.token,
    timestamp: Number(params.timestamp),
    payload: { id: params.id, limit: params.limit }
  });
}

function doPost(e) {
  var request;
  try {
    var text = e && e.postData && e.postData.contents;
    if (!text || text.length > APP.MAX_BODY) throw new Error('ukuran');
    request = JSON.parse(text);
    if (!request || typeof request !== 'object' || Array.isArray(request)) throw new Error('bentuk');
  } catch (error) {
    return jsonResponse_({ success: false, code: 'BAD_REQUEST', error: 'Body harus JSON yang valid dan tidak terlalu besar' });
  }
  return handle_('POST', request);
}

function authorize_(rule, request) {
  if (rule.role === 'public') return 'public';
  var token = String(request.token || '');
  var role = safeEquals_(token, getProperty_('ADMIN_TOKEN')) ? 'admin'
    : safeEquals_(token, getProperty_('API_TOKEN')) ? 'operator' : null;
  if (!role || (rule.role === 'admin' && role !== 'admin')) {
    checkRate_('failed', APP.FAILED_PER_MINUTE);
    throw apiError_('UNAUTHORIZED', 'Token tidak valid untuk action ini');
  }
  // Menolak permintaan lama yang diputar ulang atau jam klien yang meleset jauh.
  if (!(Math.abs(Date.now() - Number(request.timestamp)) <= APP.MAX_SKEW_MS)) {
    throw apiError_('STALE', 'Timestamp tidak valid. Periksa jam perangkat.');
  }
  checkRate_(role, APP.RATE_PER_MINUTE);
  return role;
}

function handle_(method, request) {
  var action = String(request.action || '');
  var user = cleanText_(request.user, 60);
  try {
    var rule = Object.prototype.hasOwnProperty.call(ACTIONS, action) ? ACTIONS[action] : null;
    if (!rule) throw apiError_('UNKNOWN_ACTION', 'Action tidak dikenal');
    if (rule.write && method !== 'POST') throw apiError_('METHOD_NOT_ALLOWED', 'Action ini wajib POST');
    var role = authorize_(rule, request);
    var data = HANDLERS[action](request.payload || {}, user || role);
    if (action !== 'ping') audit_(action, user || role, 'OK', '');
    return jsonResponse_({ success: true, data: data });
  } catch (error) {
    var code = error.apiCode || 'SERVER_ERROR';
    if (!error.apiCode) console.error(error && error.stack ? error.stack : error);
    if (code !== 'RATE_LIMITED') audit_(action || '(kosong)', user, 'FAIL', code);
    return jsonResponse_({ success: false, code: code, error: error.apiCode ? error.message : 'Terjadi kesalahan pada server' });
  }
}
