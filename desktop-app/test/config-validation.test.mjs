// 测试：自定义 AI 配置的校验规则
import test from 'node:test';
import assert from 'node:assert/strict';
import { validateConfig, validateConfigField } from '../src/shared/config-validation.mjs';

var validConfig = {
  name: 'Example',
  url: 'https://api.example.com/v1/chat/completions',
  model: 'example-vision',
  apiMode: 'chat-completions',
  customHeadersJson: '',
  customBodyJson: ''
};

test('accepts a complete built-in AI configuration', function () {
  assert.deepEqual(validateConfig(validConfig), {});
});

test('accepts HTTP on public and private hosts and rejects unsupported protocols', function () {
  for (var host of ['api.example.com', '203.0.113.12', '[2001:db8::1]', 'localhost', '127.0.0.1', '[::1]', '192.168.1.2']) {
    assert.equal(validateConfigField({ url: 'http://' + host + ':8080/api' }, 'url'), '', host);
  }
  for (var invalid of ['ftp://localhost', 'file:///etc/model', 'http://']) {
    assert.match(validateConfigField({ url: invalid }, 'url'), /HTTPS/, invalid);
  }
});

test('requires a name, HTTP or HTTPS URL, and model for built-in modes', function () {
  var errors = validateConfig(Object.assign({}, validConfig, { name: '', url: 'ftp://api.example.com', model: '' }));
  assert.equal(errors.name, '请填写配置名称');
  assert.match(errors.url, /HTTPS/);
  assert.equal(errors.model, '请填写模型名称');
});

test('allows a custom template without a model and validates JSON overrides', function () {
  assert.equal(validateConfigField(Object.assign({}, validConfig, { apiMode: 'custom-template', model: '' }), 'model'), '');
  assert.equal(validateConfigField(Object.assign({}, validConfig, { customHeadersJson: '[]' }), 'customHeadersJson'), 'Headers JSON 必须是有效的 JSON 对象');
  assert.equal(validateConfigField(Object.assign({}, validConfig, { customBodyJson: '{' }), 'customBodyJson'), 'Body JSON 必须是有效的 JSON 对象');
});
