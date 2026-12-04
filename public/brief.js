const chatForm = document.getElementById('chat-form');
const chatLog = document.getElementById('chat-log');
const chatHistory = [];
const voiceStatus = document.getElementById('voice-status');
let playing;
const mic = document.getElementById('mic');
mic.onclick = async () => {
  mic.disabled = true;
  voiceStatus.textContent = '';
  let stream, audio, timer;
  function release() {
    clearInterval(timer);
    stream?.getTracks().forEach(track => track.stop());
    if (audio && audio.state !== 'closed') void audio.close().catch(() => {});
    mic.setAttribute('aria-pressed', 'false');
  }
  try {
    audio = new AudioContext();
    const ready = audio.resume();
    ready.catch(() => {});
    stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    await ready;
    const meter = audio.createAnalyser();
    const mute = audio.createGain();
    mute.gain.value = 0;
    audio.createMediaStreamSource(stream).connect(meter).connect(mute).connect(audio.destination);
    const samples = new Float32Array(meter.fftSize);
    const recorder = new MediaRecorder(stream);
    const chunks = [];
    let lastVoice = null;
    recorder.ondataavailable = event => { if (event.data.size) chunks.push(event.data); };
    recorder.onerror = () => {
      release();
      mic.disabled = false;
      voiceStatus.textContent = 'The recording was interrupted.';
    };
    recorder.onstop = async () => {
      release();
      try {
        if (lastVoice === null) throw Error('No speech detected.');
        voiceStatus.textContent = 'Transcribing…';
        const response = await fetch('/api/listen', {
          method: 'POST', body: new Blob(chunks, { type: recorder.mimeType }),
        });
        const { transcript, error } = await response.json();
        if (!response.ok || !transcript) throw Error(error || 'No speech detected.');
        const input = document.getElementById('chat-question');
        input.value = transcript.slice(0, input.maxLength);
        input.focus();
        voiceStatus.textContent = '';
      } catch (error) {
        voiceStatus.textContent = error.message;
      } finally {
        mic.disabled = false;
      }
    };
    recorder.start();
    const start = performance.now();
    let consecutive = 0;
    timer = setInterval(() => {
      const now = performance.now();
      meter.getFloatTimeDomainData(samples);
      const power = samples.reduce((sum, sample) => sum + sample * sample, 0) / samples.length;
      consecutive = power > .000225 ? consecutive + 1 : 0;
      if (consecutive >= 2) lastVoice = now;
      const finished = lastVoice === null ? now - start >= 8000 : now - lastVoice >= 1200;
      if (finished || now - start >= 20000) {
        clearInterval(timer);
        if (recorder.state === 'recording') recorder.stop();
      }
    }, 50);
    mic.setAttribute('aria-pressed', 'true');
    voiceStatus.textContent = 'Listening…';
  } catch {
    release();
    mic.disabled = false;
    voiceStatus.textContent = 'Microphone unavailable.';
  }
};

function addMessage(role, text, readAloud = false, evidence = []) {
  const message = document.createElement('div');
  message.className = 'chat-message ' + role;
  const line = document.createElement('p');
  line.textContent = text;
  message.append(line);
  if (readAloud) {
    const source = document.createElement('a');
    source.href = '/api/usage';
    source.textContent = '[1] October 2026 service data';
    if (evidence.length) {
      const details = document.createElement('details');
      const summary = document.createElement('summary');
      summary.textContent = 'View supporting data [1]';
      details.append(summary);
      for (const group of evidence) {
        const wrap = document.createElement('div');
        const table = document.createElement('table');
        table.createCaption().textContent = group.period;
        const headings = table.createTHead().insertRow();
        for (const label of ['Service', 'Requests', 'Failures', 'Failure rate', 'Days']) {
          const heading = document.createElement('th');
          heading.scope = 'col';
          heading.textContent = label;
          headings.append(heading);
        }
        for (const row of group.rows) {
          const entry = table.insertRow();
          for (const value of [row.name, row.days ? number.format(row.requests) : '—', row.days ? number.format(row.errors) : '—', rate(row.rate), row.days + '/' + group.expectedDays]) entry.insertCell().textContent = value;
        }
        wrap.append(table);
        details.append(wrap);
      }
      details.append(source);
      message.append(details);
    } else {
      message.append(source);
    }
    const read = document.createElement('button');
    read.type = 'button';
    read.className = 'voice-icon';
    read.setAttribute('aria-label', 'Read answer aloud');
    read.title = 'Read answer aloud';
    read.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 9v6h4l5 4V5L7 9H3zm13-1a6 6 0 0 1 0 8m3-11a10 10 0 0 1 0 14"/></svg>';
    read.onclick = async () => {
      if (playing?.button === read) { playing.stop(); return; }
      playing?.stop();
      read.disabled = true;
      try {
        const response = await fetch('/api/speak', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ text }),
        });
        if (!response.ok) throw Error((await response.json()).error);
        const url = URL.createObjectURL(await response.blob());
        const audio = new Audio(url);
        playing?.stop();
        const stop = () => {
          audio.pause();
          URL.revokeObjectURL(url);
          read.setAttribute('aria-pressed', 'false');
          playing = null;
        };
        playing = { button: read, stop };
        audio.onended = audio.onerror = stop;
        read.setAttribute('aria-pressed', 'true');
        await audio.play().catch(error => { stop(); throw error; });
      } catch (error) {
        voiceStatus.textContent = error.message || 'Playback failed.';
      } finally {
        read.disabled = false;
      }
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
    const { answer, evidence } = await response.json();
    if (!response.ok || !answer) throw new Error('Chat unavailable');
    chatHistory.push({ role: 'user', content: question }, { role: 'assistant', content: answer });
    const message = addMessage('answer', answer, true, evidence);
    const line = message.querySelector('p');
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) line.textContent = answer;
    else {
      line.textContent = '';
      const started = performance.now();
      function type(now) {
        const length = Math.min(answer.length, Math.ceil((now - started) * .28));
        line.textContent = answer.slice(0, length);
        if (length < answer.length) requestAnimationFrame(type);
      }
      requestAnimationFrame(type);
    }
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
