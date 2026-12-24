// 测试：AI 请求构建与答案提取逻辑（普通/静默两种模式）
import test from 'node:test';
import assert from 'node:assert/strict';
import { buildRequest, extractAnswer } from '../src/ai-client.mjs';

var base = { url: 'https://api.example.com/v1/chat/completions', model: 'vision', apiKey: 'key', apiMode: 'chat-completions', customHeadersJson: '', customBodyJson: '' };

test('keeps the configured public HTTP endpoint and credentials', function () {
  var url = 'http://api.example.com/v1/chat/completions';
  var request = buildRequest(Object.assign({}, base, { url: url }), 'data:image/jpeg;base64,AAAA', 'solve');
  assert.equal(request.url, url);
  assert.equal(request.headers.Authorization, 'Bearer key');
});

test('local HTTP preserves the port and omits empty credentials', function () {
  var url = 'http://127.0.0.1:11434/v1/chat/completions';
  var request = buildRequest({ url: url, model: 'vision', apiKey: '' }, 'data:image/jpeg;base64,AAAA', 'solve');
  assert.equal(request.url, url);
  assert.equal(request.headers.Authorization, undefined);
});

test('builds OpenAI-compatible requests with overrides', function () {
  var request = buildRequest(Object.assign({}, base, { customBodyJson: '{"temperature":0}' }), 'data:image/jpeg;base64,AAAA', 'solve');
  assert.equal(request.headers.Authorization, 'Bearer key');
  assert.equal(request.body.model, 'vision');
  assert.equal(request.body.temperature, 0);
});

test('extracts built-in provider response structures', function () {
  assert.equal(extractAnswer(base, { choices: [{ message: { content: 'chat' } }] }), 'chat');
  assert.equal(extractAnswer(Object.assign({}, base, { apiMode: 'responses-api' }), { output: [{ type: 'reasoning' }, { type: 'message', content: [{ type: 'refusal' }, { type: 'output_text', text: 'response' }] }] }), 'response');
  assert.equal(extractAnswer(Object.assign({}, base, { apiMode: 'anthropic' }), { content: [{ type: 'thinking' }, { type: 'text', text: 'anthropic' }] }), 'anthropic');
});

test('uses a custom response template', function () {
  var config = Object.assign({}, base, { apiMode: 'custom-template', templateResponseText: '{{result.answer}}' });
  assert.equal(extractAnswer(config, { result: { answer: 'custom' } }), 'custom');
});
