function renderTrend(data, service) {
  const days = Number(document.querySelector('[data-days][aria-pressed="true"]').dataset.days);
  const recent = data.daily.slice(-days);
  const groups = days === 14 ? [recent.slice(0, 7), recent.slice(7)] : recent.map(day => [day]);
  const expected = service ? 1 : data.services.length;
  const points = groups.map(group => {
    const rows = group.flatMap(day => day.services.filter(row => !service || row.service === service));
    const requests = rows.reduce((sum, row) => sum + row.requests, 0);
    const errors = rows.reduce((sum, row) => sum + row.errors, 0);
    return {
      label: group.length === 1 ? date(group[0].date) : range(group[0].date, group.at(-1).date),
      requests, errors, complete: rows.length === expected * group.length,
      rate: requests ? errors / requests : null,
    };
  });
  byId('trend-context').textContent = service ? serviceName(service) : 'All services';
  byId('trend-summary').textContent = points.map((point, index) => ({ point, index }))
    .filter(({ index }) => index === 0 || index === points.length - 1)
    .map(({ point }) => point.label + ': ' + rate(point.rate) + (point.complete ? '' : ' (partial data)')).join(' · ');
  byId('trend-values').replaceChildren(...points.map(point => {
    const item = document.createElement('li');
    item.textContent = point.label + ': ' + number.format(point.errors) + ' failures / ' + number.format(point.requests) + ' requests (' + rate(point.rate) + ')' + (point.complete ? '' : ' · partial data');
    return item;
  }));
  const max = Math.max(.001, ...points.filter(point => point.complete).map(point => point.rate ?? 0));
  const chartPoints = points.map((point, i) => point.complete && point.rate !== null
    ? [14 + i * 572 / Math.max(1, points.length - 1), 148 - point.rate / max * 118] : null);
  const path = chartPoints.map((point, i) => point ? (chartPoints[i - 1] ? 'L' : 'M') + point.join(',') : '').join(' ');
  const dots = chartPoints.map(point => point ? '<circle cx="' + point[0] + '" cy="' + point[1] + '" r="3"/>' : '').join('');
  byId('trend-chart').innerHTML = '<svg viewBox="0 0 600 168" aria-hidden="true"><path class="chart-grid" d="M14 30H586 M14 89H586 M14 148H586"/><g class="chart-line"><path d="' + path + '"/>' + dots + '</g></svg>';
}

const chatForm = document.getElementById('chat-form');
const chatLog = document.getElementById('chat-log');
const chatHistory = [];

function addMessage(role, text, readAloud = false) {
  const message = document.createElement('div');
  message.className = 'chat-message ' + role;
  const line = document.createElement('p');
  line.textContent = text;
  message.append(line);
  if (readAloud && 'speechSynthesis' in window) {
    const read = document.createElement('button');
    read.type = 'button';
    read.textContent = 'Read aloud';
    read.onclick = () => {
      if (speechSynthesis.speaking) {
        speechSynthesis.cancel();
        return;
      }
      const speech = new SpeechSynthesisUtterance(text);
      speech.lang = 'en';
      speechSynthesis.speak(speech);
    };
    message.append(read);
  }
  chatLog.append(message);
  return message;
}

chatForm.addEventListener('submit', async event => {
  event.preventDefault();
  const input = document.getElementById('chat-question');
  const button = chatForm.querySelector('button');
  const question = input.value.trim();
  if (!question || button.disabled) return;
  addMessage('question', question);
  const pending = addMessage('answer', 'Checking the usage data…');
  button.disabled = true;
  input.value = '';
  try {
    const response = await fetch('/api/chat', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ question, history: chatHistory.slice(-4) }),
    });
    const { answer } = await response.json();
    if (!response.ok || !answer) throw new Error('Chat unavailable');
    chatHistory.push({ role: 'user', content: question }, { role: 'assistant', content: answer });
    addMessage('answer', answer, true);
  } catch {
    addMessage('answer', 'I couldn’t answer that right now. Please try again.');
  } finally {
    pending.remove();
    button.disabled = false;
  }
});
