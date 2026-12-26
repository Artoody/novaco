'use strict';
// Support tickets. One conversation per question: the requester, the ticket desk and the responsible expert.
const {check,decode,iso,id} = require('./db');
const {required,browserId,getAccount,audit,goodText,rate} = require('./auth');
const {SV,ACCESS,user,admin,support,canRead,stepOf,privateStep,validId,permission} = require('./policy');
const {getCase} = require('./cases');
const {avatarKey} = require('./avatars');

const KINDS=['question','back','problem','other'];
const active = a => !!a && a.status!=='disabled';
// The desk sees every ticket: the main admin, ticket accounts, and experts who were given the desk.
const desk = a => active(a) && (admin(a) || support(a) || a.kind==='staff' && a.role==='unit' && decode(a.data).desk===1);
const findChat = (db,chatId) => db.prepare('SELECT * FROM chats WHERE id=?').get(chatId);
const owns = (a,t) => t.account_id===a.id;
const handles = (a,t) => active(a) && !owns(a,t) && (desk(a) || t.assignee===a.id);
const canChat = (a,t) => !!a && !!t && (owns(a,t) || handles(a,t));
const mayAssign = a => active(a) && !a.force_change && (support(a) || admin(a) || a.kind==='staff' && a.role==='unit');

function person(db,a){
  if(!a)return undefined;
  const av=avatarKey(db,a.id);
  return {id:browserId(a),name:a.name,...(av?{av}:{})};
}
function link(db,t){
  const row=t.case_id&&getCase(db,t.case_id);
  if(!row)return undefined;
  const step=stepOf(row.svc,row.cur);
  return {id:row.id,svc:row.svc,step:!step?'':privateStep(row.svc,row.cur)?'در حال بررسی توسط نواکو':step.t,end:step?.k==='end'};
}
function unread(db,t,a){
  // Once a ticket has a responsible person, only that person (and the requester) is notified.
  if(t.assignee&&t.assignee!==a.id&&!owns(a,t))return 0;
  const seen=db.prepare('SELECT seen_at FROM chat_reads WHERE chat_id=? AND account_id=?').pluck().get(t.id,a.id)||'';
  return db.prepare("SELECT COUNT(*) FROM chat_messages WHERE chat_id=? AND account_id<>? AND at>? AND kind"+(owns(a,t)?"='msg'":"<>'event'")).pluck().get(t.id,a.id,seen);
}
function viewChat(db,t,a){
  const staff=handles(a,t), owner=getAccount(db,t.account_id), faces={}, people=new Map();
  const messages=db.prepare('SELECT * FROM chat_messages WHERE chat_id=? ORDER BY rowid').all(t.id)
    .filter(m=>staff||m.kind!=='note')
    .map(m=>{
      if(!people.has(m.account_id)){const who=getAccount(db,m.account_id);people.set(m.account_id,{name:who.name,av:avatarKey(db,who.id)})}
      const who=people.get(m.account_id);
      if(who.av)faces[m.id]=who.av;
      const file=m.file_id&&db.prepare('SELECT id,name,mime,size FROM files WHERE id=?').get(m.file_id);
      return {id:m.id,by:who.name,support:m.account_id!==t.account_id,text:m.text,at:m.at,
        ...(m.kind!=='msg'?{kind:m.kind}:{}),...(m.account_id===a.id?{me:true}:{}),
        ...(file?{file:{id:file.id,n:file.name,mime:file.mime,size:file.size}}:{})};
    });
  const responsible=t.assignee&&getAccount(db,t.assignee);
  return {...(Object.keys(faces).length?{faces}:{}),id:t.id,no:t.no,uid:browserId(owner),from:{...person(db,owner),role:owner.kind==='user'?owner.role:owner.kind},
    topic:t.topic,kind:t.kind,title:t.title||'',status:t.status,created:t.created_at,updated:t.updated_at,closed:t.closed_at||undefined,
    ...(t.case_id?{caseId:t.case_id,link:link(db,t)}:{}),
    ...(responsible?{assignee:person(db,responsible)}:{}),
    ...(staff?{handle:true,...(desk(a)?{desk:true}:{})}:{}),
    unread:unread(db,t,a),version:t.version,messages};
}
function threadsFor(db,a){
  if(desk(a))return db.prepare('SELECT * FROM chats ORDER BY rowid').all();
  return db.prepare('SELECT * FROM chats WHERE account_id=? OR assignee=? ORDER BY rowid').all(a.id,a.id).filter(t=>canChat(a,t));
}
// People a ticket can be sent to, for the desk and for the experts who can pass one on.
function team(db,a){
  if(!mayAssign(a))return undefined;
  return db.prepare("SELECT * FROM accounts WHERE kind IN ('admin','staff','support') AND status='active' ORDER BY name").all()
    .filter(mayAssign).map(x=>({...person(db,x),uid:x.id,desk:desk(x),
      svcs:x.kind==='staff'?Object.keys(SV).filter(k=>['expert','manager'].includes(permission(x,k))):[]}));
}
function add(db,t,a,{text='',file=null,kind='msg'}){
  const at=iso();
  db.prepare('INSERT INTO chat_messages(id,chat_id,account_id,text,at,kind,file_id) VALUES(?,?,?,?,?,?,?)').run(id('reply'),t.id,a.id,text,at,kind,file);
  db.prepare('UPDATE chats SET updated_at=?,version=version+1 WHERE id=?').run(at,t.id);
  see(db,t,a,at);
}
function see(db,t,a,at=iso()){
  db.prepare('INSERT INTO chat_reads VALUES(?,?,?) ON CONFLICT(chat_id,account_id) DO UPDATE SET seen_at=excluded.seen_at').run(t.id,a.id,at);
}
function attachment(db,a,value){
  if(value==null||value==='')return null;
  const f=typeof value==='string'&&db.prepare('SELECT owner_id,case_id FROM files WHERE id=?').get(value);
  check(f&&f.owner_id===a.id&&!f.case_id&&!db.prepare('SELECT 1 FROM chat_messages WHERE file_id=?').get(value),403,'invalid_file_reference');
  return value;
}
function body(db,a,b){
  const file=attachment(db,a,b.file), text=typeof b.text==='string'?b.text.trim():'';
  check(text.length<=10000&&(text||file),400,'message_required');
  return {text,file};
}
function setStatus(db,t,status){
  db.prepare('UPDATE chats SET status=?,closed_at=? WHERE id=?').run(status,status==='done'?iso():null,t.id);
}

