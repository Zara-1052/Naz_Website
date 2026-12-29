// studio/server.mjs — Nginx alone can reach this socket. It authenticates /admin/.
import http from 'node:http';
import { chmodSync } from 'node:fs';
import { openLibrary } from './database.mjs';
import { serveStudio } from './service.mjs';

const socket = '/run/naz-website/studio.sock';
const library = openLibrary('/var/lib/naz-website/library.sqlite', 'public');
const origin = 'https://www.nazalibhai.com';

http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, origin);
    const read = ['GET', 'HEAD'].includes(req.method) && ['/api/site', '/about', '/about.html'].includes(url.pathname);
    const write = req.method === 'POST' && url.pathname === '/admin/publish' && req.headers['x-naz-editor'] === 'naz';
    if (url.origin !== origin || !(read || write)) return res.writeHead(403).end();
    const request = new Request(url, {method: req.method, headers: req.headers,
      body: write ? req : undefined, duplex: 'half'});
    const result = await serveStudio(request, library, write);
    res.writeHead(result.status, Object.fromEntries(result.headers));
    res.end(Buffer.from(await result.arrayBuffer()));
  } catch (error) {
    console.error('Could not serve request', error.name);
    res.writeHead(500).end();
  }
}).listen(socket, () => chmodSync(socket, 0o660));
