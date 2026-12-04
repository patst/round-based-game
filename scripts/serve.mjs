#!/usr/bin/env node
/**
 * Zero-dependency static file server for the built game.
 *
 *   node serve.mjs [folder] [--port 8080] [--open]
 *
 * Used for the release zip (the game must be served over http://, because browsers block
 * ES modules from file://) and by `npm run serve:dist`.
 */
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { exec } from 'node:child_process';

const args = process.argv.slice(2);
const flag = (name) => args.includes(name);
const option = (name, fallback) => {
  const i = args.indexOf(name);
  return i >= 0 && args[i + 1] ? args[i + 1] : fallback;
};
const positional = args.filter(
  (a, i) => !a.startsWith('--') && !(args[i - 1] ?? '').startsWith('--port'),
);

const here = fileURLToPath(new URL('.', import.meta.url));
const root = resolve(positional[0] ?? here);
const port = Number(option('--port', process.env.PORT ?? 8080));

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.map': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.glb': 'model/gltf-binary',
  '.gltf': 'model/gltf+json',
  '.webmanifest': 'application/manifest+json',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8',
};

const server = createServer(async (req, res) => {
  try {
    const url = new URL(req.url ?? '/', 'http://localhost');
    let path = normalize(join(root, decodeURIComponent(url.pathname)));
    if (path !== root && !path.startsWith(root + sep)) {
      res.writeHead(403).end('Forbidden');
      return;
    }
    const info = await stat(path).catch(() => null);
    if (info?.isDirectory()) path = join(path, 'index.html');
    const body = await readFile(path);
    res.writeHead(200, {
      'Content-Type': TYPES[extname(path).toLowerCase()] ?? 'application/octet-stream',
      'Cache-Control': 'no-cache',
    });
    res.end(body);
  } catch {
    res.writeHead(404, { 'Content-Type': 'text/plain' }).end('Not found');
  }
});

server.listen(port, () => {
  const address = `http://localhost:${port}/`;
  console.log(`Serving ${root}`);
  console.log(`Open ${address} in your browser (Ctrl+C to stop).`);
  console.log(
    "On a phone in the same network, use this computer's IP address instead of localhost.",
  );
  if (flag('--open')) {
    const cmd =
      process.platform === 'win32'
        ? `start "" "${address}"`
        : process.platform === 'darwin'
          ? `open "${address}"`
          : `xdg-open "${address}"`;
    exec(cmd);
  }
});
