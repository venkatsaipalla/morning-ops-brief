const { test } = require('node:test');
const assert = require('node:assert/strict');
const { answerFromData, chat } = require('./chat');

test('answers day, week, and month questions using recorded usage', () => {
  assert.match(answerFromData('Failures today'), /Oct 30:/);
  assert.match(answerFromData('Which service had the most failures last week?'), /Oct 24–Oct 30: Search/);
  assert.match(answerFromData('Requests this month'), /44,133,921 requests/);
  assert.match(answerFromData('Payments failures on October 19'), /no recorded data/);
});

test('rejects invalid chat requests', async () => {
  const response = await chat(new Request('http://localhost/api/chat', { method: 'POST', body: '{}' }));
  assert.equal(response.status, 400);
});
