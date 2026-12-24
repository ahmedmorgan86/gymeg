// A throwaway HTTP server for the browser tests: one page, one bundle, the repo's own
// fonts and images, and nothing else. No Next server, no database, no auth.
import http from 'node:http';
import {readFileSync, existsSync} from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const publicDir = path.resolve(here, '../../public');

const MIME = {
  '.ttf': 'font/ttf', '.woff2': 'font/woff2', '.woff': 'font/woff',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp',
  '.svg': 'image/svg+xml', '.gif': 'image/gif', '.json': 'application/json',
  '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.ico': 'image/x-icon',
  // The workspace registers /sw.js for push alerts. Without this it went back as
  // application/octet-stream, which the browser refuses to run as a script.
  '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.webmanifest': 'application/manifest+json',
  '.txt': 'text/plain; charset=utf-8',
};

// The app loads Cairo through next/font, which does not exist outside Next. Declaring the
// same self-hosted files here keeps text rendering identical on every machine, which is
// what makes committed screenshots meaningful.
const FONT_FACES = [400, 600, 700, 800, 900]
  .map((weight, i) => `@font-face{font-family:Cairo;font-style:normal;font-weight:${weight};font-display:block;src:url('/fonts/cairo-${i}.ttf') format('truetype')}`)
  .join('\n');

export async function serveBundle({js, css, lang = 'ar', dir = 'rtl'}) {
  const html = `<!doctype html><html lang="${lang}" dir="${dir}"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<style>${FONT_FACES}</style>
<style>${css}</style>
<script>window.process={env:{}};window.__HARNESS_LANG__=${JSON.stringify(lang)};</script>
<body><div id="r"></div><script src="/app.js"></script></body></html>`;

  const server = http.createServer((req, res) => {
    const url = (req.url || '/').split('?')[0];

    if (url === '/app.js') {
      res.writeHead(200, {'content-type': 'text/javascript; charset=utf-8'});
      return res.end(js);
    }
    // The club logo is served by /api/club-logo in the app; here it answers with the repo's own
    // icon so a fixture can render a club that has a served logo, not only a stored data URL.
    if (url === '/api/club-logo') {
      res.writeHead(200, {'content-type': 'image/png'});
      return res.end(readFileSync(path.join(publicDir, 'icons/icon-192.png')));
    }
    if (url === '/favicon.ico') {
      res.writeHead(204);
      return res.end();
    }
    if (url !== '/') {
      // Anything else is a static asset the page asked for (fonts, brand images, icons).
      const file = path.join(publicDir, path.normalize(url).replace(/^(\.\.[/\\])+/, ''));
      if (file.startsWith(publicDir) && existsSync(file) && !file.endsWith('/')) {
        res.writeHead(200, {'content-type': MIME[path.extname(file)] ?? 'application/octet-stream'});
        return res.end(readFileSync(file));
      }
      res.writeHead(404, {'content-type': 'text/plain'});
      return res.end('not found');
    }

    res.writeHead(200, {'content-type': 'text/html; charset=utf-8'});
    res.end(html);
  });

  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const {port} = server.address();
  return {
    url: `http://127.0.0.1:${port}/`,
    close: () => new Promise((resolve) => server.close(resolve)),
  };
}
