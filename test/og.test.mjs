import test from 'node:test';
import assert from 'node:assert/strict';
import { copyFile, mkdir, mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { build, loadFixture } from '../src/build.mjs';
import { cardFont } from '../src/fonts.mjs';
import { serve } from '../src/serve.mjs';
import { pipeWebKit } from '../design/comp/webkit.mjs';

const font = 'GothicA1-ExtraBold.ttf';
async function folder(t) {
  const dir=await mkdtemp(join(tmpdir(),'borrow-og-'));
  t.after(()=>rm(dir,{recursive:true,force:true}));
  return dir;
}

// WebKit에서 PNG를 직접 풀고, 글꼴 원본으로 따로 쓴 글과 줄마다 획의 위치를 대조합니다.
async function compare(pages) {
  const face=new FontFace('Expected','url(/'+pages.font+')',{weight:'800'});
  document.fonts.add(await face.load());
  const canvas=document.createElement('canvas');
  canvas.width=1400; canvas.height=630;
  const ctx=canvas.getContext('2d',{willReadFrequently:true});
  // 두 렌더러의 가장자리 처리와 자간 차이를 감안해 검은색과 초록색 화소의 분포를 비교합니다.
  // 장바구니 그림은 초록 벽에 밝은 글자라서 왼쪽의 밝은 화소를 셉니다.
  const light=(r,x)=>r>200 && x<645;
  function ink(start,height,lit,least=[50,220]) {
    const {width,data}=ctx.getImageData(0,start,canvas.width,height);
    let left=width, right=0, top=height, bottom=0;
    const pixels=[];
    for(let i=0;i<data.length;i+=4) if((lit ? light(data[i],i/4%width) : data[i]<90) && data[i+3]>128) {
      const pos=i/4, x=pos%width, y=Math.floor(pos/width);
      left=Math.min(left,x); right=Math.max(right,x);
      top=Math.min(top,y); bottom=Math.max(bottom,y);
      pixels.push(pos);
    }
    // 가장 긴 이름은 66픽셀 글자로 줄고, 가장 짧은 줄은 「1가지」입니다.
    if(bottom-top<least[0] || right-left<least[1]) throw Error('글자가 없거나 너무 작습니다 '+(bottom-top)+'x'+(right-left));
    const bins=new Float32Array(80*10);
    for(const pos of pixels) {
      const x=Math.floor((pos%width-left)*80/(right-left+1));
      const y=Math.floor((Math.floor(pos/width)-top)*10/(bottom-top+1));
      bins[y*80+x]+=1/pixels.length;
    }
    return bins;
  }
  function reference(line) {
    ctx.clearRect(0,0,canvas.width,canvas.height);
    ctx.fillStyle='black';
    // 긴 줄은 도화지를 넘지 않는 크기로 씁니다.
    const size=Math.min(100,1350/line.length);
    ctx.font='800 '+size+'px Expected';
    let x=10;
    for(const c of line) {
      ctx.fillText(c,x,110);
      x+=ctx.measureText(c).width-size*.04;
    }
    return ink(0,150,false,[size*.5,220]);
  }
  // 밝은 글자가 이어진 높이마다 한 줄로 봅니다.
  function rows() {
    const {width,height,data}=ctx.getImageData(0,0,canvas.width,630), found=[];
    for(let y=0;y<height;y++) {
      let any=false;
      for(let x=0;x<645 && !any;x++) any=light(data[(y*width+x)*4],x);
      if(!any) continue;
      if(found.length && y-found.at(-1)[1]<5) found.at(-1)[1]=y+1; else found.push([y,y+1]);
    }
    return found;
  }
  const diff=(a,b)=>a.reduce((d,v,i)=>d+Math.abs(v-b[i]),0)/2;
  let worst=0, count=0;
  const squares=reference('□□□□□□□□□□');
  for(const [url,lines,cart] of pages.images) {
    const image=new Image();
    image.src=url;
    await image.decode();
    if(image.naturalWidth!==1200 || image.naturalHeight!==630) throw Error(url);
    ctx.clearRect(0,0,canvas.width,canvas.height);
    // 노란 표 안만 옮깁니다. 표 밖의 벽은 글자만큼 어둡습니다.
    ctx.save();
    if(!cart) ctx.clip(new Path2D('M103 34H1166V596H103L34 528V102Z'));
    ctx.drawImage(image,0,0);
    ctx.restore();
    const spans=cart ? rows() : [[45,210],[215,370],[415,585]];
    if(spans.length!==lines.length) throw Error(url+' 줄 '+JSON.stringify(spans));
    const actual=spans.map(([a,b],i)=>ink(a,b-a,cart,cart ? [i<3 ? 50 : 18,100] : undefined));
    count+=lines.length;
    for(const [i,line] of lines.entries()) {
      const expected=reference(line), delta=diff(actual[i],expected);
      if(delta>=0.30 || diff(squares,expected)<0.30) throw Error(url+' '+line+' '+delta);
      worst=Math.max(worst,delta);
    }
  }
  return {count,worst};
}

test('132장에 찍힌 물건, 동네, 대여처 수와 장바구니 그림의 값이 네모가 아닌 Gothic A1 800의 글자 모양과 맞습니다',async t=>{
  const data=await folder(t), out=join(data,'site');
  const {files}=await build({source:await loadFixture(),data,out,url:'https://example.test',log(){}});
  const images=[];
  for(const [path,html] of files) if(path.endsWith('/index.html')) {
    const url=new URL(html.match(/property="og:image" content="([^"]+)"/)[1]).pathname;
    const alt=html.match(/property="og:image:alt" content="([^"]+)"/)[1];
    const cart=/ 사기 전에, (.+에서) 빌려요\. (?:(새로 사면 [\d,]+원), (.+)|(AI가 추천한 장난감) (\d+가지가 있습니다))$/.exec(alt);
    images.push(cart ? [url,['사기 전에',cart[1],'빌려요',cart[2]??cart[4],cart[3]??cart[5]],true] : [url,alt.split(/, |\. /)]);
  }
  assert.equal(images.length,132);
  await copyFile(join('design/fonts',font),join(out,font));
  await writeFile(join(out,'compare.html'),`<!doctype html><meta charset="utf-8"><script>
    (${compare})(${JSON.stringify({images,font})}).then(r=>window.result=r,e=>window.error=String(e))
    </script>`);
  const server=await serve(out);
  t.after(()=>server.close());
  const base='http://127.0.0.1:'+server.address().port;
  const res=await fetch(base+images[0][0]);
  assert.equal(res.headers.get('content-type'),'image/png');
  assert.deepEqual(Buffer.from(await res.arrayBuffer()),files.get(images[0][0]));
  const browser=await pipeWebKit(1);
  t.after(()=>browser.close());
  await browser.open(base+'/compare.html',{ready:'window.error || !!window.result'});
  const result=await browser.evaluate('window.result');
  const carts=images.filter(i=>i[2]);
  assert.ok(carts.length>=10,'첫 화면과 동네 쪽은 장바구니 그림을 씁니다');
  assert.equal(result.count,396+carts.length*2);
  assert.ok(result.worst<0.30);
  console.log('글자 모양 대조',result);
});

