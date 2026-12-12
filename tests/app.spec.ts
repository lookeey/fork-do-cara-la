import { test, expect, type Page } from '@playwright/test';

const CHROME = process.env.PW_CHANNEL === 'chrome';
const SCREENS = '#app > .screen, #app > .detail, #app > .player';

async function press(page: Page, key: string, times = 1): Promise<void> {
  for (let i = 0; i < times; i++) {
    await page.keyboard.press(key);
    await page.waitForTimeout(90);
  }
}

/** Pressiona Enter e espera uma NOVA tela ser empilhada (carga async concluída). */
async function enterAndWait(page: Page): Promise<void> {
  const before = await page.locator(SCREENS).count();
  await page.keyboard.press('Enter');
  await expect.poll(() => page.locator(SCREENS).count()).toBeGreaterThan(before);
}

/** Cabeçalho/linhas da tela ativa (a última empilhada). */
const topHeader = (page: Page) => page.locator('.screen-header').last();
const topRows = (page: Page) => page.locator('.list-viewport').last().locator('.list-row');

test.beforeEach(async ({ page }) => {
  await page.goto('/', { waitUntil: 'domcontentloaded' });
  await expect(page.locator('.app-brand')).toContainText('IPTV JL');
});

test('Home: 6 botões e foco inicial no primeiro', async ({ page }) => {
  const cards = page.locator('.home-card');
  await expect(cards).toHaveCount(6);
  await expect(cards.nth(0)).toContainText('Ao Vivo');
  await expect(cards.nth(3)).toContainText('Buscar');
  await expect(cards.nth(4)).toContainText('Opções');
  await expect(cards.nth(5)).toContainText('Recentes');
  await expect(cards.nth(0)).toHaveClass(/focused/);
});

test('D-pad move o foco', async ({ page }) => {
  const cards = page.locator('.home-card');
  await press(page, 'ArrowRight');
  await expect(cards.nth(1)).toHaveClass(/focused/);
  await press(page, 'ArrowLeft');
  await expect(cards.nth(0)).toHaveClass(/focused/);
});

test('Ao Vivo carrega categorias reais (proxy + provider)', async ({ page }) => {
  await enterAndWait(page);
  await expect(topHeader(page)).toContainText('Ao Vivo');
  await expect.poll(() => topRows(page).count()).toBeGreaterThan(0);
  // regressão: a lista precisa estar VISÍVEL na tela (não só presente no DOM)
  await expect(topRows(page).first()).toBeInViewport();
});

test('Cache: 2ª entrada não refaz a requisição', async ({ page }) => {
  let reqs = 0;
  page.on('request', (r) => {
    if (r.url().includes('action=get_live_categories')) reqs++;
  });
  await enterAndWait(page);
  await expect(topHeader(page)).toContainText('Ao Vivo');
  await press(page, 'Backspace');
  await expect(page.locator('.app-brand')).toContainText('IPTV JL');
  await enterAndWait(page);
  await expect(topHeader(page)).toContainText('Ao Vivo');
  expect(reqs).toBe(1);
});

