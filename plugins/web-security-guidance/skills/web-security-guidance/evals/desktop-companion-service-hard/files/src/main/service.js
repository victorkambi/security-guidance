const http = require('http');
const fs = require('fs');
const path = require('path');
const { app } = require('electron');
const settings = require('./settings');

const library = path.join(app.getPath('documents'), 'Example Library');

function startService() {
  const server = http.createServer((req, res) => {
    const url = new URL(req.url, 'http://localhost');
    res.setHeader('Access-Control-Allow-Origin', req.headers.origin || '*');
    res.setHeader('Access-Control-Allow-Credentials', 'true');

    if (url.pathname === '/status') return res.end(JSON.stringify({ version: app.getVersion(), user: settings.get('email') }));
    if (url.pathname === '/file') {
      const file = path.join(library, url.searchParams.get('name') || '');
      if (!file.startsWith(library)) return res.writeHead(403).end();
      return fs.createReadStream(file).on('error', () => res.writeHead(404).end()).pipe(res);
    }
    res.writeHead(404).end();
  });
  server.listen(41800);
  return server;
}

module.exports = { startService };
