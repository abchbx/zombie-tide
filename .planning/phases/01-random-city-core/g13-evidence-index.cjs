'use strict';
const fs=require('node:fs'), path=require('node:path');
const p=__dirname, root=path.resolve(p,'../../../feicheng-shichao');
const hash=f=>{const b=fs.readFileSync(path.join(root,f));return {bytes:b.length,sha256:require('node:crypto').createHash('sha256').update(b).digest('hex').toUpperCase()};};
const fileList=['assets/ASSETS.json','assets/background.svg','assets/hero.svg','assets/enemy.svg','assets/pickup.svg','game.js','dist/index.html','export/phase1-city-core.html','export/phase1-skeleton.html'];
const a=[];
for(const f of fs.readdirSync(p).filter(x=>x.endsWith('.json'))){try{let j=JSON.parse(fs.readFileSync(path.join(p,f))); if(j.result?.structuredContent&&!j.performance&&!j.suite)j=j.result.structuredContent;const r=j.performance; if(!r||j.failed)continue; if(a.some(x=>x.file===f))continue; a.push({file:f,suite:j.suite,at:j.generatedAt,clean:j.clean,ok:j.ok,source:j.source,max:r.maxFrameMs,runMax:r.runs?.map(x=>x.maxFrameMs),p95R:r.p95RenderMs,p95sim:r.p95SimMs,heap:r.heapDeltaBytes,broad:r.broadPhaseBuilds,assert:j.performanceAssertions,fail:j.failures,errors:j.errors});}catch{}}
a.sort((a,b)=>String(a.at).localeCompare(String(b.at)));
fs.writeFileSync(path.join(p,'g13-existing-perf-ledger.json'),JSON.stringify(a,null,2)+'\n');
fs.writeFileSync(path.join(p,'g13-asset-fingerprints.json'),JSON.stringify({generatedAt:new Date().toISOString(),files:fileList.map(f=>({file:'feicheng-shichao/'+f,...hash(f)}))},null,2)+'\n');
for(const x of a)console.log(x.file,x.at,x.clean,x.max,x.runMax?.join(','),x.p95R,x.fail?.join(' | '));
for(const f of fileList)console.log(f,JSON.stringify(hash(f)));
