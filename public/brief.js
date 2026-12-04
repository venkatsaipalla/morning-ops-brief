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

function drawTrend(days, priorDays, ids) {
  const metric = state.metric;
  const series = group => group.map(day => {
    const rows = day.services.filter(row => ids.includes(row.service));
    return { ...aggregate(rows), date:day.date, complete:ids.length > 0 && rows.length === ids.length };
  });
  const current = series(days), prior = series(priorDays);
  const valid = [...current,...prior].filter(p => p.complete && p[metric] !== null);
  const max = Math.max(...valid.map(p => p[metric]), metric === 'rate' ? .001 : 1);
  const x = i => current.length === 1 ? 450 : 68 + i * 736 / (current.length - 1);
  const y = p => 148 - 125 * p[metric] / max;
  const points = list => list.map((p,i) => p.complete && p[metric] !== null ? [x(i),y(p)] : null);
  const line = coords => coords.map((p,i) => p ? (coords[i-1] ? 'L' : 'M') + p.join(' ') : '').join(' ');
  const pointText = p => date(p.date) + ' · ' + (p.rate === null ? 'No observations' : number.format(p.requests) + ' requests · ' + number.format(p.errors) + ' failures · ' + rate(p.rate)) + (p.complete ? '' : ' · incomplete');
  const dots = points(current).map((point,i) => point ? '<circle tabindex="0" role="img" aria-label="' + pointText(current[i]) + '" cx="'+point[0]+'" cy="'+point[1]+'" r="4" data-point="'+i+'"><title>'+pointText(current[i])+'</title></circle>' : '').join('');
  const axes = [0,.5,1].map(f => '<line x1="68" x2="805" y1="'+(148-f*125)+'" y2="'+(148-f*125)+'"/><text x="60" y="'+(153-f*125)+'" text-anchor="end">'+(metric==='rate' ? rate(max*f) : new Intl.NumberFormat('en',{notation:'compact'}).format(max*f))+'</text>').join('');
  const labels = [...new Set([0, Math.floor((current.length-1)/2),current.length-1])].map(i => '<text x="'+x(i)+'" y="177" text-anchor="middle">'+date(current[i].date)+'</text>').join('');
  byId('trend-chart').innerHTML = '<svg viewBox="0 0 846 188" role="group" aria-label="Daily '+(metric==='rate' ? 'failure rate' : 'request volume')+'"><g class="axes">'+axes+labels+'</g><path class="old-line" d="'+line(points(prior))+'"/><path class="new-line" d="'+line(points(current))+'"/>'+dots+'</svg>';
  const total = sumDays(days, ids);
  const summary = number.format(total.requests) + ' requests · ' + number.format(total.errors) + ' failures · ' + (metric==='rate' ? 'Daily failure rate' : 'Daily request volume') + (prior.length ? ' · Dashed line shows '+periodText(priorDays) : ' · '+periodText(days));
  byId('trend-summary').textContent = summary;
  byId('trend-chart').querySelectorAll('[data-point]').forEach(dot => {
    dot.onpointerenter = dot.onfocus = () => { byId('trend-summary').textContent = pointText(current[dot.dataset.point]); };
    dot.onpointerleave = dot.onblur = () => { byId('trend-summary').textContent = summary; };
  });
  byId('trend-values').replaceChildren(...current.map(point => {
    const li = document.createElement('li');
    li.textContent = pointText(point);
    return li;
  }));
}
