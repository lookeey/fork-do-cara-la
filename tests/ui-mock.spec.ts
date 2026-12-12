import { expect, test, type Page, type Route } from '@playwright/test';

async function press(page: Page, key: string, times = 1): Promise<void> {
  for (let i = 0; i < times; i++) await page.keyboard.press(key);
}

function reply(route: Route, body: unknown): Promise<void> {
  return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) });
}

test.beforeEach(async ({ page }) => {
  const now = Math.floor(Date.now() / 1000);
  await page.addInitScript(() => {
    localStorage.setItem('iptv:sources', JSON.stringify({
      sources: [{ id: 'mock', type: 'xtream', name: 'Catálogo de teste', baseUrl: 'http://mock.test', username: 'demo', password: 'demo' }],
      activeId: 'mock',
    }));
  });
  await page.route('**/api/**', (route) => {
    const url = route.request().url();
    if (url.includes('action=get_vod_categories')) return reply(route, [
      { category_id: '10', category_name: 'Lançamentos' },
      { category_id: '11', category_name: 'Clássicos' },
    ]);
    if (url.includes('action=get_series_categories')) return reply(route, [
      { category_id: '20', category_name: 'Em alta' },
    ]);
    if (url.includes('action=get_vod_streams')) return reply(route, [
      { stream_id: 1, name: 'Filme novo', category_id: '10', stream_icon: '', container_extension: 'mp4', added: now - 86400 },
      { stream_id: 2, name: 'Filme antigo', category_id: '11', stream_icon: '', container_extension: 'mp4', added: now - 90 * 86400 },
    ]);
    if (url.includes('action=get_series_info')) return reply(route, {
      episodes: {
        '1': [
          { id: 31, title: 'Episódio um', season: 1, episode_num: 1, container_extension: 'mp4' },
          { id: 32, title: 'Episódio dois', season: 1, episode_num: 2, container_extension: 'mp4' },
        ],
      },
    });
    if (url.includes('action=get_series')) return reply(route, [
      { series_id: 3, name: 'Série nova', category_id: '20', cover: '', last_modified: now - 2 * 86400 },
    ]);
    return reply(route, []);
  });
  await page.goto('/');
});

test('biblioteca usa categoria lateral fixa e grade à direita', async ({ page }) => {
  await press(page, 'ArrowRight');
  await press(page, 'Enter');
  await expect(page.locator('.media-sidebar')).toBeVisible();
  await expect(page.locator('.media-category')).toHaveCount(2);
  await expect(page.locator('.media-category').first()).toHaveClass(/focused/);
  await expect(page.locator('.grid-cell').first()).toContainText('Filme novo');
  await press(page, 'ArrowRight');
  await expect(page.locator('.grid-cell').first()).toHaveClass(/focused/);
  if (process.env.VISUAL_CAPTURE) {
    await page.waitForTimeout(500); // captura após a animação de entrada
    await page.screenshot({ path: 'test-results/media-library-1280x720.png' });
  }
  await press(page, 'ArrowLeft');
  await expect(page.locator('.media-category').first()).toHaveClass(/focused/);
});

test('recentes respeita período e separa filmes e séries', async ({ page }) => {
  await press(page, 'ArrowDown');
  await press(page, 'ArrowRight', 2);
  await press(page, 'Enter');
  await expect(page.locator('.media-brand')).toContainText('Recentes');
  await expect(page.locator('.grid-cell')).toHaveCount(2);
  await expect(page.locator('.grid-cell').first()).toContainText(/Filme novo|Série nova/);
  expect((await page.locator('.grid-cell').allTextContents()).join(' ')).not.toContain('Filme antigo');
});

test('opções salva semanas e ativa reduzir movimento', async ({ page }) => {
  await press(page, 'ArrowDown');
  await press(page, 'ArrowRight');
  await press(page, 'Enter');
  await press(page, 'ArrowDown');
  await press(page, 'Enter');
  await expect(page.locator('.screen-header').last()).toContainText('Período dos recentes');
  await press(page, 'ArrowUp', 2); // 4 semanas -> 1 semana
  await press(page, 'Enter');
  await expect(page.locator('.list-row').nth(1)).toContainText('última semana');
  await press(page, 'ArrowDown');
  await press(page, 'Enter');
  await expect(page.locator('html')).toHaveClass(/reduce-motion/);
});

test('continuar assistindo mantém só o episódio mais recente da mesma série', async ({ page }) => {
  await press(page, 'ArrowRight', 2); // Séries
  await press(page, 'Enter');
  await expect(page.locator('.media-grid-host .grid-cell').first()).toBeVisible();
  await press(page, 'ArrowRight');
  await press(page, 'Enter'); // episódios
  await expect(page.locator('.list-row').first()).toContainText('Episódio um');
  await press(page, 'Enter'); // detalhe episódio 1
  await expect(page.locator('.detail h1')).toContainText('Episódio um');
  await press(page, 'Enter'); // player + salva histórico
  await press(page, 'Backspace', 2); // detalhe -> episódios
  await press(page, 'ArrowDown');
  await press(page, 'Enter'); // detalhe episódio 2
  await press(page, 'Enter'); // player + substitui episódio 1

  await page.reload();
  const cards = page.locator('.continue-card');
  await expect(cards).toHaveCount(1);
  await expect(cards.first()).toContainText('Série nova');
  await expect(cards.first()).toContainText('Episódio dois');
});
