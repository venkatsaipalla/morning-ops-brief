const { test } = require('node:test');
const assert = require('node:assert/strict');
const { buildDashboard, totals } = require('./usage');

test('drops the duplicate and excludes both variants of the conflicting day', () => {
  const dashboard = buildDashboard(require('./service-usage.json'));
  assert.equal(dashboard.quality.duplicates, 1);
  assert.deepEqual(dashboard.quality.conflicts, [
    { date: '2026-10-19', service: 'payments-api', region: 'ap-south-1' },
  ]);
  for (const name of ['payments-api', 'web-gateway']) {
    const service = dashboard.services.find(row => row.service === name);
    assert.equal(service.days, 29);
    assert.equal(service.change, null);
  }
  assert.equal(dashboard.signal.service, 'search');
  assert.equal((dashboard.signal.change.current * 100).toFixed(2), '2.70');
});

test('weights error rate by requests and handles zero traffic explicitly', () => {
  const result = totals([{ requests: 10, errors: 5 }, { requests: 90, errors: 0 }]);
  assert.deepEqual(result, { requests: 100, errors: 5, rate: 0.05 });
  assert.equal(totals([{ requests: 0, errors: 0 }]).rate, null);
});
