import assert from 'node:assert/strict';
import test from 'node:test';
import {readFile} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';
import jpeg from 'jpeg-js';
import {createHandler} from '../src/api.mjs';

test('database migration, anonymous posting, photo, shared reads, search, collection and deletion',async()=>{
 const db=new PGlite();
 try{
  await db.exec(await readFile(new URL('../netlify/database/migrations/20261220000000_create_reports.sql',import.meta.url),'utf8'));
  const query=async(sql,params)=>(await db.query(sql,params)).rows;
  const pin='test-only-long-pin';
  const handler=createHandler(query,{staffPin:()=>pin});
  const call=(action,params={},body,ip='test-user-A')=>handler(new Request('https://campus.example/.netlify/functions/reports?'+new URLSearchParams({action,...params}),body===undefined?{}:{method:'POST',headers:{'Content-Type':'application/json','Origin':'https://campus.example'},body:JSON.stringify(body)}),{ip});
  const start=await (await call('list')).json();assert.equal(start.reports.length,0);
  const date=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Kolkata',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
  const common={kind:'Found',name:'Blue notebook',category:'Books & stationery',event_date:date,location:'Library',collection_point:'CSE HOD office',description:'Blue cover',privacy_ack:true};
  const photo=jpeg.encode({data:Buffer.alloc(40*40*4,255),width:40,height:40},75).data.toString('base64');
  assert.equal((await call('create',{},common)).status,400);
  assert.equal((await call('create',{}, {...common,photo,collection_point:''})).status,400);
  assert.equal((await call('create',{}, {...common,photo:'invalid'})).status,400);
  assert.equal((await call('create',{}, {...common,photo,description:'person@example.test'})).status,400);
  assert.equal((await call('create',{}, {...common,photo,privacy_ack:false})).status,400);
  const created=await call('create',{}, {...common,photo}); assert.equal(created.status,201);
  const {id}=await created.json();
  const second=await(await call('list',{q:'notebook',kind:'Found'},undefined,'test-user-B')).json(); assert.equal(second.reports[0].id,id);assert.equal(second.reports[0].collection_point,'CSE HOD office');
  const pic=await call('photo',{id});assert.equal(pic.status,200);assert.equal(pic.headers.get('content-type'),'image/jpeg');
  assert.equal((await call('collect',{id},{pin:'wrong'})).status,403);
  assert.equal((await call('collect',{id},{pin})).status,200);
  const item=await(await call('detail',{id},undefined,'test-user-B')).json();assert.equal(item.status,'Collected');
  assert.equal((await(await call('list')).json()).reports.length,0);
  assert.equal((await call('remove',{id},{pin})).status,200);
  assert.equal((await call('detail',{id})).status,404);
  assert.equal((await call('create',{}, {...common,kind:'Lost',collection_point:'',photo:null})).status,201);
  assert.equal((await(await call('list',{kind:'Lost'})).json()).reports.length,1);
  // Verify throttling and environment guard.
  for(let i=0;i<10;i++) assert.equal((await call('collect',{id},{pin:'bad'},'test-throttle')).status,403);
  assert.equal((await call('collect',{id},{pin:'bad'},'test-throttle')).status,429);
  const unconfigured=createHandler(query,{staffPin:()=>''});
  assert.equal((await unconfigured(new Request('https://campus.example/?action=create',{method:'POST'}))).status,503);
 }finally{await db.close();}
});
