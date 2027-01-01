import { deflateRawSync, inflateRawSync } from 'node:zlib';

// 반복되는 HTML은 발행 대기 중에만 압축하고, 셈과 출력에는 원래 크기와 내용을 씁니다.
export class Output extends Map {
  sizes = new Map();

  put(path, body) {
    this.sizes.set(path,Buffer.byteLength(body));
    if (path.endsWith('.html')) this.set(path,{packed:deflateRawSync(body,{level:1})});
    else this.set(path,body);
  }

  get(path) {
    const item = super.get(path);
    if (item?.packed) return inflateRawSync(item.packed).toString();
    return item;
  }

  *entries() { for (const path of this.keys()) yield [path,this.get(path)]; }
  *values() { for (const path of this.keys()) yield this.get(path); }
  [Symbol.iterator]() { return this.entries(); }
  forEach(visit, receiver) { for (const [key,value] of this) visit.call(receiver,value,key,this); }
}
