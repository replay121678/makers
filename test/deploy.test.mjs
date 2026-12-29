import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cp, mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

// 별도 복사본에서 빌드, 시험, 수집, 모든 Git 명령을 모의 실행합니다.
async function simulation(t) {
  const root=await mkdtemp(join(tmpdir(),'publish-'));
  t.after(()=>rm(root,{recursive:true,force:true}));
  for (const dir of ['tools','src','site']) await cp(dir,join(root,dir),{recursive:true});
  for (const dir of ['data/pages.git','data/picked','dist/q/a']) await mkdir(join(root,dir),{recursive:true});
  await writeFile(join(root,'dist/index.html'),'<main>표지</main>');
  await writeFile(join(root,'dist/q/a/index.html'),'<main>본문</main>');
  await writeFile(join(root,'data/picked/2027-01-03.json'),JSON.stringify({week:'2027-01-03',shown:['a']}));
  const hook=join(root,'mock.mjs');
  await writeFile(hook,`import child from 'node:child_process';
import {syncBuiltinESMExports} from 'node:module';
import {appendFileSync,writeFileSync} from 'node:fs';
child.spawnSync=(cmd,args,options)=>{
  const call=args.find(a=>['push','update-ref','commit-tree','write-tree','ls-tree','ls-remote','for-each-ref'].includes(a)) || args[0];
  appendFileSync('calls',call+'\\n');
  if(call==='src/build.mjs')writeFileSync('data/dist.json',JSON.stringify({'index.html':19,'q/a/index.html':19}));
  if(call==='src/week.mjs')appendFileSync(options.env.GITHUB_OUTPUT,'changed='+process.env.CHANGE+'\\nversion=v1\\n');
  if(call==='ls-remote' && process.env.REMOTE==='true')return {status:0,stdout:'another'};
  if(call==='ls-tree' && args.at(-1)==='another')return {status:0,stdout:'q/lost/index.html'};
  const previous=args.at(-1)!=='tree';
  const listing=previous?'index.html\\0q/a/index.html\\0':process.env.LIST.split(',').join('\\0')+'\\0';
  const replies={'ls-tree':args.includes('-l') ? listing.split('\\0').filter(Boolean).map(p=>'100644 blob dummy '+(p==='.nojekyll'?0:19)+'\\t'+p+'\\0').join('') : listing,'write-tree':'tree','commit-tree':'commit','for-each-ref':'previous','ls-remote':'previous\\trefs/heads/gh-pages'};
  return {status:call===process.env.FAIL ? 1 : 0,stdout:replies[call]??'previous'};
};
syncBuiltinESMExports();`);
  return async ({fail='',change=true,list='index.html,q/a/index.html,.nojekyll',args=[],empty=false,remote=false}={})=>{
    if (empty) await rm(join(root,'dist'),{recursive:true}).then(()=>mkdir(join(root,'dist')));
    await writeFile(join(root,'calls'),'');
    const r=spawnSync(process.execPath,['--import','./mock.mjs','tools/deploy.mjs',...args],{
      cwd:root,windowsHide:true,encoding:'utf8',env:{...process.env,GENRANK_API_KEY:'test',CONTACT:'https://example.test',SITE_URL:'https://example.test',CHANGE:String(change),FAIL:fail,LIST:list,REMOTE:String(remote),TEMP:root,TMP:root}
    });
    return {code:r.status,error:r.stderr,calls:(await readFile(join(root,'calls'),'utf8')).trim().split('\n')};
  };
}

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
  for(const list of ['index.html,q/a/index.html','index.html,.nojekyll','']) {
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
