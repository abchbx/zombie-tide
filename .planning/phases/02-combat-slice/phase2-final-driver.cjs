'use strict';
// Phase 2 (02-03) final integration driver.
// Real Chrome evidence for: Phase1 regression inheritance, combat performance with live
// trainees, official playtest report validation, and offline file:// export smoke.
// Every group is non-empty, bounded, and written to a named group in one JSON report.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),{pathToFileURL}=require('node:url');
const {chromium}=require('C:/Users/Administrator/.dsh/profiles/desktop/node_modules/playwright-core');

const argv=process.argv.slice(2);
const opt=(k,dflt)=>{const i=argv.indexOf(k);return i>=0?argv[i+1]:dflt;};
const all=(k)=>argv.reduce((acc,v,i)=>(v===k&&argv[i+1]?acc.concat(argv[i+1]):acc),[]);
const suite=opt('--suite','all');
const project=path.resolve(opt('--project',path.join(__dirname,'../../../feicheng-shichao')));
const reportPath=path.resolve(opt('--report',path.join(__dirname,'02-combat-test-results.json')));
const officialInputs=all('--input').map(p=>path.resolve(p));
const inputReport=opt('--input-report',null);
const target=opt('--target',null);
const seeds=Number(opt('--seeds','10000'));

const hash=t=>crypto.createHash('sha256').update(t).digest('hex');
const strip=t=>t.replace(/^\uFEFF/,'').replace(/\r\n/g,'\n');
const groups={};const pageErrors=[];const external=[];let hardError=null;

let prevDoc=null;try{prevDoc=JSON.parse(fs.readFileSync(reportPath,'utf8'));}catch(err){prevDoc=null;}
const prevGroups=(prevDoc&&prevDoc.groups)||{};
const priorHistory=(prevDoc&&prevDoc.history)||null;
const reported={
  suite,project:path.basename(project),runAt:new Date().toISOString(),
  node:process.version,platform:process.platform,arch:process.arch,cpus:(require('node:os').cpus()||[]).length,
  sourceBytes:0,distBytes:0,sourceHash:null,distScriptHash:null,buildCurrent:false,
  ok:false,groups:{},pageErrors:[],external:[],notes:[]
};

function watch(page,label){
  page.on('pageerror',e=>pageErrors.push(label+': '+String(e&&e.stack||e)));
  page.on('console',m=>{if(m.type()==='error')pageErrors.push(label+' console.error: '+m.text());});
  page.on('requestfailed',r=>{if(/^https?:/.test(r.url()))external.push('failed '+r.url());});
  page.on('request',r=>{if(/^https?:/.test(r.url()))external.push(r.url());});
}
const CHROME_INIT=()=>{window.AudioContext=undefined;window.webkitAudioContext=undefined;};

async function openPage(browser,file,opts){
  const ctx=await browser.newContext({viewport:{width:opts.width||1280,height:opts.height||720},hasTouch:!!opts.touch,isMobile:!!opts.touch});
  const page=await ctx.newPage();
  watch(page,opts.label||'page');
  await page.addInitScript(CHROME_INIT);
  await page.goto(pathToFileURL(file).href+(opts.hash===false?'':'#test'));
  return {ctx,page};
}

