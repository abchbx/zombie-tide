const fs = require('fs');
const path = require('path');
const { chromium } = require('C:/Users/Administrator/.dsh/profiles/desktop/node_modules/playwright-core');

(async () => {
  const root = 'D:/Personal/game';
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  const browser = await chromium.launch({
    executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
    headless: true,
    args: ['--no-sandbox', '--disable-gpu', '--autoplay-policy=no-user-gesture-required']
  });
  const report = { assertions: [], errors: [], consoleErrors: [], requests: [] };
  const assert = (condition, name, details) => {
    report.assertions.push({ name, passed: !!condition, details });
    if (!condition) throw new Error('ASSERT: ' + name + (details ? ' ' + JSON.stringify(details) : ''));
  };
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    page.on('pageerror', error => report.errors.push(String(error)));
    page.on('console', message => { if (message.type() === 'error') report.consoleErrors.push(message.text()); });
    page.on('request', request => report.requests.push(request.url()));

    await page.goto('file:///D:/Personal/game/index.html', { waitUntil: 'load' });
    await page.waitForTimeout(250);
    assert(await page.title() === '霓虹孽窟 · Neon Abyss Dungeon', '标题页可离线加载');
    assert(await page.locator('canvas#game').count() === 1, '唯一游戏 Canvas 存在');
    await page.screenshot({ path: path.join(root, '.planning/title.png') });
    await page.keyboard.press('Enter');
    await page.waitForTimeout(300);
    await page.keyboard.down('KeyD');
    await page.waitForTimeout(250);
    await page.keyboard.up('KeyD');
    await page.keyboard.down('ArrowRight');
    await page.waitForTimeout(250);
    await page.keyboard.up('ArrowRight');
    await page.keyboard.press('ShiftLeft');
    await page.keyboard.press('KeyE');
    await page.waitForTimeout(250);
    await page.keyboard.press('Escape');
    await page.waitForTimeout(100);
    await page.screenshot({ path: path.join(root, '.planning/pause.png') });
    await page.keyboard.press('Escape');
    await page.screenshot({ path: path.join(root, '.planning/gameplay.png') });

    const injection = `window.__smoke = {\n      get mode(){return mode}, get game(){return game}, get player(){return player},\n      get room(){return room}, get enemies(){return enemies}, get bullets(){return bullets},\n      get bombs(){return bombs}, ITEMS, startRun, finishRun, grantItem, buildFloor, enterRoom,\n      damageEnemy, checkRoomClear, doorPassable, explodeBomb, doorDirectionPosition, tryDoor,\n      updateBoss, updatePickups, buyShopItem\n    };`;
    const cut = html.lastIndexOf('})();');
    assert(cut > 0, '找到脚本收尾以注入只读验收钩子');
    const instrumented = html.slice(0, cut) + injection + '\n' + html.slice(cut);
    await page.goto('data:text/html;base64,' + Buffer.from(instrumented).toString('base64'), { waitUntil: 'load' });
    await page.keyboard.press('Enter');
    await page.waitForTimeout(150);
    let state = await page.evaluate(() => ({ mode: __smoke.mode, x: __smoke.player.x, y: __smoke.player.y,
      rooms: __smoke.game.dungeon.rooms.length, start: __smoke.game.dungeon.startId,
      bombs: __smoke.player.bombs, items: __smoke.ITEMS.length }));
    assert(state.mode === 'PLAYING', 'Enter 从标题进入游戏', state.mode);
    assert(state.rooms >= 8 && state.rooms <= 14, '每层房间数 8–14', state.rooms);
    assert(state.items >= 20, '被动道具数量至少 20', state.items);

    await page.keyboard.down('KeyD');
    await page.waitForTimeout(220);
    await page.keyboard.up('KeyD');
    const movedX = await page.evaluate(() => __smoke.player.x);
    assert(movedX > state.x + 10, 'WASD 移动真实生效', { before: state.x, after: movedX });

    await page.keyboard.down('ArrowUp');
    await page.waitForTimeout(100);
    const shotCount = await page.evaluate(() => __smoke.bullets.length);
    await page.keyboard.up('ArrowUp');
    assert(shotCount > 0, '方向键发射泪弹', shotCount);

    await page.keyboard.press('ShiftLeft');
    await page.waitForTimeout(50);
    const dash = await page.evaluate(() => ({ time: __smoke.player.dashTime, cooldown: __smoke.player.dashCooldown }));
    assert(dash.time > 0 || dash.cooldown > 0, 'Shift 冲刺与冷却生效', dash);

    await page.keyboard.press('KeyE');
    await page.waitForTimeout(50);
    const bombState = await page.evaluate(() => ({ count: __smoke.player.bombs, live: __smoke.bombs.length }));
    assert(bombState.count === state.bombs - 1 && bombState.live > 0, 'E 消耗并放置炸弹', bombState);

    await page.keyboard.press('Escape');
    assert(await page.evaluate(() => __smoke.mode) === 'PAUSED', 'Esc 暂停生效');
    await page.keyboard.press('KeyP');
    assert(await page.evaluate(() => __smoke.mode) === 'PLAYING', 'P 恢复游戏生效');

    const connected = await page.evaluate(() => {
      const rooms = __smoke.game.dungeon.rooms;
      const byId = new Map(rooms.map(r => [r.id, r]));
      const seen = new Set([__smoke.game.dungeon.startId]);
      const queue = [__smoke.game.dungeon.startId];
      while (queue.length) {
        const current = byId.get(queue.shift());
        for (const id of Object.values(current.doors)) if (id && !seen.has(id)) { seen.add(id); queue.push(id); }
      }
      return { seen: seen.size, total: rooms.length };
    });
    assert(connected.seen === connected.total, '房间图连通（含隐藏房）', connected);

    const itemResult = await page.evaluate(() => {
      __smoke.player.itemOrder.length = 0;
      __smoke.player.items = Object.create(null);
      __smoke.grantItem(1); __smoke.grantItem(1); __smoke.grantItem(8); __smoke.grantItem(13);
      __smoke.bullets.length = 0;
      __smoke.player.shotClock = 0;
      return { multi: __smoke.player.multi, flying: __smoke.player.flying, followers: __smoke.player.followers };
    });
    assert(itemResult.multi === 5 && itemResult.flying && itemResult.followers === 1, '道具叠加、飞行与跟班真实生效', itemResult);
    await page.keyboard.down('ArrowRight');
    await page.waitForTimeout(60);
    const synergyShots = await page.evaluate(() => __smoke.bullets.length);
    await page.keyboard.up('ArrowRight');
    assert(synergyShots >= 6, '五向泪弹与跟班协同射击', synergyShots);

    const normalClear = await page.evaluate(() => {
      __smoke.startRun();
      const target = __smoke.game.dungeon.rooms.find(r => r.type === 'normal');
      __smoke.enterRoom(target.id, null);
      for (const candidate of __smoke.game.dungeon.rooms) if (candidate.type === 'treasure') candidate.unlocked = true;
      __smoke.player.invuln = 999;
      for (let pass = 0; pass < 4 && __smoke.enemies.some(e => !e.dead); pass++) {
        for (const enemy of [...__smoke.enemies]) if (!enemy.dead) __smoke.damageEnemy(enemy, 99999, { hooks: false });
        __smoke.room.enemies = __smoke.room.enemies.filter(e => !e.dead);
      }
      __smoke.checkRoomClear();
      const dir = Object.keys(__smoke.room.doors).find(d => __smoke.room.doors[d] && !__smoke.room.secrets[d]);
      return { cleared: __smoke.room.cleared, passable: dir ? __smoke.doorPassable(dir) : false };
    });
    assert(normalClear.cleared && normalClear.passable, '清空普通房后房门解锁', normalClear);

    const hiddenResult = await page.evaluate(() => {
      let base, dir;
      for (const candidate of __smoke.game.dungeon.rooms) {
        const found = Object.keys(candidate.secrets).find(d => candidate.secrets[d]);
        if (found) { base = candidate; dir = found; break; }
      }
      if (!base) return { exists: false };
      __smoke.enterRoom(base.id, null); __smoke.room.cleared = true;
      const p = __smoke.doorDirectionPosition(dir);
      __smoke.explodeBomb({ x: p.x, y: p.y });
      const opened = __smoke.room.secretOpen[dir];
      const entered = __smoke.tryDoor(dir);
      return { exists: true, opened, entered, type: __smoke.room.type };
    });
    assert(hiddenResult.exists && hiddenResult.opened && hiddenResult.entered && hiddenResult.type === 'hidden', '炸弹开启并进入隐藏房', hiddenResult);

    const shopResult = await page.evaluate(() => {
      const shop = __smoke.game.dungeon.rooms.find(r => r.type === 'shop');
      __smoke.enterRoom(shop.id, null);
      const stock = __smoke.room.shopStock.find(s => s.kind === 'item');
      __smoke.player.coins = 100; __smoke.player.x = stock.x; __smoke.player.y = stock.y;
      __smoke.buyShopItem();
      return { coins: __smoke.player.coins, sold: stock.sold, items: Object.keys(__smoke.player.items).length };
    });
    assert(shopResult.coins < 100 && shopResult.sold && shopResult.items > 0, '商店硬币购买道具生效', shopResult);

    const bossResult = await page.evaluate(() => {
      __smoke.startRun();
      __smoke.enterRoom(__smoke.game.dungeon.bossId, null);
      const boss = __smoke.enemies.find(e => e.type === 'boss');
      boss.hp = boss.maxHp * 0.6; __smoke.updateBoss(boss, 0.016, 0);
      const phase2 = boss.phase;
      boss.ai = 'chargeTell'; boss.timer = 0; __smoke.updateBoss(boss, 0.016, 0);
      const charge = boss.ai;
      boss.timer = 0; __smoke.updateBoss(boss, 0.016, 0);
      boss.timer = 0; __smoke.updateBoss(boss, 0.016, 0);
      const summoned = __smoke.room.enemies.length;
      boss.hp = boss.maxHp * 0.2; __smoke.updateBoss(boss, 0.016, 0);
      return { phase2, charge, summoned, phase3: boss.phase };
    });
    assert(bossResult.phase2 === 2 && bossResult.phase3 === 3 && bossResult.charge === 'charge' && bossResult.summoned > 1, 'Boss 环形/冲撞/召唤与阶段变化', bossResult);

    const flow = await page.evaluate(() => {
      __smoke.startRun(); __smoke.player.invuln = 999;
      const floors = [];
      for (let floor = 1; floor <= 4; floor++) {
        __smoke.enterRoom(__smoke.game.dungeon.bossId, null);
        for (const enemy of [...__smoke.enemies]) if (!enemy.dead) __smoke.damageEnemy(enemy, 999999, { hooks: false });
        floors.push({ floor, mode: __smoke.mode, portal: !!(__smoke.room.portal && __smoke.room.portal.active) });
        if (floor < 4) {
          const portal = __smoke.room.portal;
          __smoke.player.x = portal.x; __smoke.player.y = portal.y; __smoke.updatePickups(0.016);
        }
      }
      return floors;
    });
    assert(flow.length === 4 && flow[0].portal && flow[1].portal && flow[2].portal && flow[3].mode === 'VICTORY', '四层 Boss→入口→通关完整流程', flow);

    await page.evaluate(() => { __smoke.startRun(); __smoke.finishRun(false); });
    assert(await page.evaluate(() => __smoke.mode) === 'GAME_OVER', '死亡结算状态可达');
    await page.keyboard.press('KeyR');
    assert(await page.evaluate(() => __smoke.mode) === 'PLAYING', '死亡后 R 一键重开');
    await page.evaluate(() => __smoke.finishRun(true));
    assert(await page.evaluate(() => __smoke.mode) === 'VICTORY', '通关结算状态可达');
    await page.keyboard.press('KeyR');
    assert(await page.evaluate(() => __smoke.mode) === 'PLAYING', '通关后 R 一键重开');

    assert(report.errors.length === 0, '无未捕获页面异常', report.errors);
    assert(report.consoleErrors.length === 0, '无 console.error', report.consoleErrors);
    const external = report.requests.filter(url => /^https?:/i.test(url));
    assert(external.length === 0, '无外部网络请求', external);
    report.ok = true;
  } catch (error) {
    report.ok = false;
    report.failure = String(error && error.stack || error);
  } finally {
    await browser.close();
    fs.writeFileSync(path.join(root, '.planning/smoke-report.json'), JSON.stringify(report, null, 2));
    console.log(JSON.stringify(report, null, 2));
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
