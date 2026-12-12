'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs/promises');
const os=require('node:os');
const path=require('node:path');
const {createHash}=require('node:crypto');
const {gunzipSync}=require('node:zlib');
const {createApp}=require('../../server');

test('hosted portal serves matching immutable assets with gzip and plain fallbacks',async t=>{
  const directory=await fs.mkdtemp(path.join(os.tmpdir(),'novaco-assets-'));
  const app=await createApp({directory,env:{},jobs:false});
  t.after(async()=>{await app.close();await fs.rm(directory,{recursive:true,force:true})});
  const home=await app.inject('/');
  assert.equal(home.headers['cache-control'],'no-store');
  assert.match(home.body,/<script defer src=/);
  const links=text=>text.match(/\/media\/bundle\/[a-f0-9]{24}\.(?:js|css|woff2)/g)||[];
  const assets=links(home.body);
  assert.equal(assets.length,2);
  for(const url of assets){
    const plain=await app.inject({url,headers:{'accept-encoding':'gzip;q=0'}});
    assert.equal(plain.statusCode,200);
    assert.equal(plain.headers['content-encoding'],undefined);
    assert.match(plain.headers['cache-control'],/immutable/);
    assert.ok(url.includes(createHash('sha256').update(plain.rawPayload).digest('hex').slice(0,24)));
    if(url.endsWith('.css'))assets.push(...links(plain.body));
    if(url.endsWith('.woff2')){assert.match(plain.headers['content-type'],/font\/woff2/);continue}
    const compressed=await app.inject({url,headers:{'accept-encoding':'br, gzip'}});
    assert.equal(compressed.headers['content-encoding'],'gzip');
    assert.match(compressed.headers.vary,/Accept-Encoding/i);
    assert.deepEqual(gunzipSync(compressed.rawPayload),plain.rawPayload);
  }
  assert.equal(assets.filter(url=>url.endsWith('.woff2')).length,3);
  assert.equal((await app.inject('/media/bundle/unknown.js')).statusCode,404);
});
