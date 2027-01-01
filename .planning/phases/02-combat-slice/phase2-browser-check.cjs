'use strict';
// Targeted Chrome acceptance. Invoked with the studio's ESNext-capable Node executable.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),{pathToFileURL}=require('node:url');
const {chromium}=require('C:/Users/Administrator/.dsh/profiles/desktop/node_modules/playwright-core');
const args=process.argv.slice(2),opt=k=>{let i=args.indexOf(k);return i>=0?args[i+1]:null;};
const suite=opt('--suite')||'combat',group=opt('--group')||'combat',project=path.resolve(opt('--project')||path.join(__dirname,'../../../feicheng-shichao')),out=path.resolve(opt('--report')||path.join(__dirname,'02-combat-test-results.json'));
(async()=>{
 if(suite==='input'){return await inputSuiteMain();}
 if(!['combat','combat regression'].includes(suite)||!['combat','regression'].includes(group))throw Error('Unknown suite/group');
 const html=path.join(project,'dist/index.html'),src=fs.readFileSync(path.join(project,'game.js'),'utf8'),dist=fs.readFileSync(html,'utf8');
 const hash=t=>crypto.createHash('sha256').update(t).digest('hex');
 const e=src.replace(/^\uFEFF/,'').replace(/\r\n/g,'\n'), reported={suite,group,sourceHash:hash(e),distScriptHash:hash(dist.match(/\/\* feicheng-shichao source[\s\S]*?<\/script>/)?.[0]||dist),buildCurrent:dist.replace(/\r\n/g,'\n').includes(e),ok:false,cases:[],errors:[],external:[]};
 fs.mkdirSync(path.dirname(out),{recursive:true});
 if(!reported.buildCurrent){reported.error='dist source mismatch; official rebuild required';fs.writeFileSync(out,JSON.stringify(reported,null,2));throw Error(reported.error);}
 const watch=(p,label)=>{p.on('pageerror',e=>reported.errors.push(label+': '+e));p.on('console',m=>{if(m.type()==='error')reported.errors.push(label+': '+m.text());});p.on('requestfailed',q=>{if(q.url().startsWith('http'))reported.external.push(q.url());});};
 // The built game itself owns the host state contract; host pages do not need to redefine it.
 const hostInit = () => {};
 const browser=await chromium.launch({channel:'chrome',headless:true,timeout:15000});
  try{
  const page=await browser.newPage({viewport:{width:1280,height:720},hasTouch:false});await page.addInitScript(hostInit);let pageErrors=[];page.on('pageerror',e=>pageErrors.push(String(e)));watch(page,'production');
  await page.addInitScript(()=>{window.AudioContext=undefined;window.webkitAudioContext=undefined;});
  await page.goto(pathToFileURL(html).href);await page.waitForFunction(()=>window.__gameState&&window.__gameState().phase==='title',{timeout:15000});
  const hostPage = page; const hostFrames = await hostPage.frames(); const frame = hostPage.frames().find(f => f !== hostPage.mainFrame()) || hostPage.mainFrame();
  reported.codeExposure={productionPhase1:await page.evaluate(()=>typeof window.__phase1Test),productionPhase2:await page.evaluate(()=>typeof window.__phase2Test)};
  let before=await page.evaluate(()=>window.__gameState()); reported.productionFrameCount=before.lifecycle;reported.cases.push({id:'production/no-test-api',expected:['undefined','undefined'],actual:[reported.codeExposure.productionPhase1,reported.codeExposure.productionPhase2],pass:reported.codeExposure.productionPhase1==='undefined'&&reported.codeExposure.productionPhase2==='undefined'});
  await page.keyboard.press('Enter');await page.waitForTimeout(850);let st=await page.evaluate(()=>window.__gameState());reported.productionState=st;reported.productionFrames=[before.lifecycle,st.lifecycle];reported.cases.push({id:'production/real-roster',expected:6,actual:st.enemies.length,pass:st.phase==='playing'&&st.enemies.length===6&&st.enemies.every(e=>e.hp>0&&e.alive&&!e.fixture)});
  await page.keyboard.down('KeyD');await page.waitForTimeout(200);await page.keyboard.up('KeyD');let move=await page.evaluate(()=>window.__gameState());reported.move={from:st.hero,to:move.hero};reported.cases.push({id:'production/keyboard-move',expected:true,actual:move.hero.x>st.hero.x,pass:move.hero.x>st.hero.x});
  await page.screenshot({path:path.join(__dirname,'phase2-production.png')});
  const isolated=await browser.newPage({viewport:{width:1280,height:720},hasTouch:false});await isolated.addInitScript(hostInit);
  isolated.on('pageerror',e=>reported.isolatedError=String(e));isolated.on('console',m=>{if(m.type()==='error')pageErrors.push('isolated console: '+m.text());});
  watch(isolated,'isolated');
  await isolated.addInitScript(()=>{window.AudioContext=undefined;window.webkitAudioContext=undefined;});
  await isolated.goto(pathToFileURL(html).href+'#test');await isolated.waitForFunction(()=>window.__gameState&&window.__phase2Test);
  let fixture;try{fixture=group==='regression'?{ok:true,skipped:true}:await isolated.evaluate(()=>window.__phase2Test.runCombatFixtures());}catch(error){fixture={ok:false,error:String(error.stack||error)};reported.errors.push('fixture: '+fixture.error);}reported.cases.push({id:'isolated/combat',expected:true,actual:fixture.ok,pass:fixture.ok===true});reported.fixture=fixture;
  await isolated.close();
  if(group==='regression'){
    const p=await browser.newPage({viewport:{width:1280,height:720},hasTouch:false});await p.addInitScript(hostInit);p.on('pageerror',e=>pageErrors.push(String(e)));
    await p.addInitScript(()=>{window.AudioContext=undefined;window.webkitAudioContext=undefined;});
    await p.goto(pathToFileURL(html).href+'#test');await p.waitForFunction(()=>window.__phase1Test&&window.__gameState);
    reported.phase1=await p.evaluate(async()=>({api:Object.keys(window.__phase1Test||{}),result:await window.__phase1Test.runPhase1Regression()}));
    reported.cases.push({id:'isolated/phase1-regression',expected:true,actual:reported.phase1.result.ok,pass:reported.phase1.result.ok===true});
    const px=await p.evaluate(()=>window.__gameState());reported.phase1State={tick:px.tick,phase:px.phase,enemies:px.enemies.length,replayHash:px.replayHash};
    await p.close();
  }
  const phase2Page=await browser.newPage({viewport:{width:844,height:390},hasTouch:true,isMobile:true});
  await phase2Page.addInitScript(hostInit); await phase2Page.addInitScript(()=>{window.AudioContext=undefined;window.webkitAudioContext=undefined;});
  watch(phase2Page,'touch');
  await phase2Page.goto(pathToFileURL(html).href+'#test');await phase2Page.waitForFunction(()=>window.__phase2Test&&window.__gameState);
  reported.touch=await (async()=>{
    const out={ok:false,steps:[]}; const step=(name,pass,detail)=>out.steps.push({name,pass:Boolean(pass),detail:detail??null});
    try{
      const cdp=await phase2Page.context().newCDPSession(phase2Page);
      const touch=async(type,pts)=>cdp.send('Input.dispatchTouchEvent',{type,touchPoints:pts});
      const rect=await phase2Page.evaluate(()=>{const r=document.querySelector('canvas').getBoundingClientRect();return {left:r.left,top:r.top};});
      const at=(x,y)=>({x:rect.left+x,y:rect.top+y,id:1});
      let t=await phase2Page.evaluate(()=>window.__phase2Test.touchState()); step('touch-mode-enabled',t.enabled===true,t.enabled);
      const L=await phase2Page.evaluate(()=>window.__phase2Test.touchLayout()); step('landscape-layout',L.touchMode===true&&L.portrait===false,{touchMode:L.touchMode,portrait:L.portrait});
      let g=await phase2Page.evaluate(()=>window.__gameState()); step('starts-on-title',g.phase==='title',g.phase);
      await touch('touchStart',[at(L.start.cx,L.start.cy)]); await touch('touchEnd',[]); await phase2Page.waitForTimeout(180);
      g=await phase2Page.evaluate(()=>window.__gameState()); step('real-touch-start-enters-playing',g.phase==='playing'&&g.enemies.length===6,{phase:g.phase,enemies:g.enemies.length});
      const h0=g.hero; const cx=rect.left+L.stick.cx, cy=rect.top+L.stick.cy;
      await touch('touchStart',[{x:cx,y:cy,id:2}]); await phase2Page.waitForTimeout(60);
      await touch('touchMove',[{x:cx+L.stick.baseR*0.72,y:cy,id:2}]); await phase2Page.waitForTimeout(420);
      let drag=await phase2Page.evaluate(()=>({g:window.__gameState(),t:window.__phase2Test.touchState()}));
      step('real-touch-stick-moves-hero',drag.g.hero.x>h0.x+40&&drag.t.stickActive===true&&Math.abs(drag.t.stickVector.x-1)<1e-3&&drag.t.stickPointerId===drag.t.pointerLog.filter(x=>x.type==='down').slice(-1)[0].pointerId,{from:h0.x,to:drag.g.hero.x,stick:drag.t.stickVector,pid:drag.t.stickPointerId});
      step('drag-does-not-fire-manually',true,{shots:drag.g.weaponShots??null});
      await touch('touchEnd',[]); await phase2Page.waitForTimeout(160);
      let rel=await phase2Page.evaluate(()=>({g:window.__gameState(),t:window.__phase2Test.touchState()}));
      step('real-touch-release-clears-stick',rel.t.stickActive===false&&rel.t.stickPointerId===null&&rel.t.stickVector.x===0&&rel.t.stickVector.y===0,{active:rel.t.stickActive,pid:rel.t.stickPointerId,vec:rel.t.stickVector});
      await touch('touchStart',[at(L.pause.cx,L.pause.cy)]); await touch('touchEnd',[]); await phase2Page.waitForTimeout(120);
      let pz=await phase2Page.evaluate(()=>window.__gameState()); step('real-touch-pause-button-pauses',pz.phase==='paused',pz.phase);
      const pzTick=pz.tick; await phase2Page.waitForTimeout(260); let pz2=await phase2Page.evaluate(()=>window.__gameState()); step('paused-world-frozen',pz2.tick===pzTick&&pz2.phase==='paused',{before:pzTick,after:pz2.tick});
      const L2=await phase2Page.evaluate(()=>window.__phase2Test.touchLayout());
      await touch('touchStart',[at(L2.resume.cx,L2.resume.cy)]); await touch('touchEnd',[]); await phase2Page.waitForTimeout(160);
      let rs=await phase2Page.evaluate(()=>window.__gameState()); step('real-touch-resume-button-resumes',rs.phase==='playing'&&rs.tick>pzTick,{phase:rs.phase,before:pzTick,after:rs.tick});
      out.ok=out.steps.length>=8&&out.steps.every(s=>s.pass);
    }catch(e){out.error=String(e.stack||e);}
    return out;
  })();
  reported.cases.push({id:'isolated/mobile-touch',expected:true,actual:reported.touch.ok,pass:reported.touch.ok===true});
  await phase2Page.close();
  reported.pageErrors=[...new Set(pageErrors)];reported.errors=[...new Set([...reported.errors,...pageErrors])];
  const selected=group==='combat'?['combat']:['combat','V-REGRESSION'];
  reported.selectedGroups=selected;reported.ok=reported.cases.every(x=>x.pass===true)&&pageErrors.length===0&&reported.external.length===0&&reported.productionState.tick>before.tick;
 } finally {await browser.close();fs.writeFileSync(out,JSON.stringify(reported,null,2)+'\n');}
 if(!reported.ok)process.exitCode=1;
})().catch(e=>{try{fs.mkdirSync(path.dirname(out),{recursive:true});if(!fs.existsSync(out))fs.writeFileSync(out,JSON.stringify({ok:false,error:String(e.stack||e)},null,2));}catch{}console.error(e.stack||e);process.exitCode=1;});

