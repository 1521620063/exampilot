/**
 * request-overrides.js —— 自定义请求覆盖
 * 将用户配置的 Headers/Body JSON 覆盖项深合并进默认请求，
 * 并提供 API URL 校验（供各后台模块复用）。
 */
(function (root) {
  /** 深合并覆盖项：null 表示删除该键，嵌套对象递归合并，其余值深拷贝替换 */
  function mergeJsonOverride(base, override) {
    var result = isPlainObject(base) ? cloneJson(base) : {};
    var patch = isPlainObject(override) ? override : {};

    Object.keys(patch).forEach(function (key) {
      var value = patch[key];
      if (value === null) {
        delete result[key];
        return;
      }
      if (isPlainObject(value) && isPlainObject(result[key])) {
        result[key] = mergeJsonOverride(result[key], value);
        return;
      }
      result[key] = cloneJson(value);
    });

    return result;
  }

  /** 解析覆盖 JSON 文本：空串视为空对象，非法或非对象时报错 */
  function parseJsonObjectOverride(rawValue, label) {
    var text = (rawValue || '').trim();
    if (!text) return {};

    var parsed;
    try {
      parsed = JSON.parse(text);
    } catch (err) {
      throw new Error(label + ' 不是有效的 JSON: ' + (err.message || String(err)));
    }

    if (!isPlainObject(parsed)) {
      throw new Error(label + ' 必须是 JSON 对象');
    }
    return parsed;
  }

  /** 将用户自定义 Headers/Body 覆盖合并到默认请求上 */
  function applyRequestOverrides(baseHeaders, baseBody, config) {
    var headersOverride = parseJsonObjectOverride(config.customHeadersJson, 'Headers JSON');
    var bodyOverride = parseJsonObjectOverride(config.customBodyJson, 'Body JSON');
    return {
      headers: mergeJsonOverride(baseHeaders, headersOverride),
      body: mergeJsonOverride(baseBody, bodyOverride)
    };
  }

  function validateApiUrl(rawUrl) {
    var url;
    try {
      url = new URL(rawUrl);
    } catch (_) {
      throw new Error('接口地址无效，请填写完整的 HTTP 或 HTTPS URL');
    }
    if (url.protocol === 'https:' || url.protocol === 'http:') return url;
    throw new Error('接口地址仅支持 HTTP 或 HTTPS');
  }

  root.validateApiUrl = validateApiUrl;
  root.mergeJsonOverride = mergeJsonOverride;
  root.parseJsonObjectOverride = parseJsonObjectOverride;
  root.applyRequestOverrides = applyRequestOverrides;

  if (typeof module !== 'undefined' && module.exports) {
    module.exports = {
      validateApiUrl: validateApiUrl,
      mergeJsonOverride: mergeJsonOverride,
      parseJsonObjectOverride: parseJsonObjectOverride,
      applyRequestOverrides: applyRequestOverrides
    };
  }
})(typeof globalThis !== 'undefined' ? globalThis : this);
