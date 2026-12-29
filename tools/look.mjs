import { pipeWebKit } from '../design/comp/webkit.mjs';
import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { setTimeout as wait } from 'node:timers/promises';
import { serve } from '../src/serve.mjs';
import { build } from '../src/build.mjs';
import { sample } from './sample.mjs';

export const routes = {home:'/',find:'/find/',person:'/p/tistory/same-id/',answer:'/q/comics/',field:'/q/',category:'/c/life/',found:'/found/',empty:'/empty/',awards:'/awards/',week:'/awards/2026-12-20/',about:'/about/',lost:'/no/',plants:'/q/plants-best-general-3/'};
export const open = async (b, url, width, height=width===390?780:800) => {
  await b.open(url,{width,height,ready:`location.href!== 'about:blank' && document.readyState==='complete' && !!document.querySelector('main') && document.fonts.status==='loaded'`});
  await wait(160);
};
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const stage = process.argv.slice(2).find(k=>['before','after'].includes(k));
  const folder = 'dist/sample', dest = stage ? 'out/small/'+stage : 'out/site';
  const names = process.argv.slice(2).filter(k=>k in routes);
  console.time('sample');
  const { files } = await build({source:await sample(),out:folder,og:'svg',url:'http://localhost:4173',contact:'',max:Infinity});
  console.timeEnd('sample');
  console.log([...files.values()].reduce((sum,body)=>sum+Buffer.byteLength(body),0),'bytes');
  await mkdir(dest,{recursive:true});
  const server = await serve(folder), base = 'http://127.0.0.1:'+server.address().port;
  const b = await pipeWebKit(1);
  try {
    for (const [name,route] of Object.entries(routes)) if (!names.length || names.includes(name)) for (const width of [1280,390]) {
      await open(b,base+route,width,stage && width===390 ? 844 : undefined);
      const png = await b.png();
      await writeFile(`${dest}/${name}-${width}.png`,png);
      console.log(name,width,await b.evaluate(`[innerWidth,document.documentElement.scrollWidth,document.querySelectorAll('[data-ready]').length]`));
    }
    if (!names.length) await cards(b,base,dest);
  } finally { await b.close(); server.close(); }
}


async function cards(b,base,dest) {
  // 다운로드나 공유 창을 열지 않고 기기에서 만든 PNG 바이트를 그대로 보관합니다.
  await open(b,base+routes.person,390);
  await b.evaluate(`HTMLAnchorElement.prototype.click=()=>{};
    URL.createObjectURL=blob=>{
      const reader=new FileReader();
      reader.onload=()=>window.pic=reader.result;
      reader.readAsDataURL(blob);
    };save.click();true`);
  for(let i=0;i<80;i++) {
    if (await b.evaluate('!!window.pic')) break;
    await wait(100);
  }
  const data = await b.evaluate('window.pic');
  if (!data) throw Error(await b.evaluate('document.querySelector("#saved").textContent'));
  await writeFile(dest+'/saved.png',Buffer.from(data.split(',')[1],'base64'));
  for(const [name,route] of [['og','/og/p/tistory/same-id.svg'],['og-home','/og/home.svg']]) {
    await b.open(base+route,{width:1200,height:630,ready:"!!document.querySelector('svg')"});
    await writeFile(dest+'/'+name+'.png',await b.png());
  }
}
