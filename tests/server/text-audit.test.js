'use strict';
// Requests from the 20 December meeting transcripts that were still open after the first pass.
const test=require('node:test'),assert=require('node:assert/strict'),path=require('node:path'),os=require('node:os'),fs=require('node:fs/promises');
const {createApp}=require('../../server'),{addAccount,passwordHash}=require('../../server/auth'),{FORMS}=require('../../server/policy');
const field=(form,key)=>FORMS[form].s.flatMap(s=>s[2]).find(f=>f[4]===key);
test('the TRL guide appears once, at the start of the project breakdown',()=>{
 const at=FORMS.tx3.s.flatMap((s,i)=>s[2].map((f,j)=>[f[4],s[0],j])).filter(x=>x[0]==='tx_trl_ref');
 assert.deepEqual(JSON.parse(JSON.stringify(at)),[['tx_trl_ref','شکست پروژه (WBS)',0]]);
});
test('industrial addresses are optional, with a title and an address each, and rows need all their columns',()=>{
 assert.doesNotMatch(field('regs2','ind_places')[3],/\*/);assert.deepEqual([...field('regs2','ind_places')[2].requiredCells],[0,1]);
 for(const [form,key,optional] of [['kbsup','locations',[8]],['kbsup','shareholders',[]],['kbsup','staff',[8]],['kbmain','kb_products',[1]],['txprof','tx_goods',[]]]){
  const o=field(form,key)[2],n=o.c.replace(/::s=.*?(?=\|[^|]*::|$)/g,'').split('|').length;
  assert.ok(o.requiredCells.length>=4||key==='shareholders',key);for(const i of optional)assert.ok(!o.requiredCells.includes(i),key+n);
 }
});
test('staff can reject a knowledge-based request before the meeting, with a reason',async t=>{
 const directory=await fs.mkdtemp(path.join(os.tmpdir(),'text-audit-'));
 const app=await createApp({directory,env:{DEMO_OTP:'1'},jobs:false});
 t.after(async()=>{await app.close();await fs.rm(directory,{recursive:true,force:true})});
 const passwordHashValue=await passwordHash('audit-fixture');
 const add=(id,kind,role,data)=>addAccount(app.db,{id,username:id,kind,role,name:id,passwordHash:passwordHashValue,data});
 add('co','user','sub',{s2:1,reg:{name:'co',mob:'09120000001'}});add('exp','staff','unit',{perm:{kbp:'expert'}});add('ext','staff','unit',{perm:{tax:'expert'}});
 const write=(method,url,payload,cookie)=>app.inject({method,url,payload,headers:{'x-novaco':'1',...(cookie?{cookie}:{})}});
 const login=async u=>(await write('POST','/api/login',{username:u,password:'audit-fixture'})).headers['set-cookie'].split(';')[0];
 const co=await login('co'),exp=await login('exp'),ext=await login('ext');
 const get=async c=>(await app.inject({url:'/api/state',headers:{cookie:c}})).json().state.cases.find(x=>x.id==='k-1');
 assert.equal((await write('PATCH','/api/records',{collection:'cases',id:'k-1',version:0,data:{uid:'co',svc:'kbp',cur:'k2'}},co)).statusCode,200);
 const reject=async(cookie,txt)=>{const c=await get(exp);return write('PATCH','/api/records',{collection:'cases',id:'k-1',version:c.version,data:{cur:'xrej',log:[...c.log,{s:'k2',st:'جلسه',who:'نواکو',txt}]}},cookie)};
 assert.equal((await reject(co,'x')).statusCode,403);
 assert.equal((await reject(ext,'x')).statusCode,403);
 const empty=await reject(exp,'');assert.equal(empty.statusCode,400);assert.equal(empty.json().error,'reason_required');
 const done=await reject(exp,'مدارک شرکت کافی نیست');assert.equal(done.statusCode,200,done.body);
 const seen=await get(co);assert.equal(seen.cur,'xrej');assert.equal(seen.log.at(-1).txt,'مدارک شرکت کافی نیست');
 // The path is open again for a new request.
 assert.equal((await write('PATCH','/api/records',{collection:'cases',id:'k-2',version:0,data:{uid:'co',svc:'kbp',cur:'k2'}},co)).statusCode,200);
});