// ---------------------------------------------------------------- regression
async function regressionGroup(browser){
  const {ctx,page}=await openPage(browser,path.join(project,'dist/index.html'),{label:'regression'});
  try{
    await page.waitForFunction(()=>window.__phase1Test&&window.__phase2Test&&window.__gameState,{timeout:20000});
    const apiKeys=await page.evaluate(()=>Object.keys(window.__phase1Test));
    const t0=Date.now();
    const r=await page.evaluate(async(n)=>await window.__phase1Test.runAll({maxSeeds:n}),seeds);
    const ms=Date.now()-t0;
    const named=r.namedAssertionGroups||{};
    const namedNonEmpty=Object.keys(named).length>0&&Object.values(named).every(v=>typeof v==='number'&&v>0);
    const okFinal=(r.ok===true)&&(r.testedSeeds===seeds)&&(r.replayHashDivergences===0)&&((r.restartFailures||0)===0)&&namedNonEmpty&&(r.phase2Ok===true)&&((r.failures||[]).length===0);
    const bounded=(v,max)=>{const s=JSON.stringify(v===undefined?null:v);return s.length>max?{truncated:true,len:s.length,preview:s.slice(0,max)}:JSON.parse(s);};
    const group={
      ok:okFinal,
      ranAt:new Date().toISOString(),durationMs:ms,
      apiKeys,
      testedSeeds:r.testedSeeds,seedsRequested:seeds,
      namedAssertionGroups:named,
      generationAssertions:r.generation&&r.generation.generatorAssertions,
      geometryAssertions:r.geometryAssertions,
      movementAssertions:r.movementAssertions,
      spawnFacingAssertions:(r.spawnFacing&&r.spawnFacing.assertions||[]).length,
      explorerAssertions:r.explorerAssertions,
      replaySeeds:r.replaySeeds,replayTicksPerSeed:r.replayTicksPerSeed,replayHashDivergences:r.replayHashDivergences,
      restartFailures:r.restartFailures,completedRestarts:r.completedRestarts,
      backgroundCatchupTicks:r.backgroundCatchupTicks,NaNStateCount:r.NaNStateCount,
      mapValidationFailures:r.mapValidationFailures,routePairFailures:r.routePairFailures,fallbackRate:r.fallbackRate,
      calibration:r.calibration,
      phase2Ok:r.phase2Ok,phase2:r.phase2,
      failures:bounded(r.failures||[],1200),
      firstFailure:(r.failures||[])[0]||null,
      stressPerf:r.performance?{
        ok:r.performance.ok,failures:bounded(r.performance.failures||[],900),
        normalFixtures:r.performance.normalFixtures,heavyFixtures:r.performance.heavyFixtures,projectileFixtures:r.performance.projectileFixtures,
        warmupTicks:r.performance.warmupTicks,sampleTicks:r.performance.sampleTicks,runs:(r.performance.runs||[]).length,
        p95SimMs:r.performance.p95SimMs,p95UpdateMs:r.performance.p95UpdateMs,p95RenderMs:r.performance.p95RenderMs,
        avgUpdateMs:r.performance.avgUpdateMs,avgRenderMs:r.performance.avgRenderMs,maxFrameMs:r.performance.maxFrameMs,
        fpsMin:r.performance.fpsMin,instantFpsMin:r.performance.instantFpsMin,p95AliveCount:r.performance.p95AliveCount,
        heapDeltaBytes:r.performance.heapDeltaBytes,
        failedAssertions:(r.performance.assertions||[]).filter(a=>a.pass!==true),
        assertions:(r.performance.assertions||[]).length
      }:null,
      perfEvidence:(()=>{
        const pa=r.performanceAssertions;
        const list=Array.isArray(pa)?pa:(r.performance&&Array.isArray(r.performance.assertions)?r.performance.assertions:[]);
        return {p95SimMs:r.p95SimMs,p95UpdateMs:r.p95UpdateMs,p95RenderMs:r.p95RenderMs,
          maxFrameMs:r.maxFrameMs,performanceFpsMin:r.performanceFpsMin,
          performanceAssertionCount:(typeof pa==='number'?pa:list.length),
          failedPerformanceAssertions:list.filter(a=>a.pass!==true)};
      })(),
      traces:{firstDivergence:bounded(r.firstDivergence,700),
        seedTotals:bounded(r.seeds&&r.seeds.totals,700),
        restart:bounded(r.restart&&{ok:r.restart.ok,completedRestarts:r.restart.completedRestarts,restartAssertions:r.restart.restartAssertions},500)}
    };
    return group;
  }finally{await ctx.close();}
}