test('공유 그림 글꼴을 못 받거나 잘못된 파일을 받으면 앞 판을 건드리지 않습니다',async t=>{
  const data=await folder(t), out=join(data,'site'), source=await loadFixture();
  source.test=false;
  source.weeks[0].results.push(...source.weeks[0].borrowFixture);
  await mkdir(out);
  await writeFile(join(out,'index.html'),'앞 판');
  const request=t.mock.method(globalThis,'fetch',async()=>{throw Error('오프라인')});
  const make=()=>build({source,data,out,faces:false,log(){}});
  await assert.rejects(make(),/공유 그림.*Gothic A1 800.*오프라인/);
  assert.equal(request.mock.callCount(),1);
  await mkdir(join(data,'fonts'),{recursive:true});
  await writeFile(join(data,'fonts',font),'잘못된 파일');
  await assert.rejects(make(),/공유 그림.*Gothic A1 800/);
  const good=await readFile(join('design/fonts',font));
  await writeFile(join(data,'fonts',font),good.subarray(0,8192));
  await assert.rejects(make(),/Gothic A1 800.*잘렸습니다/);
  assert.deepEqual(await readdir(out),['index.html']);
  assert.equal(await readFile(join(out,'index.html'),'utf8'),'앞 판');
});

test('실제 공유 그림은 800 TTF 한 벌을 받아 캐시하고 시험 자료의 글꼴은 접속 없이 읽습니다',async t=>{
  const data=await folder(t);
  const fixture=await readFile(join('design/fonts',font));
  const calls=[];
  t.mock.method(globalThis,'fetch',async url=>{
    calls.push(url);
    return url.endsWith('.ttf') ? new Response(fixture) :
      new Response('@font-face{src:url(https://fonts.gstatic.com/extra.ttf)}');
  });
  assert.deepEqual(await cardFont(data,true),fixture);
  assert.equal(calls.length,0);
  for(let i=0;i<2;i++) assert.deepEqual(await cardFont(data,false),fixture);
  assert.deepEqual(calls,['https://fonts.googleapis.com/css2?family=Gothic+A1:wght@800','https://fonts.gstatic.com/extra.ttf']);
});

test('캐시의 PNG 한 장이 깨지면 그 한 장만 다시 그립니다',async t=>{
  const data=await folder(t), out=join(data,'site'), source=await loadFixture();
  const make=()=>build({source,data,out,log(){}});
  const first=await make();
  const dir=join(data,'og'), cached=await readdir(dir);
  assert.equal(cached.length,132);
  const file=join(dir,cached[0]), before=await readFile(file);
  const bad=Buffer.from(before);
  bad[bad.indexOf('IDAT')+5]^=1;
  await writeFile(file,bad);
  const next=await make();
  assert.deepEqual(next.art,{rendered:1,reused:131});
  assert.equal(next.written,0);
  assert.deepEqual(await readFile(file),before);
  for(const [path,png] of first.files) if(path.endsWith('.png')) assert.deepEqual(next.files.get(path),png);
});
