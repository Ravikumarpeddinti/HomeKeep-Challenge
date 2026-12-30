const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

const types = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8' };
const assets = new Set(['/index.html', '/styles.css', '/src/app.js', '/src/core.js', '/test/viewport.html']);
const server = http.createServer((req, res) => {
  const pathname = req.url.split('?')[0];
  const requested = pathname === '/' ? '/index.html' : pathname;
  if (!assets.has(requested)) {
    res.writeHead(404).end('Not found');
    return;
  }
  const file = path.join(__dirname, requested);
  fs.readFile(file, (error, data) => {
    if (error) { res.writeHead(404).end('Not found'); return; }
    res.writeHead(200, { 'Content-Type': types[path.extname(file)], 'X-Content-Type-Options': 'nosniff',
      'Content-Security-Policy': "default-src 'self'; frame-ancestors 'self'; connect-src 'none'; object-src 'none'; base-uri 'none'" +
        (requested === '/test/viewport.html' ? "; script-src 'unsafe-inline'; style-src 'unsafe-inline'" : ''),
      'Cache-Control': 'no-store' });
    res.end(data);
  });
});
server.listen(4173, '127.0.0.1', () => console.log('HomeKeep available at http://127.0.0.1:4173'));
