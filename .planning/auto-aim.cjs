const fs = require('fs');
const path = require('path');
const { chromium } = require('C:/Users/Administrator/.dsh/profiles/desktop/node_modules/playwright-core');

(async () => {
  const root = 'D:/Personal/game';
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  const injection = `window.__auto = {
    get mode(){return mode}, get player(){return player}, get input(){return input},
    get room(){return room}, get enemies(){return enemies}, get bullets(){return bullets},
    startRun, createEnemy, updatePlayer
  };`;
  const cut = html.lastIndexOf('})();');
  if (cut < 0) throw new Error('找不到脚本收尾');
  const instrumented = html.slice(0, cut) + injection + '\n' + html.slice(cut);
  const browser = await chromium.launch({
    executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
    headless: true,
    args: ['--no-sandbox', '--disable-gpu', '--autoplay-policy=no-user-gesture-required']
  });
  const report = { assertions: [], errors: [], consoleErrors: [], networkRequests: [] };
  const check = (name, passed, details) => report.assertions.push({ name, passed: !!passed, details });
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    page.on('pageerror', error => report.errors.push(String(error)));
    page.on('console', message => { if (message.type() === 'error') report.consoleErrors.push(message.text()); });
    page.on('request', request => { if (/^https?:/.test(request.url())) report.networkRequests.push(request.url()); });
    await page.goto('data:text/html;base64,' + Buffer.from(instrumented).toString('base64'), { waitUntil: 'load' });

    const nearest = await page.evaluate(() => {
      __auto.startRun();
      const p = __auto.player, input = __auto.input, room = __auto.room;
      for (const key of Object.keys(input.keys)) input.keys[key] = false;
      input.mouseDown = false; input.mouseInside = false; input.dashQueued = false; input.bombQueued = false;
      p.x = 640; p.y = 360; p.aimX = 1; p.aimY = 0; p.shotClock = 0;
      __auto.bullets.length = 0; room.enemies.length = 0;
      const near = __auto.createEnemy('spitter', p.x, p.y - 140);
      const far = __auto.createEnemy('chaser', p.x + 300, p.y);
      room.enemies.push(near, far);
      __auto.updatePlayer(0.016);
      const first = { aimX: p.aimX, aimY: p.aimY, shots: __auto.bullets.length,
        vx: __auto.bullets[0] ? __auto.bullets[0].vx : 0, vy: __auto.bullets[0] ? __auto.bullets[0].vy : 0,
        clock: p.shotClock };
      near.dead = true; far.x = p.x - 300;
      p.aimX = 1; p.aimY = 0; p.shotClock = 0; __auto.bullets.length = 0;
      __auto.updatePlayer(0.016);
      return { first, afterNearDeath: { aimX: p.aimX, aimY: p.aimY, shots: __auto.bullets.length } };
    });
    check('无鼠标和方向键输入时自动瞄准最近敌人', nearest.first.aimY < -0.99 && Math.abs(nearest.first.aimX) < 0.01, nearest.first);
    check('发现存活敌人后自动发射泪弹', nearest.first.shots > 0 && nearest.first.vy < 0 && nearest.first.clock > 0, nearest.first);
    check('死亡目标被忽略并切换到下一个存活敌人', nearest.afterNearDeath.aimX < -0.99 && nearest.afterNearDeath.shots > 0, nearest.afterNearDeath);

    const empty = await page.evaluate(() => {
      __auto.room.enemies.length = 0; __auto.bullets.length = 0;
      __auto.player.shotClock = 0; __auto.input.mouseDown = false;
      for (const key of Object.keys(__auto.input.keys)) __auto.input.keys[key] = false;
      __auto.updatePlayer(0.016);
      return { shots: __auto.bullets.length };
    });
    check('房间内没有存活敌人时自动停火', empty.shots === 0, empty);

    const manual = await page.evaluate(() => {
      __auto.startRun();
      const p = __auto.player, input = __auto.input, room = __auto.room;
      p.x = 640; p.y = 360; p.shotClock = 0; __auto.bullets.length = 0; room.enemies.length = 0;
      room.enemies.push(__auto.createEnemy('spitter', p.x, p.y - 140));
      input.mouseInside = true; input.mouseDown = true; input.mouseX = p.x + 100; input.mouseY = p.y;
      __auto.updatePlayer(0.016);
      const mouse = { aimX: p.aimX, aimY: p.aimY, shots: __auto.bullets.length };
      input.mouseDown = false; p.shotClock = 0; __auto.bullets.length = 0;
      input.keys.ArrowRight = true; __auto.updatePlayer(0.016); input.keys.ArrowRight = false;
      return { mouse, arrows: { aimX: p.aimX, aimY: p.aimY, shots: __auto.bullets.length } };
    });
    check('鼠标按住时仍优先使用鼠标瞄准', manual.mouse.aimX > 0.99 && Math.abs(manual.mouse.aimY) < 0.01 && manual.mouse.shots > 0, manual.mouse);
    check('方向键仍优先于自动瞄准', manual.arrows.aimX > 0.99 && Math.abs(manual.arrows.aimY) < 0.01 && manual.arrows.shots > 0, manual.arrows);
    check('自动瞄准运行无页面异常', report.errors.length === 0, report.errors);
    check('自动瞄准运行无控制台错误', report.consoleErrors.length === 0, report.consoleErrors);
    check('测试过程零外部网络请求', report.networkRequests.length === 0, report.networkRequests);
  } catch (error) {
    report.harnessError = String(error && error.stack || error);
  } finally {
    await browser.close();
  }
  fs.writeFileSync(path.join(root, '.planning/auto-aim-report.json'), JSON.stringify(report, null, 2));
  const failed = report.assertions.filter(item => !item.passed);
  for (const item of report.assertions) console.log((item.passed ? 'PASS ' : 'FAIL ') + item.name);
  if (report.harnessError) console.error(report.harnessError);
  console.log(JSON.stringify({ passed: report.assertions.length - failed.length, failed: failed.length,
    errors: report.errors.length + report.consoleErrors.length, networkRequests: report.networkRequests.length }));
  if (failed.length || report.harnessError) process.exitCode = 1;
})().catch(error => { console.error(error); process.exitCode = 1; });
