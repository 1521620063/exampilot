var test = require('node:test');
var assert = require('node:assert/strict');
var fs = require('node:fs');
var vm = require('node:vm');
var path = require('node:path');

function worker(fullAccess) {
  var active = 1;
  var selected = 'first';
  var requests = [];
  var onMessage;
  var listeners = new Set();
  var chrome = {
    storage: { local: {
      get: async function () {
        return { configList: [{ selected: true, model: selected, url: 'https://example.org/api', apiKey: 'test' }] };
      },
      set: async function () {}
    } },
    permissions: { contains: async function () { return true; } },
    runtime: {
      onInstalled: { addListener: function () {} },
      onMessage: { addListener: function (listener) { onMessage = listener; } }
    },
    commands: { onCommand: { addListener: function () {} } },
    action: { onClicked: { addListener: function () {} } },
    tabs: {
      onRemoved: { addListener: function () {} },
      onActivated: {
        addListener: function (listener) { listeners.add(listener); },
        removeListener: function (listener) { listeners.delete(listener); }
      },
      sendMessage: async function () {},
      query: async function () { return [{ id: active, windowId: 3 }]; },
      captureVisibleTab: async function () { return 'data:image/jpeg;base64,AAAA'; }
    }
  };
  function load(file) {
    vm.runInContext(fs.readFileSync(path.join(__dirname, file), 'utf8'), context, { filename: file });
  }
  var context = vm.createContext({
    chrome: chrome, URL: URL, AbortController: AbortController, console: console,
    __EXAMPILOT_FULL_ACCESS__: fullAccess,
    importScripts: function () { Array.from(arguments).forEach(load); },
    fetch: async function (url, options) {
      requests.push(options);
      if (options.signal.aborted) throw options.signal.reason;
      return { ok: true, json: async function () { return { choices: [{ message: { content: 'ok' } }] }; } };
    }
  });
  load('index.js');
  return {
    requests: requests, tabs: chrome.tabs,
    select: function (model) { selected = model; },
    activate: function (id) {
      active = id;
      listeners.forEach(function (listener) { listener({ tabId: id, windowId: 3 }); });
    },
    send: function (id, action) {
      return new Promise(function (resolve) {
        onMessage({ action: action || 'captureAndAnalyze' }, { tab: { id: id, windowId: 3 } }, resolve);
      });
    }
  };
}

[false, true].forEach(function (full) {
  var variant = full ? 'Full Access' : '普通版';
  test(variant + ' 截图时切换标签页会丢弃截图', async function () {
    var app = worker(full);
    app.tabs.captureVisibleTab = async function () { app.activate(2); app.activate(1); return 'page-two'; };
    var result = await app.send(1);
    assert.equal(app.requests.length, 0);
    assert.equal(result.success, false);
  });

  test(variant + ' 非活动标签页不能启动截图', async function () {
    var app = worker(full);
    var count = 0;
    app.tabs.captureVisibleTab = async function () { count++; return 'other'; };
    await app.send(2);
    assert.equal(count, 0);
  });

  test(variant + ' 其他标签页取消任务不会中止本页，截图期间切换模型只影响下一次', async function () {
    var app = worker(full);
    app.tabs.captureVisibleTab = async function () {
      await app.send(2, 'cancelCapture');
      app.select('second');
      return 'page-one';
    };
    var result = await app.send(1);
    assert.equal(result.success, true, result.error);
    assert.equal(JSON.parse(app.requests[0].body).model, 'first');
  });

  test(variant + ' 取消本页任务后不再提交请求', async function () {
    var app = worker(full);
    app.tabs.captureVisibleTab = async function () {
      await app.send(1, 'cancelCapture');
      return 'cancelled';
    };
    var result = await app.send(1);
    assert.equal(result.success, false);
    assert.equal(app.requests.length, 0);
  });
});
