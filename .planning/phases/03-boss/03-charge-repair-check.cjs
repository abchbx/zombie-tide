'use strict';
// Read a live boss position BEFORE freezing the public snapshot; both are read-only.
const fs=require('node:fs'),path=require('node:path'),{pathToFileURL}=require('node:url');
const {chromium}=require('C:/Users/Administrator/.dsh/profiles/desktop/node_modules/playwright-core');
const project=path.resolve('feicheng-shichao'), html=path.join(project,'dist/index.html');
(async()=>{const browser=await chromium.launch({channel:'chrome',headless:true,timeout:30000});
try {const page=await browser.newPage();await page.goto(pathToFileURL(html).href+'#test');await page.waitForFunction(()=>window.__phase3Test);
const result=await page.evaluate(()=>{
 const a=window.__phase3Test,s=a.makeWaveSim({runSeed:0});s.wave.index=7;s.wave.spawnRemaining=0;s.wave.enemiesRemaining=0;s.wave.spawned=0;s.wave.spawnTimer=999999;s.weapon.ammoInMagazine=0;s.weapon.reloading=true;s.weapon.reloadTicksRemaining=1e9;s.nextFirePlayingTick=1e9;s.enemyProjectilePool.forEach(p=>p.active=false);s.enemies.forEach(e=>{if(e.alive)e.hp=0;});if(!a.spawnBoss(s))return {spawn:false};
 const place=a.placeBoss(s,{abilityIndex:0,cooldownRemaining:0});const before={x:s.boss.x,y:s.boss.y,raw:place,xLive:s.boss.x,phase:s.boss.ai.phase};let error=null;for(let i=0;i<66&&!error;i++){try{a.tick(s,[]);}catch(e){error=e.message;break;}}
 if(error)return {before,after:null,error,errorPhase:s.boss.ai.phase};
 const prev={x:s.boss.x,y:s.boss.y,phase:s.boss.ai.phase,warning:s.boss.ai.warning};try{a.tick(s,[]);}catch(e){error=e.message;}
 const after={x:s.boss.x,y:s.boss.y,phase:s.boss.ai.phase,vx:s.boss.vx,vy:s.boss.vy,travelled:s.boss.ai.chargeTravelled};
 const step=a.tables.bossAbilities[0].speed*a.constants.FIXED_DT;
 const finite=[s.boss.x,s.boss.y,s.boss.vx,s.boss.vy,s.boss.ai.chargeTravelled].every(Number.isFinite);
 return {before:place,prev,after,expectedStep:step,finite,travelled:after.travelled,error};
});const dst=path.join(__dirname,'03-charge-repair-result.json');fs.writeFileSync(dst,JSON.stringify({sourceIncluded:fs.readFileSync(html,'utf8').includes(fs.readFileSync(path.join(project,'game.js'),'utf8')),result},null,2)+'\n');console.log(JSON.stringify(result));}finally{await browser.close();}})().catch(e=>{console.error(e.stack);process.exitCode=1;});
