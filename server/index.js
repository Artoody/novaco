'use strict';
const fs=require('node:fs');
const path=require('node:path');
const crypto=require('node:crypto');
const Fastify=require('fastify');
function buildCommit(env){const e=env.RAILWAY_GIT_COMMIT_SHA||env.GIT_COMMIT||env.COMMIT_SHA;if(e)return e.slice(0,7);try{return fs.readFileSync(path.join(__dirname,'..','COMMIT'),'utf8').trim().slice(0,7)||'local'}catch{return 'local'}}
const {open,check,HttpError,encode}=require('./db');
const {auth,required,accountForSession,audit,passwordHash,addAccount}=require('./auth');
const {records,canSeeEvent}=require('./records');
const {files}=require('./files');
const {avatars}=require('./avatars');
const {jobs}=require('./jobs');
const sms=require('./sms');

const DIST=path.join(__dirname,'../dist');
async function createApp(options={}) {
  const env=options.env || process.env;
  const directory=options.directory || env.DATA_DIR || '/data';
  const clock=options.clock || Date.now;
  const db=open(directory);
  const clients=new Set();
  const app=Fastify({logger:options.logger || false,logController:new Fastify.LogController({disableRequestLogging:true}),bodyLimit:1024*1024,
    trustProxy:env.RAILWAY_ENVIRONMENT_ID ? 1 : false});
  app.decorate('db',db);
  const transport=options.transport || sms.provider(env);
  function broadcast(events) {
    for(const client of clients) {
      const account=accountForSession(db,client.session,clock());
      if(!account||account.force_change){client.reply.end();continue}
      const visible=events.filter(event=>canSeeEvent(db,account,event));
      if(visible.length&&!client.reply.write('event: records\ndata: '+encode(visible)+'\n\n'))client.reply.end();
    }
  }
  app.setErrorHandler((error,request,reply)=>{
    const status=error.statusCode>=400&&error.statusCode<500?error.statusCode:
      error instanceof HttpError?error.statusCode:500;
    if([401,403,429].includes(status))audit(db,request,request.method+' '+(request.routeOptions?.url || '/api')+' denied');
    if(status===500)app.log.error({code:error.code},'Request failed');
    return reply.code(status).send({error:error instanceof HttpError?error.message:status===500?'server_error':'invalid_request'});
  });
  app.addHook('onSend',(request,reply,payload,done)=>{
    reply.header('x-content-type-options','nosniff').header('referrer-policy','same-origin')
      .header('x-frame-options','DENY');
    done(null,payload);
  });
  auth(app,{db,env,clock,transport,broadcast});
  records(app,{db,directory,clock,broadcast,taxAssetsDir:env.TAX_ASSETS_DIR||path.join(__dirname,'..','assets')});
  await files(app,{db,directory,clock});
  avatars(app,{db,clock,broadcast});
  app.get('/api/events',(request,reply)=>{
    required(request);
    check(clients.size<300,503,'stream_limit');
    reply.hijack();
    reply.raw.writeHead(200,{...reply.getHeaders(),'Content-Type':'text/event-stream; charset=utf-8',
      'Cache-Control':'no-cache, no-store','X-Accel-Buffering':'no'});
    reply.raw.write('retry: 1500\n: connected\n\n');
    const client={reply:reply.raw,session:request.session};
    clients.add(client);
    const heartbeat=setInterval(()=>{
      if(!accountForSession(db,client.session,clock())||!reply.raw.write(': heartbeat\n\n'))reply.raw.end();
    },15000).unref();
    reply.raw.on('close',()=>{clearInterval(heartbeat);clients.delete(client)});
  });
  app.get('/health',async (_request,reply)=>{
    try {return {ok:!!db.prepare('SELECT name FROM migrations LIMIT 1').pluck().get(),db:'ok'}}
    catch {return reply.code(503).send({ok:false,db:'unavailable'})}
  });
  // Which build is live (Railway sets the commit SHA). The page itself is never cached, so this is the check after a deploy.
  app.get('/version',async (_request,reply)=>reply.header('cache-control','no-store').send({commit:buildCommit(env)}));
  // R4 design: photos, the 3D library, interface sounds and illustrations are separate files, so the page itself stays small.
  app.get('/media/*',async (request,reply)=>{
    const rel=request.params['*'];
    const bundle=/^bundle\/[a-f0-9]{24}\.(js|css|woff2)$/.exec(rel);
    if(bundle){
      const file=path.join(DIST,'media',rel);
      check(fs.existsSync(file),404,'not_found');
      const ext=bundle[1];
      reply.type({js:'text/javascript; charset=utf-8',css:'text/css; charset=utf-8',woff2:'font/woff2'}[ext]);
      reply.header('cache-control','public, max-age=31536000, immutable');
      if(ext!=='woff2'){
        reply.header('vary','Accept-Encoding');
        if(/(?:^|,)\s*gzip\s*(?:,|$)/i.test(request.headers['accept-encoding']||'')&&fs.existsSync(file+'.gz')){
          return reply.header('content-encoding','gzip').send(fs.createReadStream(file+'.gz'));
        }
      }
      return reply.send(fs.createReadStream(file));
    }
    check(/^(ui\/ahdaf\.svg|photos\/\d{2}(-m)?\.webp|three\.min\.js|ui\/[a-z0-9-]+\.(mp3|webp))$/.test(rel),404,'not_found');
    const filename=path.join(DIST,'media',rel);
    check(fs.existsSync(filename),404,'not_found');
    reply.header('cache-control','public, max-age=604800');
    return reply.type(rel.endsWith('.svg')?'image/svg+xml':rel.endsWith('.js')?'text/javascript; charset=utf-8':rel.endsWith('.mp3')?'audio/mpeg':'image/webp').send(fs.createReadStream(filename));
  });
  for (const [route,file] of [['/','novaco-portal-api.html'],['/demo','novaco-portal-demo.html']]) {
    app.get(route,async (_request,reply)=>{
      const filename=path.join(DIST,file);
      const html=fs.readFileSync(filename,'utf8');
      const scripts=[...html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/gi)].map(match=>
        "'sha256-"+crypto.createHash('sha256').update(match[1]).digest('base64')+"'");
      reply.header('content-security-policy',"default-src 'none'; script-src 'self' "+scripts.join(' ')+
        "; style-src 'self' 'unsafe-inline'; font-src 'self' data:; img-src 'self' data: blob:; media-src 'self' data: blob:; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'");
      return reply.header('cache-control','no-store').type('text/html; charset=utf-8').send(html);
    });
  }
  if(env.SEED_DEMO==='1')await seedDemo(db);
  if(env.SEED_SAMPLE_SUBS)await seedSampleSubs(db,env.SEED_SAMPLE_SUBS);
  jobs(app,{db,directory,transport,clock,enabled:options.jobs!==false,broadcast});
  app.addHook('preClose',async()=>{for(const client of clients)client.reply.end()});
  app.addHook('onClose',async()=>db.close());
  return app;
}
async function seedDemo(db) {
  if(db.prepare('SELECT 1 FROM accounts WHERE id=?').get('u-demo-sub'))return;
  const hashed=await passwordHash('novaco-demo-2026');
  db.transaction(()=>{
    addAccount(db,{id:'u-demo-sub',kind:'user',role:'sub',username:'demo-company',name:'شرکت نمونه',passwordHash:hashed,
      data:{reg:{name:'شرکت نمونه',mob:'09120000000'},s2:1,prof:{done:1},pts:20,taxPrep:{branch:'none',commitmentStatus:'accepted',commitmentFile:'seed-commitment',profileDone:1,personnel:[['پژوهشگر نمونه','کارشناس']],goods:[['کالای نمونه','شرح']],equipment:[['تجهیز نمونه','شرح']]}},termsVersion:'r3-demo-1',termsAt:new Date().toISOString()});
    addAccount(db,{id:'s-demo-tax',kind:'staff',role:'unit',username:'demo-tax',name:'کارشناس نمونه',passwordHash:hashed,data:{perm:{tax:'expert'}}});
  })();
}
// SEED_SAMPLE_SUBS="name|code|password|fore|inv;name2|code2|password2" creates subsidiary invite codes for testers (idempotent).
async function seedSampleSubs(db,spec) {
  for(const part of String(spec||'').split(';').map(x=>x.trim()).filter(Boolean)) {
    const [name,code,password,fore,inv]=part.split('|').map(x=>x?.trim());
    if(!name||!code||!password||password.length<8)continue;
    const hashed=await passwordHash(password);
    db.prepare('INSERT OR IGNORE INTO sub_codes(code,name,password_hash,need_fore,need_inv) VALUES(?,?,?,?,?)').run(code,name,hashed,fore==='1'?1:0,inv==='1'?1:0);
  }
}
if(require.main===module)createApp({logger:true}).then(async app=>{
  await app.listen({host:'0.0.0.0',port:Number(process.env.PORT||3000)});
  for(const signal of ['SIGINT','SIGTERM'])process.once(signal,()=>app.close());
}).catch(error=>{console.error('Novaco failed to start',error.code||error.name);process.exit(1)});
module.exports={createApp};