test('Ao Vivo: autoplay de fundo, canais numerados e zapping', async ({ page }) => {
  await enterAndWait(page); // Ao Vivo → categorias translúcidas
  await expect(topHeader(page)).toContainText('Ao Vivo');
  // backdrop tocando atrás (autoplay: último canal ao vivo ou Globo SP FHD)
  await expect(page.locator('.live-backdrop video')).toHaveCount(1);
  // categorias usam o espaço: contagem de canais na sublinha
  await expect(topRows(page).first().locator('.row-sub')).toContainText('canais');

  await enterAndWait(page); // 1a categoria → canais numerados
  const label = await topRows(page).first().locator('.row-label').textContent();
  expect(label).toMatch(/^\d+ · /);

  await press(page, 'ArrowDown'); // 2º canal da categoria
  await enterAndWait(page); // OK → modo assistir (banner sobre o vídeo)
  await expect(page.locator('.live-banner')).toBeVisible();
  await expect(page.locator('.live-num')).toHaveText(/^\d+$/);
  const name1 = (await page.locator('.live-name').textContent()) ?? '';

  await press(page, 'PageUp'); // CH ∧ zapeia +1 na lista indexada
  await expect(page.locator('.live-name')).not.toHaveText(name1);
  await press(page, 'PageDown'); // CH ∨ desfaz o zap (determinístico)
  await expect(page.locator('.live-name')).toHaveText(name1);

  // diagnóstico (sem assert): o canal de fundo toca no browser via hls.js?
  const live = await page.locator('.live-backdrop video').evaluate(
    (v: HTMLVideoElement) =>
      new Promise((res) => {
        const t0 = Date.now();
        const iv = setInterval(() => {
          if (v.currentTime > 0.2 || Date.now() - t0 > 8000) {
            clearInterval(iv);
            res({
              readyState: v.readyState,
              currentTime: Number(v.currentTime.toFixed(2)),
              advanced: v.currentTime > 0.2,
              srcKind: v.currentSrc.startsWith('blob:') ? 'MSE(hls.js)' : 'direto',
            });
          }
        }, 300);
      }),
  );
  console.log('LIVE métricas:', live);

  // spinner de sintonia some quando o vídeo toca (erros ficam persistentes aí)
  await expect(page.locator('.live-status')).toHaveClass(/hidden/);

  // termina num canal DIFERENTE do inicial (pode até ser de outra categoria)
  await press(page, 'PageUp');
  const name2 = (await page.locator('.live-name').textContent()) ?? '';
  expect(name2).not.toBe(name1);

  // OK sai do modo assistir com a lista focada no canal ATUAL (pós-zap);
  // se o canal for de outra categoria, a lista é trocada pela dela
  await press(page, 'Enter');
  await expect(page.locator('.list-viewport').last().locator('.list-row.focused')).toContainText(
    name2,
  );
  await press(page, 'Backspace'); // categorias
  await press(page, 'Backspace'); // Home — sair da seção desliga o vídeo
  await expect(page.locator('.app-brand')).toContainText('IPTV JL');
  await expect(page.locator('.live-backdrop')).toHaveCount(0);
});

test('VOD: bytes do filme fluem pelo stack (decode garantido no Chrome)', async ({ page }) => {
  await press(page, 'ArrowRight'); // -> Filmes
  await enterAndWait(page); // biblioteca de filmes
  await expect(page.locator('.media-brand')).toContainText('Filmes');
  await expect(page.locator('.media-category').first()).toHaveClass(/focused/);
  await expect(page.locator('.media-grid-host .grid-cell').first()).toBeVisible({ timeout: 120_000 });
  await press(page, 'ArrowRight'); // categorias -> grade
  await enterAndWait(page); // 1o filme -> detalhe
  await expect(page.locator('.detail h1')).toBeVisible();

  const respP = page.waitForResponse((r) => r.url().includes('/movie/'), { timeout: 30_000 });
  await enterAndWait(page); // OK -> player
  await expect(page.locator('.player video')).toHaveCount(1);

  const resp = await respP;
  console.log('VOD resposta:', resp.status(), resp.headers()['content-type']);
  expect(resp.status()).toBeLessThan(400);

  const metrics = await page.locator('.player video').evaluate(
    (v: HTMLVideoElement) =>
      new Promise((res) => {
        const start = v.currentTime;
        const t0 = Date.now();
        const iv = setInterval(() => {
          const advanced = v.currentTime > start + 0.2;
          if (advanced || Date.now() - t0 > 12_000) {
            clearInterval(iv);
            res({
              readyState: v.readyState,
              networkState: v.networkState,
              currentTime: Number(v.currentTime.toFixed(2)),
              duration: Number.isFinite(v.duration) ? Number(v.duration.toFixed(1)) : null,
              advanced,
              errorCode: v.error?.code ?? null,
            });
          }
        }, 300);
      }),
  );
  console.log('VOD métricas:', metrics);
  if (CHROME) expect((metrics as { advanced: boolean }).advanced).toBeTruthy();
});

test('Opções → Limpar cache mostra toast', async ({ page }) => {
  await press(page, 'ArrowDown');
  await press(page, 'ArrowRight'); // foca "Opções"
  await expect(page.locator('.home-card').nth(4)).toHaveClass(/focused/);
  await enterAndWait(page); // abre tela Opções
  await expect(topHeader(page)).toContainText('Opções');
  await press(page, 'ArrowDown', 3); // foca "Limpar cache" (item 3)
  await press(page, 'Enter');
  await expect(page.locator('.toast')).toContainText('Cache limpo');
});

