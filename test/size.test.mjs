import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { inflateSync } from 'node:zlib';
import { build, loadFixture } from '../src/build.mjs';
import { checkSize, measureSite } from '../src/size.mjs';
import { jobOf } from '../src/people.mjs';
import { pipeWebKit } from '../design/comp/webkit.mjs';
import { serve } from '../src/serve.mjs';

async function folder(t) {
  const dir = await mkdtemp(join(tmpdir(),'makers-size-test-'));
  t.after(()=>rm(dir,{recursive:true,force:true}));
  return dir;
}

test('디스크의 모든 파일을 세고 700 MB 초과 경고, 900 MB 초과 중단을 구별합니다',async t=>{
  const dir = await folder(t);
  await mkdir(join(dir,'p/a'),{recursive:true});
  await writeFile(join(dir,'p/a/index.html'),'한글');
  await writeFile(join(dir,'.nojekyll'),'1');
  assert.deepEqual(await measureSite(dir),{files:2,bytes:7,folders:{'/p/':6,'/':1}});
  const warnings = [];
  const check = n=>checkSize(new Map([['/p/',200_000_000],['/og/',n-200_000_000]]),m=>warnings.push(m));
  assert.equal(check(700_000_000),700_000_000);
  assert.equal(warnings.length,0);
  assert.equal(check(700_000_001),700_000_001);
  assert.equal(check(900_000_000),900_000_000);
  assert.equal(warnings.length,2);
  assert.match(warnings[0],/경고.*700000001바이트/);
  assert.throws(()=>check(900_000_001),/900 MB.*\n\/og\/.*700000001바이트.*\n\/p\/.*200000000바이트/);
  const deploy = await readFile('tools/deploy.mjs','utf8');
  assert.match(deploy,/await measureSite\(dist\);[^]*git\('add'[^]*'push'/);
});

function verify(bytes) {
  assert.deepEqual([...bytes.subarray(0,8)],[137,80,78,71,13,10,26,10]);
  assert.deepEqual([bytes.readUInt32BE(16),bytes.readUInt32BE(20),bytes[24],bytes[25]],[1200,630,4,3]);
  const chunks = new Map();
  for (let i=8;i<bytes.length;) {
    const n=bytes.readUInt32BE(i), type=bytes.toString('ascii',i+4,i+8);
    let crc=~0;
    for (const byte of bytes.subarray(i+4,i+8+n)) {
      crc^=byte;
      for (let bit=0;bit<8;bit++) crc=crc&1 ? 0xedb88320^(crc>>>1) : crc>>>1;
    }
    assert.equal(bytes.readUInt32BE(i+8+n),~crc>>>0,type);
    chunks.set(type,bytes.subarray(i+8,i+8+n));
    i+=12+n;
  }
  assert.deepEqual([...chunks.keys()],['IHDR','PLTE','IDAT','IEND']);
  assert.equal(chunks.get('PLTE').length,48);
  const rows=inflateSync(chunks.get('IDAT'));
  assert.equal(rows.length,601*630);
  let words=0,print=0;
  for(let y=0;y<630;y++) {
    assert.equal(rows[y*601],0);
    for(let x=0;x<1200;x++) {
      const byte=rows[y*601+1+(x>>1)], color=x%2 ? byte & 15 : byte>>4;
      if (x<700 && y>120 && y<450 && color===10) words++;
      if (x>=700 && color===15) print++;
    }
  }
  assert.ok(words>300 && print>15000,[words,print].join(','));
}

test('실제 4비트 공유 PNG가 열리며 자리별로 한 장이고, 이름을 바꾸면 한 사람 그림만 다시 만듭니다',async t=>{
  const data=await folder(t), out=join(data,'site');
  const source=await loadFixture();
  const cites=source.weeks[0].results[0].responses[0].citations;
  for (const id of ['first','second']) cites.push({url:'https://'+id+'.example/info',title:'안내'});
  const make=()=>build({source,out,data,og:true,url:'https://example.test/makers',max:Infinity,log(){}});
  const {files,show,art}=await make();
  const cards=[...files].filter(([path])=>path.startsWith('/og/'));
  assert.equal(art.rendered,cards.length);
  assert.ok(art.seeds<art.rendered);
  assert.ok(cards.reduce((s,[,b])=>s+b.length,0)<45000*cards.length);
  for (const [path,bytes] of cards) {
    assert.ok(path.endsWith('.png'));
    verify(bytes);
  }
  const writers=[...show.people.values()].filter(p=>jobOf(p.job).solo);
  const others=[...show.people.values()].filter(p=>!jobOf(p.job).solo);
  assert.equal(cards.filter(([k])=>k.startsWith('/og/p/')).length,writers.length);
  assert.equal(cards.filter(([k])=>k.startsWith('/og/role/')).length,new Set(others.map(p=>p.job)).size);
  assert.ok(new Set(others.map(p=>p.job)).size<others.length);
  for (const {key,job} of show.people.values()) {
    const h=files.get('/p/'+key+'/index.html');
    const pic=/property="og:image" content="([^"]+)"/.exec(h)[1];
    const dest=jobOf(job).solo?'p/'+key:'role/'+job;
    assert.equal(decodeURIComponent(pic),'https://example.test/makers/og/'+dest+'.png');
    assert.ok(files.has('/og/'+dest+'.png'));
    assert.equal(JSON.parse(h.match(/ld\+json">([^<]+)/)[1]).image,pic);
  }
  const server=await serve(out), b=await pipeWebKit(1);
  try {
    await b.open('http://127.0.0.1:'+server.address().port+'/og/p/naver/soungwoo7377.png',{
      width:400,height:210,ready:"document.readyState==='complete' && !!document.images[0]?.complete"});
    assert.deepEqual(await b.evaluate('[document.images[0].naturalWidth,document.images[0].naturalHeight]'),[1200,630]);
  } finally { await b.close();server.close(); }
  const warm=await make();
  assert.deepEqual(warm.art,{rendered:0,reused:cards.length,seeds:0});
  assert.equal(warm.written,0);
  source.names['naver/soungwoo7377']={name:'달라진 이름'};
  const changed=await make();
  assert.deepEqual(changed.art,{rendered:1,reused:cards.length-1,seeds:0});
  assert.ok(!changed.files.has('/wall.png') && !changed.files.has('/wall-small.png') && !changed.files.has('/wall.svg'));
  assert.deepEqual(cards.filter(([k,bytes])=>!bytes.equals(changed.files.get(k))).map(([k])=>k),['/og/p/naver/soungwoo7377.png']);
});
