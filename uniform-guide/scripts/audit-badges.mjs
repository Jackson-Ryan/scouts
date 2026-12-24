// Audits uniform-guide badge SVGs vs manifest. Exit 1 on hard errors.
import fs from 'node:fs'; import path from 'node:path'; import crypto from 'node:crypto';
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const man = JSON.parse(fs.readFileSync(path.join(root,'assets/badges/manifest.json'),'utf8'));
const errs=[], warns=[]; const hashes=new Map(); const listed=new Set();
const entries=Object.values(man.badges);
if (man.count!==entries.length) errs.push(`manifest count ${man.count} != ${entries.length}`);
const sizes=[];
for (const b of entries){
  const p=path.join(root,b.path); listed.add(path.resolve(p));
  if(!fs.existsSync(p)){errs.push(`missing ${b.path}`);continue;}
  const s=fs.readFileSync(p,'utf8'); sizes.push([b.id,s.length]);
  if(s.length!==b.bytes) warns.push(`bytes mismatch ${b.id}: ${s.length} vs ${b.bytes}`);
  if(!/^\s*(<\?xml[^>]*>\s*)?(<!--[\s\S]*?-->\s*)*<svg[\s>]/.test(s)||!/<\/svg>\s*$/.test(s)) errs.push(`not svg ${b.id}`);
  const tag=(s.match(/<svg[^>]*>/)||[''])[0];
  const vb=tag.match(/viewBox="([^"]*)"/);
  if(!vb) errs.push(`no viewBox ${b.id}`);
  else{const n=vb[1].trim().split(/[\s,]+/).map(Number);
    if(n.length!==4||n.some(x=>!isFinite(x))||n[2]<=0||n[3]<=0) errs.push(`bad viewBox ${b.id}: ${vb[1]}`);
    else{const ar=n[2]/n[3]; if(ar>4||ar<0.25) warns.push(`extreme AR ${b.id} ${ar.toFixed(2)}`);
      if(b.width&&b.height&&Math.abs(ar-b.width/b.height)/ar>0.05) warns.push(`manifest w/h vs viewBox AR ${b.id}: ${ar.toFixed(2)} vs ${(b.width/b.height).toFixed(2)}`);}}
  if(!(b.width>0&&b.height>0)) errs.push(`bad manifest dims ${b.id}`);
  if(/<(script|foreignObject)/i.test(s)) errs.push(`script/foreignObject ${b.id}`);
  if(/(?:xlink:)?href="(?!#|data:)/i.test(s)) errs.push(`external href ${b.id}`);
  if(/\sd=""/.test(s)) errs.push(`empty path ${b.id}`);
  if(!/<(path|rect|circle|ellipse|polygon|polyline|line|image|text|use)\b/.test(s)) errs.push(`no drawable ${b.id}`);
  // tag balance
  const open=(s.match(/<(?![\/!?])[^>]*[^\/]>/g)||[]).length, close=(s.match(/<\/[^>]+>/g)||[]).length;
  if(open!==close) warns.push(`tag imbalance ${b.id} ${open}/${close}`);
  const h=crypto.createHash('sha1').update(s).digest('hex'); (hashes.get(h)||hashes.set(h,[]).get(h)).push(b.id);
}
// data references
const src=['uniform-data.js','uniform-app.js','uniform-layout.js','uniform-svg.js','uniform-pdf.js'].map(f=>fs.readFileSync(path.join(root,'assets/js',f),'utf8')).join('\n');
const refs=new Set([...src.matchAll(/assets\/badges\/([a-z0-9-]+\/[a-z0-9-]+)\.svg/g)].map(m=>m[1]));
for(const r of refs) if(!man.badges[r]) errs.push(`data references missing badge ${r}`);
const templ=[...src.matchAll(/assets\/badges\/([a-z0-9-]+)\/([a-z0-9-]+)-\$\{/g)];
console.log(`data references ${refs.size} literal badge paths (+${templ.length} templated)`);
const walk=d=>fs.readdirSync(d,{withFileTypes:true}).flatMap(e=>e.isDirectory()?walk(path.join(d,e.name)):[path.join(d,e.name)]);
for(const f of walk(path.join(root,'assets/badges'))) if(f.endsWith('.svg')&&!listed.has(path.resolve(f))) errs.push(`orphan ${path.relative(root,f)}`);
for(const [h,ids] of hashes) if(ids.length>1) warns.push(`duplicate artwork: ${ids.join(', ')}`);
const mean=sizes.reduce((a,b)=>a+b[1],0)/sizes.length;
sizes.sort((a,b)=>b[1]-a[1]);
for(const [id,n] of sizes.slice(0,5)) if(n>150000||n>mean*8) warns.push(`heavy ${id} ${(n/1024).toFixed(0)}KB`);
console.log(`badges ${entries.length}, mean ${(mean/1024).toFixed(1)}KB, largest ${sizes[0][0]} ${(sizes[0][1]/1024).toFixed(0)}KB, total ${(sizes.reduce((a,b)=>a+b[1],0)/1048576).toFixed(2)}MB`);
const shapes={};entries.forEach(b=>shapes[b.shape]=(shapes[b.shape]||0)+1);console.log('shapes',JSON.stringify(shapes));
warns.forEach(w=>console.log('WARN',w)); errs.forEach(e=>console.log('ERROR',e));
console.log(`${errs.length} errors, ${warns.length} warnings`); process.exit(errs.length?1:0);
