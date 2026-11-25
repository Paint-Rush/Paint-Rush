import { chromium } from 'playwright';
import { mkdir, writeFile } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
const root = fileURLToPath(new URL('../', import.meta.url));
const server = spawn(process.execPath, ['node_modules/vite/bin/vite.js', '--host', '127.0.0.1', '--port', '5178', '--open', 'false'], { cwd: root, windowsHide: true, stdio: 'ignore' });
process.on('exit', () => server.kill());
for (let i = 0; i < 50; i++) { try { await fetch('http://127.0.0.1:5178/design-preview.html'); break; } catch { await new Promise(resolve => setTimeout(resolve, 200)); } }
const out = new URL('../design-screenshots/', import.meta.url);
await mkdir(out, { recursive: true });
const browser = await chromium.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: true, args: ['--no-sandbox'] });
const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
const errors = [];
page.on('pageerror', error => errors.push(String(error)));
for (const screen of ['start','auth','lobby','character','waiting','ready','game','result']) {
  await page.goto(`http://127.0.0.1:5178/design-preview.html?screen=${screen}`);
  await page.waitForTimeout(1800);
  await page.screenshot({ path: new URL(`${screen}.png`, out).pathname.replace(/^\/(\w:)/, '$1') });
  console.log(screen, await page.locator('img').evaluateAll(images => images.filter(i => !i.complete || i.naturalWidth === 0).map(i => i.src)));
}
await page.setViewportSize({ width: 390, height: 844 });
for (const screen of ['start','character','game']) {
  await page.goto(`http://127.0.0.1:5178/design-preview.html?screen=${screen}`);
  await page.waitForTimeout(1200);
  await page.screenshot({ path: new URL(`${screen}-mobile.png`, out).pathname.replace(/^\/(\w:)/, '$1') });
}
await writeFile(new URL('errors.json', out), JSON.stringify(errors, null, 2));
console.log('Runtime errors:', errors);
await browser.close();
server.kill();
