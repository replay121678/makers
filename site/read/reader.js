// 그림 속 글자를 이 기기 안에서 읽는 일꾼입니다. 화면이 멈추지 않도록 따로 돌고, 그림은 어디로도 보내지 않습니다.
// 글자를 찾고 읽는 모델 둘은 PP-OCRv5의 작은 것(PaddlePaddle, Apache-2.0)이고 ONNX Runtime Web(MIT)으로 돌립니다.
export const IDLE = 30000;
const LONG = 960, TALL = 48, here = new URL('.', import.meta.url).href;
// 받는 동안 30초 동안 한 바이트도 오지 않으면 멈춥니다. 조금씩 오고 있으면 기다리고, 읽는 단계에는 걸지 않습니다.
export function watch(ms = IDLE) {
  const ac = new AbortController(); let t, stop, live = 1;
  const stalled = new Promise((_, no) => { stop = no; });
  const touch = () => { if (!live) return; clearTimeout(t); t = setTimeout(() => { live = 0; ac.abort(); stop(Error('timeout')); }, ms); };
  touch();
  return {
    touch, stalled,
    clear() { live = 0; clearTimeout(t); },
    abort() { live = 0; clearTimeout(t); ac.abort(); },
    async get(url, onBytes) {
      const res = await Promise.race([fetch(url, { signal:ac.signal }), stalled]);
      if (!res.ok) throw Error(url+' '+res.status);
      if (!res.body) {
        const buf = new Uint8Array(await Promise.race([res.arrayBuffer(), stalled]));
        if (buf.length) { touch(); onBytes?.(buf.length); }
        return new Blob([buf]);
      }
      const parts = [], r = res.body.getReader();
      try {
        for (;;) {
          const { done, value } = await Promise.race([r.read(), stalled]);
          if (done) break;
          if (value.length) { touch(); onBytes?.(value.length); }
          parts.push(value);
        }
        return new Blob(parts);
      } finally { if (ac.signal.aborted) r.cancel().catch(() => {}); }
    }
  };
}
async function unpack(packed) {
  const [a, b] = new Uint8Array(await packed.slice(0, 2).arrayBuffer());
  // 서버가 이미 풀어서 준 것은 그대로 씁니다.
  return new Uint8Array(await (a === 0x1f && b === 0x8b ? new Response(packed.stream().pipeThrough(new DecompressionStream('gzip'))) : packed).arrayBuffer());
}
let ready, booting;
const prepare = () => ready ??= (async () => {
  const w = watch(); let ort, bin, d, r, letters;
  try {
    const meta = JSON.parse(await (await w.get(here+'read.json')).text()); let got = 0; letters = meta.letters;
    const add = n => postMessage({ got:Math.min(1, (got += n)/meta.total) });
    [ort, , bin, d, r] = await Promise.all([
      Promise.race([import('./ort.wasm.min.mjs').then(m => (w.touch(), m)), w.stalled]),
      Promise.race([import('./ort-wasm-simd-threaded.mjs').then(() => w.touch()), w.stalled]),
      w.get(here+meta.wasm, add), w.get(here+meta.det, add), w.get(here+meta.rec, add)
    ]);
  } catch (e) { w.abort(); throw e; } finally { w.clear(); }
  // 받기가 끝나면 시간 제한을 풀고 프로그램을 켜는 단계를 알립니다.
  booting = true; postMessage({ step:'boot' });
  const [wb, db, rb] = await Promise.all([unpack(bin), unpack(d), unpack(r)]);
  Object.assign(ort.env.wasm, { numThreads:1, wasmPaths:here, wasmBinary:wb.buffer }); ort.env.logLevel = 'error';
  const quiet = { logSeverityLevel:3 };
  return { ort, letters:[...letters, ' '], det:await ort.InferenceSession.create(db, quiet), rec:await ort.InferenceSession.create(rb, quiet) };
})().finally(() => { booting = false; }).catch(e => { ready = undefined; throw e; });
// 그림에서 네모 하나를 오려 W×H로 줄이거나 키웁니다. 줄일 때는 여러 점을 섞고, 키울 때는 이웃한 네 점을 잇습니다. 모델은 파랑, 초록, 빨강 차례로 받습니다.
function pixels({ data, width, height }, x, y, w, h, W, H, norm) {
  const n = W*H, out = new Float32Array(3*n), nx = Math.max(1, Math.round(w/W)), ny = Math.max(1, Math.round(h/H)), share = 1/(nx*ny*255);
  const spots = (from, size, N, many, limit) => Array.from({ length:N*many }, (_, i) => { const at = Math.min(limit-1, Math.max(0, from+(i+.5)*size/(N*many)-.5)), low = Math.floor(at); return [low, Math.min(limit-1, low+1), at-low]; });
  const xs = spots(x, w, W, nx, width), ys = spots(y, h, H, ny, height);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    let r = 0, g = 0, b = 0;
    for (let v = j*ny; v < (j+1)*ny; v++) for (let u = i*nx; u < (i+1)*nx; u++) {
      const [x0, x1, fx] = xs[u], [y0, y1, fy] = ys[v], a = (1-fx)*(1-fy), c = fx*(1-fy), d = (1-fx)*fy, e = fx*fy, A = (y0*width+x0)*4, C = (y0*width+x1)*4, D = (y1*width+x0)*4, E = (y1*width+x1)*4;
      r += data[A]*a+data[C]*c+data[D]*d+data[E]*e; g += data[A+1]*a+data[C+1]*c+data[D+1]*d+data[E+1]*e; b += data[A+2]*a+data[C+2]*c+data[D+2]*d+data[E+2]*e;
    }
    const k = j*W+i; out[k] = norm(b*share, 0); out[n+k] = norm(g*share, 1); out[2*n+k] = norm(r*share, 2);
  }
  return out;
}
const mean = [.485, .456, .406], std = [.229, .224, .225];
// 글자가 있을 확률에서 이어진 덩어리를 네모로 묶고, 모델이 줄여서 찾은 만큼 넓힙니다.
function boxes(p, W, H) {
  const seen = new Uint8Array(W*H), stack = new Int32Array(W*H), out = [];
  for (let s = 0; s < W*H; s++) {
    if (seen[s] || p[s] < .3) continue;
    let n = 1, x0 = W, x1 = 0, y0 = H, y1 = 0, sum = 0, count = 0; stack[0] = s; seen[s] = 1;
    const go = i => { if (!seen[i] && p[i] >= .3) { seen[i] = 1; stack[n++] = i; } };
    while (n) {
      const i = stack[--n], x = i%W, y = (i-x)/W; sum += p[i]; count++;
      x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
      if (x) go(i-1); if (x < W-1) go(i+1); if (y) go(i-W); if (y < H-1) go(i+W);
    }
    const w = x1-x0+1, h = y1-y0+1, d = w*h*1.5/(2*(w+h));
    if (count > 11 && h > 2 && sum/count >= .6) out.push([Math.max(0, x0-d), Math.max(0, y0-d), Math.min(W, x1+1+d), Math.min(H, y1+1+d)]);
  }
  return out;
}
// 긴 캡처는 글자가 너무 작아지지 않게 잘라 가며 찾고, 잘린 자리에서 두 번 찾은 줄은 하나만 남깁니다.
async function findLines({ ort, det }, img) {
  const W = img.width, H = img.height, step = Math.round(Math.max(W*1.9, 900)), lap = Math.round(W*.12), all = [], fit = n => Math.max(32, Math.round(n/32)*32);
  for (let top = 0; top < H; top += step-lap) {
    const h = Math.min(step, H-top), r = Math.min(1.5, LONG/Math.max(W, h)), w1 = fit(W*r), h1 = fit(h*r);
    const out = await det.run({ [det.inputNames[0]]:new ort.Tensor('float32', pixels(img, 0, top, W, h, w1, h1, (v, k) => (v-mean[k])/std[k]), [1, 3, h1, w1]) });
    for (const [a, b, c, d] of boxes(out[det.outputNames[0]].data, w1, h1)) {
      const box = [a*W/w1, top+b*h/h1, c*W/w1, top+d*h/h1], mid = (box[1]+box[3])/2;
      const twin = all.findIndex(o => o[1] < mid && mid < o[3] && Math.min(o[2], box[2])-Math.max(o[0], box[0]) > .5*Math.min(o[2]-o[0], box[2]-box[0]));
      if (twin < 0) all.push(box); else if (box[3]-box[1] > all[twin][3]-all[twin][1]) all[twin] = box;
    }
    if (top+h >= H) break;
  }
  return all.sort((a, b) => a[1]-b[1] || a[0]-b[0]);
}
// 한 줄의 글과, 글자마다의 가로 자리입니다.
async function readLine({ ort, rec, letters }, img, box) {
  const [x0, y0, x1, y1] = box, w = x1-x0, h = y1-y0; if (h > w*1.5) return;
  const wide = Math.max(48, Math.min(2400, Math.round(w/h*TALL)));
  const out = (await rec.run({ [rec.inputNames[0]]:new ort.Tensor('float32', pixels(img, x0, y0, w, h, wide, TALL, v => (v-.5)/.5), [1, 3, TALL, wide]) }))[rec.outputNames[0]];
  const [, T, C] = out.dims, p = out.data, at = []; let text = '', last = 0, sure = 0, n = 0;
  for (let t = 0; t < T; t++) {
    let best = 0; for (let c = 1; c < C; c++) if (p[t*C+c] > p[t*C+best]) best = c;
    if (best && best !== last) { const s = letters[best-1]; text += s; for (let k = 0; k < s.length; k++) at.push(Math.round(x0+(t+.5)/T*w)); sure += p[t*C+best]; n++; }
    last = best;
  }
  if (n && sure/n > .5) return { text, at, box:box.map(Math.round) };
}
if (typeof postMessage === 'function') globalThis.onmessage = async ({ data:{ id, img } }) => {
  try {
    if (booting) postMessage({ id, step:'boot' });
    else if (!ready) postMessage({ id, step:'load' });
    const kit = await prepare(); if (!img) return;
    postMessage({ id, step:'find' });
    const found = await findLines(kit, img); postMessage({ id, lines:found.length });
    for (let i = 0; i < found.length; i++) postMessage({ id, at:i+1, line:await readLine(kit, img, found[i]) });
    postMessage({ id, done:true });
  } catch (e) { postMessage({ id, error:String(e?.message ?? e) }); }
};
