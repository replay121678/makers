import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cp, mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { questions } from '../src/borrow.mjs';
import { areas } from '../src/toys.mjs';

const paths = ['index.html','404.html','how/index.html','tools/index.html','halli/index.html','halli/muan/index.html',...areas.map(a=>a.slug+'/index.html'),...Object.keys(questions).flatMap(k=>[k+'/index.html',k+'/gwangju-seo/index.html'])];
const required = ['else/index.html',...['school','five','family','sound','all'].map(key=>'ask/'+key+'/index.html'),
  'toy.css','borrow.css','js/toy.js','js/borrow.js','icon.svg','sitemap.xml','robots.txt','_headers'];
paths.push(...required,'dobble/index.html','dobble/seoul-gwanak/index.html');
const all = paths.concat('.nojekyll').join(',');

// 별도 복사본에서 빌드, 시험, 수집, 모든 Git 명령을 모의 실행합니다.
async function simulation(t) {
  const root=await mkdtemp(join(tmpdir(),'publish-'));
  t.after(()=>rm(root,{recursive:true,force:true}));
  for (const dir of ['tools','src','site','loans']) await cp(dir,join(root,dir),{recursive:true});
  await writeFile(join(root,'package.json'),JSON.stringify({type:'module',homepage:'https://home.test/shelf'}));
  await mkdir(join(root,'data/pages.git'),{recursive:true});
  for (const path of paths) {
    await mkdir(join(root,'dist',path,'..'),{recursive:true});
    await writeFile(join(root,'dist',path),'<main>물건</main>');
  }
  const hook=join(root,'mock.mjs');
  await writeFile(hook,`import child from 'node:child_process';
import {syncBuiltinESMExports} from 'node:module';
import {appendFileSync,writeFileSync} from 'node:fs';
child.spawnSync=(cmd,args,options)=>{
  const call=args.find(a=>['cat-file','fetch','push','update-ref','commit-tree','write-tree','ls-tree','ls-remote','for-each-ref'].includes(a)) || args[0];
  appendFileSync('calls',call+'\\n');
  if(call==='src/build.mjs')appendFileSync('calls','주소 '+options.env.SITE_URL+'\\n');
  if(call==='src/build.mjs')writeFileSync('data/dist.json',JSON.stringify(Object.fromEntries(${JSON.stringify(paths)}.filter(p=>p!==process.env.OMIT).map(p=>[p,19]))));
  if(call==='src/week.mjs')appendFileSync(options.env.GITHUB_OUTPUT,'changed='+process.env.CHANGE+'\\nversion=v1\\n');
  if(call==='ls-remote' && process.env.REMOTE==='true')return {status:0,stdout:'another'};
  if(call==='ls-tree' && args.at(-1)==='another')return {status:0,stdout:'retired/index.html'};
  if(call==='push' && !args.includes('--force-with-lease=refs/heads/gh-pages:'+(process.env.REMOTE==='true'?'another':'previous'))) throw Error('원격 판 확인 누락');
  const previous=args.at(-1)!=='tree';
  const listing=previous?'index.html\\0drill/index.html\\0':process.env.LIST.split(',').join('\\0')+'\\0';
  const replies={'ls-tree':args.includes('-l') ? listing.split('\\0').filter(Boolean).map(p=>'100644 blob dummy '+(p==='.nojekyll'?0:19)+'\\t'+p+'\\0').join('') : listing,'write-tree':'tree','commit-tree':'commit','for-each-ref':'previous','ls-remote':'previous\\trefs/heads/gh-pages'};
  return {status:process.env.FAIL.split(',').includes(call) ? 1 : 0,stdout:replies[call]??'previous'};
};
syncBuiltinESMExports();`);
  return async ({fail='',change=true,list=all,omit='',args=[],empty=false,remote=false,missing=false,url='https://example.test'}={})=>{
    if (missing) {
      await rm(join(root,'dist',omit));
      list=list.split(',').filter(p=>p!==omit).join(',');
    }
    if (empty) await rm(join(root,'dist'),{recursive:true}).then(()=>mkdir(join(root,'dist')));
    await writeFile(join(root,'calls'),'');
    const r=spawnSync(process.execPath,['--import','./mock.mjs','tools/deploy.mjs',...args],{
      cwd:root,windowsHide:true,encoding:'utf8',env:{...process.env,GENRANK_API_KEY:'test',OMIT:omit,SITE_URL:url,CHANGE:String(change),FAIL:fail,LIST:list,REMOTE:String(remote),TEMP:root,TMP:root}
    });
    return {code:r.status,error:r.stderr,calls:(await readFile(join(root,'calls'),'utf8')).trim().split('\n')};
  };
}

test('공개 주소는 package.json 한 곳에서 읽고 README의 링크도 그 주소를 씁니다',async t=>{
  const run=await simulation(t);
  assert((await run({url:''})).calls.includes('주소 https://home.test/shelf'));
  assert((await run({args:['--force']})).calls.includes('주소 https://example.test'),'환경 변수가 있으면 그것을 먼저 씁니다');
  const {homepage}=JSON.parse(await readFile('package.json','utf8'));
  const links=(await readFile('README.md','utf8')).match(/https:\/\/[\w.-]+\.github\.io[^\s)]*/g)??[];
  assert(links.length>0);
  for (const link of links) assert(link.startsWith(homepage+'/'),link);
});