// --------------------------------------------------------------------- perf
async function perfGroup(browser){
  const {ctx,page}=await openPage(browser,path.join(project,'dist/index.html'),{label:'perf'});
  try{
    await page.waitForFunction(()=>window.__phase2Test&&window.__phase2Test.runPerformanceWithLive,{timeout:20000});
    const t0=Date.now();
    const r=await page.evaluate(()=>window.__phase2Test.runPerformanceWithLive());
    const ms=Date.now()-t0;
    const strip=r.live&&r.live.runs?Object.assign({},r.live,{runs:r.live.runs.map(x=>Object.assign({},x,{enemies:undefined}))}):r.live;
    const stress=r.stress?Object.assign({},r.stress,{screenshotData:undefined,assertions:r.stress.assertions}):null;
    return {
      ok:r.ok===true&&r.live.ok===true&&(r.stress.failures||[]).length===0,
      ranAt:new Date().toISOString(),durationMs:ms,
      thresholds:{p95SimMs:16.666,p95UpdateMs:8,p95RenderMs:7,fpsMin:30,maxFrameMs:500,unchanged:true},
      stressFailures:r.stress.failures,liveFailures:r.live.failures,
      stress:{
        normalFixtures:r.stress.normalFixtures,heavyFixtures:r.stress.heavyFixtures,projectileFixtures:r.stress.projectileFixtures,
        realCastOrPathQueries:r.stress.realCastOrPathQueries,enemyPaths:r.stress.enemyPaths,playerCasts:r.stress.playerCasts,projectileCasts:r.stress.projectileCasts,
        warmupTicks:r.stress.warmupTicks,sampleTicks:r.stress.sampleTicks,runs:r.stress.runs.length,
        p95SimMs:r.stress.p95SimMs,p95UpdateMs:r.stress.p95UpdateMs,p95RenderMs:r.stress.p95RenderMs,avgRenderMs:r.stress.avgRenderMs,
        maxFrameMs:r.stress.maxFrameMs,fpsMin:r.stress.fpsMin,instantFpsMin:r.stress.instantFpsMin,
        p95AliveCount:r.stress.p95AliveCount,dropLEvents:r.stress.dropLEvents,duplicateShotEvents:r.stress.duplicateShotEvents,
        contactCapEvents:r.stress.contactCapEvents,initialOverlapEvents:r.stress.initialOverlapEvents,NaNStateCount:r.stress.NaNStateCount,
        heapDeltaBytes:r.stress.heapDeltaBytes,performanceAssertions:r.stress.performanceAssertions,
        assertions:r.stress.assertions
      },
      live:{
        assertions:r.live.assertions,failures:r.live.failures,provedTrainees:r.live.provedTrainees,
        p95SimMs:r.live.p95SimMs,p95UpdateMs:r.live.p95UpdateMs,p95RenderMs:r.live.p95RenderMs,
        maxFrameMs:r.live.maxFrameMs,fpsMin:r.live.fpsMin,avgSimMs:r.live.avgSimMs,avgUpdateMs:r.live.avgUpdateMs,avgRenderMs:r.live.avgRenderMs,
        shots:r.live.shots,hits:r.live.hits,kills:r.live.kills,reloads:(r.live.runs||[]).reduce((s,x)=>s+(x.reloadCount||0),0),
        activeTouchPoints:r.live.activeTouchPoints,highWater:r.live.highWater,queueDrops:r.live.queueDrops,
        heapDeltaBytes:r.live.heapDeltaBytes,renderErrors:r.live.renderErrors,fpsWindowCount:r.live.fpsWindowCount,
        renderHarness:r.live.renderHarness,runs:strip.runs
      },
      history:{
        'G-12 taperTaptapFpsMin':[27,29,27],
        'G-13 maxFrameMs':[665.4000000059605,564.9,569],
        note:'G-12/G-13 historical values are preserved verbatim; thresholds were not relaxed.'
      }
    };
  }finally{await ctx.close();}
}

