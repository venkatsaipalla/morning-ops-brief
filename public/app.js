const byId = id => document.getElementById(id);
const number = new Intl.NumberFormat('en-US');
const percent = new Intl.NumberFormat('en-US', { style: 'percent', minimumFractionDigits: 2, maximumFractionDigits: 2 });
const dateFormat = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
const date = value => dateFormat.format(new Date(value));
const rate = value => value == null ? '—' : percent.format(value);
const signed = value => (value > 0 ? '+' : '') + number.format(value);
const change = value => (value > 0 ? '+' : '') + (value * 100).toFixed(2) + ' pp';
const names = { 'auth-api': 'Sign-in', ledger: 'Transaction records', 'media-resize': 'Image resizing', notifications: 'Notifications', 'payments-api': 'Payments', reports: 'Reports', search: 'Search', 'web-gateway': 'Website traffic' };
const aliases = { 'auth-api': 'login authentication sign in', 'payments-api': 'checkout payment', 'web-gateway': 'gateway web' };
const state = { metric: 'rate', sort: 'errors', ascending: false };
let data;

function aggregate(rows) {
  const requests = rows.reduce((sum, row) => sum + row.requests, 0);
  const errors = rows.reduce((sum, row) => sum + row.errors, 0);
  return { requests, errors, success: requests - errors, rate: requests ? errors / requests : null };
}
function sumDays(days, ids) {
  return aggregate(days.flatMap(day => day.services.filter(row => ids.includes(row.service))));
}
function weeklyChange(end, id) {
  if (end < 13) return null;
  const rows = data.daily.slice(end - 13, end + 1).flatMap(day => day.services.filter(row => row.service === id));
  if (rows.length !== 14) return null;
  const prior = aggregate(rows.slice(0, 7));
  const recent = aggregate(rows.slice(7));
  return prior.rate === null || recent.rate === null ? null : {
    prior: prior.rate, current: recent.rate, delta: recent.rate - prior.rate, requests: recent.requests
  };
}
function periodText(days) {
  if (!days.length) return '';
  return days.length === 1 ? date(days[0].date) : date(days[0].date) + ' – ' + date(days.at(-1).date);
}
function dailyCards(end, ids) {
  const day = data.daily[end];
  const before = data.daily[end - 1];
  const rows = day.services.filter(row => ids.includes(row.service));
  const current = aggregate(rows);
  const previousRows = before?.services.filter(row => ids.includes(row.service)) ?? [];
  const previous = aggregate(previousRows);
  byId('daily-date').textContent = date(day.date) + (before ? ' · vs ' + date(before.date) : '') + (rows.length < ids.length ? ' · partial data' : '');
  for (const key of ['requests', 'success', 'errors', 'rate']) {
    byId(key).textContent = !rows.length ? '—' : key === 'rate' ? rate(current.rate) : number.format(current[key]);
    const note = byId(key + '-change');
    note.className = '';
    delete note.dataset.direction;
    const card = note.parentElement;
    const comparable = ids.length > 0 && rows.length === ids.length && previousRows.length === ids.length && current[key] !== null && previous[key] !== null;
    card.classList.toggle('is-comparable', comparable);
    if (comparable) {
      const peak = Math.max(current[key], previous[key]);
      card.style.setProperty('--before', peak ? previous[key] / peak : 0);
      card.style.setProperty('--after', peak ? current[key] / peak : 0);
    }
    if (!comparable) {
      note.textContent = 'Comparison unavailable';
      continue;
    }
    const delta = current[key] - previous[key];
    const favorable = (key === 'errors' || key === 'rate') ? delta < 0 : delta > 0;
    const neutral = key === 'requests' || key === 'success' || !delta;
    note.textContent = (key === 'rate' ? change(delta) : signed(delta)) + (neutral ? ' vs prior day' : favorable ? ' · improved' : ' · worsened');
    note.className = neutral ? '' : favorable ? 'good' : 'warn';
    note.dataset.direction = delta > 0 ? 'up' : delta < 0 ? 'down' : 'flat';
  }
}
function signal(rows, end) {
  const top = rows.filter(row => row.delta > 0).sort((a,b) => b.delta - a.delta)[0];
  byId('comparison').hidden = byId('inspect').hidden = !top;
  if (!top) {
    byId('signal-title').textContent = rows.some(row => row.delta !== null) ? 'No weekly increase' : 'No comparable services';
    byId('signal-detail').textContent = 'The weekly check compares two complete weeks ending ' + date(data.daily[end].date) + '.';
    return;
  }
  byId('signal-title').textContent = 'Investigate ' + names[top.service];
  byId('signal-detail').textContent = 'Largest weekly rise in failure rate (' + change(top.delta) + '). About ' + number.format(Math.round(top.week.requests * top.delta)) + ' more failures at the latest week’s traffic.';
  byId('prior-rate').textContent = rate(top.week.prior);
  byId('recent-rate').textContent = rate(top.week.current);
  byId('prior-date').textContent = periodText(data.daily.slice(end - 13, end - 6));
  byId('recent-date').textContent = periodText(data.daily.slice(end - 6, end + 1));
  byId('inspect').textContent = 'Inspect ' + names[top.service];
  byId('inspect').onclick = () => {
    byId('service').value = top.service;
    render();
    byId('table-section').scrollIntoView();
    byId('service-search').focus({preventScroll:true});
  };
}
function table(rows, days) {
  const key = state.sort;
  rows.sort((a,b) => {
    if (a[key] == null) return b[key] == null ? 0 : 1;
    if (b[key] == null) return -1;
    const diff = key === 'service' ? names[a.service].localeCompare(names[b.service]) : a[key] - b[key];
    return state.ascending ? diff : -diff;
  });
  const body = byId('services');
  body.replaceChildren();
  rows.forEach(row => {
    const tr = body.insertRow();
    const th = document.createElement('th');
    th.scope = 'row';
    th.textContent = names[row.service];
    tr.append(th);
    for (const value of [row.days ? number.format(row.requests) : '—', row.days ? number.format(row.errors) : '—', rate(row.rate)]) tr.insertCell().textContent = value;
    const badge = document.createElement('span');
    badge.className = 'badge ' + (row.delta > 0 ? 'warn' : row.delta < 0 ? 'good' : '');
    badge.textContent = row.delta === null ? 'Unavailable' : change(row.delta);
    tr.insertCell().append(badge);
    tr.insertCell().textContent = row.days + '/' + days.length;
  });
  if (!rows.length) {
    const cell = body.insertRow().insertCell();
    cell.colSpan = 6;
    cell.textContent = 'No services match these filters.';
  }
  document.querySelectorAll('[data-sort]').forEach(button => {
    button.parentNode.setAttribute('aria-sort', button.dataset.sort !== key ? 'none' : state.ascending ? 'ascending' : 'descending');
  });
}
function render() {
  const start = data.daily.findIndex(day => day.date === byId('from').value);
  const end = data.daily.findIndex(day => day.date === byId('through').value);
  if (start < 0 || end < start) return;
  const days = data.daily.slice(start, end + 1);
  const service = byId('service').value;
  byId('table-service').value = service;
  const query = byId('service-search').value.trim().toLowerCase();
  const direction = byId('direction').value;
  const rows = data.services.flatMap(({service:id}) => {
    if ((service && service !== id) || !(names[id] + ' ' + (aliases[id] ?? '')).toLowerCase().includes(query)) return [];
    const records = days.flatMap(day => day.services.filter(row => row.service === id));
    const week = weeklyChange(end, id);
    const delta = week?.delta ?? null;
    if ((direction === 'up' && !(delta > 0)) || (direction === 'down' && !(delta < 0)) || (direction === 'gap' && week)) return [];
    return [{ service:id, ...aggregate(records), days:records.length, week, delta }];
  });
  const ids = rows.map(row => row.service);
  const previous = start >= days.length ? data.daily.slice(start-days.length, start) : [];
  byId('period').textContent = periodText(days) + ', ' + days[0].date.slice(0,4);
  byId('trend-context').textContent = byId('period').textContent + ' · ' + (service ? names[service] : ids.length + ' services');
  byId('reset').disabled = !service && !direction && !query && byId('window').value === '30';
  dailyCards(end, ids);
  signal(rows, end);
  drawTrend(days, previous, ids);
  table(rows, days);
}
function preset() {
  const value = byId('window').value;
  byId('custom').hidden = value !== 'custom';
  if (value !== 'custom') {
    byId('from').value = data.daily.slice(-Number(value))[0].date;
    byId('through').value = data.dates.lastDate;
  }
  render();
}
async function loadDashboard() {
  byId('today').textContent = new Intl.DateTimeFormat(undefined, { weekday:'long', month:'long', day:'numeric', year:'numeric' }).format(new Date());
  try {
    const response = await fetch('/api/usage');
    if (!response.ok) throw Error('Usage unavailable');
    data = await response.json();
    for (const id of Object.keys(names).sort((a,b)=>names[a].localeCompare(names[b]))) {
      for (const control of ['service','table-service']) byId(control).add(new Option(names[id], id));
    }
    byId('table-service').onchange = () => {
      byId('service').value = byId('table-service').value;
      byId('service-search').value = '';
      render();
    };
    for (const id of ['from','through']) {
      const input = byId(id);
      input.min = data.dates.firstDate;
      input.max = data.dates.lastDate;
      input.onchange = () => {
        if (!input.validity.valid || !input.value) return input.reportValidity();
        if (byId('from').value > byId('through').value) byId(id === 'from' ? 'through' : 'from').value = input.value;
        render();
      };
    }
    byId('window').onchange = preset;
    byId('service').onchange = byId('direction').onchange = byId('service-search').oninput = render;
    byId('reset').onclick = () => {
      for (const id of ['service','direction','service-search']) byId(id).value = '';
      byId('window').value = '30';
      preset();
    };
    document.querySelectorAll('[data-sort]').forEach(button => button.onclick = () => {
      state.ascending = button.dataset.sort === state.sort ? !state.ascending : button.dataset.sort === 'service';
      state.sort = button.dataset.sort;
      render();
    });
    document.querySelectorAll('[data-metric]').forEach(button => button.onclick = () => {
      state.metric = button.dataset.metric;
      document.querySelectorAll('[data-metric]').forEach(item => item.setAttribute('aria-pressed', item === button));
      render();
    });
    byId('data-note').textContent = 'Weekly change compares two complete weeks ending on the last selected day. One duplicate and a conflicting pair were excluded; Payments and Website traffic have no reliable record on Oct 19.';
    preset();
    byId('status').hidden = true;
    byId('dashboard').hidden = false;
  } catch (error) {
    byId('status').textContent = 'Service usage could not load. Refresh to try again.';
    console.error(error);
  }
}
loadDashboard();
window.addEventListener('load', () => {
  if (navigator.connection?.saveData) return;
  import('/scene.js').catch(() => {});
}, { once:true });
