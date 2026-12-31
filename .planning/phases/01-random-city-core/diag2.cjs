const { chromium } = require('C:/Users/Administrator/.dsh/profiles/desktop/node_modules/playwright-core');
const fs = require('node:fs');

function log(line) { try { fs.appendFileSync('D:/Personal/game/.planning/phases/01-random-city-core/diag.log', line + '\n', 'utf8'); } catch {} process.stdout.write(line + '\n'); }

(async () => {
  log('start ' + new Date().toISOString());
  const browser = await chromium.launch({ channel: 'chrome', headless: true, timeout: 45000 });
  log('launched version=' + browser.version());
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  log('context ok');
  const page = await context.newPage();
  log('page ok');
  await page.goto('data:text/html,<title>mini</title>', { timeout: 15000 });
  log('mini goto ok title=' + (await page.title()));
  await browser.close();
  log('closed');
})().catch(error => { log('FATAL ' + String(error && error.stack || error)); process.exitCode = 1; });
