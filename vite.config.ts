import http from 'node:http';
import https from 'node:https';
import type { IncomingHttpHeaders, IncomingMessage, ServerResponse } from 'node:http';
import { defineConfig, type Plugin } from 'vite';
import { MOBILE_USER_AGENT } from './src/platform/constants';

const PREFIX = '/api/';

/**
 * Proxy dinamico SOMENTE do servidor de desenvolvimento. A origem do provider
 * vem codificada em `/api/<origin>/...`, então o login digitado na UI funciona
 * no browser sem editar `.env.local` ou reiniciar o Vite.
 */
function iptvDevProxy(): Plugin {
  return {
    name: 'iptv-dynamic-dev-proxy',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        if (!req.url?.startsWith(PREFIX)) return next();
        const target = targetFromPath(req.url);
        if (!target) {
          res.statusCode = 400;
          res.end('Destino IPTV inválido');
          return;
        }
        proxyRequest(req, res, target);
      });
    },
  };
}

function targetFromPath(path: string): URL | null {
  const rest = path.slice(PREFIX.length);
  const slash = rest.indexOf('/');
  if (slash < 0) return null;
  try {
    const origin = decodeURIComponent(rest.slice(0, slash));
    const parsed = new URL(rest.slice(slash), origin);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
    return parsed;
  } catch {
    return null;
  }
}

function proxyRequest(req: IncomingMessage, res: ServerResponse, target: URL): void {
  const transport = target.protocol === 'https:' ? https : http;
  const headers: IncomingHttpHeaders = {
    ...req.headers,
    host: target.host,
    'user-agent': MOBILE_USER_AGENT,
    'accept-encoding': 'identity',
  };
  const upstream = transport.request(
    target,
    { method: req.method, headers },
    (response) => {
      const location = response.headers.location;
      if (location && response.statusCode && response.statusCode >= 300 && response.statusCode < 400) {
        const redirect = new URL(location, target).toString();
        res.writeHead(response.statusCode, { ...response.headers, location: devProxyUrl(redirect) });
        res.end();
        response.resume();
        return;
      }

      if (isHlsPlaylist(target, response.headers['content-type'])) {
        const chunks: Buffer[] = [];
        response.on('data', (chunk: Buffer | string) => chunks.push(Buffer.from(chunk)));
        response.on('end', () => {
          const playlist = rewritePlaylist(Buffer.concat(chunks).toString('utf8'), target);
          const outHeaders = { ...response.headers };
          delete outHeaders['content-encoding'];
          outHeaders['content-length'] = String(Buffer.byteLength(playlist));
          res.writeHead(response.statusCode ?? 200, outHeaders);
          res.end(playlist);
        });
        return;
      }

      res.writeHead(response.statusCode ?? 502, response.headers);
      response.pipe(res);
    },
  );
  upstream.on('error', (error) => {
    if (!res.headersSent) res.writeHead(502, { 'content-type': 'text/plain; charset=utf-8' });
    res.end(`Falha ao acessar o provider: ${error.message}`);
  });
  req.pipe(upstream);
}

function isHlsPlaylist(target: URL, contentType: string | string[] | undefined): boolean {
  const type = Array.isArray(contentType) ? contentType.join(';') : contentType ?? '';
  return target.pathname.toLowerCase().endsWith('.m3u8') || /mpegurl/i.test(type);
}

/** Reescreve segmentos/chaves do HLS para eles também passarem pelo proxy. */
function rewritePlaylist(playlist: string, source: URL): string {
  return playlist
    .split(/\r?\n/)
    .map((line) => {
      if (!line || line.startsWith('#')) {
        return line.replace(/URI="([^"]+)"/g, (_match, uri: string) => `URI="${devProxyUrl(new URL(uri, source).toString())}"`);
      }
      return devProxyUrl(new URL(line, source).toString());
    })
    .join('\n');
}

function devProxyUrl(value: string): string {
  const url = new URL(value);
  return `${PREFIX}${encodeURIComponent(url.origin)}${url.pathname}${url.search}`;
}

export default defineConfig({
  base: './',
  build: { target: 'es2015' },
  optimizeDeps: { include: ['hls.js'] },
  plugins: [iptvDevProxy()],
});
