/* In-memory probe only, no source edits, same work on each run. */
'use strict';
const fs=require('node:fs'),path=require('node:path');
const {pathToFileURL}=require('node:url');
const {chromium}=require('C:/Users/Administrator/.dsh/profiles/desktop/node_modules/playwright-core');
(async()=>{const browser=await chromium.launch({channel:'chrome',headless:true});try{
const page=await browser.newPage({viewport:{width:1280,height:720},deviceScaleFactor:1});
await page.goto(pathToFileURL(path.resolve(__dirname,'../../../feicheng-shichao/dist/index.html')).href+'#test',{waitUntil:'load'});
await page.waitForFunction(()=>window.__phase1Test?.ready);
const cdp=await page.context().newCDPSession(page);
const report=await page.evaluate(async()=>{
 const t=performance.now(),trace=window.__trace,log=[];
 const raf=()=>new Promise(r=>window.requestAnimationFrame(r));
 const sleep=ms=>new Promise(r=>setTimeout(r,ms));
 const c=document.createElement('canvas'); c.width=1280;c.height=720;
 const ctx=c.getContext('2d');const one=performance.now();
 ctx.fillStyle='#123456';ctx.fillRect(0,0,1280,720);ctx.getImageData(0,0,1,1);
 log.push({label:'trivial',start:one-one,duration:performance.now()-one});
 const report=window.__phase1Test.runPerformance();
 delete report.screenshotData;
 const heap=performance.memory?.usedJSHeapSize;
 for(const mode of ['sync','raf','sync','raf']){
  for(let rep=0;rep<6;rep++){
   let start=performance.now();
   if(mode==='raf') await raf();
   const invoke=performance.now();
   window.__phase1Test.runPerformance();
   const end=performance.now();
   log.push({mode,rep,invoke:invoke-start,duration:end-invoke,heap:performance.memory?.usedJSHeapSize});
  }
 }
 return {report,log,heapAfter:performance.memory?.usedJSHeapSize};
});
fs.writeFileSync(path.join(__dirname,process.argv[2]||'g13-flush-probe.json'),JSON.stringify({generatedAt:new Date().toISOString(),browser:await browser.version(),report,log:report.log},null,2));
process.stdout.write(JSON.stringify({max:report.report.maxFrameMs,runs:report.report.runs,log:report.log.map(x=>[x.mode,x.rep,Math.round(x.duration)])})+'\n');
}finally{await browser.close();}})().catch(e=>{console.error(e.stack||e);process.exitCode=1;});