function ticketRoutes(app,{db,broadcast,projected,clock}){
  const open=(request,write)=>{
    const a=required(request);
    const ticketId=request.params.id;
    const result=db.transaction(()=>{
      const t=findChat(db,ticketId);
      check(canChat(a,t),404,'ticket_missing');
      return write(a,t,request.body||{});
    })();
    broadcast([{collection:'chats',id:ticketId},...(result?.events||[])]);
    return {state:projected(db,a)};
  };
  app.post('/api/tickets',async request=>{
    const a=required(request), b=request.body||{};
    check(!desk(a)&&(user(a)||a.kind==='expert'||a.kind==='staff'&&a.role==='unit'),403,'forbidden');
    rate(db,'ticket:'+a.id,clock(),10*60000,12);
    check(validId(b.id)&&!findChat(db,b.id)&&KINDS.includes(b.kind)&&goodText(b.title,120),400,'invalid_ticket');
    db.transaction(()=>{
      let caseId=null, topic=b.topic||'general';
      if(b.caseId){
        const row=validId(b.caseId)&&getCase(db,b.caseId);
        check(row&&canRead(db,a,row),403,'forbidden');
        caseId=row.id;topic=row.svc;
      }
      check(topic==='general'||Object.hasOwn(SV,topic)&&(!user(a)||caseId||ACCESS[a.role]?.includes(topic)),403,'forbidden');
      const message=body(db,a,b), at=iso();
      const no=(db.prepare('SELECT MAX(no) FROM chats').pluck().get()||0)+1;
      db.prepare("INSERT INTO chats(id,account_id,topic,case_id,no,title,kind,status,created_at,updated_at) VALUES(?,?,?,?,?,?,?,'open',?,?)")
        .run(b.id,a.id,topic,caseId,no,b.title.trim(),b.kind,at,at);
      add(db,findChat(db,b.id),a,message);
    })();
    audit(db,request,'ticket.create');
    broadcast([{collection:'chats',id:b.id}]);
    return {state:projected(db,a)};
  });
  app.post('/api/tickets/:id/messages',async request=>{
    rate(db,'ticket-msg:'+required(request).id,clock(),60000,40);
    return open(request,(a,t,b)=>{
      const staff=handles(a,t), note=b.note===true;
      check(!note||staff,403,'forbidden');
      add(db,t,a,{...body(db,a,b),kind:note?'note':'msg'});
      if(note)return;
      // The state follows the conversation: whoever wrote last is no longer the one to wait for.
      setStatus(db,t,staff?(b.done===true?'done':'waiting'):'open');
    });
  });
  app.post('/api/tickets/:id/status',async request=>open(request,(a,t,b)=>{
    check(['open','done'].includes(b.status),400,'invalid_ticket');
    if((t.status==='done')===(b.status==='done'))return;
    setStatus(db,t,b.status);
    add(db,t,a,{kind:'event',text:b.status==='done'?'تیکت بسته شد':'تیکت دوباره باز شد'});
  }));
  app.post('/api/tickets/:id/assign',async request=>{
    const response=open(request,(a,t,b)=>{
      check(handles(a,t),403,'forbidden');
      const target=b.to===null?null:typeof b.to==='string'?getAccount(db,b.to):undefined;
      check(target!==undefined&&(target===null||mayAssign(target)&&!owns(target,t)),400,'invalid_assignee');
      if((t.assignee||null)===(target?.id||null))return;
      const note=typeof b.note==='string'?b.note.trim():'';
      check(note.length<=2000,400,'invalid_ticket');
      const before=t.assignee;
      db.prepare('UPDATE chats SET assignee=? WHERE id=?').run(target?.id||null,t.id);
      if(note)add(db,t,a,{kind:'note',text:note});
      add(db,t,a,{kind:'event',text:target?'تیکت به '+target.name+' ارجاع شد':'تیکت به میز پشتیبانی برگشت'});
      return {events:before?[{collection:'staff-roster',id:before}]:[]};
    });
    audit(db,request,'ticket.assign');
    return response;
  });
  app.post('/api/tickets/:id/read',async request=>{
    const a=required(request), t=findChat(db,request.params.id);
    check(canChat(a,t),404,'ticket_missing');
    see(db,t,a);
    return {ok:true};
  });
}
module.exports={ticketRoutes,viewChat,threadsFor,findChat,canChat,desk,team};
