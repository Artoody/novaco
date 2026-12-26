'use strict';
const fs = require('node:fs');
const path = require('node:path');
const {createHash} = require('node:crypto');
const zlib = require('node:zlib');
const {check,id} = require('./db');
const {required,audit,accountForSession} = require('./auth');
const {support,supervisory,canPerform,stepOf} = require('./policy');
const {getCase} = require('./cases');
const {downloadable} = require('./records');

const MAX=20*1024*1024;
const ACCOUNT_QUOTA=Number(process.env.UPLOAD_ACCOUNT_QUOTA_MB||300)*1024*1024;
const VOLUME_QUOTA=Number(process.env.UPLOAD_VOLUME_QUOTA_MB||4096)*1024*1024;
const prefix=(b,hex)=> b.subarray(0,hex.length/2).toString('hex')===hex;
const isZip=b=>prefix(b,'504b0304')||prefix(b,'504b0506');
const office=b=>prefix(b,'d0cf11e0a1b11ae1');
const formats={
  pdf:['application/pdf', b=>prefix(b,'255044462d')],
  doc:['application/msword',office],
  docx:['application/vnd.openxmlformats-officedocument.wordprocessingml.document',isZip],
  xls:['application/vnd.ms-excel',office],
  xlsx:['application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',isZip],
  csv:['text/csv',b=>!b.includes(0)],
  png:['image/png',b=>prefix(b,'89504e470d0a1a0a')],
  jpg:['image/jpeg',b=>prefix(b,'ffd8ff')],
  jpeg:['image/jpeg',b=>prefix(b,'ffd8ff')],
  webp:['image/webp',b=>b.toString('ascii',0,4)==='RIFF'&&b.toString('ascii',8,12)==='WEBP'],
  zip:['application/zip',isZip]
};
function zipEntry(data,pos){
  const method=data.readUInt16LE(pos+10);
  const flags=data.readUInt16LE(pos+8);
  const comp=data.readUInt32LE(pos+20);
  const nameLen=data.readUInt16LE(pos+28);
  const local=data.readUInt32LE(pos+42);
  if(flags&1||(method!==0&&method!==8)||local+30>data.length||data.readUInt32LE(local)!==0x04034b50)return null;
  const start=local+30+data.readUInt16LE(local+26)+data.readUInt16LE(local+28);
  if(start+comp>data.length)return null;
  const raw=data.subarray(start,start+comp);
  if(method===0)return raw.length<=262144?raw:null;
  try{return zlib.inflateRawSync(raw,{maxOutputLength:262144})}catch{return null}
}
function ooxmlWorkbook(data){
  if(!Buffer.isBuffer(data)||data.length<22)return false;
  const eocd=data.lastIndexOf(Buffer.from([0x50,0x4b,0x05,0x06]));
  if(eocd<0||eocd+22>data.length)return false;
  const entries=data.readUInt16LE(eocd+10);
  const cdSize=data.readUInt32LE(eocd+12);
  const cdOff=data.readUInt32LE(eocd+16);
  if(entries<1||entries>64||cdOff+cdSize>data.length)return false;
  let pos=cdOff, total=0; const found=new Map();
  for(let i=0;i<entries;i++){
    if(pos+46>cdOff+cdSize||data.readUInt32LE(pos)!==0x02014b50)return false;
    const uncomp=data.readUInt32LE(pos+24);
    const nameLen=data.readUInt16LE(pos+28);
    const extraLen=data.readUInt16LE(pos+30);
    const commentLen=data.readUInt16LE(pos+32);
    if(nameLen<1||nameLen>240||pos+46+nameLen>data.length)return false;
    const name=data.toString('utf8',pos+46,pos+46+nameLen);
    if(name.includes('..')||name.startsWith('/')||name.includes('\\'))return false;
    total+=uncomp;
    if(total>20*1024*1024)return false;
    found.set(name,pos);
    pos+=46+nameLen+extraLen+commentLen;
  }
  if(pos>cdOff+cdSize||!found.has('[Content_Types].xml')||!found.has('xl/workbook.xml'))return false;
  const types=zipEntry(data,found.get('[Content_Types].xml'));
  return !!types&&types.includes(Buffer.from('spreadsheetml.sheet.main+xml'));
}
async function files(app,{db,directory,clock}) {
  await app.register(require('@fastify/multipart'),{limits:{files:1,fields:0,parts:2,fileSize:MAX,headerPairs:32}});
  app.post('/api/files',async (request,reply)=>{
    const a=required(request);check(!supervisory(a));
    const caseId=request.query?.caseId;
    check(!support(a)||!caseId);
    if(caseId) {
      const row=getCase(db,caseId);
      check(row&&canPerform(db,a,row,stepOf(row.svc,row.cur)));
    }
    const upload=await request.file();
    check(upload,400,'file_required');
    const data=await upload.toBuffer();
    check(!upload.file.truncated&&data.length<=MAX,413,'file_too_large');
    const name=String(upload.filename||'').split(/[\\/]/).at(-1).replace(/[\x00-\x1f\x7f]/g,'').slice(0,240);
    const ext=path.extname(name).slice(1).toLowerCase();
    const format=Object.hasOwn(formats,ext)?formats[ext]:null;
    check(format&&data.length>0&&format[1](data),415,'unsupported_file');
    if(ext==='xlsx')check(ooxmlWorkbook(data),415,'unsupported_file');
    const used=db.prepare('SELECT COALESCE(SUM(size),0) FROM files WHERE owner_id=?').pluck().get(a.id);
    const total=db.prepare('SELECT COALESCE(SUM(size),0) FROM files').pluck().get();
    check(used+data.length<=ACCOUNT_QUOTA&&total+data.length<=VOLUME_QUOTA,413,'upload_quota_exceeded');
    // A staff account or its case assignment may change while the body is arriving.
    const current=accountForSession(db,request.session,clock());
    check(current,401,'unauthenticated');
    check(!current.force_change&&!supervisory(current)&&(!support(current)||!caseId));
    if(caseId) {
      const row=getCase(db,caseId);
      check(row&&canPerform(db,current,row,stepOf(row.svc,row.cur)));
    }
    const checksum=createHash('sha256').update(data).digest('hex');
    const filename=path.join(directory,'files',checksum);
    try {fs.writeFileSync(filename,data,{flag:'wx',mode:0o600})}
    catch(error){if(error.code!=='EEXIST')throw error}
    const fileId=id('file');
    db.prepare('INSERT INTO files VALUES (?,?,?,?,?,?,?,?)').run(fileId,a.id,caseId||null,name,format[0],data.length,checksum,checksum);
    audit(db,request,'file.upload');
    return reply.code(201).send({id:fileId,file:{n:name,url:'/api/files/'+fileId,mime:format[0]}});
  });
  app.get('/api/files/:id',async (request,reply)=>{
    const a=required(request);
    const file=db.prepare('SELECT * FROM files WHERE id=?').get(request.params.id);
    check(file&&downloadable(db,a,file));
    reply.header('content-disposition',"attachment; filename*=UTF-8''"+encodeURIComponent(file.name).replace(/[!'()*]/g,c=>'%'+c.charCodeAt(0).toString(16)));
    return reply.type(file.mime).send(fs.createReadStream(path.join(directory,'files',file.path)));
  });
}
module.exports={files,MAX};
