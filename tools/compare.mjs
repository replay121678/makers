// node tools/look.mjs before, 변경 뒤 node tools/look.mjs after를 거쳐 실행합니다.
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { pipeWebKit } from '../design/comp/webkit.mjs';
import { build } from '../src/build.mjs';
import { serve } from '../src/serve.mjs';
import { sample } from './sample.mjs';

const dir = 'out/small';
const labels = {
  person:'한 사람', answer:'큰 글자 속 지문', plants:'질문 속 지문', awards:'이번 주의 지문',
  week:'지난주 지문', home:'표지', find:'내 지문 찾기', field:'질문 밭', category:'분야',
  found:'불린 이름', empty:'지문조차 없는 대답', about:'안내', lost:'없는 주소'
};
const sections = [];
let same = 0;
for (const [key,title] of Object.entries({...labels,saved:'저장 그림'})) {
  for (const width of key==='saved'?[1080]:[1280,390]) {
    const name=key==='saved'?'saved.png':key+'-'+width+'.png';
    const files=['before/'+name,'after/'+name];
    const [a,b]=await Promise.all(files.map(file=>readFile(dir+'/'+file)));
    const height=width===390?844:width===1080?1920:800;
    for(const f of [a,b]) if (f.readUInt32BE(16)!==width || f.readUInt32BE(20)!==height) throw Error(name);
    const equal = a.equals(b);
    if (equal) same++;
    sections.push(`<section><h2>${title} · ${width} × ${height} · ${equal?'파일 일치':'차이 있음'}</h2>
<div style="max-width:${width*2+16}px">${files.map((file,i)=>`<a href="${file}"><span>${i?'변경 후':'변경 전'}</span><img alt="${title}" src="${file}" loading="lazy"></a>`).join('')}</div></section>`);
  }
}
console.log('크기와 바이트가 같은 그림',same,'/',sections.length);

const {files} = await build({source:await sample(),out:'dist/proof',max:Infinity,og:true,url:'http://localhost:4173'});
await mkdir(dir+'/png',{recursive:true});
const cards = {person:'p/tistory/same-id',answer:'q/comics',home:'home'};
for (const [key,path] of Object.entries(cards)) {
  const picture = files.get('/og/'+path+'.png');
  if (!picture || picture[24]!==4 || picture[25]!==3) throw Error(path);
  await writeFile(dir+'/png/'+key+'.png',picture);
}
await writeFile(dir+'/index.html',`<!doctype html><html lang="ko"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>만든 사람들 · 바꾸기 전과 후</title>
<style>
body{margin:4vw auto;width:94%;max-width:1700px;background:#f5f1e5;color:#1b1916;font:16px/1.6 sans-serif}
h1{font:900 2em serif}h2,span{font-size:1em}span{display:block;color:#a22215;font-weight:bold;margin-bottom:6px}
section{margin:36px 0;border-top:1px solid #948e7f}div{display:grid;grid-template-columns:1fr 1fr;gap:16px}
img{display:block;width:100%;outline:1px solid #948e7f}a{text-decoration:none}
aside{display:flex;flex-wrap:wrap;gap:16px}aside a{width:min(400px,100%)}
</style><h1>만든 사람들 · 바꾸기 전과 후</h1>
<p>그림 ${sections.length}쌍 가운데 ${same}쌍의 파일이 바이트 단위로 같습니다. 그림을 누르면 원래 크기로 열립니다.</p>
<section><h2>공유 그림 · 400 × 210 미리보기</h2><aside>${Object.keys(cards).map(key=>`<a href="png/${key}.png"><img alt="${labels[key]}" src="png/${key}.png"></a>`).join('')}</aside></section>
${[['person','og'],['home','og-home']].map(([key,old])=>`<section><h2>${labels[key]} 공유 그림 · 1200 × 630</h2>
<div><a href="before/${old}.png"><span>변경 전 · SVG 화면 캡처</span><img alt="${labels[key]}" src="before/${old}.png"></a>
<a href="png/${key}.png"><span>변경 후 · 색인 4비트 PNG</span><img alt="${labels[key]}" src="png/${key}.png"></a></div></section>`).join('')}
${sections.join('\n')}</html>`);

const server=await serve(dir), b=await pipeWebKit(1);
try {
  await b.open('http://127.0.0.1:'+server.address().port+'/',{width:1450,height:980,ready:"document.images.length>0 && Array.from(document.querySelectorAll('aside img')).every(n=>n.naturalWidth>0)"});
  for(const key of Object.keys(cards)) {
    const rect=await b.evaluate(`document.querySelector('img[src="png/${key}.png"]').getBoundingClientRect().toJSON()`);
    await writeFile(dir+'/png/'+key+'-400.png',await b.png({x:Math.round(rect.x),y:Math.round(rect.y),width:400,height:210}));
  }
} finally {await b.close();server.close();}
