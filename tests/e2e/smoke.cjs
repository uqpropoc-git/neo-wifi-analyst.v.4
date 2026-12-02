// Uji E2E opsional (butuh Playwright + Chromium): node tests/e2e/smoke.cjs
// Menjalankan server statis sendiri, lalu menguji alur utama di browser sungguhan.
const http = require('http');
const fs = require('fs');
const path = require('path');
const assert = require('assert');
const { chromium, devices } = require('playwright');

const ROOT = path.join(__dirname, '..', '..', 'frontend');
const SAMPLES = path.join(__dirname, '..', '..', 'samples');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png' };

function serve() {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const file = path.join(ROOT, decodeURIComponent(new URL(req.url, 'http://x').pathname).replace(/^\/$/, '/index.html'));
      if (!file.startsWith(ROOT) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); res.end(); return; }
      res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream' });
      fs.createReadStream(file).pipe(res);
    }).listen(0, () => resolve(server));
  });
}

const PAGES = ['dashboard', 'scanner', 'networks', 'channels', 'recommendations', 'device', 'history', 'reports', 'settings', 'about'];
let passed = 0;
const step = async (name, fn) => { await fn(); passed += 1; console.log(`ok - ${name}`); };

(async () => {
  const server = await serve();
  const base = `http://localhost:${server.address().port}`;
  const browser = await chromium.launch();
  const errors = [];
  const watch = (page) => {
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
  };
  try {
    const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
    const page = await context.newPage();
    watch(page);

    await step('semua halaman termuat tanpa error', async () => {
      for (const name of PAGES) { await page.goto(`${base}/${name}.html`); await page.waitForSelector('main > *'); }
    });

    await step('demo scan menampilkan label DEMO DATA', async () => {
      await page.goto(`${base}/dashboard.html`);
      await page.locator('[data-action="demo"]').first().click();
      await page.waitForSelector('dialog[open]');
      await page.waitForFunction(() => document.querySelector('dialog[open]')?.innerText.includes('14'), null, { timeout: 15000 });
      assert((await page.locator('main').innerText()).includes('DEMO DATA'));
    });

    await step('klik baris jaringan membuka modal detail (regresi data-page)', async () => {
      await page.goto(`${base}/networks.html`);
      await page.waitForSelector('tbody tr');
      const before = await page.locator('tbody tr').count();
      await page.locator('tbody tr').first().locator('button.link').click();
      await page.waitForSelector('dialog[open]');
      assert.strictEqual(await page.locator('tbody tr').count(), before, 'baris tabel tidak boleh hilang');
      assert((await page.locator('dialog[open]').innerText()).includes('BSSID'));
      await page.keyboard.press('Escape');
      assert.strictEqual(await page.locator('dialog[open]').count(), 0);
    });

    await step('filter band 5 GHz', async () => {
      await page.selectOption('[data-filter="band"]', '5');
      const rows = await page.locator('tbody tr').count();
      assert(rows > 0 && rows < 14);
    });

    await step('tab grafik jaringan menggambar bubble', async () => {
      await page.locator('[data-tab="graph"]').click();
      assert((await page.locator('main svg circle').count()) > 5);
    });

    await step('impor hasil netsh Windows', async () => {
      await page.goto(`${base}/dashboard.html`);
      await page.locator('[data-action="import"]').first().click();
      await page.locator('dialog[open] input[type=file]').setInputFiles(path.join(SAMPLES, 'contoh-netsh.txt'));
      await page.waitForFunction(() => /CONTOH-Kantor/.test(document.body.innerText) || document.querySelector('dialog[open]'), null, { timeout: 8000 });
    });

    await step('ekspor PDF menghasilkan file PDF valid', async () => {
      await page.goto(`${base}/dashboard.html`);
      await page.locator('[data-action="demo"]').first().click();
      await page.waitForFunction(() => document.querySelector('dialog[open]')?.innerText.includes('14'), null, { timeout: 15000 });
      await page.goto(`${base}/reports.html`);
      const [download] = await Promise.all([page.waitForEvent('download'), page.locator('text=EKSPOR PDF').click()]);
      const stream = await download.createReadStream();
      const chunks = [];
      for await (const chunk of stream) chunks.push(chunk);
      const buffer = Buffer.concat(chunks);
      assert.strictEqual(buffer.subarray(0, 5).toString(), '%PDF-');
      assert(buffer.toString('latin1').includes('%%EOF'));
    });

    await step('mobile: tanpa scroll horizontal', async () => {
      const mobile = await browser.newContext({ ...devices['iPhone 13'] });
      const m = await mobile.newPage();
      watch(m);
      await m.goto(`${base}/dashboard.html`);
      await m.locator('[data-action="demo"]').first().click();
      await m.waitForFunction(() => document.querySelector('dialog[open]')?.innerText.includes('14'), null, { timeout: 15000 });
      for (const name of PAGES) {
        await m.goto(`${base}/${name}.html`);
        await m.waitForSelector('main > *');
        assert(!(await m.evaluate(() => document.documentElement.scrollWidth > innerWidth + 2)), `overflow di ${name}`);
      }
      await mobile.close();
    });

    assert.deepStrictEqual(errors, [], `Error browser: ${errors.join(' | ')}`);
    console.log(`\n${passed} langkah E2E lulus`);
  } finally {
    await browser.close();
    server.close();
  }
})().catch((error) => { console.error('GAGAL:', error.message); process.exit(1); });
