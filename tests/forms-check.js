// TEST-ONLY — Agent 1 forms audit: runtime fill/submit + static checks
const {chromium}=require('playwright');
const fs=require('fs');
const path=require('path');
const root=path.join(__dirname,'..');
const TYPES=new Set('t n m e nid pw ta s r c y f d tb h nda'.split(' '));

function readSrc(name){return fs.readFileSync(path.join(root,'src',name),'utf8')}

function collectRefs(){
 const flows=readSrc('flows.js'),app=readSrc('app.js');
 const refs=new Set();
 for(const m of flows.matchAll(/\bf:'([^']+)'/g))if(m[1]!=='@call')refs.add(m[1]);
 for(const id of ['regf','regc','pfac','pcom','exf','kbsup','facdoc','call','pinfo','tcq']){
  if(app.includes("'"+id+"'")||app.includes('"'+id+'"')||app.includes('FORMS.'+id))refs.add(id);
 }
 refs.add('pinfo');refs.add('tcq');
 return refs;
}

(async()=>{
 const report={forms:{},static:{},runtime:{},blue:{},notes:[]};
 const htmlPath=path.join(root,'dist','novaco-portal-demo.html');
 if(!fs.existsSync(htmlPath)){console.error('missing dist; run build first');process.exit(1)}

 const b=await chromium.launch();
 const page=await (await b.newContext({viewport:{width:1280,height:900}})).newPage();
 const pageErrs=[],conErrs=[];
 page.on('pageerror',e=>pageErrs.push(String(e.message||e).slice(0,300)));
 page.on('console',m=>{if(m.type()==='error')conErrs.push(m.text().slice(0,300))});
 await page.goto('file://'+htmlPath.replace(/\\/g,'/'));

 const staticResult=await page.evaluate((typeList)=>{
  const TYPES=new Set(typeList);
  const out={formIds:[],dupKeys:{},unknownTypes:{},badShowIf:{},fieldCounts:{},showIfPairs:{}};
  for(const fid of Object.keys(FORMS)){
   out.formIds.push(fid);
   const seen={};let i=0;const pairs=[];
   for(const sec of FORMS[fid].s){
    for(const f of sec[2]){
     const k=f[4]||(fid+'_'+i);i++;
     if(seen[k]){(out.dupKeys[fid]=out.dupKeys[fid]||[]).push(k)}else seen[k]=1;
     if(!TYPES.has(f[1])){(out.unknownTypes[fid]=out.unknownTypes[fid]||[]).push(f[1]+' @ '+String(f[0]).slice(0,40))}
     if(f[5]){
      const ck=f[5].split('=')[0];
      pairs.push({field:k,showIf:f[5],ctrl:ck});
      if(!seen[ck]&&!Object.keys(FORMS[fid].s.flatMap(s=>s[2]).reduce((a,ff,idx)=>{const kk=ff[4]||(fid+'_'+idx);a[kk]=1;return a},{})).includes(ck)){
       // deferred — recheck below
      }
     }
    }
   }
   // rebuild key set properly
   const keys=new Set();i=0;
   for(const sec of FORMS[fid].s)for(const f of sec[2]){keys.add(f[4]||(fid+'_'+i));i++}
   out.fieldCounts[fid]=keys.size;
   out.showIfPairs[fid]=pairs;
   for(const p of pairs){if(!keys.has(p.ctrl))(out.badShowIf[fid]=out.badShowIf[fid]||[]).push(p.showIf+' (missing key '+p.ctrl+')')}
  }
  return out;
 },[...TYPES]);

 // fix badShowIf properly (above loop had a flawed mid-pass); recompute
 const badShowIf=await page.evaluate(()=>{
  const bad={};
  for(const fid of Object.keys(FORMS)){
   const keys=new Set();let i=0;
   for(const sec of FORMS[fid].s)for(const f of sec[2]){keys.add(f[4]||(fid+'_'+i));i++}
   i=0;
   for(const sec of FORMS[fid].s)for(const f of sec[2]){
    i++;const sh=f[5];if(!sh)continue;
    const ck=sh.split('=')[0];
    if(!keys.has(ck))(bad[fid]=bad[fid]||[]).push(sh+' (missing key '+ck+')');
   }
  }
  return bad;
 });
 staticResult.badShowIf=badShowIf;

 const refs=collectRefs();
 const orphanForms=staticResult.formIds.filter(id=>!refs.has(id));
 const flowFormIds=[...readSrc('flows.js').matchAll(/\bf:'([^']+)'/g)].map(m=>m[1]).filter(x=>x!=='@call');
 const missingForms=flowFormIds.filter(id=>!staticResult.formIds.includes(id));

 const labelScan=await page.evaluate(()=>{
  const rows=[];
  for(const fid of Object.keys(FORMS)){
   rows.push({fid,kind:'title',text:FORMS[fid].t});
   for(const sec of FORMS[fid].s){
    if(sec[0])rows.push({fid,kind:'section',text:sec[0]});
    if(sec[1])rows.push({fid,kind:'note',text:sec[1]});
    for(const f of sec[2]){
     rows.push({fid,kind:'label',text:f[0]});
     if(typeof f[2]==='string')rows.push({fid,kind:'options',text:f[2]});
     else if(f[2]&&typeof f[2]==='object'){
      if(f[2].c)rows.push({fid,kind:'tb-cols',text:f[2].c});
      if(f[2].rl)rows.push({fid,kind:'tb-rows',text:f[2].rl});
     }
    }
   }
  }
  return rows;
 });
 const persian=[];
 for(const row of labelScan){
  if(row.text.includes('\u00b7')||row.text.includes('·'))persian.push({...row,issue:'middot ·'});
  if(/[۰-۹]/.test(row.text)&&/[0-9]/.test(row.text))persian.push({...row,issue:'mixed Persian/Latin digits'});
 }

 report.static={
  formCount:staticResult.formIds.length,
  dupKeys:staticResult.dupKeys,
  unknownTypes:staticResult.unknownTypes,
  badShowIf:staticResult.badShowIf,
  orphanForms,
  missingFormsInFlows:missingForms,
  fieldCounts:staticResult.fieldCounts,
  persian,
  showIfPairs:staticResult.showIfPairs
 };

 report.blue=await page.evaluate(()=>{
  function classify(fid){
   const black=[],blue=[];let i=0;
   for(const sec of FORMS[fid].s){
    for(const f of sec[2]){
     const k=f[4]||(fid+'_'+i);i++;
     const fl=f[3]||'';
     const rec={key:k,label:f[0],type:f[1],flags:fl,req:fl.includes('*'),showIf:f[5]||null};
     if(fl.includes('b'))blue.push(rec);else if(f[1]!=='h')black.push(rec);
    }
   }
   return {black,blue,blackReq:black.filter(x=>x.req),blueReq:blue.filter(x=>x.req),blueOptionalOnly:blue.length>0&&blue.every(x=>!x.req)};
  }
  return {pfac:classify('pfac'),pcom:classify('pcom')};
 });

 // ---- runtime per form: inject, click «پر کردن نمونه», submit/check, showIf ----
 for(const fid of staticResult.formIds){
  pageErrs.length=0;conErrs.length=0;

  // mount host with fill button matching app fill wiring
  await page.evaluate(fid=>{
   const old=document.getElementById('forms-check-host');if(old)old.remove();
   const host=document.createElement('section');
   host.id='forms-check-host';
   host.className='box';
   host.innerHTML='<h2 data-fid="'+fid+'"></h2>'+formHTML(fid)+'<div class="bar"><button type="button" class="gh" data-a="fill">پر کردن نمونه</button><button type="button" class="cta" id="fc-sub">ارسال</button></div>';
   document.body.appendChild(host);
   showIf(host.querySelector('.frm'));
  },fid);

  // showIf probes
  const showIfResults=await page.evaluate(()=>{
   const box=document.querySelector('#forms-check-host .frm');
   const out=[];
   for(const d of [...box.querySelectorAll('[data-sh]')]){
    const [ck,val]=d.dataset.sh.split('=');
    const ctrl=box.querySelector('.fld[data-fk="'+ck+'"]');
    if(!ctrl){out.push({sh:d.dataset.sh,ok:false,err:'ctrl missing'});continue}
    const radio=[...ctrl.querySelectorAll('input[type=radio]')].find(i=>i.value===val);
    const sel=ctrl.querySelector('select');
    if(radio){radio.checked=true;radio.dispatchEvent(new Event('change',{bubbles:true}))}
    else if(sel){sel.value=val;sel.dispatchEvent(new Event('change',{bubbles:true}))}
    else {out.push({sh:d.dataset.sh,ok:false,err:'no radio/select'});continue}
    showIf(box);
    const appear=!d.hidden;
    if(radio){
     const other=[...ctrl.querySelectorAll('input[type=radio]')].find(i=>i.value!==val);
     if(other){other.checked=true;other.dispatchEvent(new Event('change',{bubbles:true}))}
    }else if(sel){
     const opt=[...sel.options].find(o=>o.value&&o.value!==val);
     if(opt){sel.value=opt.value;sel.dispatchEvent(new Event('change',{bubbles:true}))}
    }
    showIf(box);
    const hide=d.hidden;
    out.push({sh:d.dataset.sh,field:d.dataset.fk,appear,hide,ok:appear&&hide});
   }
   return out;
  });

  // remount clean, click fill, check
  await page.evaluate(fid=>{
   const host=document.getElementById('forms-check-host');
   host.innerHTML='<h2></h2>'+formHTML(fid)+'<div class="bar"><button type="button" class="gh" data-a="fill">پر کردن نمونه</button><button type="button" class="cta" id="fc-sub">ارسال</button></div>';
   showIf(host.querySelector('.frm'));
  },fid);

  await page.click('#forms-check-host [data-a=fill]');
  await page.waitForTimeout(40);

  const submit=await page.evaluate(()=>{
   const box=document.querySelector('#forms-check-host .frm');
   const v=check(box);
   const unfilled=[];
   const vals=readF(box);
   box.querySelectorAll('.fld').forEach(d=>{
    if(d.hidden||d.dataset.req!=='1')return;
    const x=vals[d.dataset.fk],ty=d.dataset.ty;
    const empty=Array.isArray(x)?(ty==='tb'?!x.some(r=>r&&r.some(Boolean)):!x.length):!x;
    if(empty||d.classList.contains('bad'))unfilled.push(d.dataset.fk);
   });
   return {checkOk:!!v,unfilled};
  });

  await page.evaluate(()=>{const h=document.getElementById('forms-check-host');if(h)h.remove()});

  const errs=[...pageErrs,...conErrs];
  const showIfFail=showIfResults.filter(r=>!r.ok);
  const fail=!!submit.crash||!submit.checkOk||submit.unfilled.length||showIfFail.length||errs.length;
  report.forms[fid]={
   pass:!fail,
   checkOk:submit.checkOk,
   unfilled:submit.unfilled,
   showIf:showIfResults,
   showIfFail,
   errors:errs.slice()
  };
 }

 // profile stage render checks
 report.profileStages=await page.evaluate(()=>{
  const out={};
  for(const fid of ['pfac','pcom']){
   for(const stage of [1,2]){
    const html=formHTML(fid,{},stage);
    const tmp=document.createElement('div');tmp.innerHTML=html;
    const box=tmp.querySelector('.frm');
    const flds=[...box.querySelectorAll('.fld')].map(d=>({k:d.dataset.fk,blue:d.classList.contains('blue'),req:d.dataset.req==='1'}));
    out[fid+'_s'+stage]={count:flds.length,blue:flds.filter(f=>f.blue).length,black:flds.filter(f=>!f.blue).length,req:flds.filter(f=>f.req).map(f=>f.k)};
   }
  }
  return out;
 });

 await b.close();

 const failed=Object.entries(report.forms).filter(([,v])=>!v.pass).map(([k])=>k);
 report.runtime={failed,passed:Object.keys(report.forms).length-failed.length,total:Object.keys(report.forms).length};
 report.summary={
  staticClean:!Object.keys(report.static.dupKeys).length&&!Object.keys(report.static.unknownTypes).length&&!Object.keys(report.static.badShowIf).length&&!report.static.missingFormsInFlows.length,
  orphans:report.static.orphanForms,
  persianIssues:report.static.persian.length,
  bluePcomAllOptional:report.blue.pcom.blueOptionalOnly,
  bluePfacReq:report.blue.pfac.blueReq.map(x=>({key:x.key,label:x.label}))
 };

 const outPath=path.join(root,'reports','_forms-check-raw.json');
 fs.writeFileSync(outPath,JSON.stringify(report,null,2),'utf8');
 console.log('wrote',outPath);
 console.log(JSON.stringify({runtime:report.runtime,summary:report.summary,dupKeys:report.static.dupKeys,unknownTypes:report.static.unknownTypes,badShowIf:report.static.badShowIf,orphans:report.static.orphanForms,missingForms:report.static.missingFormsInFlows,persian:report.static.persian,failed,profileStages:report.profileStages},null,2));
 process.exit(failed.length?1:0);
})().catch(e=>{console.error(e);process.exit(2)});
