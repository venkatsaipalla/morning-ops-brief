function cleanUsage(source) {
  const groups = new Map();
  let duplicates = 0;
  for (const { date, service: rawService, region, requests, errors, p95_ms, cost_usd } of source) {
    const service = rawService.trim().toLowerCase();
    const key = JSON.stringify([date, service, region]);
    const row = { date, service, region, requests, errors, p95_ms, cost_usd };
    if (!groups.has(key)) groups.set(key, new Map());
    const variants = groups.get(key);
    const signature = JSON.stringify(row);
    if (variants.has(signature)) duplicates++;
    variants.set(signature, row);
  }

  const rows = [];
  const conflicts = [];
  for (const [key, variants] of groups) {
    if (variants.size === 1) rows.push(variants.values().next().value);
    else {
      const [date, service, region] = JSON.parse(key);
      conflicts.push({ date, service, region });
    }
  }
  const dates = [...new Set(source.map(row => row.date))].sort();
  const services = [...new Set(source.map(row => row.service.trim().toLowerCase()))].sort();
  return { rows, dates, services, quality: { duplicates, conflicts } };
}

function totals(rows) {
  let requests = 0;
  let errors = 0;
  for (const row of rows) {
    requests += row.requests;
    errors += row.errors;
  }
  return { requests, errors, rate: requests ? errors / requests : null };
}

function daysEndingAt(date, count) {
  const end = Date.parse(date + 'T00:00:00Z');
  return Array.from({ length: count }, (_, i) =>
    new Date(end - (count - i - 1) * 86400000).toISOString().slice(0, 10)
  );
}

function buildDashboard(source) {
  const { rows, dates, services, quality } = cleanUsage(source);
  const days = daysEndingAt(dates.at(-1), 14);
  const firstDate = dates[0];
  const lastDate = dates.at(-1);
  const expectedDays = Math.round((Date.parse(lastDate) - Date.parse(firstDate)) / 86400000) + 1;
  const previous = days.slice(0, 7);
  const recent = days.slice(7);
  const summary = services.map(service => {
    const records = rows.filter(row => row.service === service);
    const previousRows = records.filter(row => previous.includes(row.date));
    const recentRows = records.filter(row => recent.includes(row.date));
    const prior = totals(previousRows).rate;
    const current = totals(recentRows).rate;
    const complete = [previousRows, recentRows].every(window => new Set(window.map(row => row.date)).size === 7);
    return {
      service, ...totals(records),
      days: new Set(records.map(row => row.date)).size,
      change: complete && prior !== null && current !== null ? { prior, current, delta: current - prior } : null,
    };
  });
  const signal = summary.filter(row => row.change?.delta > 0)
    .sort((a, b) => b.change.delta - a.change.delta)[0] ?? null;
  const daily = daysEndingAt(lastDate, expectedDays).map(date => ({
    date,
    services: services.flatMap(service => {
      const records = rows.filter(row => row.date === date && row.service === service);
      return records.length ? [{ service, ...totals(records) }] : [];
    }),
  }));
  return {
    daily,
    dates: { firstDate, lastDate, expectedDays, previous, recent },
    totals: totals(rows), services: summary, signal, quality,
  };
}

module.exports = { cleanUsage, totals, buildDashboard };
