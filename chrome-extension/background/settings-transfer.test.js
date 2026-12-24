// settings-transfer.js 的单元测试：验证旧版备份的仿光标默认值补全与钳制逻辑。
var test = require('node:test');
var assert = require('node:assert/strict');
require('./request-overrides.js');
var transfer = require('./settings-transfer.js');

test('公网 HTTP 接口可往返导入导出，其他协议不可导入', function () {
  var url = 'http://api.example.com/v1/chat/completions';
  var backup = createLegacyBackup({ configList: [{ name: 'Local', url: url }] });
  var exported = transfer.createSettingsBackup(backup.settings);
  assert.equal(transfer.normalizeSettingsBackup(exported).configList[0].url, url);
  backup.settings.configList[0].url = 'ftp://api.example.com';
  assert.throws(function () { transfer.normalizeSettingsBackup(backup); }, /HTTPS/);
});

function createLegacyBackup(overrides) {
  return {
    format: 'exampilot-settings-backup',
    version: 1,
    settings: Object.assign({
      configList: [],
      customPrompt: '',
      silentPrompt: '',
      uiOpacity: 0.95,
      silentModeEnabled: true,
      silentScrollPixels: 5,
      silentDebugFrameEnabled: false
    }, overrides || {})
  };
}

test('旧版备份导入时补全仿光标默认配置', function () {
  var settings = transfer.normalizeSettingsBackup(createLegacyBackup());
  assert.equal(settings.fakeCursorSize, 14);
  assert.equal(settings.fakeCursorStyle, 'dark-outline');
  assert.equal(settings.silentCursorOffset, 5);
  assert.equal(Object.prototype.hasOwnProperty.call(settings, 'silentScrollPixels'), false);
});

test('仿光标配置会限制到支持的范围和样式', function () {
  var settings = transfer.normalizeSettingsBackup(createLegacyBackup({
    fakeCursorSize: 999,
    fakeCursorStyle: 'unsupported'
  }));
  assert.equal(settings.fakeCursorSize, 32);
  assert.equal(settings.fakeCursorStyle, 'dark-outline');
  assert.equal(settings.silentCursorOffset, 5);

  settings = transfer.normalizeSettingsBackup(createLegacyBackup({
    fakeCursorSize: 10,
    fakeCursorStyle: 'light-outline'
  }));
  assert.equal(settings.fakeCursorSize, 10);
  assert.equal(settings.fakeCursorStyle, 'light-outline');

  settings = transfer.normalizeSettingsBackup(createLegacyBackup({
    silentCursorOffset: 999
  }));
  assert.equal(settings.silentCursorOffset, 20);

  settings = transfer.normalizeSettingsBackup(createLegacyBackup({
    silentCursorOffset: 0
  }));
  assert.equal(settings.silentCursorOffset, 1);
});

test('界面透明度钳制到 0.01~1（与桌面端归一化一致）', function () {
  assert.equal(transfer.normalizeSettingsBackup(createLegacyBackup({ uiOpacity: 0 })).uiOpacity, 0.01);
  assert.equal(transfer.normalizeSettingsBackup(createLegacyBackup({ uiOpacity: 1.5 })).uiOpacity, 1);
});
