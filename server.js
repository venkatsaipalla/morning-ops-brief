const http = require('node:http');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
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
  if (request.url.split('?')[0] === '/api/chat' && request.method === 'POST') {
    let body = '';
    for await (const chunk of request) {
      body += chunk;
      if (body.length > 10000) {
        response.writeHead(413).end();
        return;
      }
    }
    const result = await chat(new Request('http://localhost/api/chat', { method: 'POST', body }));
    response.writeHead(result.status, Object.fromEntries(result.headers)).end(await result.text());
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
