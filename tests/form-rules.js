// Every form, every conditional branch: a required answer cannot be skipped and a started table row
// must be complete. The same answers are then given to the server rule, which must agree.
const {chromium}=require('playwright'),path=require('path');
const policy=require('../server/policy');
module.exports=async()=>{
 const b=await chromium.launch(),page=await b.newPage({viewport:{width:1280,height:900}}),errs=[];page.on('pageerror',e=>errs.push(e.message));
 const cases=[],only=process.env.FORM;
 for(const one of Object.keys(policy.FORMS).filter(k=>!only||k===only)){
 await page.goto('about:blank');await page.goto('file://'+path.join(__dirname,'../dist/novaco-portal-demo.html'));
 const found=await page.evaluate(one=>{
  const out=[],u={id:'fr',role:'sub',name:'شرکت آزمون',user:'fr',pw:'x',reg:{name:'شرکت آزمون'},s2:1,prof:{},repo:{},pts:0,plog:[]};DB.users.push(u);setMe('fr');
  const host=document.createElement('div');document.querySelector('#app').replaceChildren(host);
  const FILE='file-00000000-0000-4000-8000-000000000000';
  const plain=v=>JSON.parse(JSON.stringify(v,(k,x)=>typeof x==='string'&&DB.blobs[x]?FILE:x));
  const errors=box=>[...box.querySelectorAll('.fld.bad .er')].map(e=>e.textContent).slice(0,3);
  for(const fid of [one]){
   const all=FORMS[fid].s.flatMap(s=>s[2]),ctl=new Map();
   for(const f of all)if(f[5]){const i=f[5].indexOf('=');const k=f[5].slice(0,i);if(!ctl.has(k))ctl.set(k,new Set())}
   const mount=()=>{host.innerHTML=formHTML(fid,{},null,{user:u});const x=host.querySelector('.frm')||host.firstElementChild;showIf(x);return x};
   let box;try{box=mount()}catch(e){out.push({fid,what:'render',bad:e.message});continue}
   const fld=k=>box.querySelector('.fld[data-fk="'+k+'"]');
   const variants=[{}];
   for(const k of ctl.keys()){const d=fld(k);if(!d)continue;const vals=d.dataset.ty==='s'?[...d.querySelectorAll('option')].map(o=>o.value).filter(Boolean):[...d.querySelectorAll('input[type=radio]')].map(i=>i.value);for(const v of vals.slice(0,12))variants.push({[k]:v})}
   const setCtl=(k,v)=>{const d=fld(k);if(!d)return;d.dataset.done=1;const s=d.querySelector('select');if(s)s.value=v;else d.querySelectorAll('input').forEach(i=>i.checked=i.value===v);showIf(box)};
   const seen=new Set();
   for(const variant of variants){
    const tag=Object.entries(variant).map(([k,v])=>k+'='+v.slice(0,30)).join()||'-';
    const fill=()=>{box=mount();for(const [k,v] of Object.entries(variant))setCtl(k,v);sample(box);for(const [k,v] of Object.entries(variant))setCtl(k,v);sample(box);box.querySelectorAll('table[data-cards]').forEach(t=>{if(t.rows.length<2)addTableRow(t);delete t.closest('.fld').dataset.done});sample(box);const x=fld('ext_xlsx')?.querySelector('input');if(x){const b=putBlob('پرسشنامه.xlsx',DEMO_URL);x.dataset.bid=b;x.dataset.fn='پرسشنامه.xlsx'}};
    const run=(what,expect,change)=>{fill();if(change&&change()===false)return;showIf(box);const v=check(box);out.push({fid,tag,what,expect,ok:!!v,values:plain(readF(box)),errors:v?[]:errors(box)})};
    const reqs=()=>[...box.querySelectorAll('.fld[data-req]')].filter(d=>!d.hidden);
    fill();const vis=[...box.querySelectorAll('.fld')].filter(d=>!d.hidden&&!['h'].includes(d.dataset.ty)).map(d=>({k:d.dataset.fk,ty:d.dataset.ty,later:fid==='regs2'&&Number(d.closest('fieldset')?.dataset.sec)>=S2_INITIAL,req:!!d.dataset.req})).filter(f=>!f.later&&!seen.has(f.k+f.req));vis.forEach(f=>seen.add(f.k+f.req));
    if(tag!=='-'&&!vis.length)continue; // nothing new to test in this branch
    run('full',true);
    if(tag==='-'&&box.querySelector('.fld:not([data-ty=h])')){box=mount();const v=check(box);out.push({fid,tag,what:'empty',expect:false,ok:!!v,values:plain(readF(box)),errors:[]})}
    const wipe=(root)=>root.querySelectorAll('input,select,textarea').forEach(i=>{if(i.type==='file'){i.dataset.bid='';i.dataset.fn=''}else if(i.type==='radio'||i.type==='checkbox')i.checked=false;else i.value=''});
    for(const f of vis){
     if(ctl.has(f.k)&&variant[f.k]===undefined&&f.req===false)continue;
     run('skip '+f.k,!f.req,()=>{const d=fld(f.k);if(!d||d.classList.contains('ro'))return false;wipe(d);const l=d.querySelector('.fm-list');if(l){l.innerHTML='';l.dataset.files='[]'}});
     if(f.req&&['t','ta'].includes(f.ty))run('spaces '+f.k,false,()=>{const i=fld(f.k)?.querySelector('input:not([hidden]),textarea');if(!i||i.readOnly)return false;i.value='   '});
     if(f.ty!=='tb')continue;
     fill();const t=fld(f.k)?.querySelector('table');if(!t)continue;const rule=JSON.parse(t.dataset.rule),cols=t.rows[0].querySelectorAll('th[data-spec]').length,rows=t.rows.length-1;
     const cell=(r,c)=>fld(f.k).querySelector('[data-r="'+r+'"][data-c="'+c+'"]');
     if(!rule.col&&(rule.need.length>1||rule.any.length))run('one column '+f.k,false,()=>{if(!cell(0,0))return false;for(let c=1;c<cols;c++){const x=cell(0,c);if(x)wipe(x.parentNode)}});
     for(const c of rule.col?[0]:rule.need)run('no column '+c+' '+f.k,rule.need.length===1&&cols===1&&!rule.all?!f.req:false,()=>{const x=cell(0,c);if(!x||x.dataset.derived)return false;wipe(x.parentNode)});
     for(let c=0;c<cols;c++)if(!rule.need.includes(c)&&!rule.any.includes(c)&&!['tx_wbs','tx_cbs'].includes(f.k))run('optional column '+c+' '+f.k,true,()=>{const x=cell(0,c);if(!x)return false;wipe(x.parentNode)});
     if(rows>1&&!rule.all&&!rule.col&&rule.need.length>1)run('second row '+f.k,false,()=>{const x=cell(1,rule.need[0]);if(!x)return false;if(x.tagName==='SELECT')x.selectedIndex=1;else x.value='۱'});
     if(rule.all)run('row 2 empty '+f.k,false,()=>{wipe(t.isConnected?t.rows[2]:fld(f.k).querySelector('table').rows[2])});
     if(rule.none)run('none '+f.k,true,()=>{const d=fld(f.k);wipe(d);cell(0,0).value='ندارد'});
    }
   }
  }
  return out},one);
 if(process.env.LOG)console.log(one,found.length);cases.push(...found);}
 await b.close();
 const bad=[];let server=0;
 for(const c of cases){
  if(c.bad){bad.push(c.fid+' '+c.bad);continue}
  if(c.ok!==c.expect)bad.push(['PAGE',c.fid,c.tag,c.what,'expected '+(c.expect?'pass':'stop'),c.errors.join(' / ')].join(' | '));
  if(['regs2'].includes(c.fid))continue; // cleanS2 has its own tests
  let ok=true,why='';try{policy.verifyForm(c.fid,JSON.parse(JSON.stringify(c.values)))}catch(e){ok=false;why=e.message}
  server++;if(ok!==c.expect)bad.push(['SERVER',c.fid,c.tag,c.what,'expected '+(c.expect?'pass':'stop'),why].join(' | '));
 }
 return {checks:cases.length,server,bad,errs};
};
if(require.main===module)module.exports().then(r=>{console.log(JSON.stringify({checks:r.checks,server:r.server,bad:r.bad.length,errs:r.errs}));r.bad.slice(0,+process.argv[2]||60).forEach(x=>console.log(x));process.exit(r.bad.length||r.errs.length?1:0)});
