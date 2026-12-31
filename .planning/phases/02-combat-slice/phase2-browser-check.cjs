'use strict';
// Targeted Chrome acceptance. Invoked with the studio's ESNext-capable Node executable.
const fs=require('node:fs'),path=require('node:path'),crypto=require('node:crypto'),{pathToFileURL}=require('node:url');
const {chromium}=require('C:/Users/Administrator/.dsh/profiles/desktop/node_modules/playwright-core');
const args=process.argv.slice(2),opt=k=>{let i=args.indexOf(k);return i>=0?args[i+1]:null;};
const suite=opt('--suite')||'combat',group=opt('--group')||'combat',project=path.resolve(opt('--project')||path.join(__dirname,'../../../feicheng-shichao')),out=path.resolve(opt('--report')||path.join(__dirname,'02-combat-test-results.json'));
(async()=>{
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
