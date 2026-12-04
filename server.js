const http = require('node:http');
const { existsSync, readFileSync } = require('node:fs');
const { join } = require('node:path');
const envPath = join(__dirname, '.env');
if (existsSync(envPath)) process.loadEnvFile(envPath);

const voice = require('./voice');
const { chat } = require('./chat');
const { buildDashboard } = require('./usage');

const dashboard = buildDashboard(require('./service-usage.json'));
const routes = new Map([
  ['/', ['text/html', readFileSync(join(__dirname, 'public/index.html'))]],
  ['/styles.css', ['text/css', readFileSync(join(__dirname, 'public/styles.css'))]],
  ['/app.js', ['text/javascript', readFileSync(join(__dirname, 'public/app.js'))]],
  ['/brief.js', ['text/javascript', readFileSync(join(__dirname, 'public/brief.js'))]],
  ['/scene.js', ['text/javascript', readFileSync(join(__dirname, 'public/scene.js'))]],
  ['/sunrise.jpg', ['image/jpeg', readFileSync(join(__dirname, 'public/sunrise.jpg'))]],
  ['/api/usage', ['application/json', JSON.stringify(dashboard)]],
]);

const server = http.createServer(async (request, response) => {
  const path = request.url.split('?')[0];
  const mode = path === '/api/speak' ? 'speak' : path === '/api/listen' ? 'listen' : null;
  if (request.method === 'POST' && (mode || path === '/api/chat')) {
    const chunks = [];
    let size = 0;
    for await (const chunk of request) {
      size += chunk.length;
      if (size > (mode === 'listen' ? 2_000_000 : 10000)) {
        response.writeHead(413).end();
        return;
      }
      chunks.push(chunk);
    }
    const input = new Request('http://localhost' + path, {
      method: 'POST', body: Buffer.concat(chunks), headers: request.headers,
    });
    const result = mode ? await voice(input, mode) : await chat(input);
    response.writeHead(result.status, Object.fromEntries(result.headers)).end(Buffer.from(await result.arrayBuffer()));
    return;
  }
  const route = routes.get(request.url.split('?')[0]);
  if (!route) {
    response.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }).end('Not found');
    return;
  }
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    response.writeHead(405, { Allow: 'GET, HEAD' }).end();
    return;
  }
  response.writeHead(200, { 'Content-Type': route[0].startsWith('image/') ? route[0] : route[0] + '; charset=utf-8' });
  response.end(request.method === 'HEAD' ? undefined : route[1]);
});

const port = Number(process.env.PORT || 3000);
server.listen(port, '127.0.0.1', () => {
  console.log('Morning Brief at http://127.0.0.1:' + server.address().port);
});
