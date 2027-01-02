'use strict';
const fs=require('node:fs'),path=require('node:path'),{createHash}=require('node:crypto'),{pathToFileURL}=require('node:url');
const {chromium}=require('C:/Users/Administrator/.dsh/profiles/desktop/node_modules/playwright-core');
const arg=(key,fallback)=>{const i=process.argv.indexOf(key);return i<0?fallback:process.argv[i+1];};
const project=path.resolve(arg('--project',path.join(__dirname,'../../../feicheng-shichao'))),out=path.resolve(arg('--report',path.join(__dirname,'03-progress-formal-results.json')));
const html=path.join(project,'dist/index.html'), source=path.join(project,'game.js'), selected=arg('--group',null);
const sum=b=>createHash('sha256').update(b).digest('hex'), report={suite:'progress',startedAt:new Date().toISOString(),groups:[],pageErrors:[],ok:false};
(async()=>{let browser;try{
 const sourceBytes=fs.readFileSync(source),buildBytes=fs.readFileSync(html);
 report.sourceHash=sum(sourceBytes);report.builtHash=sum(buildBytes);report.buildMatchesSource=buildBytes.includes(sourceBytes);
 if(!report.buildMatchesSource)throw Error('dist/index.html does not inline the current game.js');
 browser=await chromium.launch({channel:'chrome',headless:true,timeout:30000});
 const page=await browser.newPage({viewport:{width:960,height:540}});
 page.on('pageerror',e=>report.pageErrors.push(String(e)));
 await page.goto(pathToFileURL(html).href+'#test');await page.waitForFunction(()=>window.__phase3Test&&window.__phase2Test);
 report.groups=await page.evaluate(selected=>{
  const A=window.__phase3Test,B=window.__phase2Test, rows=[]; let seq=0;
  const equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b),eps=(a,b)=>Math.abs(a-b)<1e-6;
  const limits={damage:5,fireRate:5,maxHp:5,moveSpeed:4,reload:4,extraProjectiles:4,pierce:3,bounce:3};
  const map=obstacles=>({runSeed:1701,layoutSeed:1701,attempt:0,layoutHash:'fixture-map',world:{w:A.internals.WORLD_W,h:A.internals.WORLD_H},spawn:{x:1200,y:1100},spawnAreaId:'fixture',spawnFacing:'east',introLandmarkId:'fixture',landmarks:[],roads:[],route:[],routeHints:[],safeSpawns:[{x:1200,y:1100}],obstacles});
  const make=(opts={})=>A.makeWaveSim({map:map([]),runSeed:0x1c1a2026,phase:'playing',disableWaves:true,...opts});
  const steps=(s,n)=>{for(let i=0;i<n;i++)s.step([]);};
  const cmd=(s,action,fields={})=>s.step([{tick:s.tick+1,seq:++seq,action,...fields}]);
  const pick=(s,a)=>cmd(s,'pickUpgrade',{a});
  const view=s=>({phase:s.phase,tick:s.tick,playingTick:s.playingTick,level:s.progress.level,xp:s.progress.xp,next:s.progress.xpToNext,pending:s.progress.pendingLevelUps,seq:s.progress.levelUpSeq,choices:s.progress.choices.map(c=>({...c})),levels:{...s.progress.levels},surgeStacks:s.progress.surgeStacks});
  const physical=s=>({clock:s.playingTick,hero:[s.hero.x,s.hero.y,s.hero.hp],enemies:s.enemies.map(x=>[x.id,x.x,x.y,x.hp]),bullets:s.projectiles.map(x=>[x.id,x.x,x.y,x.travelled]),ammo:s.weapon.ammoInMagazine,shots:s.weapon.shots,reload:s.weapon.reloadTicksRemaining});
  const target=(s,x,y=1100,hp=100000)=>{const e=A.spawnKind(s,'heavy',x,y);if(!e)throw Error('fixture spawn failed');A.setEnemyHp(s,e.id,hp);const raw=A.rawEnemy(s,e.id);raw.declaredVx=raw.declaredVy=0;s.injectedTrajectory=true;return raw;};
  const earn=(s,id,n)=>{let path=[];for(let i=0;i<24&&(s.progress.levels[id]||0)<n;i++){A.grantXp(s,s.progress.xpToNext-s.progress.xp);if(s.phase!=='levelup')break;const j=s.progress.choices.findIndex(c=>c.id===id);const selected=s.progress.choices[Math.max(0,j)];path.push(selected.id);pick(s,Math.max(0,j));}return path;};
  const group=(name,fn)=>{if(selected&&name!==selected)return;const checks=[];const ck=(id,ok,witness)=>checks.push({id,pass:!!ok,witness});try{fn(ck);}catch(e){ck('fixture-error',false,String(e.stack||e));}rows.push({name,ok:checks.length>0&&checks.every(r=>r.pass),checks});};
  group('levelup-freeze',ck=>{const s=make();target(s,1530);steps(s,1);A.grantXp(s,24);const a=view(s),p=physical(s);steps(s,60);cmd(s,'start');const b=view(s),q=physical(s);ck('live-projectile-freezes',a.phase==='levelup'&&p.enemies.length===1&&p.bullets.length>0&&b.tick-a.tick===61&&b.phase==='levelup'&&equal(p,q),{a,b,p,q});pick(s,0);steps(s,1);ck('pick-resumes-exactly-one-ticket',s.phase==='playing'&&s.progress.pendingLevelUps===0&&s.playingTick>p.clock,view(s));});
  group('pending-fifo',ck=>{const s=make(),r=make();const run=q=>{A.grantXp(q,132);let v=[view(q)];for(let i=0;i<3;i++){pick(q,0);v.push(view(q));}return v;};const a=run(s),b=run(r);ck('one-grant-and-three-fresh-tickets',equal(a.map(x=>x.pending),[3,2,1,0])&&equal(a.map(x=>x.seq),[1,2,3,3])&&a.every(x=>x.level===4&&x.xp===0&&x.next===84)&&a.slice(0,3).every(x=>x.phase==='levelup'&&x.choices.length===3)&&a[3].phase==='playing'&&a[3].choices.length===0,{a});ck('whole-offer-replay-and-selected-delta',equal(a,b)&&a.slice(0,3).every((x,i)=>(a[i+1].levels[x.choices[0].id]||0)===(x.levels[x.choices[0].id]||0)+1),{a,b});});
  group('choices-deterministic',ck=>{const draw=seed=>{const s=make({runSeed:seed});A.grantXp(s,132);const v=[];for(let i=0;i<3;i++){v.push(view(s).choices);pick(s,0);}return v;};const a=draw(34),b=draw(34),others=[35,36,37].map(draw);ck('multiple-ticket-seed-replay',equal(a,b)&&a.length===3&&a.every(v=>v.length===3)&&others.some(v=>!equal(a,v)),{a,b,others});});
  group('choices-legal',ck=>{const invalid=[-1,3,1.8,99,NaN,null,'0',undefined].map(a=>{const s=make();A.grantXp(s,24);const before=view(s);pick(s,a);const after=view(s);return {input:String(a),before,after};});ck('invalid-including-missing-index-no-consume',invalid.every(({before,after})=>equal({...before,tick:after.tick},after)),invalid);const legal=[0,1,2].map(i=>{const q=make();A.grantXp(q,24);const c=q.progress.choices[i];pick(q,i);return {i,c,after:view(q)};});ck('all-three-valid-indices-select-own-card',legal.every(x=>x.c&&x.after.pending===0&&(x.c.generic?x.after.surgeStacks===1&&equal(x.after.levels,{}):x.after.levels[x.c.id]===1&&(x.after.surgeStacks||0)===0)),legal);
   const s=make();for(const [k,v] of Object.entries(limits))s.progress.levels[k]=v;s.progress.levels.bounce=2;s.progress.levels.pierce=2;A.grantXp(s,24);const scoped=view(s);const pool=scoped.choices.filter(c=>c.generic!==true),fallback=scoped.choices.filter(c=>c.generic===true);const ids=scoped.choices.map(c=>c.id);ck('no-two-card-offer-required-three-or-empty',scoped.choices.length===3||(scoped.phase==='playing'&&scoped.choices.length===0&&scoped.pendingLevelUps===0),scoped);
   ck('nearly-exhausted-pool-keeps-legal-unique-cards-and-one-generic',pool.length===2&&fallback.length===1&&fallback[0].id==='genericSurge'&&new Set(ids).size===3&&pool.every(c=>c.level<=c.max&&c.level===(s.progress.levels[c.id]||0)+1&&s.progress.levels[c.id]<limits[c.id])&&fallback[0].level===1&&fallback[0].max===1,scoped);
   const gi=scoped.choices.findIndex(c=>c.id==='genericSurge'),pickGeneric=pick(s,gi),afterGeneric=view(s);ck('generic-selection-increments-surge-not-levels',gi>=0&&pickGeneric&&afterGeneric.surgeStacks===1&&equal(afterGeneric.levels,scoped.levels)&&afterGeneric.pending===scoped.pending-1&&A.progressStats(s).damage===25*(1+.2*scoped.levels.damage)*1.05,{scoped,gi,pickGeneric,afterGeneric,stats:A.progressStats(s)});
   const repeated=make();Object.assign(repeated.progress.levels,limits);repeated.progress.levels.bounce=2;repeated.progress.levels.pierce=2;A.grantXp(repeated,132);const ri=repeated.progress.choices.findIndex(c=>c.id==='genericSurge'),firstChoice=repeated.progress.choices.map(c=>c.id);pick(repeated,ri);const afterOne=view(repeated);const secondChoices=repeated.progress.choices.map(c=>c.id);pick(repeated,repeated.progress.choices.findIndex(c=>c.id==='genericSurge'));ck('generic-stacks-without-mutating-pool-or-levelmap',ri>=0&&afterOne.surgeStacks===1&&afterOne.pending===2&&secondChoices.includes('genericSurge')&&secondChoices.length===3&&new Set(secondChoices).size===3&&repeated.progress.surgeStacks===2&&equal(repeated.progress.levels,{...limits,bounce:2,pierce:2})&&repeated.progress.pendingLevelUps===1&&Math.abs(A.progressStats(repeated).damage-25*(1+.2*limits.damage)*(1+.05*2))<1e-9,{firstChoice,afterOne,secondChoices,after:view(repeated),stats:A.progressStats(repeated)});
   const empty=make();Object.assign(empty.progress.levels,limits);A.grantXp(empty,24);ck('fully-exhausted-pool-clears-ticket',empty.phase==='playing'&&empty.progress.pendingLevelUps===0&&empty.progress.choices.length===0&&(empty.progress.surgeStacks||0)===0,view(empty));});
  group('basic-stats-real',ck=>{
   for(const id of ['damage','fireRate','reload']){
    const trace=[0,limits[id]].map(v=>{
     const s=make();s.progress.levels[id]=v;const p=target(s,1360),before=p.hp;
     const fire=[];let reload=null,done=null;
     for(let i=0;i<305;i++){
      steps(s,1);
      if(s.combatReport.shots.at(-1)?.tick===s.playingTick)fire.push(s.playingTick);
      if(s.weapon.reloading&&!reload)reload=[s.playingTick,s.weapon.reloadTicksRemaining,s.weapon.ammoInMagazine];
      if(reload&&!s.weapon.reloading&&!done)done=[s.playingTick,s.weapon.ammoInMagazine];
     }
     return {level:v,fire,firstInterval:fire[1]-fire[0],reload,done,firstDamage:before-s.combatReport.hits[0]?.hp};
    });
    const [a,b]=trace;
    const pass={damage:a.firstDamage===25&&b.firstDamage===50,fireRate:a.firstInterval===8&&b.firstInterval===4,reload:a.reload?.[1]===96&&b.reload?.[1]===48&&a.reload?.[2]===0&&b.reload?.[2]===0&&a.done?.[0]-a.reload?.[0]===96&&b.done?.[0]-b.reload?.[0]===48};
    ck(id,pass[id],trace);
   }
   const move=make();move.progress.levels.moveSpeed=limits.moveSpeed;
   const pose=()=>({x:move.hero.x,y:move.hero.y,playingTick:move.playingTick,phase:move.phase});
   const start=pose();cmd(move,'move',{a:1,b:0});steps(move,59);const end=pose(),dx=end.x-start.x;
   ck('moveSpeed',start.phase==='playing'&&end.phase==='playing'&&end.playingTick-start.playingTick===60&&eps(end.y,start.y)&&Math.abs(dx-152)<=2,{level:move.progress.levels.moveSpeed,start,end,dx,expected:152,tolerance:2});
   const hp=make();A.setHeroHp(hp,30);
   const health=()=>({level:hp.progress.levels.maxHp||0,maxHp:hp.hero.maxHp,hp:hp.hero.hp,exposedMaxHp:A.gameStateFor(hp).heroMaxHp});
   const initial=health(),picks=[];
   for(let i=0;i<24&&health().level<limits.maxHp;i++){
    A.grantXp(hp,hp.progress.xpToNext-hp.progress.xp);
    if(hp.phase!=='levelup'||!hp.progress.choices.length)break;
    const found=hp.progress.choices.findIndex(c=>c.id==='maxHp'),index=Math.max(0,found);
    const choice={...hp.progress.choices[index]},before=health();pick(hp,index);picks.push({index,choice,before,after:health()});
   }
   const maxHpPicks=picks.filter(x=>x.choice.id==='maxHp'),final=health();
   ck('maxHp',initial.maxHp===100&&initial.hp===30&&maxHpPicks.length===5&&maxHpPicks.every(({before,after},i)=>before.level===i&&after.level===i+1&&after.maxHp===before.maxHp+20&&after.hp===before.hp+20&&after.exposedMaxHp===after.maxHp)&&final.level===5&&final.maxHp===200&&final.hp===130,{initial,picks,final});
  });
  group('multi-shot',ck=>{
   const s=make(),route=earn(s,'extraProjectiles',4),baseDamage=A.progressStats(make()).damage;
   s.progress.levels.damage=limits.damage;target(s,1370);
   const state=q=>({ammo:q.weapon.ammoInMagazine,triggers:q.weapon.shots,seq:q.weapon.shotSeq,capacity:q.weapon.rejections.capacity,emitted:q.combatReport.shots.length,active:q.projectilePool.filter(p=>p.active).length,worldProjectiles:q.projectiles.length});
   const before=state(s),damage=A.progressStats(s).damage;steps(s,1);const after=state(s);
   const f=s.combatReport.shots,angles=f.map(x=>Math.atan2(x.dirY,x.dirX));
   const active=s.projectilePool.filter(p=>p.active).map(p=>({seq:p.shotSeq,damage:p.damage}));
   ck('five-projectiles-one-round-one-trigger',s.progress.levels.extraProjectiles===4&&f.length===5&&new Set(f.map(x=>x.shotSeq)).size===5&&new Set(f.map(x=>x.tick)).size===1&&before.ammo-after.ammo===1&&after.triggers-before.triggers===1&&angles.every((x,i)=>eps(x,(i-2)*.06)),{route,f,angles,before,after});
   ck('all-five-live-projectiles-use-upgraded-damage',damage===50&&damage!==baseDamage&&active.length===5&&active.every(p=>p.damage===damage)&&equal(active.map(p=>p.seq).sort((a,b)=>a-b),f.map(p=>p.shotSeq).sort((a,b)=>a-b)),{baseDamage,damage,active});
   const blocked=make();blocked.progress.levels.extraProjectiles=4;target(blocked,1370);
   // Reserve the slots only; no in-flight bodies are injected into collision processing.
   for(const slot of blocked.projectilePool.slice(4))slot.active=true;
   const pre=state(blocked),free=blocked.projectilePool.length-pre.active;steps(blocked,1);const post=state(blocked);
   ck('four-free-slots-reject-entire-burst',free===4&&equal({...pre,capacity:pre.capacity+1},post),{free,pre,post});
  });
  group('pierce-no-repeat',ck=>{const s=make();const targets=[1280,1338,1396,1454,1512].map(x=>target(s,x));s.progress.levels.pierce=3;steps(s,35);const first=s.combatReport.shots[0],hit=s.combatReport.hits.filter(x=>x.shotSeq===first?.shotSeq),ids=hit.map(x=>x.enemyId);ck('one-production-projectile-four-distinct-hits',equal(ids,targets.slice(0,4).map(e=>e.id))&&hit.every(x=>x.hp<=99975),{first,hit,expected:targets.map(e=>e.id)});});
  group('bounce-no-repeat',ck=>{const wall=(id,x)=>({id,x,y:1020,w:12,h:160});const s=make({map:map([wall('left',1140),wall('right',1300)])});const e=target(s,1250);Object.assign(s.progress.levels,{bounce:3,pierce:3});steps(s,1);const first=s.combatReport.shots[0];s.nextFirePlayingTick=10000;const samples=[];for(let i=0;i<55;i++){steps(s,1);const p=s.projectilePool.find(x=>x.shotSeq===first?.shotSeq);if(p)samples.push({x:p.x,dir:p.dirX,remaining:p.bounceRemaining,active:p.active,travelled:p.travelled,hp:e.hp});}const impacts=s.combatReport.impacts.filter(x=>x.shotSeq===first?.shotSeq),hits=s.combatReport.hits.filter(x=>x.shotSeq===first?.shotSeq),walls=impacts.filter(x=>x.kind==='wall').map(x=>x.id);ck('three-reversals-fourth-wall-stops-and-hit-dedup',equal(walls,['right','left','right','left'])&&hits.length===1&&hits[0].enemyId===e.id&&e.hp===99975&&samples.some(p=>p.remaining===2&&p.dir<0)&&samples.some(p=>p.remaining===1&&p.dir>0)&&samples.at(-1)?.active===false,{first,impacts,hits,samples});});
  group('choices-exposed',ck=>{const s=make();const before=A.gameStateFor(s);A.grantXp(s,24);const during=A.gameStateFor(s),v=view(s);const expected=v.choices.map(c=>({...c}));during.choices[0].id='tampered';const again=A.gameStateFor(s);pick(s,0);const after=A.gameStateFor(s);ck('snapshot-copies-actual-three-and-clears-after-choice',before.choices.length===0&&expected.length===3&&equal(again.choices,expected)&&expected.every(x=>x.name&&x.level===1&&limits[x.id]===x.max)&&again.level===2&&again.xp===0&&again.xpToNext===44&&again.pendingLevelUps===1&&after.choices.length===0&&after.pendingLevelUps===0,{before:before.choices,during:again.choices,after:after.choices});});
  return rows;
 },selected);
 if(!selected||selected==='autoplay-clean'){
 const live=await page.evaluate(async()=>{
  const A=window.__phase3Test,B=window.__phase2Test,checkpoints=[];const small=g=>({phase:g.phase,t:g.tick,pending:g.pendingLevelUps,choices:g.choices.map(c=>c.id),levels:g.upgrades,seed:g.runSeed,layout:g.layoutSeed,v:g.autoplayCommandViolations,wave:g.wave.index});
  const wait=async pred=>{for(let i=0;i<180;i++){const g=window.__gameState();if(pred(g))return small(g);await new Promise(r=>setTimeout(r,16));}return small(window.__gameState());};
  const get=()=>small(window.__gameState());const inputs=()=>B.inputHistory();
  const auto=fields=>{const g=window.__gameState();window.__autoplay(fields?{...g,...fields}:g);return {after:get(),pending:inputs().pending,last:inputs().autoplayViolationLog?.at(-1)};};
  const title=get();const start=auto();const playing=await wait(g=>g.phase==='playing'&&g.tick>2);
  const active=B.activeSimulation();A.grantXp(active,24);const level=get();const good=auto({action:'pickUpgrade',a:0});const resumed=await wait(g=>g.phase==='playing'&&g.pendingLevelUps===0);
  // The only forced states are #test scenarios. The command and rAF consumption are production.
  const rest=A.makeWaveSim({phase:'rest',disableWaves:false});rest.wave.index=1;rest.wave.restTicksRemaining=2;A.installRun(rest);const restBefore=get();const restCommand=auto();const restAfter=await wait(g=>g.phase==='playing');
  const results=[];for(const phase of ['victory','defeat']){const s=A.makeWaveSim({phase});A.installRun(s);const before=get(),queued=auto({action:'restartRun'});const after=await wait(g=>g.phase==='playing');results.push({before,queued,after});}
  const cleanFinal=get();
  const run=A.makeWaveSim({phase:'playing',disableWaves:true});A.installRun(run);await wait(g=>g.tick>2);const playBefore=get();const control=auto();const inv1=auto({action:'pickUpgrade',a:0});
  const rev=A.makeWaveSim({phase:'playing',disableWaves:true});A.grantXp(rev,24);A.installRun(rev);const levelBefore=get();const inv2=auto({action:'pickUpgrade',a:5});const refused=await wait(g=>g.tick>levelBefore.t);
  const canvas=document.getElementById('game'),pixels=canvas.getContext('2d').getImageData(0,0,1,1).data;
  return {title,start,playing,level,good,resumed,restBefore,restCommand,restAfter,results,cleanFinal,playBefore,control,inv1,levelBefore,inv2,refused,canvas:{w:canvas.width,h:canvas.height,pixel:[...pixels]}};
 });
 const checks=[],ck=(id,pass,witness)=>checks.push({id,pass:!!pass,witness});
 ck('live-canvas-title-to-playing',live.canvas.w>0&&live.canvas.h>0&&live.canvas.pixel[3]>0&&live.title.phase==='title'&&live.start.pending.some(x=>x.action==='start')&&live.playing.phase==='playing'&&live.playing.t>2,{title:live.title,start:live.start,playing:live.playing,canvas:live.canvas});
 ck('real-autoplay-picks-and-resumes',live.level.phase==='levelup'&&live.level.pending===1&&live.level.choices.length===3&&live.good.pending.some(x=>x.action==='pickUpgrade'&&x.a===0)&&live.resumed.phase==='playing'&&live.resumed.pending===0&&live.resumed.levels[live.level.choices[0]]===1,{before:live.level,after:live.resumed,queue:live.good});
 ck('real-rest-to-playing',live.restBefore.phase==='rest'&&live.restCommand.pending.length===0&&live.restAfter.phase==='playing'&&live.restAfter.wave===2,{before:live.restBefore,queued:live.restCommand,after:live.restAfter});
 ck('both-result-autoplay-restart-with-different-map',live.results.every(x=>x.queued.pending.some(q=>q.action==='restartRun')&&x.after.phase==='playing'&&x.before.seed!==x.after.seed&&x.before.layout!==x.after.layout),live.results);
 ck('clean-path-zero-violations',[live.playing,live.resumed,live.restAfter,live.cleanFinal,...live.results.flatMap(v=>[v.queued.after,v.after])].every(x=>x.v===0),live.cleanFinal);
 ck('playing-pick-refused-logged',live.control.after.v===live.playBefore.v&&live.inv1.after.v-live.playBefore.v===1&&!live.inv1.pending.some(q=>q.action==='pickUpgrade'),{before:live.playBefore,control:live.control,tested:live.inv1});
 ck('out-of-bounds-levelup-pick-refused-logged',live.inv2.after.v-live.levelBefore.v===1&&!live.inv2.pending.some(q=>q.action==='pickUpgrade')&&live.refused.phase==='levelup'&&live.refused.pending===live.levelBefore.pending,{before:live.levelBefore,tested:live.inv2,after:live.refused});
 report.groups.push({name:'autoplay-clean',ok:checks.every(x=>x.pass),checks});
 }
 report.sourceStillMatches=sum(fs.readFileSync(source))===report.sourceHash&&sum(fs.readFileSync(html))===report.builtHash;
 report.selectedGroup=selected;
 report.ok=report.sourceStillMatches&&report.groups.length===(selected?1:10)&&report.groups.every(x=>x.ok)&&report.pageErrors.length===0;
 }catch(e){report.error=String(e.stack||e);}finally{if(browser)await browser.close();report.finishedAt=new Date().toISOString();fs.writeFileSync(out,JSON.stringify(report,null,2)+'\n');}
 console.log(JSON.stringify({ok:report.ok,source:report.sourceHash,built:report.builtHash,error:report.error,groups:report.groups.map(g=>[g.name,g.ok,g.checks.filter(c=>!c.pass).map(c=>c.id)])}));if(!report.ok)process.exitCode=2;
})();