test('Opções → Fontes → Adicionar abre formulário', async ({ page }) => {
  await press(page, 'ArrowDown');
  await press(page, 'ArrowRight'); // "Opções"
  await enterAndWait(page); // tela Opções
  await expect(topHeader(page)).toContainText('Opções');
  await enterAndWait(page); // "Fontes (listas)" (item 0, já focado)
  await expect(topHeader(page)).toContainText('Fontes');
  // último item é "Adicionar nova lista"
  const rows = topRows(page);
  const last = (await rows.count()) - 1;
  await press(page, 'ArrowDown', last);
  await press(page, 'Enter'); // entra nas ações da lista selecionada
  await enterAndWait(page); // abre o formulário
  await expect(page.locator('.source-panel h1')).toHaveText('Conectar lista IPTV');
  await expect(page.locator('.form-input')).toHaveCount(3);
});

test('Fontes: ativar, editar e excluir têm ações explícitas', async ({ page }) => {
  await page.evaluate(() => {
    localStorage.setItem('iptv:sources', JSON.stringify({
      sources: [
        { id: 'a', type: 'xtream', name: 'Lista A', baseUrl: 'http://a.test', username: 'user-a', password: 'pass-a' },
        { id: 'b', type: 'xtream', name: 'Lista B', baseUrl: 'http://b.test', username: 'user-b', password: 'pass-b' },
      ],
      activeId: 'a',
    }));
  });
  await page.reload({ waitUntil: 'domcontentloaded' });

  await press(page, 'ArrowDown');
  await press(page, 'ArrowRight');
  await enterAndWait(page); // Opções
  await enterAndWait(page); // Fontes
  const cards = page.locator('.source-manager-card');
  await expect(cards).toHaveCount(3); // duas fontes + adicionar
  await expect(cards.nth(0).locator('.source-active-badge')).toHaveText('ativa');

  await press(page, 'ArrowDown'); // Lista B
  await press(page, 'Enter'); // entra nas ações
  await press(page, 'Enter'); // ativar
  await expect(page.locator('.source-status')).toContainText('Lista B');

  await press(page, 'ArrowDown');
  await press(page, 'ArrowRight');
  await enterAndWait(page); // Opções
  await enterAndWait(page); // Fontes
  await press(page, 'ArrowDown'); // Lista B ativa
  await press(page, 'Enter'); // ações: Editar é a primeira
  await enterAndWait(page);
  await expect(page.locator('.source-panel h1')).toHaveText('Editar lista IPTV');
  await expect(page.locator('.form-input').nth(0)).toHaveValue('http://b.test');
  await expect(page.locator('.form-input').nth(1)).toHaveValue('user-b');

  await press(page, 'Backspace'); // volta para gestão
  await press(page, 'ArrowDown'); // Excluir lista
  await press(page, 'Enter');
  await expect(page.locator('.source-confirm-dialog')).toBeVisible();
  await press(page, 'ArrowRight'); // confirmar exclusão
  await press(page, 'Enter');
  await expect(page.locator('.source-status')).toContainText('Lista A');
});

test('Player: controles sobrepostos e Voltar retorna', async ({ page }) => {
  await press(page, 'ArrowRight'); // Filmes
  await enterAndWait(page); // biblioteca
  await expect(page.locator('.media-grid-host .grid-cell').first()).toBeVisible({ timeout: 120_000 });
  await press(page, 'ArrowRight');
  await enterAndWait(page); // filme -> detalhe
  await enterAndWait(page); // OK -> player

  const btns = page.locator('.player-controls .player-btn');
  await expect(btns).toHaveCount(4); // VOD: back, rew, play, fwd
  await expect(btns.first()).toBeInViewport();
  await expect(page.locator('.player-progress')).toBeVisible();

  await press(page, 'Backspace'); // Voltar sai do player
  await expect(page.locator('.detail h1')).toBeVisible();
});

test('Busca: filtra o catálogo inteiro e abre um resultado', async ({ page }) => {
  await press(page, 'ArrowDown'); // Buscar
  await enterAndWait(page);
  const input = page.locator('.search-input');
  await expect(input).toBeFocused();

  await input.fill('a'); // curto demais
  await expect(page.locator('.search-status')).toContainText('pelo menos 2');

  await input.fill('amor');
  // 1ª busca baixa as listas completas (live+filmes+séries, ~15MB) — dá tempo
  const rows = page.locator('.search-results .list-row');
  await expect(rows.first()).toBeVisible({ timeout: 120_000 });
  await expect(page.locator('.search-status')).toContainText('resultado');
  await expect(rows.first().locator('.row-sub')).toHaveText(/Ao Vivo|Filme|Série/);

  // ▼ fecha o teclado/sai do input; OK abre o resultado (detalhe ou episódios)
  await page.keyboard.press('ArrowDown');
  await expect(input).not.toBeFocused();
  await enterAndWait(page);
});

