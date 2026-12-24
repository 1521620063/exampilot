// 使用真实的答案窗口事件处理逻辑，控制原生截图的返回顺序。
import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

var bundle = await build({
  entryPoints: [fileURLToPath(new URL('../src/main.mjs', import.meta.url))],
  write: false, bundle: true, platform: 'node', format: 'cjs',
  external: ['preact', 'preact/hooks', 'htm', '@tauri-apps/*', './desktop-api.mjs', './styles.css']
});

function answerWindow(search = '') {
  var checks = 0;
  var generation = 0;
  var tickets = [];
  var handlers = {};
  var captures = [];
  var requests = [];
  var effects = [];
  var settings = { configList: [{ selected: true, name: 'first', model: 'first', url: 'https://example.org/api' }] };
  var api = new Proxy({
    loadSettings: async function () { return settings; },
    cancelRequest: async function () { return ++generation; },
    captureRegion: async function () { return { dataUrl: 'region', monitor: { width: 640, height: 480 } }; },
    captureCurrentMonitor: function () { return new Promise(function (resolve) { captures.push(resolve); }); },
    postJson: async function (request, requestId) {
      tickets.push(requestId);
      requests.push(request);
      return { choices: [{ message: { content: 'answer' } }] };
    }
  }, { get: function (target, name) { return target[name] || (async function () {}); } });
  var modules = {
    'preact': { h: function () {}, render: function () {} },
    'preact/hooks': {
      useState: function (value) { return [value, function () {}]; },
      useRef: function (value) { return { current: value }; },
      useEffect: function (effect) { effects.push(effect); }
    },
    'htm': function (strings, component) { if (typeof component === 'function') component(); },
    './desktop-api.mjs': api,
    '@tauri-apps/api/event': {
      listen: async function (name, callback) { handlers[name] = callback; },
      emit: async function () {}
    },
    '@tauri-apps/plugin-updater': { check: async function () { checks++; } }
  };
  vm.runInNewContext(bundle.outputFiles[0].text, {
    require: function (id) { return modules[id] || {}; },
    URLSearchParams, URL, console, document: { getElementById: function () {} },
    window: { location: { search: search }, setTimeout: function (fn) { fn(); } }
  });
  effects.forEach(function (effect) { effect(); });
  return {
    handlers, requests, captures, api, tickets, checks: function () { return checks; },
    finish: function (index, image) { captures[index]({ dataUrl: image, monitor: { width: 640, height: 480 } }); }
  };
}

function flush() { return new Promise(function (resolve) { setImmediate(resolve); }); }

test('clear while native screenshot is pending prevents upload', async function () {
  var app = answerWindow();
  await flush();
  app.handlers['shortcut-capture-full']();
  await flush();
  app.handlers['shortcut-clear']();
  await flush();
  app.finish(0, 'cancelled');
  await flush();
  assert.equal(app.requests.length, 0);
});

test('late screenshot cannot supersede the newer request', async function () {
  var app = answerWindow();
  await flush();
  app.handlers['shortcut-capture-full']();
  await flush();
  app.handlers['shortcut-capture-full']();
  await flush();
  app.handlers['region-cancelled']({ payload: 99 });
  app.handlers['region-selection-failed']({ payload: { generation: 99, message: 'obsolete' } });
  app.finish(1, 'new');
  await flush();
  app.finish(0, 'old');
  await flush();
  assert.deepEqual(app.requests.map(function (r) { return r.body.messages[0].content[0].image_url.url; }), ['new']);
});

test('model is fixed at the start of capture', async function () {
  var app = answerWindow();
  await flush();
  app.handlers['shortcut-capture-full']();
  await flush();
  app.handlers['settings-updated']({ payload: { configList: [{ selected: true, model: 'other', url: 'https://other.example.org' }] } });
  app.finish(0, 'sample');
  await flush();
  assert.equal(app.requests[0].url, 'https://example.org/api');
  assert.equal(app.requests[0].body.model, 'first');
});

test('region selection pins the endpoint on key down and ignores a late release', async function () {
  var app = answerWindow();
  await flush();
  app.handlers['region-started']({ payload: 4 });
  app.handlers['settings-updated']({ payload: { configList: [{ selected: true, model: 'other', url: 'https://other.example.org' }] } });
  var rect = { x: 0, y: 0, width: 80, height: 60 };
  app.handlers['region-selected']({ payload: { generation: 4, rect: rect } });
  await flush();
  assert.equal(app.requests[0].url, 'https://example.org/api');
  assert.deepEqual(app.tickets, [1]);
  app.handlers['region-started']({ payload: 5 });
  app.handlers['shortcut-clear']();
  app.handlers['region-selected']({ payload: { generation: 5, rect: rect } });
  await flush();
  assert.equal(app.requests.length, 1);
});

test('only one startup update check across the two windows', async function () {
  var answer = answerWindow();
  var settings = answerWindow('?window=settings');
  await flush();
  assert.equal(answer.checks() + settings.checks(), 1);
});
