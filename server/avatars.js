'use strict';
const {randomUUID}=require('node:crypto');
const {check,iso}=require('./db');
const {required,getAccount,accountForSession,audit,rate}=require('./auth');
const {admin}=require('./policy');

// The page crops the picture and sends a small square JPEG. Other formats and big pictures are refused, and metadata
// (place, device, comments) is removed, so what other people's browsers open is always a small, clean picture.
const MAX_BYTES=300*1024, MAX_SIDE=1024;
function cleanJpeg(b){
  if(b.length<4||b[0]!==0xff||b[1]!==0xd8)return null;
  const keep=[b.subarray(0,2)];
  let i=2, size=null;
  while(i+4<=b.length){
    if(b[i]!==0xff)return null;
    const mark=b[i+1];
    if(mark===0xff){i++;continue}
    const end=i+2+b.readUInt16BE(i+2);
    if(end>b.length||end<i+4)return null;
    if(mark>=0xc0&&mark<=0xcf&&![0xc4,0xc8,0xcc].includes(mark)){
      if(end<i+9)return null;
      size={h:b.readUInt16BE(i+5),w:b.readUInt16BE(i+7)};
    }
    if(mark===0xda){ // picture data runs to the end marker; anything after that is dropped
      const last=b.lastIndexOf(Buffer.from([0xff,0xd9]));
      if(!size||last<end)return null;
      keep.push(b.subarray(i,last+2));
      return {...size,data:Buffer.concat(keep)};
    }
    // JFIF (e0), colour profile (e2) and Adobe (ee) say how to draw the picture. Other APPn blocks and comments go.
    if(!(mark>=0xe0&&mark<=0xef&&![0xe0,0xe2,0xee].includes(mark))&&mark!==0xfe)keep.push(b.subarray(i,end));
    i=end;
  }
  return null;
}
const avatarKey=(db,id)=>db.prepare('SELECT key FROM avatars WHERE account_id=?').pluck().get(id);

function avatars(app,{db,clock,broadcast}){
  // People change their own picture. The administrator can also set or remove the picture of any account.
  const target=(request,a)=>{
    const other=request.query?.for;
    if(!other||other===a.id)return a;
    check(admin(a)&&typeof other==='string');
    const row=getAccount(db,other);
    check(row,404,'not_found');
    return row;
  };
  app.post('/api/avatar',async request=>{
    const a=required(request);
    target(request,a);
    rate(db,'avatar:'+a.id,clock(),60000,20);
    const upload=await request.file({limits:{fileSize:MAX_BYTES}});
    check(upload,400,'file_required');
    let data;
    try{data=await upload.toBuffer()}catch(error){check(error.code!=='FST_REQ_FILE_TOO_LARGE',413,'avatar_invalid');throw error}
    check(!upload.file.truncated,413,'avatar_invalid');
    const picture=cleanJpeg(data);
    check(picture&&picture.w>0&&picture.h>0&&picture.w<=MAX_SIDE&&picture.h<=MAX_SIDE,415,'avatar_invalid');
    // The session may end while the body is arriving.
    const current=accountForSession(db,request.session,clock());
    check(current&&!current.force_change,401,'unauthenticated');
    const row=target(request,current), key=randomUUID().replaceAll('-','');
    db.prepare(`INSERT INTO avatars VALUES(?,?,?,?) ON CONFLICT(account_id)
      DO UPDATE SET key=excluded.key,data=excluded.data,updated_at=excluded.updated_at`).run(row.id,key,picture.data,iso());
    audit(db,request,'avatar.set '+row.id);
    broadcast([{collection:'accounts',id:row.id}]);
    return {av:key};
  });
  app.delete('/api/avatar',async request=>{
    const row=target(request,required(request));
    db.prepare('DELETE FROM avatars WHERE account_id=?').run(row.id);
    audit(db,request,'avatar.remove '+row.id);
    broadcast([{collection:'accounts',id:row.id}]);
    return {ok:true};
  });
  // The key is random and only appears in the records of people who may see that account.
  app.get('/api/avatar/:key',async (request,reply)=>{
    required(request);
    const key=request.params.key;
    check(/^[a-f0-9]{32}$/.test(key),404,'not_found');
    const data=db.prepare('SELECT data FROM avatars WHERE key=?').pluck().get(key);
    check(data,404,'not_found');
    return reply.header('cache-control','private, max-age=31536000, immutable').type('image/jpeg').send(data);
  });
}
module.exports={avatars,avatarKey};
