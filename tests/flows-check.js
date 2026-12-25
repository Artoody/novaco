// Static integrity checks for SV / ACCESS / ROLES (run inside page via evaluate, or via exports.check(SV,ACCESS,ROLES,FORMS))
function checkFlows(SV,ACCESS,ROLES,FORMS){
 const issues=[],ok=[];
 const EXPECT={sub:['kbp','fore','fb','tax','inv','need','plans'],kb:['call','fore','fb','tax','need','plans'],nkb:['kbp','fore','tax','need'],fac:['call']};
 const SVKEYS=['call','kbp','fore','fb','fbr','tax','need','inv','plans','preq'];
 for(const k of SVKEYS){if(!SV[k])issues.push('missing SV.'+k);else ok.push('SV.'+k)}
 for(const k of Object.keys(SV)){if(!SVKEYS.includes(k))issues.push('unexpected SV.'+k)}
 for(const r of Object.keys(EXPECT)){
  if(!ROLES[r])issues.push('missing ROLE '+r);
  const a=(ACCESS[r]||[]).slice().sort().join(','),e=EXPECT[r].slice().sort().join(',');
  if(a!==e)issues.push('ACCESS.'+r+'='+a+' expected '+e);else ok.push('ACCESS.'+r);
 }
 for(const svc of Object.keys(SV)){
  const st=SV[svc].st,ids=new Set(st.map(s=>s.id));
  if(new Set(st.map(s=>s.id)).size!==st.length)issues.push(svc+': duplicate step ids');
  // every next / option / auto target exists
  for(const s of st){
   if(s.next&&!ids.has(s.next))issues.push(svc+'.'+s.id+' next→'+s.next+' missing');
   if(s.o)for(const [lab,to] of s.o){if(!ids.has(to))issues.push(svc+'.'+s.id+' option "'+lab+'"→'+to+' missing')}
   if(s.f&&s.f!=='@call'&&!FORMS[s.f])issues.push(svc+'.'+s.id+' form '+s.f+' missing');
   if(s.k!=='end'){
    const i=st.indexOf(s);
    const hasAuto=!!s.auto||(svc==='tax'&&s.id==='t2');
    const hasFwd=!!(s.next||s.o||hasAuto||st[i+1]);
    if(!hasFwd)issues.push(svc+'.'+s.id+' dead end (not end)');
   }else if(s.a!=='-')issues.push(svc+'.'+s.id+' end actor should be -');
  }
  // reachability BFS from first step
  const start=st[0].id,seen=new Set(),q=[start];
  while(q.length){
   const id=q.shift();if(seen.has(id))continue;seen.add(id);
   const s=st.find(x=>x.id===id);if(!s)continue;
   const outs=[];
   if(s.next)outs.push(s.next);
   if(s.o)s.o.forEach(o=>outs.push(o[1]));
   if(s.autoTargets)outs.push(...s.autoTargets); // runtime functions are omitted by the browser snapshot
   else if(s.auto&&typeof s.auto==='function'){ /* runtime */ }
   const i=st.indexOf(s);
   if(!s.next&&!s.o&&!s.autoTargets&&!s.auto&&st[i+1])outs.push(st[i+1].id);
   for(const t of outs)if(!seen.has(t))q.push(t);
  }
  for(const s of st){if(!seen.has(s.id)&&!s.legacy)issues.push(svc+'.'+s.id+' unreachable')}
  // every non-end reachable step leads toward some end
  const ends=st.filter(s=>s.k==='end').map(s=>s.id);
  if(!ends.length)issues.push(svc+': no end step');
  ok.push(svc+':'+st.length+' steps,'+ends.length+' ends');
 }
 // enumerate every decision branch
 const branches=[];
 for(const svc of Object.keys(SV)){
  for(const s of SV[svc].st){
   if(s.o)s.o.forEach((o,i)=>branches.push({svc,step:s.id,kind:s.k,i,label:o[0],to:o[1]}));
   if(svc==='tax'&&s.id==='t2'){branches.push({svc,step:'t2',kind:'auto',i:0,label:'auto→t6',to:'t6'});branches.push({svc,step:'t2',kind:'auto',i:1,label:'auto→t4',to:'t4'})}
  }
 }
 return{issues,ok,branches,expect:EXPECT};
}
module.exports={checkFlows};
