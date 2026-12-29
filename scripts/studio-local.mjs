// scripts/studio-local.mjs — local test editor with its own Netlify Blobs emulator.
import http from 'node:http';
import { mkdtemp, mkdir } from 'node:fs/promises';
import { getStore, setEnvironmentContext } from '@netlify/blobs';
import { BlobsServer } from '@netlify/blobs/server';
import sirv from 'sirv';
import { serveStudio } from '../studio/service.mjs';

const origin = 'http://127.0.0.1:8164';
await mkdir('scripts/verify', {recursive: true});
const directory = await mkdtemp('scripts/verify/studio-data-');
const token = crypto.randomUUID();
const storage = new BlobsServer({directory, token});
const {port} = await storage.start();
const edgeURL = 'http://127.0.0.1:' + port;
setEnvironmentContext({edgeURL, uncachedEdgeURL: edgeURL, siteID: 'local', token});
const store = getStore({name: 'local', consistency: 'strong'});
const files = sirv('dist/public', {dev: true});
const server = http.createServer(async (req, res) => {
  try {
    if (req.headers.host !== '127.0.0.1:8164') return res.writeHead(403).end();
    const url = new URL(req.url, origin);
    if (url.origin !== origin) return res.writeHead(403).end();
    if (url.pathname !== '/.netlify/functions/studio') return files(req, res);
    const request = new Request(url, {
      method: req.method, headers: req.headers,
      body: req.method === 'POST' ? req : undefined, duplex: 'half',
    });
    const role = req.headers['x-test-role'] || 'naz-editor';
    const result = await serveStudio(request, store, async () => ({id: 'local', roles: [role]}));
    res.writeHead(result.status, Object.fromEntries(result.headers));
    res.end(Buffer.from(await result.arrayBuffer()));
  } catch (error) {
    console.error(error);
    res.writeHead(500).end();
  }
});
server.listen(8164, '127.0.0.1', () => console.log('Local simulation:', origin + '/admin/', directory));
process.on('SIGINT', async () => {
  server.close();
  await storage.stop();
});
