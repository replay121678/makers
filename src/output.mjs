import { readFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { deflateRawSync, inflateRawSync } from 'node:zlib';

// 수만 장을 만들 때 PNG는 이미 저장한 캐시에서 한 장씩 읽습니다.
// 반복되는 HTML도 발행 대기 중에만 압축하고, 셈과 출력에는 원래 크기와 내용을 씁니다.
export class Output extends Map {
  sizes = new Map();

  put(path, body, cache) {
    this.sizes.set(path,Buffer.byteLength(body));
    if (cache) this.set(path,{cache});
    else if (path.endsWith('.html')) this.set(path,{packed:Buffer.from(deflateRawSync(body,{level:1}))});
    else this.set(path,body);
  }

  async read(path) {
    const item = super.get(path);
    return item?.cache ? readFile(item.cache) : this.get(path);
  }

  get(path) {
    const item = super.get(path);
    if (item?.cache) return readFileSync(item.cache);
    if (item?.packed) return inflateRawSync(item.packed).toString();
    return item;
  }

  *entries() { for (const path of this.keys()) yield [path,this.get(path)]; }
  *values() { for (const path of this.keys()) yield this.get(path); }
  [Symbol.iterator]() { return this.entries(); }
  forEach(visit, receiver) { for (const [key,value] of this) visit.call(receiver,value,key,this); }
}