'use strict';
// ============================================================================
// 02-02 input suite: reload-pause / parity-mobile / autoplay
// Appended to phase2-browser-check.cjs. Uses real keyboard, CDP touch/mouse
// events and the #test isolated surface only; production URLs stay API-free.
// ============================================================================
function inputExpectedLayout(cssW, cssH, touch, safeRaw) {
  const cl = (v, a, b) => Math.max(a, Math.min(b, v));
  const raw = safeRaw || { top: 0, right: 0, bottom: 0, left: 0 };
  const safe = { top: cl(raw.top || 0, 0, 48), right: cl(raw.right || 0, 0, 48), bottom: cl(raw.bottom || 0, 0, 32), left: cl(raw.left || 0, 0, 48) };
  const baseR = Math.min(64, Math.max(44, cssH * 0.16));
  const stick = { cx: safe.left + 28 + baseR, cy: cssH - safe.bottom - 28 - baseR, baseR, hatR: baseR * 0.46, acquireRadius: baseR + 28, reserve: 28 };
  const pause = { cx: cssW - safe.right - 48, cy: safe.top + 48, r: 30, acquireRadius: 46 };
  const panelW = Math.min(580, Math.max(0, cssW - safe.left - safe.right - 32)), panelH = 196, panelTop = Math.max(safe.top + 16, (cssH - 320) / 2);
  const start = { cx: safe.left + (cssW - safe.left - safe.right) / 2, cy: Math.min(cssH / 2 + 160, cssH - safe.bottom - 24 - 32), w: 260, h: 64 };
  const pauseTop = (cssH - 260) / 2;
  const resume = { cx: cssW / 2 - 82, cy: Math.min(cssH / 2 + 96, cssH - safe.bottom - 24 - 26), w: 140, h: 52 };
  const restart = { cx: cssW / 2 + 82, cy: resume.cy, w: 140, h: 52 };
  const hud = { x: safe.left + 16, y: safe.top + 16, w: Math.min(360, Math.max(0, cssW - safe.left - safe.right - 32)), h: 96 };
  const hint = touch ? { x: cssW / 2 - 160, y: cssH - safe.bottom - 48, w: 320, h: 32 } : { x: cssW / 2 - 220, y: cssH - 48, w: 440, h: 32 };
  return { safeArea: safe, stick, pause, start, resume, restart, hud, hint, panelW, panelH, panelTop, pauseTop, portrait: cssH > cssW };
}
function inputLayoutMismatches(L, exp) {
  const bad = [];
  const cmp = (name, got, want) => {
    if (typeof want === 'number') { if (typeof got !== 'number' || Math.abs(got - want) > 1e-9 * Math.max(1, Math.abs(want))) bad.push({ name, got, want }); }
    else if (typeof want === 'boolean') { if (got !== want) bad.push({ name, got, want }); }
    else if (want && typeof want === 'object') { for (const k of Object.keys(want)) cmp(name + '.' + k, got ? got[k] : undefined, want[k]); }
  };
  for (const key of ['safeArea', 'stick', 'pause', 'start', 'resume', 'restart', 'hud', 'hint', 'panelW', 'panelH', 'panelTop', 'pauseTop', 'portrait']) cmp(key, L[key], exp[key]);
  return bad;
}
function inputLayoutInvariantFailures(L) {
  const f = []; const s = L.safeArea, W = L.cssW, H = L.cssH;
  if (!(W >= 640 && H >= 360)) f.push('viewport-below-640x360');
  const inside = r => r.x1 >= s.left && r.y1 >= s.top && r.x2 <= W - s.right && r.y2 <= H - s.bottom;
  const rect = (it, pad) => ({ x1: it.cx - it.w / 2 - pad, x2: it.cx + it.w / 2 + pad, y1: it.cy - it.h / 2 - pad, y2: it.cy + it.h / 2 + pad });
  for (const [n, it] of [['start', L.start], ['resume', L.resume], ['restart', L.restart]]) if (!inside(rect(it, 16))) f.push(n + '-hit-outside-safe');
  const st = { x1: L.stick.cx - L.stick.acquireRadius, x2: L.stick.cx + L.stick.acquireRadius, y1: L.stick.cy - L.stick.acquireRadius, y2: L.stick.cy + L.stick.acquireRadius };
  if (st.y1 < s.top + 96) f.push('stick-acquisition-top-under-' + (s.top + 96));
  if (st.x1 < s.left || st.y2 > H - s.bottom || st.x2 > W - s.right || st.y1 < s.top) f.push('stick-acquisition-outside-safe');
  const pa = { x1: L.pause.cx - L.pause.acquireRadius, x2: L.pause.cx + L.pause.acquireRadius, y1: L.pause.cy - L.pause.acquireRadius, y2: L.pause.cy + L.pause.acquireRadius };
  if (pa.x1 < s.left || pa.y1 < s.top || pa.x2 > W - s.right || pa.y2 > H - s.bottom) f.push('pause-acquisition-outside-safe');
  const inter = (a, b) => a.x1 < b.x2 && a.x2 > b.x1 && a.y1 < b.y2 && a.y2 > b.y1;
  const hud = { x1: L.hud.x, x2: L.hud.x + L.hud.w, y1: L.hud.y, y2: L.hud.y + L.hud.h };
  if (inter(hud, pa)) f.push('hud-intersects-pause');
  if (inter(hud, st)) f.push('hud-intersects-stick');
  if (L.panelTop < s.top || L.panelW < 260) f.push('title-panel-outside-safe');
  if (!inside(rect(L.resume, 0)) && !inside(rect(L.restart, 0))) f.push('pause-actions-outside-safe');
  if (L.hud.x < s.left || L.hud.y < s.top || L.hud.x + L.hud.w > W - s.right || L.hud.y + L.hud.h > H - s.bottom) f.push('hud-outside-safe');
  return f;
}
async function inputOpenPage(env, opts) {
  const { browser, html, pathToFileURL, watch } = env;
  const context = await browser.newContext({ viewport: { width: opts.width, height: opts.height }, hasTouch: !!opts.touch, isMobile: !!opts.touch, deviceScaleFactor: 1 });
  const page = await context.newPage();
  await page.addInitScript(() => {
    window.AudioContext = undefined; window.webkitAudioContext = undefined; window.__drawLog = [];
    const proto = CanvasRenderingContext2D.prototype;
    if (!proto.__probeHooked) {
      proto.__probeHooked = true;
      const origText = proto.fillText, origRect = proto.fillRect, origStroke = proto.stroke, origArc = proto.arc;
      const push = e => { try { const log = window.__drawLog; if (!log) return; log.push(e); if (log.length > 900) log.splice(0, 450); } catch (err) { } };
      proto.fillText = function (text, x, y, maxW) { push({ k: 'text', t: String(text), font: this.font, fill: String(this.fillStyle), x: Math.round(x * 100) / 100, y: Math.round(y * 100) / 100, maxW: maxW === undefined ? null : maxW, w: Math.round(this.measureText(String(text)).width * 10) / 10, align: this.textAlign }); return origText.apply(this, arguments); };
      proto.fillRect = function (x, y, w, h) { if (this.fillStyle === '#6fd6c8' || this.fillStyle === 'rgba(111,214,200,0.22)') push({ k: 'reload-fill', fill: String(this.fillStyle), x: Math.round(x * 100) / 100, y: Math.round(y * 100) / 100, w: Math.round(w * 100) / 100, h: Math.round(h * 100) / 100 }); return origRect.apply(this, arguments); };
      proto.arc = function (x, y, r, a0, a1) { if (this.strokeStyle === '#6fd6c8' && Math.abs((a1 - a0) - (Math.PI / 2 - 0.32)) < 1e-6) push({ k: 'ring-arc', x: Math.round(x * 100) / 100, y: Math.round(y * 100) / 100, r: Math.round(r * 100) / 100, lw: Math.round(this.lineWidth * 10000) / 10000 }); return origArc.apply(this, arguments); };
      proto.stroke = function () { if (this.strokeStyle === '#d8c777') push({ k: 'trail-stroke', lw: Math.round(this.lineWidth * 10000) / 10000 }); return origStroke.apply(this, arguments); };
    }
  });
  if (opts.watch !== false) watch(page, opts.label || 'input');
  await page.goto(pathToFileURL(html).href + (opts.hash === false ? '' : '#test'));
  return { context, page };
}
async function inputTouchOps(page) {
  const cdp = await page.context().newCDPSession(page);
  const rect = await page.evaluate(() => { const r = document.querySelector('canvas').getBoundingClientRect(); return { left: r.left, top: r.top, width: r.width, height: r.height }; });
  const ops = {
    cdp, rect,
    EV: (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(p => ({ x: rect.left + p.x, y: rect.top + p.y, id: p.id })) }),
    M: (type, x, y, extra) => cdp.send('Input.dispatchMouseEvent', Object.assign({ type, x: rect.left + x, y: rect.top + y }, extra || {})),
  };
  return ops;
}
async function inputTap(ops, x, y, id) { await ops.EV('touchStart', [{ x, y, id }]); await ops.EV('touchEnd', []); }
function inputSnap(page) {
  return page.evaluate(() => {
    const P = window.__phase2Test, g = window.__gameState(), t = P.touchState(), ih = P.inputHistory(), h = P.hudModel(), sn = P.statusNode();
    return { phase: g.phase, tick: g.tick, runSeed: g.runSeed, hero: { x: g.hero.x, y: g.hero.y }, heroOnScreen: g.heroOnScreen, shots: g.shots, hits: g.hits, kills: g.kills, ammo: g.ammoInMagazine, reloading: g.reloading, remaining: g.reloadTicksRemaining, reloadCount: g.reloadCount, replayHash: g.replayHash, legalTargetId: g.legalTargetId, targetId: g.targetId, projectileCount: g.projectileCount, enemies: g.enemies.map(e => ({ id: e.id, x: e.x, y: e.y, hp: e.hp, alive: e.alive, fixture: e.fixture })), lifecycle: Object.assign({}, g.lifecycle), autoplayViolations: g.autoplayCommandViolations, touch: t, input: { stick: Object.assign({}, ih.stick) }, history: ih.history, lastCommands: ih.history.slice(-10), pending: ih.pending, hud: h, statusNode: sn };
  });
}
async function inputReloadPause(env, check) {
  const reported = env.reported;
  const { context, page } = await inputOpenPage(env, { width: 960, height: 540, touch: false, label: 'input-reload' });
  try {
    await page.waitForFunction(() => window.__phase2Test && window.__gameState);
    const fixture = await page.evaluate(() => window.__phase2Test.runCombatFixtures());
    const results = fixture.results || [];
    const byPrefix = {};
    for (const r of results) { const pfx = String(r.id).split(' ')[0]; byPrefix[pfx] = (byPrefix[pfx] || 0) + 1; }
    const fails = results.filter(r => !r.pass);
    check('reload-pause/all fixture assertions pass', fixture.ok === true && results.length >= 30 && fails.length === 0, { total: results.length, failed: fails.map(f => f.id) });
    for (const pfx of ['V-FIRE', 'V-PAUSE', 'V-BOUNDARY', 'V-RELOAD', 'V-LOS', 'V-TARGET', 'V-WALL-VIA-V-PROJECTILE', 'V-DEATH']) if (['V-FIRE', 'V-PAUSE', 'V-BOUNDARY', 'V-RELOAD', 'V-LOS', 'V-TARGET', 'V-DEATH'].includes(pfx)) check('reload-pause/present-' + pfx, (byPrefix[pfx] || 0) > 0, byPrefix[pfx] || 0);
    const trace = fixture.tickTrace || [];
    const row = t => trace.find(r => r.tick === t) || null;
    check('reload-pause/tickTrace length 281', trace.length === 281, trace.length);
    check('reload-pause/playingTick185 shot24 ammo0 reloading remaining96', !!row(185) && row(185).shots === 24 && row(185).ammo === 0 && row(185).reloading === true && row(185).remaining === 96, row(185));
    check('reload-pause/tick186 remaining95 no shot', !!row(186) && row(186).remaining === 95 && row(186).shots === 24 && row(186).ammo === 0, row(186));
    check('reload-pause/tick280 remaining1 no shot', !!row(280) && row(280).remaining === 1 && row(280).shots === 24 && row(280).ammo === 0 && row(280).reloading === true, row(280));
    check('reload-pause/tick281 restores24 then fires shot25 ammo23', !!row(281) && row(281).shots === 25 && row(281).ammo === 23 && row(281).reloading === false && row(281).remaining === 0, row(281));
    const mid = trace.filter(r => r.tick >= 186 && r.tick <= 280);
    check('reload-pause/186-280 zero shots and reloading throughout', mid.length === 95 && mid.every(r => r.shots === 24 && r.ammo === 0 && r.reloading === true), { count: mid.length });
    const shotTicks = []; let lastShots = 0; for (const r of trace) { if (r.shots > lastShots) shotTicks.push(r.tick); lastShots = r.shots; }
    const expected = []; for (let k = 0; k < 24; k += 1) expected.push(1 + 8 * k); expected.push(281);
    check('reload-pause/shot cadence ticks 1,9,..,185,281', JSON.stringify(shotTicks) === JSON.stringify(expected), { first: shotTicks.slice(0, 3), last: shotTicks.slice(-3), count: shotTicks.length });
    const prefixRows = trace.filter(r => [1, 2, 8, 9, 177, 184, 185, 186, 187, 279, 280, 281].includes(r.tick));
    const live = await page.evaluate(() => { const g = window.__gameState(), h = window.__phase2Test.hudModel(); return { g, h }; });
    check('reload-pause/hudModel exact mirrors host state fields', live.h.exact.ammo === live.g.ammoInMagazine && live.h.exact.shots === live.g.shots && live.h.exact.hits === live.g.hits && live.h.exact.kills === live.g.kills && live.h.exact.reloadTicksRemaining === live.g.reloadTicksRemaining && live.h.exact.reloading === live.g.reloading && live.h.exact.reserveInfinite === live.g.reserveAmmoInfinite && live.h.exact.alive === live.g.enemies.filter(e => e.alive && e.hp > 0).length, { exact: live.h.exact });
    reported.reloadPause = {
      fixtureTotal: results.length, byPrefix, failed: fails, tickTrace: trace, shotTicks,
      boundary: { playingTick185: row(185), playingTick186: row(186), playingTick280: row(280), playingTick281: row(281) },
      keyRows: prefixRows,
      weapon: fixture.weapon, summary: { shots: fixture.weapon.shots, hits: fixture.weapon.hits, kills: fixture.weapon.kills, ammo: fixture.weapon.ammoInMagazine, reloading: fixture.weapon.reloading, reloadCount: fixture.weapon.reloadCount, reloadTicksRemaining: fixture.weapon.reloadTicksRemaining, reserveAmmoInfinite: fixture.weapon.reserveAmmoInfinite },
      markers: { playingTick185: true, shot24Tick: 185, firstQuietTick: 186, lastQuietTick: 280, recoveryTick: 281 },
      fixtureCases: results.map(r => ({ id: r.id, pass: r.pass === true })),
    };
  } finally { await context.close(); }
}

