import { readdir, stat } from 'node:fs/promises';
import { join } from 'node:path';

export async function eachFile(items, visit) {
  const queue = items[Symbol.iterator]();
  await Promise.all(Array.from({length:8},async () => {
    for (const item of queue) await visit(item);
  }));
}

// 만들기로 한 목록 대신 디스크에 실제 남은 파일을 셉니다. 링크는 따라가지 않습니다.
export async function fileList(root) {
  const files = [];
  let dirs = [''];
  while (dirs.length) {
    const next = [];
    await eachFile(dirs,async path=>{
      for (const entry of await readdir(join(root,path),{withFileTypes:true})) {
        const name = path+'/'+entry.name;
        if (entry.isDirectory()) next.push(name);
        else if (entry.isFile()) files.push(name);
        else throw Error('올릴 수 없는 파일 '+name);
      }
    });
    dirs = next;
  }
  return files;
}

const mb = bytes => (bytes/1_000_000).toFixed(2)+' MB';
export function checkSize(folders, warn = console.warn) {
  const bytes = [...folders.values()].reduce((a,b)=>a+b,0);
  const total = `전체 ${mb(bytes)} (${bytes}바이트)`;
  if (bytes > 900_000_000) {
    const detail = [...folders].sort((a,b)=>b[1]-a[1]).map(([k,n])=>`${k} ${mb(n)} (${n}바이트)`);
    throw Error([total+'가 900 MB를 넘어 발행을 중단합니다.',...detail].join('\n'));
  }
  if (bytes > 700_000_000) warn('경고. '+total+'가 700 MB를 넘었습니다.');
  return bytes;
}

function addBytes(folders, path, size) {
  const name = path.slice(0,path.indexOf('/',1)+1) || '/';
  folders.set(name,(folders.get(name)||0)+size);
}

export function checkPlanned(files) {
  const folders = new Map();
  for (const [path,size] of files) addBytes(folders,path,size);
  // 경고는 실제 발행 폴더를 잰 뒤 한 번만 냅니다.
  return checkSize(folders,()=>{});
}

export async function measureSite(root, warn) {
  const paths = await fileList(root), folders = new Map();
  await eachFile(paths,async path=>{
    const {size} = await stat(join(root,path));
    addBytes(folders,path,size);
  });
  return {bytes:checkSize(folders,warn), files:paths.length, folders:Object.fromEntries(folders)};
}
