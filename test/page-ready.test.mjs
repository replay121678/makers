import test from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { syncBuiltinESMExports } from 'node:module';
import childProcess from 'node:child_process';
import { PassThrough } from 'node:stream';
import { pipeWebKit } from '../design/comp/webkit.mjs';

test('WebKit이 새 페이지의 대상을 늦게 알리면 그때까지 안쪽 명령을 보내지 않습니다', async t=>{
  const output=new PassThrough(), calls=[];
  let proxy=0;
  const send=packet=>output.write(JSON.stringify(packet)+'\0');
  const input={write(data){
    const {id,method,params}=JSON.parse(data.slice(0,-1));
    let result={};
    if (method==='Playwright.createContext') result={browserContextId:'test'};
    if (method==='Playwright.createPage') {
      const pageProxyId=++proxy;
      result={pageProxyId};
      setTimeout(()=>send({method:'Target.targetCreated',pageProxyId,params:{targetInfo:{type:'page',targetId:'id'+pageProxyId}}}),25);
    }
    if (method==='Target.sendMessageToTarget') {
      const inner=JSON.parse(params.message);
      calls.push([proxy,params.targetId]);
      const reply={id:inner.id,result:{frameTree:{frame:{id:'frame'}},result:{value:true}}};
      queueMicrotask(()=>send({method:'Target.dispatchMessageFromTarget',params:{message:JSON.stringify(reply)}}));
    }
    queueMicrotask(()=>send({id,result}));
  }};
  const mock=t.mock.method(childProcess,'spawn',()=>{
    const child=new EventEmitter();
    child.stdio=[null,null,null,input,output];
    queueMicrotask(()=>child.emit('spawn'));
    return child;
  });
  syncBuiltinESMExports();
  t.after(()=>{mock.mock.restore();syncBuiltinESMExports()});
  const browser=await pipeWebKit(1);
  await browser.open('about:blank');
  await browser.open('about:blank');
  await browser.close();
  assert.ok(calls.length>=8);
  for(const [page,id] of calls)assert.equal(id,'id'+page);
});

test('닫기 응답 전에 WebKit이 종료되면 종료 코드 0일 때만 성공합니다',async t=>{
  let code;
  const mock=t.mock.method(childProcess,'spawn',()=>{
    const child=new EventEmitter(),output=new PassThrough();
    child.stdio=[null,null,null,{write(data){
      const {id,method}=JSON.parse(data.slice(0,-1));
      if(method==='Playwright.close') queueMicrotask(()=>child.emit('exit',code,null));
      else queueMicrotask(()=>output.write(JSON.stringify({id,result:{browserContextId:'test'}})+'\0'));
    }},output];
    queueMicrotask(()=>child.emit('spawn'));
    return child;
  });
  syncBuiltinESMExports();
  t.after(()=>{mock.mock.restore();syncBuiltinESMExports()});
  const timeout=globalThis.setTimeout;
  t.mock.method(globalThis,'setTimeout',fn=>timeout(fn,25));
  for(code of [0,1]){
    const browser=await pipeWebKit(1);
    const done=browser.close();
    if(code===0) await done;
    else await assert.rejects(done,/WebKit.*1/);
  }
});
