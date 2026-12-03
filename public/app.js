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

function showSignal({ signal, dates }) {
  if (!signal) {
    byId('signal-title').textContent = 'No increases in comparable services';
    byId('signal-detail').textContent = 'The comparison uses services with seven recorded days in each week.';
    return;
  }
  byId('signal-title').textContent = 'Investigate ' + signal.service;
  byId('signal-detail').textContent = change(signal.change.delta) + ' in error rate, the largest rise among services with complete data in both weeks.';
  byId('prior-date').textContent = range(dates.previous[0], dates.previous.at(-1));
  byId('recent-date').textContent = range(dates.recent[0], dates.recent.at(-1));
  byId('prior-rate').textContent = rate(signal.change.prior);
  byId('recent-rate').textContent = rate(signal.change.current);
  byId('comparison').hidden = false;
  const inspect = byId('inspect');
  inspect.textContent = 'View ' + signal.service;
  inspect.hidden = false;
  inspect.addEventListener('click', () => {
    filter.value = signal.service;
    filter.dispatchEvent(new Event('change'));
    filter.focus();
  });
}

function render(data) {
  const selected = data.services.find(row => row.service === filter.value);
  const metrics = selected ?? data.totals;
  reset.hidden = !selected;
  byId('requests').textContent = number.format(metrics.requests);
  byId('errors').textContent = number.format(metrics.errors);
  byId('rate').textContent = rate(metrics.rate);
  const rows = selected ? [selected] : [...data.services].sort((a, b) => b.errors - a.errors);
  byId('services').replaceChildren(...rows.map(row => {
    const tr = document.createElement('tr');
    const heading = document.createElement('th');
    heading.scope = 'row';
    heading.textContent = row.service;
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
}

async function loadDashboard() {
  try {
    const response = await fetch('/api/usage');
    if (!response.ok) throw new Error('Usage API returned ' + response.status);
    const data = await response.json();
    const { dates, quality } = data;
    byId('period').textContent = range(dates.firstDate, dates.lastDate) + ', ' + dates.lastDate.slice(0, 4);
    for (const row of data.services) filter.add(new Option(row.service, row.service));
    showSignal(data);
    filter.addEventListener('change', () => render(data));
    reset.addEventListener('click', () => {
      filter.value = '';
      render(data);
      filter.focus();
    });
    render(data);
    const gaps = data.services.filter(row => row.days < dates.expectedDays).map(row => row.service);
    const notes = [
      quality.duplicates > 0 && 'Duplicates removed: ' + quality.duplicates + '.',
      quality.conflicts.length > 0 && 'Conflicting groups excluded: ' + quality.conflicts.length + '.',
      gaps.length > 0 && 'Missing days: ' + gaps.join(', ') + '.',
    ].filter(Boolean);
    byId('data-note').textContent = notes.join(' ');
    byId('status').hidden = true;
    byId('dashboard').hidden = false;
  } catch (error) {
    byId('status').textContent = 'Service usage could not load. Refresh the page to try again.';
    console.error(error);
  }
}

loadDashboard();
