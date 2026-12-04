async function voice(request, mode) {
  const reply = (error, status) => Response.json({ error }, { status });
  const key = process.env.DEEPGRAM_API_KEY;
  const sarvam = mode === 'speak' && process.env.SARVAM_API_KEY;
  if (!key && !sarvam) return reply(mode === 'listen' ? 'Dictation requires a server-side Deepgram key.' : 'Playback requires a server-side Sarvam or Deepgram key.', 503);
  try {
    const contentType = request.headers.get('content-type') || '';
    let body;
    if (mode === 'listen') {
      if (!/^audio\/(webm|mp4|ogg|wav)(;|$)/i.test(contentType)) return reply('Unsupported recording format.', 415);
      body = await request.arrayBuffer();
      if (!body.byteLength || body.byteLength > 2_000_000) return reply('Record a shorter question.', 400);
    } else {
      const { text } = await request.json();
      if (typeof text !== 'string' || !text.trim() || text.length > 2000) return reply('Choose an answer under 2,000 characters.', 400);
      if (sarvam) {
        const response = await fetch('https://api.sarvam.ai/text-to-speech/stream', {
          method: 'POST', signal: AbortSignal.timeout(15000),
          headers: { 'api-subscription-key': sarvam, 'Content-Type': 'application/json' },
          body: JSON.stringify({ text, model: 'bulbul:v3', language_code: 'en-IN', output_audio_codec: 'mp3' }),
        });
        if (!response.ok) return reply('Sarvam could not generate the audio.', 502);
        return new Response(response.body, { headers: { 'Content-Type': 'audio/mpeg', 'Cache-Control': 'no-store' } });
      }
      body = JSON.stringify({ text });
    }
    const path = mode === 'listen' ? 'listen?model=nova-3&smart_format=true' : 'speak?model=aura-2-thalia-en&encoding=mp3';
    const response = await fetch('https://api.deepgram.com/v1/' + path, {
      method: 'POST', body, signal: AbortSignal.timeout(15000),
      headers: { Authorization: 'Token ' + key, 'Content-Type': mode === 'listen' ? contentType : 'application/json' },
    });
    if (!response.ok) return reply('Deepgram could not process the audio.', 502);
    if (mode === 'speak') return new Response(response.body, { headers: { 'Content-Type': 'audio/mpeg', 'Cache-Control': 'no-store' } });
    const result = await response.json();
    return Response.json({ transcript: result.results?.channels[0]?.alternatives[0]?.transcript ?? '' });
  } catch {
    return reply('Voice request failed. Try again.', 502);
  }
}
module.exports = voice;