test('게시가 실패하면 비교 기준을 바꾸지 않고 다음 실행에서 새 답 없이 재시도합니다',async t=>{
  const run=await simulation(t);
  const failed=await run({fail:'push'});
  assert.notEqual(failed.code,0);
  assert.ok(failed.calls.includes('push'),failed.error);
  assert.ok(!failed.calls.includes('update-ref'));
  const retry=await run({change:false});
  assert.equal(retry.code,0,retry.error);
  assert.ok(retry.calls.indexOf('push')>=0 && retry.calls.indexOf('update-ref')>retry.calls.indexOf('push'));
  const same=await run({change:false});
  assert.ok(!same.calls.includes('push'));
});

test('시험·빌드 도중 끊기면 다음 날 받은 답이 0개여도 발행을 마칩니다',async t=>{
  for (const fail of ['--test','src/build.mjs']) {
    const run=await simulation(t);
    const first=await run({fail});
    assert.notEqual(first.code,0);
    assert.ok(!first.calls.includes('push'));
    const next=await run({change:false});
    assert.equal(next.code,0,next.error);
    assert.ok(next.calls.includes('push'));
  }
});

test('이전 판에 없던 파일도 실제 Git 트리에서 빠지면 예외 승인과 무관하게 멈춥니다',async t=>{
  const run=await simulation(t);
  for(const list of [paths.join(','),all.replace('tent/index.html,',''),'index.html,.nojekyll','']) {
    const r=await run({list,args:['--allow-lost']});
    assert.notEqual(r.code,0);
    assert.ok(!r.calls.includes('push'));
  }
});

test('빈 빌드가 성공으로 반환해도 빈 누리집은 올리지 않습니다',async t=>{
  const run=await simulation(t);
  const r=await run({empty:true,list:'.nojekyll',args:['--allow-lost']});
  assert.notEqual(r.code,0);
  assert.ok(!r.calls.includes('push'));
});

test('로컬에 남은 판과 원격 기준이 다를 때도 공개 주소를 빠뜨리지 않습니다',async t=>{
  const run=await simulation(t);
  const r=await run({remote:true});
  assert.ok(r.calls.includes('ls-remote'));
  assert.notEqual(r.code,0);
  assert.ok(!r.calls.includes('push'));
});

test('다른 곳에서 올린 판이 공개되어 있으면 받아 와서 견준 뒤에 올립니다',async t=>{
  const run=await simulation(t);
  const r=await run({fail:'cat-file'});
  assert.equal(r.code,0,r.error);
  assert.ok(r.calls.includes('fetch') && r.calls.indexOf('fetch')<r.calls.indexOf('push'));
  assert.ok(!(await run({args:['--force']})).calls.includes('fetch'),'이미 있는 판은 다시 받지 않습니다');
  const denied=await run({args:['--force'],fail:'cat-file,fetch'});
  assert.notEqual(denied.code,0);
  assert.ok(!denied.calls.includes('push'),'받지 못하면 올리지 않습니다');
});

test('첫 전환의 주소 삭제는 해당 실행에서만 허용하고 강제 발행 때도 다시 확인합니다',async t=>{
  const run=await simulation(t);
  const denied=await run({args:['--force'],remote:true});
  assert.match(denied.error,/retired/);
  assert.ok(!denied.calls.includes('push'));
  const allowed=await run({args:['--allow-lost'],remote:true});
  assert.equal(allowed.code,0,allowed.error);
  assert.ok(allowed.calls.includes('push'));
  const again=await run({args:['--force'],remote:true});
  assert.match(again.error,/retired/);
  assert.ok(!again.calls.includes('push'));
});

test('물건, 동네, 첫 화면과 오류 화면은 삭제 승인으로도 생략할 수 없습니다',async t=>{
  const run=await simulation(t);
  for(const omit of ['index.html','404.html','tent/index.html','drill/gwangju-seo/index.html','how/index.html','tools/index.html',
    'muan/index.html','halli/index.html','halli/muan/index.html']) {
    const r=await run({omit,args:['--force','--allow-lost']});
    assert.match(r.error,/발행할 화면이 부족/);
    assert.ok(!r.calls.includes('push'));
  }
});

for (const omit of required) test('빌드와 목록 양쪽에서 빠지면 발행하지 않습니다 '+omit,async t=>{
    const run=await simulation(t);
    const r=await run({omit,missing:true,args:['--force','--allow-lost']});
    assert.ok(!r.calls.includes('push'),omit);
    assert.notEqual(r.code,0,omit);
    assert.match(r.error,/발행할 화면이 부족/);
});

test('다른 장난감은 온전해도 동네 쪽만 남고 장난감 쪽이 빠지면 멈춥니다',async t=>{
  const run=await simulation(t);
  const r=await run({omit:'dobble/index.html',missing:true,args:['--allow-lost']});
  assert.ok(!r.calls.includes('push'));
  assert.notEqual(r.code,0);
  assert.match(r.error,/발행할 화면이 부족/);
});