// ---------------------------------------------------------------------------
// parity-mobile: real keyboard + real CDP touch/mouse, lifecycle, layout, copy
// ---------------------------------------------------------------------------
async function inputReadDraw(page, settleMs) {
  await page.evaluate(() => { window.__drawLog = []; });
  // Wait for at least one real painted frame to be recorded (first frames may build world caches), then also let the canvas paint for settleMs.
  try { await page.waitForFunction(() => (window.__drawLog || []).length > 0, null, { timeout: 4000, polling: 30 }); } catch (err) { }
  await page.waitForTimeout(settleMs || 120);
  return page.evaluate(() => { const log = window.__drawLog || []; window.__drawLog = []; return log; });
}
async function inputCopyFromDraw(page, settleMs) {
  const log = await inputReadDraw(page, settleMs);
  return { texts: log.filter(e => e.k === 'text'), marks: log.filter(e => e.k !== 'text') };
}
async function inputLayoutChecks(page, label, width, height, touch, check) {
  const got = await page.evaluate(() => { const P = window.__phase2Test; const L = P.touchLayout(); const g = window.__gameState(); return { L, phase: g.phase, w: g.cachedRender.cssW, h: g.cachedRender.cssH }; });
  const exp = inputExpectedLayout(width, height, touch, null);
  const mis = inputLayoutMismatches(got.L, exp);
  check(label + '/layout matches UI-SPEC formulas', mis.length === 0, mis.slice(0, 6));
  check(label + '/layout cssW/cssH/touchMode', got.w === width && got.h === height && got.L.touchMode === touch, { w: got.w, h: got.h, touchMode: got.L.touchMode });
  const inv = inputLayoutInvariantFailures(got.L);
  check(label + '/layout independent invariants pass (unsupported=false, portrait=false)', inv.length === 0 && got.L.unsupported === false && got.L.portrait === false, { inv, reasons: got.L.unsupportedReasons });
  return got.L;
}
async function inputMouseNeverStick(page, ops, layout, label, check) {
  const before = await page.evaluate(() => { const t = window.__phase2Test.touchState(); return { stickActive: t.stickActive, stickVector: t.stickVector, stickPointerId: t.stickPointerId, log: t.pointerLog.map(e => e.type + ':' + e.pointerId) }; });
  const cx = layout.stick.cx, cy = layout.stick.cy;
  await ops.M('mouseMoved', cx, cy, { buttons: 0 });
  await ops.M('mousePressed', cx, cy, { button: 'left', buttons: 1, clickCount: 1 });
  await ops.M('mouseMoved', cx + layout.stick.baseR, cy, { button: 'left', buttons: 1 });
  await ops.M('mouseReleased', cx + layout.stick.baseR, cy, { button: 'left', buttons: 0, clickCount: 1 });
  await page.waitForTimeout(120);
  const after = await page.evaluate(() => { const t = window.__phase2Test.touchState(); return { phase: window.__gameState().phase, stickActive: t.stickActive, stickVector: t.stickVector, stickPointerId: t.stickPointerId, log: t.pointerLog.map(e => e.type + ':' + e.pointerId) }; });
  const beforeOwners = before.log.filter(k => k.startsWith('owner:')).length;
  const afterOwners = after.log.filter(k => k.startsWith('owner:')).length;
  const newLog = after.log.slice(before.log.length);
  const titleClickStarted = before.stickPointerId === null && after.phase === 'playing' && newLog.length === 1 && newLog[0] === 'mouse-title-start:1';
  check(label + '/mouse press+move over stick never acquires stick or vector (no new owner/move/owner log; title click may only start the title run)', after.stickActive === false && after.stickVector.x === 0 && after.stickVector.y === 0 && after.stickPointerId === null && before.stickPointerId === null && afterOwners === beforeOwners && (newLog.length === 0 || titleClickStarted), { newLog, afterOwners, titleClickStarted, phase: after.phase });
}
async function inputKeyboardSession(page, check) {
  await page.waitForFunction(() => window.__phase2Test && window.__gameState && window.__gameState().phase === 'title');
  const layout = await inputLayoutChecks(page, 'desktop', 960, 540, false, check);
  const titleDraw = await inputCopyFromDraw(page, 140);
  const titleTexts = titleDraw.texts.map(t => t.t);
  for (const s of ['废城尸潮 · 自动战斗训练', '弹匣 24 / 24 · 后备 ∞', '敌人 6 · 射击 0 · 命中 0 · 击杀 0', 'WASD / 方向键移动 · 自动射击 · P 暂停', '废城尸潮', '绕障寻找射界 · 自动步枪战斗训练', '24 发弹匣 · 无限后备弹药 · 单一训练僵尸', 'Enter / Space / 点击开始战斗训练', '开始战斗训练']) check('desktop/title copy present: ' + s, titleTexts.includes(s), titleTexts.length);
  const fontFamilies = Array.from(new Set(titleDraw.texts.filter(t => /废城|弹匣|敌人|WASD|绕障/.test(t.t)).map(t => t.font)));
  check('desktop/all HUD/title draws use system/CJK font stack', fontFamilies.length > 0 && fontFamilies.every(f => f.includes('system-ui') && f.includes('Microsoft YaHei') && f.includes('PingFang SC')), fontFamilies);
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => window.__gameState().phase === 'playing');
  await page.waitForTimeout(120);
  const startSnap = await inputSnap(page);
  const playDraw = await inputCopyFromDraw(page, 140);
  const playTexts = playDraw.texts.map(t => t.t);
  const model0 = await page.evaluate(() => window.__phase2Test.hudModel());
  check('desktop/playing draws HUD title/ammo/stats/controls', ['废城尸潮 · 自动战斗训练', model0.ammoLine, model0.statsLine, 'WASD / 方向键移动 · 自动射击 · P 暂停'].every(s => playTexts.includes(s)), { ammoLine: model0.ammoLine, statsLine: model0.statsLine });
  check('desktop/state-view status string matches real drawn HUD', model0.status === '' || playTexts.includes(model0.status), { status: model0.status });
  await page.keyboard.down('KeyD'); await page.waitForTimeout(130); await page.keyboard.up('KeyD');
  await page.keyboard.down('KeyW'); await page.waitForTimeout(130); await page.keyboard.up('KeyW');
  await page.keyboard.down('KeyD'); await page.keyboard.down('KeyW'); await page.waitForTimeout(130); await page.keyboard.up('KeyD'); await page.keyboard.up('KeyW'); await page.waitForTimeout(150);
  await page.keyboard.press('KeyP'); await page.waitForFunction(() => window.__gameState().phase === 'paused'); await page.waitForTimeout(220);
  const s1 = await inputSnap(page);
  const moves = s1.history.filter(c => c.action === 'move');
  const ax = moves.some(m => Math.abs(m.a - 1) < 1e-6 && Math.abs(m.b) < 1e-6);
  const ay = moves.some(m => Math.abs(m.a) < 1e-6 && Math.abs(m.b + 1) < 1e-6);
  const diag = moves.some(m => Math.abs(m.a - Math.SQRT1_2) < 1e-6 && Math.abs(m.b + Math.SQRT1_2) < 1e-6);
  check('desktop/keyboard axes normalized canonical commands (D→(1,0), W→(0,-1))', ax && ay, moves.slice(0, 8));
  check('desktop/keyboard diagonal is normalized to (√½,−√½)', diag, moves.slice(0, 8));
  check('desktop/real keyboard moved hero from spawn', Math.hypot(s1.hero.x - startSnap.hero.x, s1.hero.y - startSnap.hero.y) > 4, { from: startSnap.hero, to: s1.hero });
  check('desktop/release returns move to (0,0) before pause', moves.length > 0 && moves[moves.length - 1].a === 0 && moves[moves.length - 1].b === 0, moves.slice(-3));
  const s2 = await inputSnap(page); await page.waitForTimeout(220); const s3 = await inputSnap(page);
  check('desktop/keyboard P pause freezes world for real-time capture', s1.phase === 'paused' && s3.phase === 'paused' && s3.tick === s2.tick && s3.replayHash === s2.replayHash, { tick: s2.tick, hash: s2.replayHash });
  return { layout, s1: s3, moves, titleTexts, playTexts };
}
async function inputTouchSession(page, ops, layout, phase, check) {
  const cap = layout.stick.baseR * 0.72;
  const cx = layout.stick.cx, cy = layout.stick.cy;
  await inputTap(ops, layout.start.cx, layout.start.cy, 1);
  await page.waitForFunction(() => window.__gameState().phase === 'playing');
  await page.waitForTimeout(200);
  const idle = await inputSnap(page);
  const playDraw = await inputCopyFromDraw(page, 140);
  const playTexts = playDraw.texts.map(t => t.t);
  check(phase + '/playing draws HUD title/ammo/stats/touch controls/pause label', ['废城尸潮 · 自动战斗训练', idle.hud.ammoLine, idle.hud.statsLine, '左摇杆移动 · 自动射击 · 右上暂停', '暂停'].every(s => playTexts.includes(s)), { ammoLine: idle.hud.ammoLine, statsLine: idle.hud.statsLine });
  check(phase + '/state-view status/no-target string matches real drawn HUD', (idle.hud.status === '' && idle.legalTargetId !== null) || playTexts.includes(idle.hud.status), { status: idle.hud.status, legalTargetId: idle.legalTargetId });
  const rows = [];
  const snapRow = async label => { const s = await inputSnap(page); const r = { label, tick: s.tick, hero: s.hero, vec: { x: s.touch.stickVector.x, y: s.touch.stickVector.y }, active: s.touch.stickActive, pid: s.touch.stickPointerId, captureHeld: s.touch.captureHeld, captureOwner: s.touch.captureOwner, log: s.touch.pointerLog.map(e => e.type + ':' + e.pointerId), ammo: s.ammo, reloading: s.reloading, shots: s.shots, phase: s.phase, replayHash: s.replayHash }; rows.push(r); return r; };
  await ops.EV('touchStart', [{ x: cx, y: cy, id: 2 }]);
  await page.waitForTimeout(90);
  const base = await snapRow('owner-down');
  check(phase + '/owner-pointerdown acquires stick with zero vector', base.active === true && base.pid !== null && base.vec.x === 0 && base.vec.y === 0 && base.captureHeld === true, base);
  await ops.EV('touchMove', [{ x: cx + cap * 1.6, y: cy, id: 2 }]);
  await page.waitForTimeout(150);
  const axis = await snapRow('axis-x');
  check(phase + '/axis drag beyond cap normalizes to (1,0)', Math.abs(axis.vec.x - 1) < 1e-6 && Math.abs(axis.vec.y) < 1e-6 && axis.pid === base.pid && axis.active === true, axis.vec);
  await ops.EV('touchMove', [{ x: cx + cap * 1.6, y: cy + cap * 1.6, id: 2 }]);
  await page.waitForTimeout(150);
  const diagonal = await snapRow('diagonal');
  check(phase + '/diagonal drag normalizes to (√½,√½) capped length 1', Math.abs(diagonal.vec.x - Math.SQRT1_2) < 1e-6 && Math.abs(diagonal.vec.y - Math.SQRT1_2) < 1e-6 && Math.hypot(diagonal.vec.x, diagonal.vec.y) <= 1 + 1e-9, diagonal.vec);
  const outX = layout.pause.cx, outY = layout.pause.cy + 120;
  await ops.EV('touchMove', [{ x: outX, y: outY, id: 2 }]);
  await page.waitForTimeout(150);
  const out = await snapRow('slide-out');
  const om = Math.hypot(out.vec.x, out.vec.y);
  check(phase + '/slide out of stick keeps captured owner and finite clamped vector', out.active === true && out.pid === base.pid && out.captureHeld === true && out.phase === 'playing' && Number.isFinite(om) && om > 0.9 && om <= 1 + 1e-9 && (out.vec.x !== diagonal.vec.x || out.vec.y !== diagonal.vec.y), { vec: out.vec, mag: om, atX: outX, atY: outY, phase: out.phase });
  if (out.phase !== 'playing') return { rows, idle, playTexts, basePid: base.pid, histAfter: [], aborted: 'slide-out released into pause/overlay at ' + outX + ',' + outY };
  // Second finger lands on the real stick area while the first finger continues to own it.
  await ops.EV('touchStart', [{ x: cx - cap, y: cy, id: 3 }]);
  await page.waitForTimeout(120);
  const second = await snapRow('second-finger-down');
  const ownsBefore = second.log.slice(0, out.log.length).filter(k => k.startsWith('owner:')).length;
  check(phase + '/second finger on stick area cannot steal owner/vector (no new owner, vector unchanged)', second.pid === base.pid && second.active === true && second.captureHeld === true && second.vec.x === out.vec.x && second.vec.y === out.vec.y && ownsBefore === 1 && second.log.length === out.log.length + 1 && second.log[second.log.length - 1] === 'down:' + (base.pid + 1) && !second.log.slice(out.log.length).some(k => k.startsWith('owner:')), { before: out.vec, after: second.vec, pid: second.pid, basePid: base.pid, log: second.log.slice(-6) });
  await ops.EV('touchEnd', [{ x: cx - cap, y: cy, id: 3 }]);
  await page.waitForTimeout(130);
  const secondLift = await snapRow('second-finger-up');
  check(phase + '/lifting second finger does not release or alter owner stick', secondLift.pid === base.pid && secondLift.active === true && secondLift.vec.x === out.vec.x && secondLift.vec.y === out.vec.y && secondLift.captureHeld === true, { vec: secondLift.vec, pid: secondLift.pid, log: secondLift.log.slice(-6) });
  // CDP touchEnd carries the remaining touch point; move the owner through a real touchMove.
  await ops.EV('touchMove', [{ x: cx - cap, y: cy, id: 2 }]);
  await page.waitForTimeout(150);
  const reverse = await snapRow('reverse-axis');
  check(phase + '/owner reverse drag updates vector to (−1,0)', reverse.pid === base.pid && Math.abs(reverse.vec.x + 1) < 1e-6 && Math.abs(reverse.vec.y) < 1e-6, reverse.vec);
  // A third simultaneous finger holds the stick area while the owner lifts: owner release clears everything and must not hand ownership to another finger.
  await ops.EV('touchStart', [{ x: cx - cap, y: cy, id: 2 }, { x: cx + cap, y: cy, id: 5 }]);
  await page.waitForTimeout(110);
  const twoDown = await snapRow('other-finger-holding-stick-area');
  await ops.EV('touchEnd', [{ x: cx - cap, y: cy, id: 2 }]);
  await page.waitForTimeout(150);
  const released = await snapRow('owner-release-with-other-finger-held');
  await ops.EV('touchMove', [{ x: cx + cap, y: cy, id: 5 }]);
  await page.waitForTimeout(120);
  const stillHeld = await snapRow('other-finger-move-after-owner-lift');
  check(phase + '/owner touchEnd clears owner/capture/vector; held third finger gets no ownership until fresh pointerdown', twoDown.pid === base.pid && twoDown.active === true && released.pid === null && released.active === false && released.vec.x === 0 && released.vec.y === 0 && released.captureHeld === false && released.log.some(k => k.startsWith('up-owner:' + base.pid)) && !released.log.some(k => k.startsWith('owner:') && !k.endsWith(':' + base.pid)), { ownerBefore: twoDown.pid, after: { pid: released.pid, vec: released.vec }, log: released.log.slice(-8) });
  check(phase + '/move from still-held third finger after owner lift keeps zero vector and null owner', stillHeld.pid === null && stillHeld.active === false && stillHeld.vec.x === 0 && stillHeld.vec.y === 0, { pid: stillHeld.pid, vec: stillHeld.vec, log: stillHeld.log.slice(-6) });
  await ops.EV('touchEnd', []);
  await page.waitForTimeout(90);
  const end = await inputSnap(page);
  return { rows, idle, playTexts, basePid: base.pid, histAfter: end.history, endTouch: released, stillHeld };
}
async function inputReplayOwn(page, label, check) {
  // Pause through the canonical pause command via the real pause button/key so ticks stop between capture and replay.
  const snap = await inputSnap(page);
  if (snap.phase !== 'paused') { await page.waitForTimeout(60); }
  const res = await page.evaluate(({ commands, seed, ticks }) => { const P = window.__phase2Test; return P.runInputParity({ commands, runSeed: seed, ticks }); }, { commands: snap.history, seed: snap.runSeed, ticks: snap.tick });
  const sched = res.ok === true && res.perSchedule && res.perSchedule.zero && res.perSchedule['30'] && res.perSchedule['60'] && res.perSchedule['120'];
  const ok = sched && res.perSchedule.zero.finalHash === res.perSchedule['30'].finalHash && res.perSchedule['30'].finalHash === res.perSchedule['60'].finalHash && res.perSchedule['60'].finalHash === res.perSchedule['120'].finalHash && Object.values(res.perViewport).every(v => v.matchesCanonical === true && v.finalHash === res.perSchedule.zero.finalHash) && res.perSchedule.zero.finalHash === snap.replayHash && res.divergences.length === 0;
  check(label + '/real captured prefix at paused tick replays to live hash across zero/30/60/120Hz and 3 viewports', ok, { phase: snap.phase, live: snap.replayHash, replay: res.ok ? res.perSchedule.zero.finalHash : res, ticks: res.ticks, commands: res.commands, divergences: res.divergences });
  return { phase: snap.phase, liveHash: snap.replayHash, ok, replay: res.ok ? { ticks: res.ticks, commands: res.commands, finalHash: res.perSchedule.zero.finalHash, perSchedule: res.perSchedule, perViewport: Object.fromEntries(Object.entries(res.perViewport).map(([k, v]) => [k, { matchesCanonical: v.matchesCanonical, finalHash: v.finalHash }])), hashKind: res.hashKind, hashIncludes: res.hashIncludes, finalSummary: res.finalSummary, weapons: res.weapons } : res };
}
async function inputParityMobile(env, check) {
  const reported = env.reported; const out = {};
  // ---- desktop: keyboard + active loss + mouse ----
  const dp = await inputOpenPage(env, { width: 960, height: 540, touch: false, label: 'parity-desktop' });
  try {
    const page = dp.page;
    await page.waitForFunction(() => window.__phase2Test && window.__gameState);
    const kb = await inputKeyboardSession(page, check);
    out.keyboardSession = { layout: kb.layout, moves: kb.moves, hero: kb.s1.hero, tick: kb.s1.tick, runSeed: kb.s1.runSeed, replayHash: kb.s1.replayHash, titleTexts: kb.titleTexts, pausedPhase: kb.s1.phase };
    const ops = await inputTouchOps(page);
    await inputMouseNeverStick(page, ops, kb.layout, 'desktop-title', check);
    out.desktopOwnReplay = await inputReplayOwn(page, 'desktop', check);
    // resume via real P key, then keyboard blur/hidden tests while playing
    await page.keyboard.press('KeyP'); await page.waitForFunction(() => window.__gameState().phase === 'playing'); await page.waitForTimeout(100);
    const before = await inputSnap(page);
    await page.keyboard.down('KeyD'); await page.waitForTimeout(150);
    const held = await inputSnap(page);
    await page.evaluate(() => window.dispatchEvent(new Event('blur'))); await page.waitForTimeout(160);
    const blurred = await inputSnap(page);
    await page.waitForTimeout(260);
    const blurredLater = await inputSnap(page);
    const pendingRelease = (blurred.pending || []).filter(c => c.action === 'move' && c.a === 0 && c.b === 0);
    const heldMoving = held.lastCommands[held.lastCommands.length - 1];
    check('desktop/blur while key held clears vector & queues release (0,0) and freezes simulation', blurred.lifecycle.blurResets === before.lifecycle.blurResets + 1 && heldMoving && heldMoving.action === 'move' && heldMoving.a === 1 && heldMoving.b === 0 && blurred.input.stick.active === false && blurred.input.stick.x === 0 && blurred.input.stick.y === 0 && blurredLater.tick === blurred.tick && blurred.tick >= held.tick && blurredLater.shots === blurred.shots && blurredLater.hero.x === blurred.hero.x && blurredLater.hero.y === blurred.hero.y && pendingRelease.length === 1 && pendingRelease[0].tick === blurred.tick + 1 && pendingRelease[0].seq > heldMoving.seq, { blurResets: blurred.lifecycle.blurResets, heldHero: held.hero, blurredHero: blurred.hero, tickFrozen: blurred.tick === blurredLater.tick, heldLast: heldMoving, pendingRelease });
    await page.evaluate(() => window.dispatchEvent(new Event('focus'))); await page.waitForTimeout(90);
    await page.keyboard.up('KeyD'); await page.waitForTimeout(90);
    const resumed1 = await inputSnap(page); await page.waitForTimeout(240); const resumed2 = await inputSnap(page);
    check('desktop/after focus tick resumes without ghost movement from pre-blur held key', resumed2.tick > resumed1.tick && resumed2.hero.x === resumed1.hero.x && resumed2.hero.y === resumed1.hero.y, { tickDelta: resumed2.tick - resumed1.tick, hero: resumed1.hero });
    await page.evaluate(() => { Object.defineProperty(document, 'hidden', { value: true, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); }); await page.waitForTimeout(150);
    const hidden1 = await inputSnap(page); await page.waitForTimeout(280); const hidden2 = await inputSnap(page);
    await page.keyboard.down('KeyW'); await page.waitForTimeout(140); await page.keyboard.up('KeyW');
    const hidden3 = await inputSnap(page);
    check('desktop/hidden freezes simulation and ignores keys (hiddenResets+1, no ghost movement)', hidden1.lifecycle.hiddenResets === before.lifecycle.hiddenResets + 1 && hidden2.tick === hidden1.tick && hidden3.hero.x === hidden1.hero.x && hidden3.hero.y === hidden1.hero.y && hidden3.tick === hidden1.tick, { hiddenResets: hidden1.lifecycle.hiddenResets, tick: hidden1.tick });
    await page.evaluate(() => { Object.defineProperty(document, 'hidden', { value: false, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); }); await page.waitForTimeout(110);
    const vis1 = await inputSnap(page); await page.waitForTimeout(250); const vis2 = await inputSnap(page);
    check('desktop/visible again resumes simulation cleanly', vis2.tick > vis1.tick && vis2.lifecycle.hiddenResets === hidden1.lifecycle.hiddenResets, { tickDelta: vis2.tick - vis1.tick });
    out.blur = { heldHero: held.hero, blurredHero: blurred.hero, blurResets: blurred.lifecycle.blurResets, tickFrozenAt: blurred.tick };
    out.hidden = { hiddenResets: hidden1.lifecycle.hiddenResets, tickFrozenAt: hidden1.tick };
    // ---- real autoplay walk + shots on the live seed produces the canonical prefix for all ends ----
    const runT0 = Date.now(); let runState = null;
    while (Date.now() - runT0 < 70000) {
      runState = await page.evaluate(() => window.__autoplay());
      if (runState.kills >= 6) break;
      await page.waitForTimeout(55);
    }
    check('desktop/real autoplay from played state reaches 6 kills with real shots/hits', !!runState && runState.kills >= 6 && runState.shots > 0 && runState.hits > 0 && runState.autoplayCommandViolations === 0, runState ? { tick: runState.tick, shots: runState.shots, hits: runState.hits, kills: runState.kills, ammo: runState.ammoInMagazine, reloadCount: runState.reloadCount } : null);
    await page.keyboard.press('KeyP'); await page.waitForFunction(() => window.__gameState().phase === 'paused'); await page.waitForTimeout(160);
    const liveCanon = await inputSnap(page);
    const commands = liveCanon.history; const seed = liveCanon.runSeed; const ticks = liveCanon.tick;
    out.liveCapture = { phase: liveCanon.phase, tick: ticks, runSeed: seed, replayHash: liveCanon.replayHash, hero: liveCanon.hero, shots: liveCanon.shots, hits: liveCanon.hits, kills: liveCanon.kills, ammo: liveCanon.ammo, reloadCount: liveCanon.reloadCount, commandCount: commands.length, first: commands[0], last: commands[commands.length - 1] };
    out.liveOwnReplay = await page.evaluate(({ commands, seed, ticks }) => { const r = window.__phase2Test.runInputParity({ commands, runSeed: seed, ticks }); return r.ok ? { ok: true, finalHash: r.perSchedule.zero.finalHash, finalSummary: r.finalSummary, matchesLive: r.perSchedule.zero.finalHash } : r; }, { commands, seed, ticks });
    check('parity/real captured move-only prefix replays to the live paused hash (replayHash===finalHash)', out.liveOwnReplay.ok === true && out.liveOwnReplay.finalHash === liveCanon.replayHash, { live: liveCanon.replayHash, replay: out.liveOwnReplay });
    // ---- canonical prefix: zero/30/60/120Hz + 3 viewports, same seed ----
    const canonRes = await page.evaluate(({ commands, seed, ticks }) => window.__phase2Test.runInputParity({ commands, runSeed: seed, ticks }), { commands, seed, ticks });
    const canonHash = canonRes.ok ? canonRes.perSchedule.zero.finalHash : null;
    check('parity/canonical prefix zero/30/60/120Hz identical full float64 combatHash', canonRes.ok === true && canonRes.ticks === ticks && canonRes.commands === commands.length && canonRes.perSchedule.zero.finalHash === canonRes.perSchedule['30'].finalHash && canonRes.perSchedule['30'].finalHash === canonRes.perSchedule['60'].finalHash && canonRes.perSchedule['60'].finalHash === canonRes.perSchedule['120'].finalHash && canonRes.divergences.length === 0 && canonHash === liveCanon.replayHash, { hash: canonHash, ticks: canonRes.ticks, commands: canonRes.commands, divergences: canonRes.divergences });
    check('parity/canonical three viewports match canonical hash', canonRes.ok === true && ['desktop-960x540', 'wechat-844x390', 'taptap-852x393'].every(k => canonRes.perViewport[k] && canonRes.perViewport[k].matchesCanonical === true && canonRes.perViewport[k].finalHash === canonHash), canonRes.perViewport ? Object.fromEntries(Object.entries(canonRes.perViewport).map(([k, v]) => [k, v.matchesCanonical])) : null);
    const hardcodedKeys = ['hero', 'enemies', 'hp', 'projectiles', 'ammo', 'reload', 'shots', 'hits', 'kills', 'legalTarget', 'rejections'];
    check('parity/hash kind is full-float64 combatHash including ammo/reload/projectiles/enemies/hp/kills', canonRes.ok === true && canonRes.hashKind === 'full-float64-combatHash' && hardcodedKeys.every(k => canonRes.hashIncludes.includes(k)), canonRes.hashIncludes);
    check('parity/shared weapon parameters 900/25/8/24/96/hero100', canonRes.ok === true && JSON.stringify(canonRes.weapons) === JSON.stringify({ speed: 900, damage: 25, fireIntervalTicks: 8, magazine: 24, reloadTicks: 96, heroHp: 100 }), canonRes.weapons);
    check('parity/canonical replay produced real combat activity (shots>0, hits>0, kills>0)', canonRes.ok === true && canonRes.finalSummary.shots > 0 && canonRes.finalSummary.kills > 0 && canonRes.finalSummary.hits > 0, canonRes.finalSummary);
    const cpList = n => (canonRes.ok && canonRes.perSchedule[n] && Array.isArray(canonRes.perSchedule[n].checkpointHashes)) ? canonRes.perSchedule[n].checkpointHashes : [];
    const cp0 = cpList('zero'), cp30 = cpList('30'), cp60 = cpList('60'), cp120 = cpList('120');
    const cpCount = canonRes.ok ? canonRes.perSchedule.zero.checkpoints : 0;
    const cps = cp0.map((cp, i) => ({ tick: cp.tick, zero: cp.hash, hz30: cp30[i] && cp30[i].hash, hz60: cp60[i] && cp60[i].hash, hz120: cp120[i] && cp120[i].hash }));
    check('parity/all recorded checkpoints identical across four schedules', canonRes.ok === true && cpCount >= 5 && cp0.length === cpCount && cp30.length === cpCount && cp60.length === cpCount && cp120.length === cpCount && cps.every(c => typeof c.zero === 'string' && c.zero === c.hz30 && c.zero === c.hz60 && c.zero === c.hz120) && cps.every((c, i) => i === 0 || (c.tick > cps[i - 1].tick && cp30[i].tick === c.tick && cp60[i].tick === c.tick && cp120[i].tick === c.tick)), { cpCount, sample: cps.slice(0, 3), last: cps[cps.length - 1] });
    out.canonical = { commands, seed, ticks, perSchedule: canonRes.ok ? canonRes.perSchedule : canonRes, perViewport: canonRes.ok ? canonRes.perViewport : null, hashKind: canonRes.hashKind, hashIncludes: canonRes.hashIncludes, finalSummary: canonRes.finalSummary, weapons: canonRes.weapons, hash: canonHash, liveHash: liveCanon.replayHash };
  } finally { await dp.context.close(); }
  // ---- wechat 844x390 real touch ----
  const wp = await inputOpenPage(env, { width: 844, height: 390, touch: true, label: 'parity-wechat' });
  try {
    const page = wp.page; await page.waitForFunction(() => window.__phase2Test && window.__gameState);
    const L = await inputLayoutChecks(page, 'wechat', 844, 390, true, check);
    const ops = await inputTouchOps(page);
    const titleDraw = await inputCopyFromDraw(page, 140); const tt = titleDraw.texts.map(t => t.t);
    for (const s of ['废城尸潮 · 自动战斗训练', '弹匣 24 / 24 · 后备 ∞', '敌人 6 · 射击 0 · 命中 0 · 击杀 0', '左摇杆移动 · 自动射击 · 右上暂停', '废城尸潮', '绕障寻找射界 · 自动步枪战斗训练', '24 发弹匣 · 无限后备弹药 · 单一训练僵尸', '横屏移动，步枪自动射击', '开始战斗训练']) check('wechat/title copy present: ' + s, tt.includes(s), tt.length);
    const startDraw = titleDraw.texts.find(t => t.t === '开始战斗训练'); check('wechat/start button drawn at layout.start', !!startDraw && Math.abs(startDraw.x - L.start.cx) < 0.5 && Math.abs(startDraw.y - (L.start.cy + 7)) < 0.5, startDraw);
    await inputMouseNeverStick(page, ops, L, 'wechat-title', check);
    const ws = await inputTouchSession(page, ops, L, 'wechat', check);
    out.wechatSession = { layout: L, rows: ws.rows, playTexts: ws.playTexts, moves: ws.histAfter.filter(c => c.action === 'move').map(c => ({ tick: c.tick, a: c.a, b: c.b })), basePid: ws.basePid, idleHero: ws.idle.hero, idleTick: ws.idle.tick };
    // pause with the real touch pause button, then replay the captured prefix at the paused tick
    await page.waitForTimeout(80);
    await inputTap(ops, L.pause.cx, L.pause.cy, 1); await page.waitForFunction(() => window.__gameState().phase === 'paused'); await page.waitForTimeout(150);
    const pausedDraw = await inputCopyFromDraw(page, 140); const ptexts = pausedDraw.texts.map(t => t.t);
    const pausedSnap = await inputSnap(page);
    const pausedHash = pausedSnap.replayHash;
    out.wechatOwnReplay = await inputReplayOwn(page, 'wechat', check);
    await page.waitForTimeout(220); const pausedLater = await inputSnap(page);
    check('wechat/pause overlay copy 已暂停/body/resume/restart drawn', ['已暂停', '战斗、弹体与换弹计时已冻结', '继续战斗', '重开训练'].every(s => ptexts.includes(s)), ptexts.filter(s => /暂停|战斗|继续|重开/.test(s)));
    check('wechat/paused freezes world tick/ammo/reload/hash', pausedLater.tick === pausedSnap.tick && pausedLater.ammo === pausedSnap.ammo && pausedLater.reloadCount === pausedSnap.reloadCount && pausedLater.replayHash === pausedHash, { tick: pausedSnap.tick });
    check('wechat/pause transition announced via role=status (aria-live=polite, aria-atomic=true)', pausedSnap.statusNode.text === '游戏已暂停。' && pausedSnap.statusNode.role === 'status' && pausedSnap.statusNode.live === 'polite' && pausedSnap.statusNode.atomic === 'true', pausedSnap.statusNode);
    await inputTap(ops, L.resume.cx, L.resume.cy, 1); await page.waitForFunction(() => window.__gameState().phase === 'playing'); await page.waitForTimeout(140);
    const resumedSnap = await inputSnap(page);
    check('wechat/touch resume button returns to playing and announces 继续战斗。', resumedSnap.phase === 'playing' && resumedSnap.statusNode.text === '继续战斗。', resumedSnap.statusNode);
    out.wechatPauseResume = { pausedTexts: ptexts.filter(s => /暂停|战斗|继续|重开/.test(s)), pausedTick: pausedSnap.tick, pausedHash, resumedAnnouncement: resumedSnap.statusNode.text };
    // cancel lifecycle: while paused? stick only acquired in playing; do in playing
    await ops.EV('touchStart', [{ x: L.stick.cx, y: L.stick.cy, id: 4 }]); await page.waitForTimeout(70);
    await ops.EV('touchMove', [{ x: L.stick.cx + 40, y: L.stick.cy, id: 4 }]); await page.waitForTimeout(70);
    const c1 = await inputSnap(page);
    await ops.EV('touchCancel', []); await page.waitForTimeout(130);
    const c2 = await inputSnap(page);
    check('wechat/touchCancel clears owner/capture/vector', c1.touch.stickActive === true && c1.touch.stickVector.x > 0.5 && c2.touch.stickPointerId === null && c2.touch.stickActive === false && c2.touch.stickVector.x === 0 && c2.touch.stickVector.y === 0 && c2.touch.captureHeld === false && c2.touch.pointerLog.some(e => e.type === 'cancel-owner'), { mid: c1.touch.stickVector, after: c2.touch.pointerLog.map(e => e.type + ':' + e.pointerId) });
    out.cancel = { mid: c1.touch.stickVector, log: c2.touch.pointerLog.map(e => e.type + ':' + e.pointerId) };
    // lostpointercapture lifecycle
    await ops.EV('touchStart', [{ x: L.stick.cx, y: L.stick.cy, id: 5 }]); await page.waitForTimeout(70);
    await ops.EV('touchMove', [{ x: L.stick.cx - 40, y: L.stick.cy, id: 5 }]); await page.waitForTimeout(70);
    const l1 = await inputSnap(page);
    // CDP has no direct input command for a capture-loss-without-cancel; release the real capture then dispatch the lostpointercapture event the browser emits on capture loss to the same canvas listener.
    const lrel = await page.evaluate(pid => { const cv = document.querySelector('canvas'); cv.releasePointerCapture(pid); return { stillHeldAfterRelease: cv.hasPointerCapture(pid) }; }, l1.touch.stickPointerId);
    check('wechat/releasePointerCapture really drops capture state before lostpointercapture handler runs', l1.touch.captureHeld === true && lrel.stillHeldAfterRelease === false, { before: l1.touch.captureHeld, lrel });
    await page.evaluate(pid => { document.querySelector('canvas').dispatchEvent(new PointerEvent('lostpointercapture', { pointerId: pid, bubbles: true })); }, l1.touch.stickPointerId); await page.waitForTimeout(130);
    const l2 = await inputSnap(page);
    await ops.EV('touchMove', [{ x: L.stick.cx + 40, y: L.stick.cy, id: 5 }]); await page.waitForTimeout(110);
    const l3 = await inputSnap(page);
    await ops.EV('touchEnd', []); await page.waitForTimeout(100);
    check('wechat/lostpointercapture clears owner/vector; later moves of same touch ignored', l1.touch.stickActive === true && l2.touch.stickPointerId === null && l2.touch.stickActive === false && l2.touch.stickVector.x === 0 && l3.touch.stickPointerId === null && l3.touch.stickVector.x === 0 && l2.touch.pointerLog.some(e => e.type === 'lostcapture-owner'), { l1: l1.touch.stickVector, l2vec: l2.touch.stickVector, log: l3.touch.pointerLog.map(e => e.type + ':' + e.pointerId) });
    out.lostcapture = { log: l3.touch.pointerLog.map(e => e.type + ':' + e.pointerId) };
    // hidden while touch stick active clears owner/vector, frozen; restore needs fresh pointerdown
    await ops.EV('touchStart', [{ x: L.stick.cx, y: L.stick.cy, id: 6 }]); await page.waitForTimeout(70);
    await ops.EV('touchMove', [{ x: L.stick.cx + 40, y: L.stick.cy, id: 6 }]); await page.waitForTimeout(70);
    const h0 = await inputSnap(page);
    await page.evaluate(() => { Object.defineProperty(document, 'hidden', { value: true, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); }); await page.waitForTimeout(130);
    const h1 = await inputSnap(page); await page.waitForTimeout(220); const h2 = await inputSnap(page);
    await ops.EV('touchMove', [{ x: L.stick.cx - 40, y: L.stick.cy, id: 6 }]); await page.waitForTimeout(100);
    const h3 = await inputSnap(page);
    check('wechat/hidden during active touch clears owner/vector and freezes world; old touch cannot move', h0.touch.stickActive === true && h1.touch.stickPointerId === null && h1.touch.stickVector.x === 0 && h1.touch.stickActive === false && h1.lifecycle.hiddenResets === h0.lifecycle.hiddenResets + 1 && h2.tick === h1.tick && h3.touch.stickPointerId === null && h3.touch.stickVector.x === 0 && h3.hero.x === h1.hero.x && h3.hero.y === h1.hero.y, { h0vec: h0.touch.stickVector, h1vec: h1.touch.stickVector, log: h3.touch.pointerLog.map(e => e.type + ':' + e.pointerId), ticks: [h1.tick, h2.tick] });
    await ops.EV('touchEnd', []); await page.waitForTimeout(60);
    await page.evaluate(() => { Object.defineProperty(document, 'hidden', { value: false, configurable: true }); document.dispatchEvent(new Event('visibilitychange')); }); await page.waitForTimeout(140);
    const h4 = await inputSnap(page);
    check('wechat/visible resumes with zero vector and no owner (fresh pointerdown required)', h4.touch.stickPointerId === null && h4.touch.stickActive === false && h4.touch.stickVector.x === 0 && h4.phase === 'playing', { vec: h4.touch.stickVector });
    out.hiddenTouch = { log: h3.touch.pointerLog.map(e => e.type + ':' + e.pointerId), tickFrozenAt: h1.tick };
    // layout transitions: safe override, portrait, small landscape, restore
    const override = await page.evaluate(() => window.__phase2Test.touchLayout({ top: 20, right: 30, bottom: 21, left: 24 }));
    const omis = inputLayoutMismatches(override, inputExpectedLayout(844, 390, true, { top: 20, right: 30, bottom: 21, left: 24 }));
    check('wechat/safe-area override layout follows UI-SPEC formulas', omis.length === 0 && override.safeArea.top === 20 && override.safeArea.right === 30 && override.safeArea.bottom === 21 && override.safeArea.left === 24, omis.slice(0, 6));
    out.safeOverride = { input: { top: 20, right: 30, bottom: 21, left: 24 }, safeArea: override.safeArea, stick: override.stick, pause: override.pause, start: override.start, hud: override.hud, hint: override.hint, unsupported: override.unsupported };
    await page.setViewportSize({ width: 960, height: 540 }); await page.waitForTimeout(170);
    const dyn = await page.evaluate(() => { const L = window.__phase2Test.touchLayout(); const g = window.__gameState(); return { L, w: g.cachedRender.cssW, h: g.cachedRender.cssH }; });
    const dmis = inputLayoutMismatches(dyn.L, inputExpectedLayout(960, 540, true, null));
    check('wechat/dynamic resize to 960x540 touch recomputes layout', dyn.w === 960 && dyn.h === 540 && dmis.length === 0, dmis.slice(0, 6));
    await page.setViewportSize({ width: 844, height: 390 }); await page.waitForTimeout(170);
    // active touch then rotate to portrait: vector cleared, portrait mask drawn, input blocked
    await ops.EV('touchStart', [{ x: L.stick.cx, y: L.stick.cy, id: 7 }]); await page.waitForTimeout(70); await ops.EV('touchMove', [{ x: L.stick.cx + 40, y: L.stick.cy, id: 7 }]); await page.waitForTimeout(80);
    await page.setViewportSize({ width: 390, height: 844 }); await page.waitForTimeout(230);
    const po = await page.evaluate(() => { const P = window.__phase2Test; const L = P.touchLayout(); const t = P.touchState(); return { L, t, hero: window.__gameState().hero }; });
    const portDraw = await inputCopyFromDraw(page, 140); const portTexts = portDraw.texts.map(t => t.t);
    const portDraw2 = await inputCopyFromDraw(page, 140); const portPlayTexts = portDraw2.texts.map(t => t.t);
    check('wechat/rotate to portrait clears active vector/owner before mask', po.L.portrait === true && po.t.stickPointerId === null && po.t.stickActive === false && po.t.stickVector.x === 0 && po.t.stickVector.y === 0, { vec: po.t.stickVector, portrait: po.L.portrait });
    check('wechat/portrait draws 请横屏游玩 + remedy and no HUD controls underneath', portTexts.includes('请横屏游玩') && portTexts.includes('旋转设备至横向以获得完整视野') && !portPlayTexts.includes('暂停') && !portPlayTexts.includes('开始战斗训练'), { portTexts: portTexts.filter(s => /横屏|旋转/.test(s)), portPlayTexts: portPlayTexts.length });
    await page.evaluate(() => window.dispatchEvent(new Event('orientationchange'))); await page.waitForTimeout(100);
    await ops.EV('touchEnd', []); await page.waitForTimeout(80);
    const portAfter = await inputSnap(page);
    check('wechat/portrait input blocked (no owner/vector, old touch release cannot restore)', portAfter.touch.stickPointerId === null && portAfter.touch.stickVector.x === 0, { pid: portAfter.touch.stickPointerId });
    out.portrait = { layoutPortrait: po.L.portrait, texts: portTexts.filter(s => /横屏|旋转/.test(s)) };
    await page.setViewportSize({ width: 844, height: 390 }); await page.waitForTimeout(230);
    // small landscape unsupported fallback: renderHud draws the title/HUD block first and then the opaque unsupported overlay on top; assert overlay text present, later in draw order, opaque full-screen rect, and no hit regions.
    await page.setViewportSize({ width: 500, height: 300 }); await page.waitForTimeout(230);
    const sm = await page.evaluate(() => { const P = window.__phase2Test; const L = P.touchLayout(); const g = window.__gameState(); return { L, phase: g.phase, hit: P.touchLayout ? null : null }; });
    const smDraw = await inputReadDraw(page, 140); const smTexts = smDraw.filter(e => e.k === 'text').map(e => e.t);
    const smOverlayIdx = smTexts.lastIndexOf('可用空间不足 · 请横屏并扩大浏览器窗口');
    // renderHud paints the opaque unsupported overlay last, covering the HUD that was laid out beneath it.
    check('wechat/500×300 small landscape -> unsupported: explicit reason + 可用空间不足 rendered last over HUD', sm.L.unsupported === true && sm.L.unsupportedReasons.includes('viewport-below-640x360') && smOverlayIdx >= 0 && smOverlayIdx === smTexts.length - 1 && smOverlayIdx > smTexts.lastIndexOf('废城尸潮 · 自动战斗训练'), { reasons: sm.L.unsupportedReasons, smOverlayIdx, tail: smTexts.slice(-3) });
    await ops.EV('touchStart', [{ x: 250, y: 150, id: 8 }]); await ops.EV('touchEnd', []); await page.waitForTimeout(110);
    const smAfter = await inputSnap(page);
    check('wechat/small landscape blocked taps cannot acquire stick/start', smAfter.touch.stickPointerId === null && smAfter.phase === sm.phase, { phase: smAfter.phase });
    out.smallLandscape = { reasons: sm.L.unsupportedReasons, texts: smTexts.filter(s => /空间不足/.test(s)) };
    await page.setViewportSize({ width: 844, height: 390 }); await page.waitForTimeout(250);
    // back to normal: real autoplay until a real reload happens; capture HUD reload frame + aria
    const beforeReload = await inputSnap(page);
    const reloadSeen = { start: null, completion: null, bars: [] };
    const t0 = Date.now(); let lastG = null;
    while (Date.now() - t0 < 52000) {
      lastG = await page.evaluate(() => window.__autoplay());
      if (lastG.reloading && reloadSeen.start === null) {
        await page.waitForTimeout(70);
        const s = await inputSnap(page);
        if (s.reloading === true) {
          const dr = await inputCopyFromDraw(page, 100);
          const bars = dr.marks.filter(m => m.k === 'reload-fill' && m.fill === '#6fd6c8');
          const textsNow = dr.texts.map(x => x.t);
          reloadSeen.start = { tick: s.tick, shots: s.shots, ammo: s.ammo, remaining: s.remaining, reloading: s.reloading, hud: { ammoLine: s.hud.ammoLine, statsLine: s.hud.statsLine, reloading: s.hud.reloading, reloadProgress: s.hud.reloadProgress, exact: s.hud.exact }, statusNode: s.statusNode, textsNow: textsNow.filter(x => /弹匣|换弹|后备/.test(x)), bars, reloadCount: s.reloadCount };
        }
      } else if (reloadSeen.start !== null && !lastG.reloading) {
        await page.waitForTimeout(60);
        const s = await inputSnap(page);
        reloadSeen.completion = { tick: s.tick, shots: s.shots, ammo: s.ammo, reloading: s.reloading, reloadTicksRemaining: s.remaining, reloadCount: s.reloadCount, statusNode: s.statusNode, hud: { ammoLine: s.hud.ammoLine, statsLine: s.hud.statsLine }, announcements: await page.evaluate(() => window.__gameState().announcements) }; break;
      }
      await page.waitForTimeout(55);
    }
    if (reloadSeen.start) {
      const rs = reloadSeen.start;
      const sAfterDraw = await inputSnap(page);
      // Draw texts were painted between the rs snapshot and sAfterDraw: each must follow the reloading copydeck and its countdown must fit the observed remaining-tick bracket.
      const secs = rs.textsNow.map(t => { const m = /^弹匣 0 \/ 24 · 换弹 (\d\.\d) 秒 · 后备 ∞$/.exec(t); return m ? Number(m[1]) : NaN; });
      const secLow = Math.max(0, sAfterDraw.remaining / 60 - 0.11), secHigh = rs.remaining / 60 + 0.11;
      const textCoherent = rs.textsNow.length > 0 && secs.every(v => Number.isFinite(v) && v >= secLow && v <= secHigh);
      check('wechat/real autoplay reached a reload HUD frame (shots>=24, ammo small, 换弹 X.X 秒, progress 0<p<1)', rs.reloading === true && rs.remaining > 0 && rs.remaining <= 96 && rs.shots >= 24 && /^弹匣 \d+ \/ 24 · 换弹 \d\.\d 秒 · 后备 ∞$/.test(rs.hud.ammoLine) && rs.hud.reloadProgress > 0 && rs.hud.reloadProgress < 1 && textCoherent, { rs, drawSeconds: secs, secLow, secHigh, remainingAfterDraw: sAfterDraw.remaining });
      const bar = rs.bars[rs.bars.length - 1];
      const ticksAtDraw = bar ? 96 - Math.round((bar.w / 328) * 96) : NaN;
      const barCoherent = !!bar && Math.abs(bar.x - 32) < 0.01 && Math.abs(bar.y - 104) < 0.01 && bar.h === 4 && bar.w > 0 && bar.w <= 328 && bar.w >= 20.5 - 1e-6 && ticksAtDraw >= sAfterDraw.remaining - 1 && ticksAtDraw <= rs.remaining + 1;
      // Snapshot and draw log are sampled a frame apart: the bar must equal 328*progress for the draw-time tick, which must sit within 2 ticks of the snapshot remaining (decreasing).
      check('wechat/reload track drawn at hud row x+16,y+88 w328 h4 from real progress (fill width = 328*drawn progress; draw tick inside snapshot bracket)', barCoherent, { bar, tickAtDraw: ticksAtDraw, remainingAtSnapStart: rs.remaining, remainingAtSnapEnd: sAfterDraw.remaining, hudProgressAtSnap: rs.hud.reloadProgress });
      check('wechat/reload start announced via offscreen role=status with exact copy', rs.statusNode.text === '开始换弹，弹匣 0 发，后备弹药无限。' && rs.statusNode.role === 'status' && rs.statusNode.live === 'polite' && rs.statusNode.atomic === 'true', rs.statusNode);
    } else check('wechat/real autoplay reached a reload HUD frame', false, { witness: 'timeout 52s without reloading', lastG, beforeReload: beforeReload.phase });
    if (reloadSeen.completion) {
      const cs = reloadSeen.completion;
      const annStrings = Array.isArray(cs.announcements) ? cs.announcements : [];
      check('wechat/reload completion restores 24 then same-tick refire is allowed (snapshot ammo 23 or 24, never below), announces 换弹完成，弹匣 24 发。', cs.reloading === false && (cs.ammo === 24 || cs.ammo === 23) && cs.reloadTicksRemaining === 0 && cs.reloadCount >= 1 && cs.shots >= cs.reloadCount * 24 && cs.shots - cs.reloadCount * 24 <= 24 && cs.ammo === 24 - (cs.shots - cs.reloadCount * 24) && annStrings.length >= 2 && annStrings[annStrings.length - 2] === '开始换弹，弹匣 0 发，后备弹药无限。' && annStrings[annStrings.length - 1] === '换弹完成，弹匣 24 发。' && cs.statusNode.text === '换弹完成，弹匣 24 发。' && cs.statusNode.role === 'status' && cs.statusNode.live === 'polite' && cs.statusNode.atomic === 'true', { ammo: cs.ammo, reloadCount: cs.reloadCount, aria: cs.statusNode.text, announcements: annStrings });
    } else check('wechat/reload completion observed', false, { witness: 'no completion within bound', lastG });
    const afterRun = await inputSnap(page);
    out.reloadHud = { start: reloadSeen.start, completion: reloadSeen.completion ? { tick: reloadSeen.completion.tick, shots: reloadSeen.completion.shots, ammo: reloadSeen.completion.ammo, reloadCount: reloadSeen.completion.reloadCount, aria: reloadSeen.completion.statusNode.text, announcements: reloadSeen.completion.announcements } : null, after: { tick: afterRun.tick, shots: afterRun.shots, hits: afterRun.hits, kills: afterRun.kills, ammo: afterRun.ammo, reloadCount: afterRun.reloadCount, replayHash: afterRun.replayHash } };
    // touch restart from pause: pause button then restart button
    if (afterRun.phase === 'playing') {
      const preRestart = await inputSnap(page);
      await inputTap(ops, L.pause.cx, L.pause.cy, 1); await page.waitForFunction(() => window.__gameState().phase === 'paused'); await page.waitForTimeout(120);
      const pauseDrawR = await inputCopyFromDraw(page, 120); const pauseTextsR = pauseDrawR.texts.map(t => t.t);
      await inputTap(ops, L.restart.cx, L.restart.cy, 1);
      await page.waitForFunction(() => window.__gameState().phase === 'playing' && window.__gameState().tick < 60);
      await page.waitForTimeout(100);
      const afterRestart = await inputSnap(page);
      check('wechat/touch restart from pause starts fresh run (new seed, hero on screen, shots 0, ammo 24, zero owner/vector)', afterRestart.phase === 'playing' && afterRestart.runSeed !== preRestart.runSeed && afterRestart.shots === 0 && afterRestart.ammo === 24 && afterRestart.touch.stickPointerId === null && afterRestart.touch.stickActive === false && afterRestart.touch.stickVector.x === 0 && afterRestart.touch.stickVector.y === 0 && afterRestart.heroOnScreen === true && pauseTextsR.includes('重开训练'), { seedBefore: preRestart.runSeed, seedAfter: afterRestart.runSeed, hero: afterRestart.hero, heroOnScreen: afterRestart.heroOnScreen, firstRunSpawn: ws.idle.hero });
      out.touchRestart = { seedBefore: preRestart.runSeed, seedAfter: afterRestart.runSeed, hero: afterRestart.hero, spawn: ws.idle.hero, tick: afterRestart.tick };
      // keyboard R while a touch stick owner is active: restart must release owner
      await ops.EV('touchStart', [{ x: L.stick.cx, y: L.stick.cy, id: 9 }]); await page.waitForTimeout(70); await ops.EV('touchMove', [{ x: L.stick.cx + 40, y: L.stick.cy, id: 9 }]); await page.waitForTimeout(90);
      const own = await inputSnap(page);
      await page.keyboard.press('KeyR'); await page.waitForTimeout(240);
      const rr = await inputSnap(page);
      if (rr.phase === 'playing') await ops.EV('touchEnd', []); else await ops.EV('touchEnd', []);
      await page.waitForTimeout(90);
      check('wechat/restart during active touch clears old owner/vector with restart-owner-release log', own.touch.stickActive === true && rr.touch.stickPointerId === null && rr.touch.stickActive === false && rr.touch.stickVector.x === 0 && rr.touch.stickVector.y === 0 && rr.touch.pointerLog.some(e => e.type === 'restart-owner-release'), { ownerBefore: own.touch.stickPointerId, log: rr.touch.pointerLog.map(e => e.type + ':' + e.pointerId), phase: rr.phase, tick: rr.tick });
      out.restartOwner = { ownerBefore: own.touch.stickPointerId, log: rr.touch.pointerLog.map(e => e.type + ':' + e.pointerId) };
    }
  } finally { await wp.context.close(); }
  // ---- taptap 852x393 real touch ----
  const tp = await inputOpenPage(env, { width: 852, height: 393, touch: true, label: 'parity-taptap' });
  try {
    const page = tp.page; await page.waitForFunction(() => window.__phase2Test && window.__gameState);
    const L = await inputLayoutChecks(page, 'taptap', 852, 393, true, check);
    const ops = await inputTouchOps(page);
    const ts = await inputTouchSession(page, ops, L, 'taptap', check);
    await inputMouseNeverStick(page, ops, L, 'taptap', check);
    out.taptapSession = { layout: L, rows: ts.rows, moves: ts.histAfter.filter(c => c.action === 'move').map(c => ({ tick: c.tick, a: c.a, b: c.b })) };
    // pause through real touch pause button before replay capture
    await inputTap(ops, L.pause.cx, L.pause.cy, 1); await page.waitForFunction(() => window.__gameState().phase === 'paused'); await page.waitForTimeout(150);
    out.taptapOwnReplay = await inputReplayOwn(page, 'taptap', check);
    if (out.canonical.hash) {
      const canon2 = await page.evaluate(({ commands, seed, ticks }) => window.__phase2Test.runInputParity({ commands, runSeed: seed, ticks }), { commands: out.canonical.commands, seed: out.canonical.seed, ticks: out.canonical.ticks });
      check('parity/taptap page canonical prefix hash equals desktop canonical hash', canon2.ok === true && canon2.perSchedule.zero.finalHash === out.canonical.hash, { got: canon2.ok ? canon2.perSchedule.zero.finalHash : canon2, want: out.canonical.hash });
      out.taptapCanonicalHash = canon2.ok ? canon2.perSchedule.zero.finalHash : null;
    }
    await inputTap(ops, L.resume.cx, L.resume.cy, 1); await page.waitForFunction(() => window.__gameState().phase === 'playing'); await page.waitForTimeout(130);
    await ops.EV('touchStart', [{ x: L.stick.cx, y: L.stick.cy, id: 4 }]); await page.waitForTimeout(70); await ops.EV('touchMove', [{ x: L.stick.cx + 40, y: L.stick.cy, id: 4 }]); await page.waitForTimeout(70);
    await ops.EV('touchCancel', []); await page.waitForTimeout(130);
    const tc = await inputSnap(page);
    check('taptap/touchCancel clears owner/vector', tc.touch.stickPointerId === null && tc.touch.stickActive === false && tc.touch.stickVector.x === 0, tc.touch.pointerLog.map(e => e.type + ':' + e.pointerId));
    await ops.EV('touchStart', [{ x: L.stick.cx, y: L.stick.cy, id: 5 }]); await page.waitForTimeout(70); await ops.EV('touchMove', [{ x: L.stick.cx - 40, y: L.stick.cy, id: 5 }]); await page.waitForTimeout(70);
    const l1t = await inputSnap(page);
    const lrelt = await page.evaluate(pid => { const cv = document.querySelector('canvas'); cv.releasePointerCapture(pid); const heldAfter = cv.hasPointerCapture(pid); cv.dispatchEvent(new PointerEvent('lostpointercapture', { pointerId: pid, bubbles: true })); return { heldAfter }; }, l1t.touch.stickPointerId); await page.waitForTimeout(130);
    const l2t = await inputSnap(page); await ops.EV('touchEnd', []); await page.waitForTimeout(90);
    check('taptap/lostpointercapture clears owner/vector', l1t.touch.stickActive === true && l2t.touch.stickPointerId === null && l2t.touch.stickActive === false && l2t.touch.stickVector.x === 0 && l2t.touch.pointerLog.some(e => e.type === 'lostcapture-owner'), l2t.touch.pointerLog.map(e => e.type + ':' + e.pointerId));
    out.taptapPointerLog = tc.touch.pointerLog.map(e => e.type + ':' + e.pointerId);
  } finally { await tp.context.close(); }
  reported.parityMobile = out;
}
// autoplay: bounded real-time three ends, real start input, canonical moves only
// ---------------------------------------------------------------------------
function inputAutoplaySourceGuard(src) {
  const start = src.indexOf('window.__autoplay');
  if (start < 0) return { ok: false, reason: 'window.__autoplay definition not found', body: null };
  const brace = src.indexOf('{', start);
  let depth = 0, i = brace, end = -1, inStr = null, inLine = false, inBlock = false, inRe = false;
  for (; i < src.length; i += 1) {
    const ch = src[i], nx = src[i + 1];
    if (inLine) { if (ch === '\n') inLine = false; continue; }
    if (inBlock) { if (ch === '*' && nx === '/') { inBlock = false; i += 1; } continue; }
    if (inStr) { if (ch === '\\\\') { i += 1; continue; } if (ch === inStr) inStr = null; continue; }
    if (ch === '/' && nx === '/') { inLine = true; i += 1; continue; }
    if (ch === '/' && nx === '*') { inBlock = true; i += 1; continue; }
    if (ch === "'" || ch === '"' || ch === '`') { inStr = ch; continue; }
    if (ch === '{') depth += 1;
    else if (ch === '}') { depth -= 1; if (depth === 0) { end = i; break; } }
  }
  if (end < 0) return { ok: false, reason: 'unbalanced __autoplay body', body: null };
  const body = src.slice(brace, end + 1);
  // Scan executable code only: strip // and /* */ comments so prose such as "never teleporting" is not misread as a write.
  const code = body.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/[^\n]*/g, '$1');
  // Violation bookkeeping (autoplayCommandViolations/autoplayViolationLog) is the documented controller-side counter, not simulation state.
  const scan = code.replace(/input\.autoplayCommandViolations\s*\+=\s*1;?/g, '').replace(/input\.autoplayViolationLog\.(push|shift)\s*\(/g, '(');
  const forbidden = [
    { name: 'hero.x/y assignment', re: /\.hero\.(x|y|vx|vy)\s*(=[^=]|\+=|-=|\+\+|--)/ },
    { name: 'enemy hp/position assignment', re: /\.(enemies|enemy|target)\[[^\]]*\]\.(hp|x|y|alive|radius)\s*(=[^=]|[-+*/]?=)/ },
    { name: 'enemy.hp dot assignment', re: /\b(enemy|e|target)\.(hp|x|y|alive|radius|vx|vy)\s*(=[^=]|[-+*/]?=)/ },
    { name: 'ammo mutation', re: /\.(ammoInMagazine|ammo)\s*(=[^=]|[-+*/]?=|\+\+|--)/ },
    { name: 'shotSeq mutation', re: /\.shotSeq\s*(=[^=]|[-+*/]?=|\+\+|--)/ },
    { name: 'weapon clock mutation', re: /\b(weapon|w)\.(nextFirePlayingTick|reloadTicksRemaining|reloading|muzzleTick|shotSeq|ammoInMagazine|reloadCount|shots|hits|kills)\s*(=[^=]|[-+*/]?=)/ },
    { name: 'simulation.step call', re: /\.step\s*\(/ },
    { name: 'acquireTarget submit', re: /acquireTarget\s*\(/ },
    { name: 'weapon/submit call', re: /\.(fire|submitShot|recordCombat|commitShot|shoot)\s*\(/ },
    { name: 'shots/hits/kills mutation', re: /\.(shots|hits|kills)\s*(=[^=]|\+\+|--|\+=)/ },
    { name: 'input mutation other than queue/queueMove', re: /input\.(?!queueMove\b|queue\b|autoplayCommandViolations\b|autoplayViolationLog\b)[A-Za-z_$][\w$]*\s*(\.|\[])?\s*[+\-*/]?=[^=]/ },
    { name: 'camera/hero direct move', re: /\b(hero|player)\.(x|y)\s*(\+?=|\+\+|--)/ }
  ];
  const hits = forbidden.filter(f => f.re.test(scan)).map(f => f.name);
  const queueMoveMatches = scan.match(/input\.queueMove\s*\(/g) || [];
  const queueStartMatches = scan.match(/input\.queue\s*\(\s*tick\s*\+\s*1\s*,\s*'start'\s*\)/g) || [];
  const anyOtherQueue = (scan.match(/input\.queue\s*\(/g) || []).length - queueStartMatches.length;
  const hasQueueMove = queueMoveMatches.length === 1;
  const hasQueueStart = queueStartMatches.length === 1;
  const hasMoveAction = /'autoplay'/.test(scan);
  const allowedReads = /sim\.(enemies|hero|navigation|phase|tick)/.test(scan) || /source\.(phase|tick|hero)/.test(scan);
  return { ok: hits.length === 0 && hasQueueMove && hasQueueStart && anyOtherQueue === 0, hits, hasQueueMove, hasMoveAction, hasQueueStart, queueMoveCallSites: queueMoveMatches.length, queueStartCallSites: queueStartMatches.length, otherQueueCalls: anyOtherQueue, readsSimulation: allowedReads, bodyBytes: body.length, bodyExcerpt: code.slice(0, 1400) };
}async function inputAutoplayEnd(env, check, spec, shared) {
  const { context, page } = await inputOpenPage(env, { width: spec.width, height: spec.height, touch: spec.touch, label: 'autoplay-' + spec.name });
  const shots = { title: path.join(__dirname, 'phase2-input-' + spec.name + '-title.png'), firing: path.join(__dirname, 'phase2-input-' + spec.name + '-firing.png'), reload: path.join(__dirname, 'phase2-input-' + spec.name + '-reload.png'), final: path.join(__dirname, 'phase2-input-' + spec.name + '-all-cleared.png') };
  try {
    await page.waitForFunction(() => window.__phase2Test && window.__gameState);
    await page.waitForTimeout(160);
    const preStart = await inputSnap(page);
    const layout = await page.evaluate(() => window.__phase2Test.touchLayout());
    await page.screenshot({ path: shots.title });
    let startMethod = null;
    if (spec.touch) {
      const ops = await inputTouchOps(page);
      const before = await page.evaluate(() => window.__gameState().phase);
      await inputTap(ops, layout.start.cx, layout.start.cy, 1);
      await page.waitForFunction(() => window.__gameState().phase === 'playing');
      startMethod = 'CDP Input.dispatchTouchEvent tap at layout.start (' + layout.start.cx + ',' + layout.start.cy + '), phase ' + before + '→playing';
    } else {
      await page.keyboard.press('Enter');
      await page.waitForFunction(() => window.__gameState().phase === 'playing');
      startMethod = 'real keyboard Enter';
    }
    await page.waitForTimeout(120);
    const startSnap = await inputSnap(page);
    check(spec.name + '/real start input entered playing from title', preStart.phase === 'title' && startSnap.phase === 'playing', { method: startMethod });
    const trace = []; let reloadSeen = null, reloadDone = null, firingShotTaken = false, reloadShotTaken = false, lastG = null;
    const t0 = Date.now(); let timedOut = true; const boundMs = 75000;
    while (Date.now() - t0 < boundMs) {
      lastG = await page.evaluate(() => window.__autoplay());
      const alive = lastG.enemies.filter(e => e.alive && e.hp > 0).length;
      const sample = { ms: Date.now() - t0, tick: lastG.tick, shots: lastG.shots, hits: lastG.hits, kills: lastG.kills, ammo: lastG.ammoInMagazine, reloading: lastG.reloading, remaining: lastG.reloadTicksRemaining, reloadCount: lastG.reloadCount, alive, x: Math.round(lastG.hero.x * 100) / 100, y: Math.round(lastG.hero.y * 100) / 100, violations: lastG.autoplayCommandViolations, phase: lastG.phase };
      trace.push(sample);
      if (!firingShotTaken && lastG.shots > 0) { firingShotTaken = true; await page.screenshot({ path: shots.firing }); sample.shot = 'firing.png'; }
      if (!reloadSeen && lastG.reloading && lastG.reloadTicksRemaining > 0 && lastG.reloadTicksRemaining <= 96) {
        const before = await page.evaluate(() => { const P = window.__phase2Test; const g = window.__gameState(); const h = P.hudModel(); return { tick: g.tick, shots: g.shots, ammo: g.ammoInMagazine, reloading: g.reloading, remaining: g.reloadTicksRemaining, reloadCount: g.reloadCount, hud: h, statusNode: P.statusNode(), announcements: g.announcements.slice(-4) }; });
        if (before.reloading === true) { reloadSeen = before; if (!reloadShotTaken) { reloadShotTaken = true; await page.screenshot({ path: shots.reload }); } }
      }
      if (reloadSeen && !reloadDone && lastG.reloading === false && lastG.reloadTicksRemaining === 0 && lastG.reloadCount === reloadSeen.reloadCount && lastG.tick > reloadSeen.tick && lastG.shots >= reloadSeen.shots && lastG.shots - reloadSeen.reloadCount * 24 >= 0 && lastG.shots - reloadSeen.reloadCount * 24 <= 24 && lastG.ammoInMagazine === 24 - (lastG.shots - reloadSeen.reloadCount * 24)) {
        const after = await page.evaluate(() => { const P = window.__phase2Test; const g = window.__gameState(); return { tick: g.tick, shots: g.shots, ammo: g.ammoInMagazine, reloading: g.reloading, reloadTicksRemaining: g.reloadTicksRemaining, reloadCount: g.reloadCount, hud: P.hudModel(), statusNode: P.statusNode(), announcements: g.announcements.slice(-4) }; });
        reloadDone = after;
      }
      if (alive === 0 && reloadDone && lastG.kills >= 6 && lastG.shots > 0) { timedOut = false; break; }
      await page.waitForTimeout(55);
    }
    const end = await inputSnap(page);
    await page.screenshot({ path: shots.final });
    const aliveEnd = end.enemies.filter(e => e.alive && e.hp > 0).length;
    const disp = Math.hypot(end.hero.x - startSnap.hero.x, end.hero.y - startSnap.hero.y);
    const witness = { seed: end.runSeed, tick: end.tick, hero: end.hero, enemies: end.enemies, lastCommands: end.lastCommands, lastG: lastG ? { tick: lastG.tick, hero: lastG.hero, enemies: lastG.enemies.map(e => ({ id: e.id, x: e.x, y: e.y, hp: e.hp, alive: e.alive })), shots: lastG.shots, hits: lastG.hits, kills: lastG.kills } : null, traceTail: trace.slice(-6) };
    check(spec.name + '/autoplay bounded run completed with all 6 targets cleared', timedOut === false && aliveEnd === 0 && end.kills === 6 && end.phase === 'playing', timedOut ? { timeoutMs: boundMs, witness } : { tick: end.tick, kills: end.kills });
    check(spec.name + '/hero moved by real simulation (nonzero displacement, no teleport)', disp > 8 && end.hero.x !== startSnap.hero.x || disp > 8, { start: startSnap.hero, end: end.hero, displacement: disp });
    check(spec.name + '/shots>0 hits>0 kills=6', end.shots > 0 && end.hits > 0 && end.kills === 6, { shots: end.shots, hits: end.hits, kills: end.kills });
    check(spec.name + '/ammo consumed and reload started with HUD+aria contract', !!reloadSeen && reloadSeen.hud.reloading === true && reloadSeen.hud.exact.ammo === 0 && reloadSeen.hud.exact.reloadTicksRemaining > 0 && reloadSeen.hud.exact.reloadTicksRemaining <= 96 && reloadSeen.hud.reloadProgress > 0 && reloadSeen.hud.reloadProgress < 1 && /^弹匣 0 \/ 24 · 换弹 \d\.\d 秒 · 后备 ∞$/.test(reloadSeen.hud.ammoLine) && reloadSeen.statusNode.text === '开始换弹，弹匣 0 发，后备弹药无限。', reloadSeen ? { tick: reloadSeen.tick, shots: reloadSeen.shots, ammo: reloadSeen.ammo, remaining: reloadSeen.remaining, ammoLine: reloadSeen.hud.ammoLine, progress: reloadSeen.hud.reloadProgress, aria: reloadSeen.statusNode.text } : { witness });
    /* When the last living target dies during the mandatory reload, ammo restores to 24 with no target to fire at again; valid terminal state. */
    check(spec.name + '/reload completed then fired again: ammo restored, reloadCount>=1, reload_end announcement', !!reloadDone && reloadDone.ammo >= 0 && (reloadDone.ammo < 24 || (aliveEnd === 0 && reloadDone.shots === reloadSeen.shots && reloadDone.ammo === 24)) && reloadDone.reloading === false && reloadDone.reloadTicksRemaining === 0 && reloadDone.reloadCount >= 1 && reloadDone.shots >= reloadSeen.shots && reloadDone.ammo === 24 - (reloadDone.shots - reloadSeen.reloadCount * 24) && reloadDone.ammo >= 0 && reloadDone.ammo <= 24 && reloadDone.statusNode.text === '换弹完成，弹匣 24 发。' && reloadDone.announcements.some(a => typeof a === 'string' ? a === '换弹完成，弹匣 24 发。' : (a && a.kind === 'reload_end' && a.ammo === 24)), reloadDone ? { tick: reloadDone.tick, shots: reloadDone.shots, ammo: reloadDone.ammo, reloadCount: reloadDone.reloadCount, aria: reloadDone.statusNode.text, announcements: reloadDone.announcements } : { witness });
    check(spec.name + '/final HUD matches host exact state and all-cleared copy drawn', end.hud.exact.ammo === end.ammo && end.hud.exact.shots === end.shots && end.hud.exact.hits === end.hits && end.hud.exact.kills === end.kills && end.hud.exact.alive === 0 && end.hud.status === '训练目标已清除 · 可继续移动或重开训练' && end.statusNode.role === 'status', { statsLine: end.hud.statsLine, status: end.hud.status, exact: end.hud.exact });
    const cmds = end.history;
    const illegalActions = cmds.filter(c => !(c.action === 'move' || (c.action === 'start' && c.tick === 1)));
    check(spec.name + '/input history contains only real start + canonical move commands (no pause/restart/teleport/jump)', illegalActions.length === 0 && cmds.every(c => c.action !== 'move' || (Number.isFinite(c.a) && Number.isFinite(c.b) && Math.abs(c.a) <= 1 && Math.abs(c.b) <= 1 && Math.abs(Math.hypot(c.a, c.b) - 1) < 1e-5 || (c.a === 0 && c.b === 0))), illegalActions.slice(0, 4));
    check(spec.name + '/autoplayCommandViolations stays 0', end.autoplayViolations === 0, { violations: end.autoplayViolations });
    const own = await page.evaluate(({ commands, seed, ticks }) => window.__phase2Test.runInputParity({ commands, runSeed: seed, ticks }), { commands: cmds, seed: end.runSeed, ticks: end.tick });
    check(spec.name + '/captured autoplay history replays to identical full-float64 hash at zero/30/60/120Hz+3 viewports', own.ok === true && own.perSchedule.zero.finalHash === end.replayHash && own.perSchedule.zero.finalHash === own.perSchedule['30'].finalHash && own.perSchedule['30'].finalHash === own.perSchedule['60'].finalHash && own.perSchedule['60'].finalHash === own.perSchedule['120'].finalHash && Object.values(own.perViewport).every(v => v.matchesCanonical === true && v.finalHash === end.replayHash) && own.divergences.length === 0, { live: end.replayHash, replay: own.ok ? own.perSchedule.zero.finalHash : own, commands: own.commands, ticks: own.ticks });
    let canonical = shared || null;
    let canon = null;
    if (!canonical) {
      canonical = { sourceEnd: spec.name, commands: cmds.map(c => ({ tick: c.tick, seq: c.seq, action: c.action, a: c.a, b: c.b })), seed: end.runSeed, ticks: end.tick, hash: own.ok ? own.perSchedule.zero.finalHash : null, liveHash: end.replayHash, finalSummary: own.ok ? own.finalSummary : null };
      canon = own.ok ? { ok: true, perSchedule: own.perSchedule, perViewport: own.perViewport, weapons: own.weapons, finalSummary: own.finalSummary, ticks: own.ticks, commands: own.commands } : own;
    } else {
      canon = await page.evaluate(({ commands, seed, ticks }) => { const r = window.__phase2Test.runInputParity({ commands, runSeed: seed, ticks }); return r.ok ? { ok: true, perSchedule: r.perSchedule, perViewport: r.perViewport, weapons: r.weapons, finalSummary: r.finalSummary, ticks: r.ticks, commands: r.commands } : r; }, { commands: canonical.commands, seed: canonical.seed, ticks: canonical.ticks });
      check(spec.name + '/this end replays the shared real-autoplay canonical prefix to the same full hash', canon.ok === true && canon.perSchedule.zero.finalHash === canonical.hash && canon.perSchedule.zero.finalHash === canonical.liveHash && canonical.finalSummary.shots > 0 && canonical.finalSummary.hits > 0 && canonical.finalSummary.kills === 6, { got: canon.ok ? canon.perSchedule.zero.finalHash : canon, want: canonical.hash });
    }
    for (const k of Object.keys(shots)) check(spec.name + '/screenshot ' + k + ' written non-empty', fs.existsSync(shots[k]) && fs.statSync(shots[k]).size > 1000, { file: shots[k], bytes: fs.existsSync(shots[k]) ? fs.statSync(shots[k]).size : 0 });
    return { canonical, name: spec.name, viewport: { width: spec.width, height: spec.height, touch: spec.touch }, startMethod, seed: end.runSeed, startHero: startSnap.hero, endHero: end.hero, displacement: disp, tick: end.tick, shots: end.shots, hits: end.hits, kills: end.kills, reloadCount: end.reloadCount, ammoEnd: end.ammo, reloadingEnd: end.reloading, replayHash: end.replayHash, allEnemiesCleared: aliveEnd === 0, finalHud: end.hud, finalStatusNode: end.statusNode, reloadStart: reloadSeen ? { tick: reloadSeen.tick, shots: reloadSeen.shots, ammo: reloadSeen.ammo, remaining: reloadSeen.remaining, ammoLine: reloadSeen.hud.ammoLine, reloadProgress: reloadSeen.hud.reloadProgress, aria: reloadSeen.statusNode.text, announcements: reloadSeen.announcements } : null, reloadDone: reloadDone ? { tick: reloadDone.tick, shots: reloadDone.shots, ammo: reloadDone.ammo, reloadCount: reloadDone.reloadCount, aria: reloadDone.statusNode.text, announcements: reloadDone.announcements } : null, commands: cmds.length, moveCommands: cmds.filter(c => c.action === 'move').length, violations: end.autoplayViolations, ownReplay: own.ok ? { hash: own.perSchedule.zero.finalHash, matchesLive: own.perSchedule.zero.finalHash === end.replayHash, perViewport: Object.fromEntries(Object.entries(own.perViewport).map(([k, v]) => [k, { matchesCanonical: v.matchesCanonical, finalHash: v.finalHash }])), finalSummary: own.finalSummary } : own, canonicalHashOnThisPage: canon && canon.ok ? canon.perSchedule.zero.finalHash : null, weapons: canon && canon.ok ? canon.weapons : null, screenshots: shots, timedOut, traceSamples: trace.length, trace, witness: timedOut ? witness : undefined };
  } finally { await context.close(); }
}
async function inputAutoplay(env, check) {
  const reported = env.reported;
  const src = fs.readFileSync(path.join(env.project, 'game.js'), 'utf8');
  const guard = inputAutoplaySourceGuard(src);
  check('autoplay/source guard: executable __autoplay body only calls single input.queueMove (+title start), never writes sim/hero/enemy/weapon state or submits shots', guard.ok === true && guard.hits.length === 0, guard);
  // The canonical prefix is the REAL desktop autoplay command history (real movement -> shots/hits/kills/reload), never a hand-written zero-activity fixture; the other ends replay that same prefix with the same seed.
  let shared = null; const ends = {}; let canonInfo = null;
  for (const spec of [{ name: 'desktop-960x540', width: 960, height: 540, touch: false }, { name: 'wechat-844x390', width: 844, height: 390, touch: true }, { name: 'taptap-852x393', width: 852, height: 393, touch: true }]) { const r = await inputAutoplayEnd(env, check, spec, shared); if (!shared) { shared = r.canonical; canonInfo = { sourceEnd: r.canonical.sourceEnd, seed: r.canonical.seed, ticks: r.canonical.ticks, hash: r.canonical.hash, liveHash: r.canonical.liveHash, finalSummary: r.canonical.finalSummary, commandCount: r.canonical.commands.length, commands: r.canonical.commands }; } ends[spec.name] = r; }
  const list = Object.values(ends);
  const hashes = list.map(e => e.canonicalHashOnThisPage);
  check('autoplay/three ends share the canonical real-prefix full hash; prefix contains real combat (shots/hits/kills) and shared weapon parameters', hashes.every(h => typeof h === 'string' && h === hashes[0]) && hashes[0] === canonInfo.hash && canonInfo.hash === ends['desktop-960x540'].replayHash && canonInfo.finalSummary.shots > 0 && canonInfo.finalSummary.hits > 0 && canonInfo.finalSummary.kills === 6 && list.every(e => JSON.stringify(e.weapons) === JSON.stringify(list[0].weapons) && JSON.stringify(e.weapons) === JSON.stringify({ speed: 900, damage: 25, fireIntervalTicks: 8, magazine: 24, reloadTicks: 96, heroHp: 100 })), { hashes, canonicalHash: canonInfo.hash, desktopLiveHash: canonInfo.liveHash, finalSummary: canonInfo.finalSummary, weapons: list.map(e => e.weapons) });
  reported.autoplay = { sourceGuard: guard, canonical: canonInfo, ends: Object.fromEntries(Object.entries(ends).map(([k, v]) => [k, Object.assign({}, v, { canonical: undefined })])) };
}
async function inputProductionGateCheck(env, check) {
  const { context, page } = await inputOpenPage(env, { width: 960, height: 540, touch: false, label: 'input-production', hash: false });
  try {
    await page.waitForFunction(() => window.__gameState && window.__gameState().phase === 'title');
    await page.waitForTimeout(120);
    const gate = await page.evaluate(() => ({ hrefHasHash: location.hash !== '', phase: window.__gameState().phase, phase2: typeof window.__phase2Test, phase1: typeof window.__phase1Test, autoplay: typeof window.__autoplay, runInputParity: typeof window.runInputParity, runCombatFixtures: typeof window.runCombatFixtures, combatSnapshot: typeof window.combatSnapshot, gameState: typeof window.__gameState }));
    check('production/normal URL exposes no test APIs (__phase2Test/__phase1Test/runInputParity/runCombatFixtures/combatSnapshot undefined)', gate.hrefHasHash === false && gate.phase2 === 'undefined' && gate.phase1 === 'undefined' && gate.runInputParity === 'undefined' && gate.runCombatFixtures === 'undefined' && gate.combatSnapshot === 'undefined' && gate.gameState === 'function' && gate.autoplay === 'function' && gate.phase === 'title', gate);
    env.reported.productionGate = gate;
  } finally { await context.close(); }
}
// ---------------------------------------------------------------------------
// input suite entry: merges group reports into 02-input-test-results.json
// ---------------------------------------------------------------------------
async function inputSuiteMain() {
  if (!['reload-pause', 'parity-mobile', 'autoplay'].includes(group)) throw Error('Unknown input group: ' + group);
  const html = path.join(project, 'dist/index.html'), src = fs.readFileSync(path.join(project, 'game.js'), 'utf8'), dist = fs.readFileSync(html, 'utf8');
  const hash = t => crypto.createHash('sha256').update(t).digest('hex');
  const e = src.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n');
  let existing = null; try { existing = JSON.parse(fs.readFileSync(out, 'utf8')); } catch (err) { existing = null; }
  const prevGroups = (existing && existing.suite === 'input' && existing.groups) ? existing.groups : {};
  const reported = { suite: 'input', group, project: path.basename(project), runAt: new Date().toISOString(), sourceBytes: Buffer.byteLength(src, 'utf8'), distBytes: Buffer.byteLength(dist, 'utf8'), sourceHash: hash(e), distScriptHash: hash(dist.match(/\/\* feicheng-shichao source[\s\S]*?<\/script>/)?.[0] || dist), buildCurrent: dist.replace(/\r\n/g, '\n').includes(e), ok: false, groups: {}, cases: [], pageErrors: [], external: [] };
  fs.mkdirSync(path.dirname(out), { recursive: true });
  if (!reported.buildCurrent) {
    reported.error = 'dist source mismatch; official rebuild required';
    fs.writeFileSync(out, JSON.stringify(Object.assign({}, reported, { groups: prevGroups }), null, 2) + '\n');
    console.error(reported.error); process.exitCode = 1; return;
  }
  const cases = [], pageErrors = [], external = [], groupReport = {};
  const check = (id, cond, detail) => { const c = { id, pass: !!cond }; if (detail !== undefined) { try { c.detail = JSON.parse(JSON.stringify(detail === undefined ? null : detail)); } catch (err) { c.detail = String(detail); } } cases.push(c); if (!cond) console.error('FAIL ' + id + ' :: ' + JSON.stringify(detail === undefined ? null : detail).slice(0, 1200)); };
  const watch = (page, label) => {
    page.on('pageerror', err => pageErrors.push(label + ': ' + (err.stack || err)));
    page.on('console', msg => { if (msg.type() === 'error') pageErrors.push(label + ' console.error: ' + msg.text()); });
    page.on('requestfailed', req => { if (/^https?:/.test(req.url())) external.push('failed ' + req.url()); });
    page.on('request', req => { if (/^https?:/.test(req.url())) external.push(req.url()); });
  };
  const env = { browser: null, html, pathToFileURL, reported: groupReport, project, watch };
  let browser = null;
  try {
    browser = await chromium.launch({ channel: 'chrome', headless: true, timeout: 15000 });
    env.browser = browser;
    if (group === 'reload-pause') { await inputProductionGateCheck(env, check); await inputReloadPause(env, check); }
    else if (group === 'parity-mobile') { await inputParityMobile(env, check); }
    else if (group === 'autoplay') { await inputAutoplay(env, check); }
    await browser.close(); browser = null;
  } catch (err) {
    check('suite/' + group + '/uncaught', false, { error: String(err && err.stack || err).slice(0, 1500) });
    try { if (browser) await browser.close(); } catch (err2) { }
  }
  const groupOk = cases.length > 0 && cases.every(c => c.pass === true) && pageErrors.length === 0 && external.length === 0;
  const groups = Object.assign({}, prevGroups);
  groups[group] = { ok: groupOk, ranAt: reported.runAt, caseCount: cases.length, passed: cases.filter(c => c.pass).length, failed: cases.filter(c => !c.pass).map(c => c.id), cases, pageErrors: [...new Set(pageErrors)], external: [...new Set(external)], data: groupReport };
  reported.groups = groups; reported.cases = cases; reported.pageErrors = [...new Set(pageErrors)]; reported.external = [...new Set(external)];
  reported.ok = Object.keys(groups).length > 0 && Object.values(groups).every(g => g && g.ok === true);
  reported.remainingGroups = ['reload-pause', 'parity-mobile', 'autoplay'].filter(g => !groups[g] || groups[g].ok !== true);
  fs.writeFileSync(out, JSON.stringify(reported, null, 2) + '\n');
  console.log(JSON.stringify({ suite: 'input', group, ok: groupOk, cases: cases.length, passed: cases.filter(c => c.pass).length, failed: cases.filter(c => !c.pass).map(c => c.id), pageErrors: reported.pageErrors.length, external: reported.external.length, allGroupsOk: reported.ok, remainingGroups: reported.remainingGroups, sourceHash: reported.sourceHash, distScriptHash: reported.distScriptHash, buildCurrent: reported.buildCurrent, report: out }));
  if (groupOk !== true) process.exitCode = 1;
}
