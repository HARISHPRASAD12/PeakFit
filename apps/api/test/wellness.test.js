import test from 'node:test';
import assert from 'node:assert/strict';
import {once} from 'node:events';
import {randomUUID} from 'node:crypto';
import mongoose from 'mongoose';
import {createApp} from '../src/app.js';

test('wellness pages store private records, enforce AI consent and revoke sessions after a password reset', {skip:!process.env.PEAKFIT_TEST_MONGODB_URI}, async t=>{
  await mongoose.connect(process.env.PEAKFIT_TEST_MONGODB_URI,{dbName:'wellness_'+randomUUID().replaceAll('-','')});
  t.after(async()=>{await mongoose.connection.dropDatabase();await mongoose.disconnect();});
  const server=createApp({databaseReady:()=>true}).listen(0,'127.0.0.1');
  await once(server,'listening'); t.after(()=>new Promise(r=>server.close(r)));
  const localFetch=globalThis.fetch;
  let token;
  process.env.RESEND_API_KEY='test';process.env.RESET_FROM_EMAIL='test@example.invalid';process.env.OPENAI_API_KEY='test';
  t.mock.method(globalThis,'fetch',async(url,opts)=>{
    const input=JSON.parse(opts.body);
    if(url==='https://api.resend.com/emails'){
      token=input.text.match(/#([a-f0-9]{64})/)[1];return Response.json({id:'test'});
    }
    assert.equal(url,'https://api.openai.com/v1/chat/completions');
    assert.equal(JSON.parse(input.messages[1].content).context.profile.goal,'muscle_gain');
    return Response.json({choices:[{message:{content:'Test recommendation'}}]});
  });
  const req=(path,data,cookie='')=>localFetch('http://127.0.0.1:'+server.address().port+'/api/'+path,{
    method:data?'POST':'GET',headers:{Cookie:cookie,'Content-Type':'application/json'},body:data&&JSON.stringify(data)
  });
  const account={name:'Example',email:'wellness@example.test',password:'wellness-test-password'};
  const create=await req('auth/register',account);assert.equal(create.status,201);
  const cookie=create.headers.get('set-cookie').split(';')[0];
  assert.equal((await req('wellness/profile')).status,401);
  assert.equal((await req('wellness/profile',{goal:'muscle_gain',age:25,weightKg:70,heightCm:170},cookie)).status,204);
  assert.equal((await (await req('wellness/profile',undefined,cookie)).json()).profile.age,25);
  assert.equal((await req('wellness/sleep',{startedAt:'2026-01-01T21:00:00Z',endedAt:'2026-01-02T05:00:00Z',quality:'good'},cookie)).status,201);
  const sleep=await (await req('wellness/sleep',undefined,cookie)).json();assert.equal(sleep[0].timeAsleepMinutes,480);
  assert.equal((await req('wellness/plans',{title:'Gym',scheduledAt:'2026-12-06T08:00:00Z',durationMinutes:45},cookie)).status,201);
  const plans=await (await req('wellness/plans',undefined,cookie)).json();
  const other=await req('auth/register',{...account,email:'other@example.test'}); const otherCookie=other.headers.get('set-cookie').split(';')[0];
  assert.equal((await req('wellness/plans/'+plans[0]._id,{completed:true},otherCookie)).status,404);
  assert.equal((await req('wellness/plans/'+plans[0]._id,{completed:true},cookie)).status,204);
  const prompt={mode:'recipes',question:'Suggest lunch'};
  assert.equal((await req('wellness/advice',prompt,cookie)).status,403);
  assert.equal((await req('wellness/profile',{aiConsent:true},cookie)).status,204);
  assert.equal((await (await req('wellness/advice',prompt,cookie)).json()).answer,'Test recommendation');
  assert.equal((await req('auth/forgot',{email:account.email})).status,204);
  const newPassword='different-new-password';
  assert.equal((await req('auth/reset',{token,password:newPassword})).status,204);
  assert.equal((await req('auth/reset',{token,password:newPassword})).status,400);
  assert.equal((await req('auth/me',undefined,cookie)).status,401);
  assert.equal((await req('auth/login',{email:account.email,password:newPassword})).status,200);
});
