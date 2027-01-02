'use strict';
const fs = require('node:fs'), path = require('node:path'), crypto = require('node:crypto');
const {pathToFileURL} = require('node:url');
const {chromium} = require('C:/Users/Administrator/.dsh/profiles/desktop/node_modules/playwright-core');
const project = path.resolve(__dirname, '../../../feicheng-shichao');
const artifact = path.join(project, 'dist/index.html');
const source = fs.readFileSync(path.join(project, 'game.js')), html = fs.readFileSync(artifact);
const sha = v => crypto.createHash('sha256').update(v).digest('hex');
const report = {sourceHash: sha(source), builtHash: sha(html), sourceIncluded: html.includes(source), groups: []};
function check(id, ok, actual) { report.groups.push({id, ok: Boolean(ok), actual}); }
async function main() {
  const browser = await chromium.launch({channel:'chrome', headless:true});
  try {
    const page = await browser.newPage({viewport:{width:960,height:540}});
    const url = pathToFileURL(artifact).href;
    await page.goto(url);
    const bridgeHidden = await page.evaluate(() => typeof window.__phase3Test === 'undefined');
    await page.goto(url+'#test'); await page.reload();
    await page.waitForFunction(() => !!window.__phase3Test);
    const cases = await page.evaluate(() => {
      const a = window.__phase3Test;
      const fixture = (waves = false) => a.makeWaveSim({phase:'playing', disableWaves:!waves, runSeed:91});
      const inspect = s => ({phase:s.phase,hp:s.hero.hp,t:s.playingTick,shots:s.weapon.shots,result:{...s.result}});
      const p = fixture(); a.setHeroHp(p,90);
      const boss = a.spawnKind(p,'boss',p.hero.x,p.hero.y);
      a.kill(p,boss.id); const drop = {...p.pickups[0]}; p.step([]);
      const heal = {drop,hp:p.hero.hp,left:p.pickups.length};
      const waves = [[1,100,50],[7,200,50],[2,40,10],[8,100,50]].map(([index,max,hp]) => {
        const s=fixture(true); a.setHeroMaxHp(s,max); a.setHeroHp(s,hp);
        s.wave.index=index; s.wave.spawnRemaining=0; s.wave.enemiesRemaining=0;
        // The production last-kill gate, with a zero-XP enemy to isolate the transition.
        const e=a.spawnKind(s,'summon',s.hero.x,s.hero.y); a.rawEnemy(s,e.id).xp=0;
        a.kill(s,e.id);
        return {index,max,hp,after:s.hero.hp,phase:s.phase,announced:s.announcements.filter(e=>e.kind==='wave_clear_heal').map(e=>e.amount)};
      });
      const s=fixture(true); a.setHeroHp(s,3); a.damageForFixture(s,30);
      a.installRun(s); const panel=a.renderNow().result;
      const before=inspect(s); for(let i=0;i<600;i++) s.step([]); a.damageForFixture(s,30);
      const after=inspect(s);
      function win(v) {
        v.wave.index=8; v.wave.spawnRemaining=0; v.wave.enemiesRemaining=2;
        const b=a.spawnKind(v,'boss',v.hero.x,v.hero.y);
        const e=a.spawnKind(v,'summon',v.hero.x,v.hero.y); a.rawEnemy(v,e.id).xp=0;
        a.kill(v,b.id); const bossFirst=v.phase;
        a.kill(v,e.id); a.installRun(v); a.renderNow();
        const first=inspect(v); for(let i=0;i<300;i++) v.step([]); a.renderNow();
        return {bossFirst,first,after:inspect(v),announced:v.announcements.filter(e=>e.kind==='result').length,transitions:v.phaseTransitionLog.filter(x=>x.to==='victory').length};
      }
      return {heal,waves,defeat:{before,after,panel},victory:win(fixture(true))};
    });
    check('pickup-heal', cases.heal.drop.ttl===900 && cases.heal.hp===100 && cases.heal.left===0, cases.heal);
    check('wave-clear-heal', cases.waves.every(x => {const heal=x.index===8?0:Math.min(10,Math.round(x.max*.15));return x.after===x.hp+heal && x.phase===(x.index===8?'playing':'rest') && JSON.stringify(x.announced)===JSON.stringify(heal?[heal]:[]);}), cases.waves);
    check('defeat-panel', cases.defeat.before.phase==='defeat' && cases.defeat.before.hp===0 && cases.defeat.panel.shown && ['kills','waveReached','survivalSeconds'].every(k=>cases.defeat.panel[k]===cases.defeat.before.result[k]) && JSON.stringify(cases.defeat.before)===JSON.stringify(cases.defeat.after), cases.defeat);
    const won=x=>x.bossFirst==='playing' && x.first.phase==='victory' && x.first.result.shown && x.announced===1 && x.transitions===1 && JSON.stringify(x.first)===JSON.stringify(x.after);
    check('victory-once', won(cases.victory), cases.victory);
    const map = await page.evaluate(() => {
      const a=__phase3Test, s=a.makeWaveSim({phase:'playing'}); a.damageForFixture(s,1e6); a.installRun(s);
      a.renderNow(); return {shown:s.result.shown, layout:s.map.layoutHash};
    });
    await page.keyboard.press('Enter'); await page.waitForFunction(() => __gameState().phase==='playing');
    const fresh=await page.evaluate(() => __gameState());
    const inputs={keyboard:map.shown && fresh.layoutHash!==map.layout && fresh.wave.index===1 && fresh.restartCount===1, bridgeHidden};
    for (const touch of [false,true]) {
      const inputPage = await browser.newPage({viewport:{width:960,height:540},hasTouch:touch});
      await inputPage.goto(url+'#test');
      await inputPage.waitForFunction(() => !!window.__phase3Test);
      const initial = await inputPage.evaluate(() => {
        const a=__phase3Test,s=a.makeWaveSim({phase:'playing'});
        a.damageForFixture(s,1e6); a.installRun(s); a.renderNow();
        const c=document.querySelector('#game').getBoundingClientRect();
        return {phase:s.phase,layout:s.map.layoutHash,x:c.left+c.width/2,y:c.top+c.height/2+78,touch:a.touchEnabled()};
      });
      if(touch) await inputPage.touchscreen.tap(initial.x,initial.y); else await inputPage.mouse.click(initial.x,initial.y);
      const after = await inputPage.waitForFunction(() => __gameState().phase==='playing', null, {timeout:5000})
        .then(() => inputPage.evaluate(() => ({phase:__gameState().phase,layout:__gameState().layoutHash,restarts:__gameState().restartCount})))
        .catch(e => ({error:String(e)}));
      inputs[touch?'touch':'mouse']={ok:initial.phase==='defeat' && (!touch || initial.touch) && after.phase==='playing' && after.restarts===1 && after.layout!==initial.layout,initial,after};
      await inputPage.close();
    }
    const next = await page.evaluate(() => {
      const a=__phase3Test,s=a.liveSurvivalFixture();
      s.phase='playing'; s.wave.index=8; s.wave.spawnRemaining=0; s.wave.enemiesRemaining=1;
      s.wave.clearHealIndex=undefined; s.progress.pendingLevelUps=0; s.progress.choices=[]; s.bossDefeated=false;
      const b=a.spawnKind(s,'boss',s.hero.x,s.hero.y); a.kill(s,b.id); a.renderNow();
      s.pickups.push({id:'old-pickup',x:s.hero.x,y:s.hero.y,ttl:900,heal:25});
      a.spawnKind(s,'summon',s.hero.x,s.hero.y); a.spawnProjectile(s,s.hero.x,s.hero.y,1,0,{seq:100000});
      window.__oldSurvival=s;
      return {phase:s.phase,map:s.map.layoutHash,restarts:s.restartCount,transitions:s.phaseTransitionLog.filter(x=>x.to==='victory').length};
    });
    await page.keyboard.press('Enter'); await page.waitForFunction(() => __gameState().phase==='playing',null,{timeout:8000});
    const reused=await page.evaluate(() => {
      const a=__phase3Test,s=a.liveSurvivalFixture(), old=window.__oldSurvival;
      const initial=a.renderNow(); const input=a.inputSnapshot();
      s.nextFirePlayingTick=1e6;
      const clean=()=>!s.enemies.some(e=>old.enemies.includes(e)||e.summoned) && !s.projectiles.some(p=>p.shotSeq===100000) && !s.pickups.length && !s.progress.pendingLevelUps && !s.progress.choices.length && !s.result.shown && s.result.kind===null && s.moveX===0 && s.moveY===0;
      s.hero.hp=s.hero.maxHp;
      let firstFailure=null; const clock=s.playingTick;
      for(let i=0;i<=600;i++){if(!clean()){firstFailure=i;break;}if(i<600)s.step([]);}
      const elapsed=s.playingTick-clock; const result={initial:initial.phase,map:initial.layoutHash,wave:initial.wave.index,restarts:initial.restartCount,input,firstFailure,elapsed};
      s.enemies.length=0; s.wave.index=8; s.wave.spawnRemaining=0; s.wave.enemiesRemaining=1;
      const b=a.spawnKind(s,'boss',s.hero.x,s.hero.y); a.kill(s,b.id); a.renderNow();
      return {result,second:{phase:s.phase,shown:s.result.shown,transitions:s.phaseTransitionLog.filter(x=>x.to==='victory').length}};
    });
    const r=reused.result;
    check('restart-new-map', inputs.keyboard && inputs.bridgeHidden && inputs.mouse.ok && inputs.touch.ok && next.phase==='victory' && r.map!==next.map && r.wave===1 && r.restarts===next.restarts+1, {inputs,victoryBefore:next,after:r});
    check('restart-clean', r.firstFailure===null && r.elapsed===600 && r.input.pending===0 && r.input.held===0 && r.input.stickOwner===null && r.input.accumulator>=0 && r.input.accumulator<1/60, r);
    check('restart-repeatable', next.phase==='victory' && next.transitions===1 && reused.second.phase==='victory' && reused.second.shown && reused.second.transitions===1, {first:next,second:reused.second});
  } finally { await browser.close(); }
}
main().catch(e=>check('exception',false,String(e.stack||e))).finally(()=>{
  report.ok=report.sourceIncluded && report.groups.length===7 && report.groups.every(g=>g.ok);
  const out=process.argv[2] || path.join(__dirname,'03-survival-probes.json');
  fs.writeFileSync(out,JSON.stringify(report,null,2)+'\n');
  console.log(JSON.stringify(report.groups.map(({id,ok})=>({id,ok})))); process.exitCode=report.ok?0:1;
});
