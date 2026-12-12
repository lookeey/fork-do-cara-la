import type { XtreamCredentials } from '../data/types';
import { DEV_API_PREFIX, MOBILE_USER_AGENT } from './constants';
import { RUNTIME } from './env';

/**
 * Base de URL para falar com o provider, por runtime:
 *  - browser: prefixo do proxy de dev ('/api') — injeta UA e resolve CORS.
 *  - tizen/tauri/node: a origem real do provider; a UA vai no header.
 *
 * No browser, a origem vai codificada no caminho. O middleware do Vite le esse
 * trecho e encaminha para o provider digitado na UI, sem configuracao previa.
 */
export function gatewayBase(creds: XtreamCredentials): string {
  return RUNTIME === 'browser' ? proxyUrl(creds.baseUrl) : creds.baseUrl;
}

/** Passa uma URL absoluta pelo proxy dinamico do Vite quando estamos no browser. */
export function gatewayUrl(url: string): string {
  if (RUNTIME !== 'browser') return url;
  try {
    const parsed = new URL(url);
    return `${proxyUrl(parsed.origin)}${parsed.pathname}${parsed.search}`;
  } catch {
    return url;
  }
}

function proxyUrl(origin: string): string {
  return `${DEV_API_PREFIX}/${encodeURIComponent(origin.replace(/\/$/, ''))}`;
}

/** Headers do provider — UA mobile fora do browser (no browser o proxy cuida). */
export function providerHeaders(): Record<string, string> | undefined {
  return RUNTIME === 'browser' ? undefined : { 'User-Agent': MOBILE_USER_AGENT };
}

/** GET + parse JSON, com erro claro. */
export async function getJson<T>(url: string): Promise<T> {
  const headers = providerHeaders();
  const res = await fetch(url, headers ? { headers } : undefined);
  if (!res.ok) {
    throw new Error(`Provider respondeu HTTP ${res.status} ${res.statusText} em ${safeUrl(url)}`);
  }
  const body = await res.text();
  try {
    return returnPaddedJson(body) as T;
  } catch {
    const looksLikeHtml = /^\s*</.test(body);
    throw new Error(
      looksLikeHtml
        ? 'O provider/proxy respondeu HTML no lugar de JSON. Reinicie o servidor dev e tente novamente.'
        : `O provider retornou uma resposta inválida em ${safeUrl(url)}`,
    );
  }
}

/** Alguns paineis antigos envolvem o JSON em espacos/BOM. */
function returnPaddedJson(body: string): unknown {
  return JSON.parse(body.replace(/^\uFEFF/, '').trim());
}

function safeUrl(value: string): string {
  try {
    const base = typeof window !== 'undefined' ? window.location.origin : 'http://local';
    const url = new URL(value, base);
    if (url.searchParams.has('username')) url.searchParams.set('username', '***');
    if (url.searchParams.has('password')) url.searchParams.set('password', '***');
    return `${url.pathname}${url.search}`;
  } catch {
    return '(URL omitida)';
  }
}
