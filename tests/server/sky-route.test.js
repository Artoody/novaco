const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const src=n=>fs.readFileSync(path.join(__dirname,'../../src',n),'utf8');
const ctx=vm.runInNewContext(src('forms.js')+src('flows.js')+src('route.js')+';({ROAD,ROAD_FB,ROUTES,routePts,routeD,legF,miniRoute})',{Date,document:{}});
test('every service with a road map has its own route and goal',()=>{
 const shapes=new Set();
 for(const k of [...Object.keys(ctx.ROAD),'fb']){assert.ok(ctx.ROUTES[k]?.goal,k);shapes.add(ctx.routePts(k,8).map(p=>Math.round(p.y)).join())}
 assert.ok(shapes.size>=8);
});
test('routes run right to left and stay inside the stage',()=>{
 for(const k of Object.keys(ctx.ROUTES))for(const n of [2,3,6,9]){const p=ctx.routePts(k,n);
  p.forEach((q,i)=>{assert.ok(q.y>=11.9&&q.y<=88.1,k);if(i)assert.ok(q.x<p[i-1].x)});assert.ok(!/NaN/.test(ctx.routeD(k,p)))}
});
test('a full form stops short of the next star; only submitting reaches it',()=>{
 assert.equal(ctx.legF(0,5),0);assert.ok(ctx.legF(1,5)>0&&ctx.legF(1,5)<ctx.legF(4,5));assert.ok(ctx.legF(5,5)<1);assert.equal(ctx.legF(0,0),0);
});
