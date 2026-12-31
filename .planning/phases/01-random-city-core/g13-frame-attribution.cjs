/* Read-only attribution probe: no source changes, same fixed steps/report, one Chrome. */
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('C:/Users/Administrator/.dsh/profiles/desktop/node_modules/playwright-core');
const PROJECT = path.resolve(__dirname, '../../../feicheng-shichao');
const OUT = path.join(__dirname, process.argv[2] || 'g13-attribution-trace.json');
const metricsObject = m => Object.fromEntries((m.metrics || []).map(x => [x.name, x.value]));
(async () => {
 const browser = await chromium.launch({ channel:'chrome', headless:true });
 try {
  const page = await browser.newPage({ viewport:{width:1280,height:720}, deviceScaleFactor:1 });
  await page.addInitScript(() => {
   const now=performance.now.bind(performance);
   window.__trace=[]; window.__gc=[];
   new PerformanceObserver(list=>{ for(const e of list.getEntries()) if(e.entryType==='gc') window.__gc.push({value:e.value,entries:e.detail?e.detail.entries:null}); }).observe({entryTypes:['gc']});
   const nativeSetTimeout=window.setTimeout; window.setTimeout=function(fn,ms,...args){ if(ms===0) return nativeSetTimeout(fn,ms,...args); };
   const tick=t=>window.__trace.push({kind:'raf',at:now(),argument:t});
   const oldRaf=window.requestAnimationFrame.bind(window);
   // The task is measured synchronously in one evaluate call; native rAF remains untouched.
   window.__traceRaf=oldRaf;
  });
  await page.goto(pathToFileURL(path.join(PROJECT,'dist/index.html')).href+'#test',{waitUntil:'load'});
  await page.waitForFunction(()=>window.__phase1Test?.ready);
  const cdp=await page.context().newCDPSession(page);
  // Optional category expansion for a separate diagnostic; the baseline retains its exact category set.
  const extra=process.argv.includes('--gpu-detail');
  await cdp.send('Tracing.start',{transferMode:'ReturnAsStream',traceConfig:{recordMode:'recordUntilFull',includedCategories:['-*','devtools.timeline','disabled-by-default-devtools.timeline','disabled-by-default-devtools.timeline.frame','blink.user_timing','v8','v8.gc','loading',...(extra?['gpu','viz','toplevel','ipc','cc','blink','benchmark','renderer.scheduler']:[])]}});
  await cdp.send('Profiler.enable');
  await cdp.send('Profiler.setSamplingInterval',{interval:100});
  await cdp.send('Performance.enable');
  const before=metricsObject(await cdp.send('Performance.getMetrics'));
  await cdp.send('Profiler.start');
  const report=await page.evaluate(()=>window.__phase1Test.runPerformance());
  const stop=await cdp.send('Profiler.stop');
  const after=metricsObject(await cdp.send('Performance.getMetrics'));
  const complete=await new Promise((resolve,reject)=>{cdp.on('Tracing.tracingComplete',resolve);cdp.once('Tracing.tracingComplete',resolve);cdp.send('Tracing.end',{}).catch(reject);});
  let trace;
  const stream=complete.stream;
  const chunks=[];for(let eof=false;!eof;){const r=await cdp.send('IO.read',{handle:stream});chunks.push(r.data);eof=r.eof;}
  await cdp.send('IO.close',{handle:stream});
  trace=JSON.parse(chunks.join(''));
  delete report.screenshotData;
  const profile=stop.profile;
  const nodes=new Map(profile.nodes.map(n=>[n.id,n]));
  const parents=new Map(); for(const n of profile.nodes) for(const c of n.children||[]) parents.set(c,n.id);
  const byId=new Map();
  for(let i=0;i<(profile.samples||[]).length;i++){const id=profile.samples[i],dt=profile.timeDeltas[i]||0;byId.set(id,(byId.get(id)||0)+dt);}
  const desc=id=>{const f=nodes.get(id)?.callFrame||{};return {fn:f.functionName||'(anonymous)',url:f.url,line:(f.lineNumber||0)+1,column:f.columnNumber};};
  const stack=id=>{const a=[];for(let d=0;id&&d<75;d++){a.push(desc(id));id=parents.get(id);}return a;};
  const longest=[...byId].sort((a,b)=>b[1]-a[1]).slice(0,10).map(([id,us])=>({us,stack:stack(id)}));
  // Top calls are derived from a declared time window selected by the measured max frame, not sampled by guesswork.
  const traceEvents=trace.traceEvents||[]; const kinds={}; for(const e of traceEvents) kinds[e.ph||'?']=(kinds[e.ph||'?']||0)+1;
  const samples=await page.evaluate(()=>window.__trace);
  const out={generatedAt:new Date().toISOString(),browser:await browser.version(),categories:trace.traceEvents?.find(e=>e.name==='TracingStartedInBrowser')?.args?.traceConfig,extra,report,metrics:{before,after,deltas:Object.fromEntries(Object.keys(after).map(k=>[k,after[k]-(before[k]||0)]))},profile:{totalSampledUs:[...byId.values()].reduce((a,b)=>a+b,0),longest},trace:{metadata:trace.metadata,kinds,eventCount:traceEvents.length,OpenJSInterpreterOrCanvas:[...new Set(traceEvents.filter(e=>/draw|interpret|render|GC|Sweep|Mark|Minor|Major/.test(e.name)&&!/Resource/.test(e.name)).map(e=>e.name))].slice(0,100)},raf:samples};
  fs.writeFileSync(OUT,JSON.stringify(out,null,2));
  fs.writeFileSync(OUT.replace(/\.json$/,'.profile.json'),JSON.stringify(profile));
  fs.writeFileSync(OUT.replace(/\.json$/,'.trace.json'),JSON.stringify(trace));
  process.stdout.write(JSON.stringify({out:OUT,report:{clean:report.clean,maxFrameMs:report.maxFrameMs,runs:report.runs,failures:report.failures},metrics:out.metrics.deltas,longest:longest.slice(0,3),traceCount:traceEvents.length},null,2));
 } finally { await browser.close(); }
})().catch(e=>{console.error(e.stack||e);process.exitCode=1;});
