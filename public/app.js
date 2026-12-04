const byId = id => document.getElementById(id);
const number = new Intl.NumberFormat('en-US');
const percent = new Intl.NumberFormat('en-US', { style: 'percent', minimumFractionDigits: 2, maximumFractionDigits: 2 });
const dateFormat = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
const date = value => dateFormat.format(new Date(value));
const range = (first, last) => date(first) + ' – ' + date(last);
const rate = value => value === null ? 'Unavailable' : percent.format(value);
const change = value => (value > 0 ? '+' : '') + (value * 100).toFixed(2) + ' pp';
const filter = byId('service');
const reset = byId('reset');
const serviceNames = new Map([
  ['auth-api', 'Sign-in'],
  ['ledger', 'Transaction records'],
  ['media-resize', 'Image resizing'],
  ['notifications', 'Notifications'],
  ['payments-api', 'Payments'],
  ['reports', 'Reports'],
  ['search', 'Search'],
  ['web-gateway', 'Website traffic'],
]);
const serviceName = id => serviceNames.get(id) ?? id.replace(/[-_]+/g, ' ').replace(/^./, letter => letter.toUpperCase());

function showSignal({ signal, dates, daily }) {
  if (!signal) {
    byId('signal-title').textContent = 'No increases in comparable services';
    byId('signal-detail').textContent = 'The comparison uses services with seven recorded days in each week.';
    return;
  }
  byId('signal-title').textContent = 'Investigate ' + serviceName(signal.service);
  byId('signal-detail').textContent = change(signal.change.delta) + ' in error rate, the largest rise among services with complete data in both weeks.';
  const recentRequests = daily.filter(day => dates.recent.includes(day.date))
      .flatMap(day => day.services).filter(row => row.service === signal.service)
      .reduce((sum, row) => sum + row.requests, 0);
  byId('signal-detail').textContent += ' At this week’s traffic, that means about ' +
    number.format(Math.round(recentRequests * signal.change.delta)) +
    ' more failures than expected at the previous week’s rate.';
  byId('prior-date').textContent = range(dates.previous[0], dates.previous.at(-1));
  byId('recent-date').textContent = range(dates.recent[0], dates.recent.at(-1));
  byId('prior-rate').textContent = rate(signal.change.prior);
  byId('recent-rate').textContent = rate(signal.change.current);
  byId('comparison').hidden = false;
  const inspect = byId('inspect');
  inspect.textContent = 'View ' + serviceName(signal.service);
  inspect.hidden = false;
  inspect.addEventListener('click', () => {
    const search = byId('service-search');
    search.value = '';
    search.dispatchEvent(new Event('input'));
    filter.value = signal.service;
    filter.dispatchEvent(new Event('change'));
    filter.focus();
  });
}

function render(data) {
  const selected = data.services.find(row => row.service === filter.value);
  const metrics = selected ?? data.totals;
  reset.hidden = !selected && !byId('service-search').value;
  renderTrend(data, filter.value);
  byId('requests').textContent = number.format(metrics.requests);
  byId('errors').textContent = number.format(metrics.errors);
  byId('rate').textContent = rate(metrics.rate);
  const rows = selected ? [selected] : [...data.services].sort((a, b) => b.errors - a.errors);
  const matches = new Set(Array.from(filter.options, option => option.value));
  const visible = rows.filter(row => matches.has(row.service));
  byId('services').replaceChildren(...visible.map(row => {
    const tr = document.createElement('tr');
    const heading = document.createElement('th');
    heading.scope = 'row';
    heading.textContent = serviceName(row.service);
    tr.append(heading);
    const values = [
      number.format(row.requests), number.format(row.errors), rate(row.rate),
      row.change ? change(row.change.delta) : 'Incomplete',
      row.days + '/' + data.dates.expectedDays + ' days',
    ];
    values.forEach((value, index) => {
      const cell = tr.insertCell();
      let tone;
      if (index === 3) {
        if (!row.change) tone = 'caution';
        else if (row.change.delta >= 0.00005) tone = 'increase';
        else if (row.change.delta <= -0.00005) tone = 'decrease';
        else tone = 'neutral';
      }
      if (index === 4 && row.days < data.dates.expectedDays) tone = 'caution';
      if (tone) {
        const badge = document.createElement('span');
        badge.className = 'badge ' + tone;
        badge.textContent = value;
        cell.append(badge);
      } else {
        cell.textContent = value;
      }
    });
    return tr;
  }));
  if (!visible.length) {
    const cell = byId('services').insertRow().insertCell();
    cell.colSpan = 6;
    cell.textContent = 'No services match your search.';
  }
}

async function loadDashboard() {
  try {
    const response = await fetch('/api/usage');
    if (!response.ok) throw new Error('Usage API returned ' + response.status);
    const data = await response.json();
    const { dates, quality } = data;
    byId('period').textContent = range(dates.firstDate, dates.lastDate) + ', ' + dates.lastDate.slice(0, 4);
    const options = [...data.services].sort((a, b) => serviceName(a.service).localeCompare(serviceName(b.service)));
    const search = byId('service-search');
    const aliases = { 'auth-api': 'login authentication sign in', 'web-gateway': 'gateway web', 'payments-api': 'payment checkout' };
    function renderOptions() {
      const previous = filter.value;
      const query = search.value.trim().toLowerCase();
      const matching = options.filter(({ service }) =>
        [serviceName(service), aliases[service] ?? ''].join(' ').toLowerCase().includes(query)
      );
      filter.replaceChildren(new Option('All services', ''), ...matching.map(({ service }) => new Option(serviceName(service), service)));
      if (query && !matching.length) filter.add(new Option('No matching services', '', false, false));
      filter.value = matching.some(row => row.service === previous) ? previous : '';
    }
    renderOptions();
    search.addEventListener('input', () => {
      renderOptions();
      render(data);
    });
    search.addEventListener('keydown', event => {
      if (event.key === 'Enter' && filter.options[1]?.value) {
        filter.selectedIndex = 1;
        render(data);
        filter.focus();
      }
    });
    for (const button of document.querySelectorAll('[data-days]')) {
      button.addEventListener('click', () => {
        document.querySelector('[data-days][aria-pressed="true"]').setAttribute('aria-pressed', 'false');
        button.setAttribute('aria-pressed', 'true');
        renderTrend(data, filter.value);
      });
    }
    showSignal(data);
    filter.addEventListener('change', () => render(data));
    reset.addEventListener('click', () => {
      search.value = '';
      renderOptions();
      filter.value = '';
      render(data);
      filter.focus();
    });
    render(data);
    const gaps = data.services.filter(row => row.days < dates.expectedDays).map(row => serviceName(row.service));
    const notes = [
      quality.duplicates > 0 && 'Duplicates removed: ' + quality.duplicates + '.',
      quality.conflicts.length > 0 && 'Conflicting groups excluded: ' + quality.conflicts.length + '.',
      gaps.length > 0 && 'Some days are missing for ' + new Intl.ListFormat('en').format(gaps) + '.',
    ].filter(Boolean);
    byId('data-note').textContent = notes.join(' ');
    byId('status').textContent = 'Service usage loaded.';
    byId('dashboard').hidden = false;
  } catch (error) {
    const status = byId('status');
    status.classList.remove('sr-only');
    status.textContent = 'Service usage could not load. Refresh the page to try again.';
    console.error(error);
  } finally {
    byId('loading').hidden = true;
  }
}

loadDashboard();
