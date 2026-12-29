// 색인 PNG. 각 줄의 첫 바이트는 필터 0, 그 뒤 한 바이트에 두 화소가 들어갑니다.
import * as zlib from 'node:zlib';
import { promisify } from 'node:util';
const compress = promisify(zlib.deflate);

// Node 20에는 zlib.crc32가 없습니다.
const crcTable = Uint32Array.from({length:256}, (_, n) => {
  for (let i=0; i<8; i++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1;
  return n;
});
const crc32 = zlib.crc32 ?? (bytes => {
  let crc = ~0;
  for (const byte of bytes) crc = crcTable[(crc ^ byte) & 255] ^ (crc >>> 8);
  return ~crc >>> 0;
});

function chunk(type, data) {
  const bytes = Buffer.alloc(12 + data.length);
  bytes.writeUInt32BE(data.length);
  bytes.write(type, 4, 'ascii');
  data.copy(bytes, 8);
  bytes.writeUInt32BE(crc32(bytes.subarray(4,-4)), bytes.length-4);
  return bytes;
}

const signature = Buffer.from([137,80,78,71,13,10,26,10]);
const end = chunk('IEND', Buffer.alloc(0));

export async function indexedPNG(width, height, palette, pixels) {
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width);
  header.writeUInt32BE(height, 4);
  header[8] = 4;
  header[9] = 3;
  const rows = Buffer.alloc((1 + Math.ceil(width/2))*height);
  let at = 0;
  for (let y=0; y<height; y++) {
    at++;
    const start = y*width;
    for (let i=start; i<start+width-1; i+=2) rows[at++] = pixels[i]<<4 | pixels[i+1];
    if (width%2) rows[at++] = pixels[start+width-1]<<4;
  }
  return Buffer.concat([signature, chunk('IHDR', header), chunk('PLTE', palette),
    chunk('IDAT', await compress(rows)), end]);
}