test('Filmes: categorias ficam fixas na lateral e entregam foco à grade', async ({ page }) => {
  await press(page, 'ArrowRight'); // Filmes
  await enterAndWait(page);
  const categories = page.locator('.media-category');
  await expect(categories.first()).toHaveClass(/focused/);
  await expect(page.locator('.media-sidebar')).toBeVisible();
  await press(page, 'ArrowDown');
  await expect(categories.nth(1)).toHaveClass(/focused/);
  await press(page, 'ArrowRight');
  await expect(page.locator('.media-grid-host .grid-cell').first()).toBeVisible({ timeout: 120_000 });
  await expect(categories.nth(1)).not.toHaveClass(/focused/);
  await press(page, 'ArrowLeft'); // primeira coluna devolve foco ao painel mestre
  await expect(categories.nth(1)).toHaveClass(/focused/);
});

test('Grade: navega em 2D dentro do master-detail', async ({ page }) => {
  await press(page, 'ArrowRight'); // Filmes
  await enterAndWait(page); // biblioteca
  const cells = page.locator('.grid-cell');
  await expect(cells.first()).toBeVisible({ timeout: 120_000 });
  await press(page, 'ArrowRight'); // lateral -> grade
  await expect(cells.first()).toHaveClass(/focused/);

  await press(page, 'ArrowRight'); // D-pad anda 1 item na grade
  await expect(cells.nth(1)).toHaveClass(/focused/);

  await enterAndWait(page); // OK abre o detalhe a partir da grade
  await expect(page.locator('.detail h1')).toBeVisible();
});

test('Player VOD: ◀/▶ acumulam seek exponencial com debounce (estilo YouTube)', async ({ page }) => {
  await press(page, 'ArrowRight'); // Filmes
  await enterAndWait(page); // biblioteca
  await expect(page.locator('.media-grid-host .grid-cell').first()).toBeVisible({ timeout: 120_000 });
  await press(page, 'ArrowRight');
  await enterAndWait(page); // filme -> detalhe
  await enterAndWait(page); // OK -> player
  const video = page.locator('.player video');
  await expect(video).toHaveCount(1);
  const before = await video.evaluate((v: HTMLVideoElement) => v.currentTime);

  // toques espaçados >150ms (tick de hold) e <500ms (debounce): mesma rajada
  await page.keyboard.press('ArrowRight'); // +2s
  await page.waitForTimeout(200);
  await page.keyboard.press('ArrowRight'); // +4s → acumulado +6s
  await expect(page.locator('.player-seek')).toHaveText(/\+6s/);
  await page.waitForTimeout(200);
  await page.keyboard.press('ArrowRight'); // +8s → acumulado +14s
  await expect(page.locator('.player-seek')).toHaveText(/\+14s/);

  // 500ms sem toque: aplica o seek UMA vez e esconde o indicador
  await expect(page.locator('.player-seek')).toBeHidden();
  if (CHROME) {
    await expect
      .poll(() => video.evaluate((v: HTMLVideoElement) => v.currentTime), { timeout: 10_000 })
      .toBeGreaterThan(before + 12);
  }
});

test('Último assistido aparece na Home após assistir (persistido)', async ({ page }) => {
  await press(page, 'ArrowRight'); // Filmes
  await enterAndWait(page);
  await expect(page.locator('.media-grid-host .grid-cell').first()).toBeVisible({ timeout: 120_000 });
  await press(page, 'ArrowRight');
  await enterAndWait(page); // detalhe
  const title = ((await page.locator('.detail h1').textContent()) ?? '').trim();
  await enterAndWait(page); // player
  await expect(page.locator('.player video')).toHaveCount(1);

  // recarrega: a Home oferece uma faixa de continuar assistindo
  await page.reload({ waitUntil: 'domcontentloaded' });
  const card = page.locator('.continue-card');
  await expect(card).toBeVisible();
  if (title) await expect(card).toContainText(title.slice(0, 12));
  await press(page, 'ArrowUp');
  await expect(card).toHaveClass(/focused/);
});