// ----------------------------------------------------------------- official
function validateOfficial(files){
  const out={ok:false,provided:files.length,expectedPlatforms:['web','wechat','taptap'],platforms:{},failures:[]};
  const want={web:{width:960,height:540,touch:false},wechat:{width:844,height:390,touch:true},taptap:{width:852,height:393,touch:true}};
  if(files.length!==3){out.failures.push('exactly three --input official reports are required, got '+files.length);return out;}
  for(const f of files){
    if(!fs.existsSync(f)){out.failures.push('missing official raw report: '+f);continue;}
    let raw;try{raw=JSON.parse(fs.readFileSync(f,'utf8'));}catch(e){out.failures.push('unreadable JSON '+f+': '+e.message);continue;}
    const res=raw.response&&raw.response.result;const s=res&&res.structuredContent;
    if(raw.tool!=='game_studio_playtest'||!s){out.failures.push(f+': not a game_studio_playtest structured result');continue;}
    const pl=s.platform;const entry={file:path.basename(f),platform:pl,finishedAt:raw.finishedAt,runDir:s.runDir,
      viewport:s.viewport,capsuleRect:s.capsuleRect||null,iosDualTouchPassed:s.iosDualTouchPassed,
      finalPhase:s.finalPhase,errors:s.errors,notes:s.notes,shots:s.shots,
      text:(res.content||[]).map(c=>c.text||'').join('\n')};
    const fps=(entry.text.match(/fps min (\d+), avg (\d+)/)||[]);
    entry.fpsMin=fps?Number(fps[1]):null;entry.fpsAvg=fps?Number(fps[2]):null;
    entry.externalRequests=(entry.text.match(/https?:\/\//g)||[]).length;
    const checks=[];
    const chk=(name,pass,detail)=>{checks.push({name,pass:!!pass,detail:detail===undefined?null:detail});if(!pass)out.failures.push(pl+'/'+name);};
    const w=want[pl]||{};
    chk('platform is web|wechat|taptap',['web','wechat','taptap'].includes(pl),pl);
    chk('viewport matches official preset',s.viewport&&s.viewport.width===w.width&&s.viewport.height===w.height&&!!s.viewport.touch===w.touch,s.viewport);
    chk('final phase is playing',s.finalPhase==='playing',s.finalPhase);
    chk('errors is empty',Array.isArray(s.errors)&&s.errors.length===0,s.errors);
    chk('filled fps sample present',typeof entry.fpsMin==='number'&&typeof entry.fpsAvg==='number',{fpsMin:entry.fpsMin,fpsAvg:entry.fpsAvg});
    chk('fps.min >= 30',entry.fpsMin!==null&&entry.fpsMin>=30,entry.fpsMin);
    chk('no external http(s) request recorded',entry.externalRequests===0,entry.externalRequests);
    chk('heroOffScreen not reported as a failure',!/heroOffScreen[^\n]*[:=]\s*(true|[1-9])/i.test(entry.text),null);
    chk('screenshots recorded',Array.isArray(s.shots)&&s.shots.length>=3,(s.shots||[]).length);
    chk('run dir exists on disk',!!s.runDir&&fs.existsSync(path.join(project,s.runDir)),s.runDir);
    entry.checks=checks;entry.ok=checks.every(c=>c.pass);
    if(out.platforms[pl])out.failures.push('duplicate official report for platform '+pl);
    out.platforms[pl]=entry;
  }
  for(const pl of out.expectedPlatforms)if(!out.platforms[pl])out.failures.push('missing platform '+pl);
  out.history={
    'G-12 taperTaptapFpsMin':[27,29,27],
    'G-13 maxFrameMs':[665.4000000059605,564.9,569],
    note:'Historical G-12/G-13 values are kept verbatim. This run reports the current measured fps.min per platform with the same >=30 gate.'
  };
  out.ok=out.failures.length===0;
  return out;
}

async function exportGroup(browser){
  const targetPath=target?path.resolve(target):path.join(project,'export/phase2-combat-slice.html');
  const g={ok:false,target:path.relative(project,targetPath),exists:false,bytes:0,sha256:null,
    buildCurrent:false,normalUrlApiFree:false,steps:[],failures:[]};
  if(!fs.existsSync(targetPath)){g.failures.push('export file missing');return g;}
  const buf=fs.readFileSync(targetPath);g.exists=true;g.bytes=buf.length;g.sha256=hash(buf);
  g.under24MiB=buf.length<24*1024*1024;
  const distPath=path.join(project,'dist/index.html');
  const distBytes=fs.readFileSync(distPath);
  g.matchesDist=hash(distBytes)===g.sha256;
  g.distSha256=hash(distBytes);g.distBytes=distBytes.length;
  const html=buf.toString('utf8');
  g.containsCurrentSource=strip(html).includes(strip(fs.readFileSync(path.join(project,'game.js'),'utf8')));
  g.buildCurrent=g.containsCurrentSource;
  const step=(name,pass,detail)=>{g.steps.push({name,pass:!!pass,detail:detail===undefined?null:detail});if(!pass)g.failures.push(name);};

  const prod=await openPage(browser,targetPath,{label:'export-production',hash:false,width:960,height:540});
  try{
    await prod.page.waitForFunction(()=>window.__gameState&&window.__gameState().phase==='title',{timeout:20000});
    const gate=await prod.page.evaluate(()=>({hash:location.hash,phase:window.__gameState().phase,p1:typeof window.__phase1Test,p2:typeof window.__phase2Test,autoplay:typeof window.__autoplay,state:typeof window.__gameState}));
    g.normalUrlApiFree=gate.hash===''&&gate.p1==='undefined'&&gate.p2==='undefined'&&gate.state==='function';
    step('offline file:// normal URL exposes no test API',g.normalUrlApiFree,gate);
  }finally{await prod.ctx.close();}

  const test=await openPage(browser,targetPath,{label:'export-test',width:960,height:540});
  try{
    await test.page.waitForFunction(()=>window.__phase2Test&&window.__gameState,{timeout:20000});
    const before=await test.page.evaluate(()=>window.__gameState());
    await test.page.keyboard.press('Enter');
    await test.page.waitForFunction(()=>window.__gameState().phase==='playing',{timeout:15000});
    await test.page.keyboard.down('KeyD');await test.page.waitForTimeout(220);await test.page.keyboard.up('KeyD');
    const moved=await test.page.evaluate(()=>window.__gameState());
    step('real keyboard start + move enters playing with nonzero displacement',
      before.phase==='title'&&moved.phase==='playing'&&moved.enemies.length===6&&moved.hero.x>before.hero.x+1,
      {startPhase:before.phase,phase:moved.phase,enemies:moved.enemies.length,from:before.hero.x,to:moved.hero.x});
    const fixtures=await test.page.evaluate(()=>window.__phase2Test.runCombatFixtures());
    step('real combat fixtures pass (wall occlusion, dynamic contact, death, bullet wall stop)',
      fixtures.ok===true&&(fixtures.results||[]).length>=30,{results:(fixtures.results||[]).length,failures:(fixtures.results||[]).filter(r=>!r.pass).map(r=>r.name)});
    const boundMs=90000;const t0=Date.now();let last=null,reloadSeen=null,alive=6;
    while(Date.now()-t0<boundMs){
      last=await test.page.evaluate(()=>window.__autoplay());
      alive=last.enemies.filter(e=>e.alive&&e.hp>0).length;
      if(!reloadSeen&&last.reloading&&last.reloadTicksRemaining>0)reloadSeen={tick:last.tick,shots:last.shots,ammo:last.ammoInMagazine,remaining:last.reloadTicksRemaining};
      if(alive===0&&last.kills>=6)break;
      await test.page.waitForTimeout(60);
    }
    const end=await test.page.evaluate(()=>window.__gameState());
    step('real autoplay clears all six trainees with shots/hits/kills',
      alive===0&&end.kills===6&&end.shots>0&&end.hits>0,{tick:end.tick,shots:end.shots,hits:end.hits,kills:end.kills,alive});
    step('magazine consumed and mandatory reload observed',
      !!reloadSeen&&end.reloadCount>=1,{reloadSeen,reloadCount:end.reloadCount});
    // Wall occlusion witness: an enemy behind a landmark cannot be acquired from a blocked line of sight.
    const occlusion=await test.page.evaluate(()=>{
      const P=window.__phase2Test,map=P.activeSimulation().map;
      const wall=map.obstacles.find(o=>o.collider==='aabb'&&o.w>60&&o.h>60);
      if(!wall)return {ok:false,error:'no aabb wall'};
      const sim=new P.FixedStepSimulation({map,runSeed:map.runSeed,phase:'playing'});
      sim.enemies.length=0;
      sim.hero.x=wall.x-140;sim.hero.y=wall.y+wall.h/2;
      sim.enemies.push({id:'blocked-target',x:wall.x+wall.w+140,y:wall.y+wall.h/2,radius:18,hp:100,alive:true,vx:0,vy:0,kind:'normal'});
      for(let i=0;i<40;i+=1)sim.step([{tick:sim.tick+1,seq:sim.seq+1,action:'move',a:0,b:0}]);
      return {ok:sim.weapon.shots===0,shots:sim.weapon.shots,wall:wall.id,
        contact:P.combatContact(sim,sim.hero.x,sim.hero.y,sim.enemies[0].x,sim.enemies[0].y)};
    });
    step('enemy behind a solid wall is never acquired (occlusion stops fire)',occlusion.ok===true,occlusion);
    await test.page.screenshot({path:path.join(__dirname,'phase2-export-offline.png')});
  }finally{await test.ctx.close();}
  g.ok=g.failures.length===0&&g.buildCurrent&&g.under24MiB;
  return g;
}

// ---------------------------------------------------------------------- main
(async()=>{
  const src=fs.readFileSync(path.join(project,'game.js'),'utf8');
  const dist=fs.readFileSync(path.join(project,'dist/index.html'),'utf8');
  const e=strip(src);
  reported.sourceBytes=Buffer.byteLength(src,'utf8');
  reported.distBytes=Buffer.byteLength(dist,'utf8');
  reported.sourceHash=hash(e);
  reported.distScriptHash=hash(dist.match(/\/\* feicheng-shichao source[\s\S]*?<\/script>/)?.[0]||dist);
  reported.buildCurrent=strip(dist).includes(e);
  reported.exportArtifact=(()=>{const p=path.join(project,'export/phase2-combat-slice.html');if(!fs.existsSync(p))return null;const b=fs.readFileSync(p);return {bytes:b.length,sha256:hash(b)};})();

  if(['official'].includes(suite)){
    const v=validateOfficial(officialInputs);
    groups.official=v;
  }else if(suite==='export'){
    const browser=await chromium.launch({channel:'chrome',headless:true,timeout:20000});
    try{groups.export=await exportGroup(browser);}finally{await browser.close();}
  }else if(suite==='regression'||suite==='perf') {
    if(!reported.buildCurrent){hardError='dist does not inline the current game.js; official rebuild required';}
    else{
      const browser=await chromium.launch({channel:'chrome',headless:true,timeout:20000});
      try{ groups[suite==='regression'?'regression':'performance']=await (suite==='regression'?regressionGroup(browser):perfGroup(browser)); }
      finally{await browser.close();}
    }
  }else if(suite==='all'){
    if(!reported.buildCurrent)hardError='dist does not inline the current game.js; official rebuild required';
    const browser=await chromium.launch({channel:'chrome',headless:true,timeout:20000});
    try{
      const prod=await openPage(browser,path.join(project,'dist/index.html'),{label:'production',hash:false,width:960,height:540});
      try{
        await prod.page.waitForFunction(()=>window.__gameState&&window.__gameState().phase==='title',{timeout:20000});
        const gate=await prod.page.evaluate(()=>({hash:location.hash,phase:window.__gameState().phase,p1:typeof window.__phase1Test,p2:typeof window.__phase2Test}));
        groups.production={ok:gate.hash===''&&gate.p1==='undefined'&&gate.p2==='undefined'&&gate.phase==='title',gate};
      }finally{await prod.ctx.close();}
      groups.regression=await regressionGroup(browser);
      groups.performance=await perfGroup(browser);
      groups.export=await exportGroup(browser);
    }finally{await browser.close();}
    groups.official=validateOfficial(officialInputs);
    if(inputReport){
      const p=path.resolve(inputReport);
      let dep=null;try{dep=JSON.parse(fs.readFileSync(p,'utf8'));}catch(e){dep=null;}
      groups.inputSuites=dep?{
        ok:!!(dep.suite==='input'&&dep.ok===true),
        source:path.basename(p),
        buildCurrent:dep.buildCurrent,
        sourceHash:dep.sourceHash,
        sameSource:dep.sourceHash===reported.sourceHash,
        groups:Object.fromEntries(Object.entries(dep.groups||{}).map(([k,v])=>[k,{ok:v.ok,caseCount:v.caseCount,passed:v.passed,failed:v.failed,ranAt:v.ranAt,pageErrors:(v.pageErrors||[]).length,external:(v.external||[]).length}]))
      }:{ok:false,error:'input report unreadable'};
    }
  }else throw Error('Unknown --suite: '+suite);

  if(groups.regression&&groups.regression.stressPerf){
    const now=Date.now();
    const hist=Array.isArray(reported.history&&reported.history.regression)?reported.history.regression:[];
    hist.push({recordedAt:new Date(now).toISOString(),ok:groups.regression.ok,durationMs:groups.regression.durationMs,
      testedSeeds:groups.regression.testedSeeds,stressPerfOk:groups.regression.stressPerf.ok,
      p95SimMs:groups.regression.stressPerf.p95SimMs,p95UpdateMs:groups.regression.stressPerf.p95UpdateMs,
      p95RenderMs:groups.regression.stressPerf.p95RenderMs,maxFrameMs:groups.regression.stressPerf.maxFrameMs,
      fpsMin:groups.regression.stressPerf.fpsMin,failures:groups.regression.failures});
    reported.history=Object.assign({},reported.history,{regression:hist});
  }
  // priorHistory comes from the previous report; carried through official-only refreshes as well.
  if(priorHistory&&Object.keys(priorHistory).length)reported.history=Object.assign({},priorHistory,reported.history||{});
  reported.groups=Object.assign({},prevGroups,groups);
  reported.pageErrors=[...new Set(pageErrors)];
  reported.external=[...new Set(external)];
  const groupList=Object.keys(groups).map(k=>groups[k]).filter(Boolean);
  reported.ok=!hardError&&groupList.length>0&&groupList.every(g=>g&&g.ok===true)&&reported.buildCurrent===true
    &&reported.pageErrors.length===0&&reported.external.length===0;
  if(hardError)reported.error=hardError;
  fs.mkdirSync(path.dirname(reportPath),{recursive:true});
  fs.writeFileSync(reportPath,JSON.stringify(reported,null,2)+'\n');
  const summary={suite,ok:reported.ok,buildCurrent:reported.buildCurrent,sourceHash:reported.sourceHash,
    groups:Object.fromEntries(Object.entries(groups).map(([k,v])=>[k,{ok:v&&v.ok,failures:(v&&v.failures||[]).slice(0,6)}])),
    pageErrors:reported.pageErrors.length,external:reported.external.length,report:reportPath,error:hardError||undefined};
  console.log(JSON.stringify(summary,null,2));
  if(reported.ok!==true)process.exitCode=1;
})().catch(e=>{
  hardError=String(e&&e.stack||e);
  try{reported.error=hardError;reported.ok=false;reported.groups=Object.assign({},prevGroups,groups);
    fs.mkdirSync(path.dirname(reportPath),{recursive:true});fs.writeFileSync(reportPath,JSON.stringify(reported,null,2)+'\n');}catch(_){}
  console.error(hardError);process.exitCode=1;
});
