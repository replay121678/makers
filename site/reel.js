// 세로 1080×1920 영상 한 편을 기기 안에서 만듭니다. 되지 않으면 그림 한 장을 줍니다.
import { grain, shine } from './beam.js';
const W = 1080, H = 1920, INK = '#e8e4da', SOFT = '#a7a196', DIM = '#8b867b', BG = '#050505';
const SERIF = "'Gowun Batang',serif", SANS = "'Gothic A1',sans-serif";
// 초: 대사, 검은 화면, 올라가기, 이름, 끝
const CUT = { line: 2.1, black: 2.5, roll: 7.1, name: 9.1, end: 11 };
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), fade = (t, a, b) => clamp((t - a) / (b - a));

function wrap(c, text, max) {
  const lines = [''];
  for (const word of text.split(' ')) { const next = lines.at(-1) ? lines.at(-1) + ' ' + word : word; if (c.measureText(next).width <= max || !lines.at(-1)) lines[lines.length - 1] = next; else lines.push(word); }
  // 두 줄이면 길이를 맞춥니다.
  if (lines.length === 2) { const words = text.split(' '); let best = lines; for (let i = 1; i < words.length; i++) { const two = [words.slice(0, i).join(' '), words.slice(i).join(' ')], w = Math.max(...two.map(s => c.measureText(s).width)); if (w <= max && w < Math.max(...best.map(s => c.measureText(s).width))) best = two; } return best; }
  return lines;
}
function write(c, text, x, y, { font, fill = INK, align = 'center', max = 920, lead = 1.6, alpha = 1 }) {
  c.font = font; c.textAlign = align; c.fillStyle = fill; c.globalAlpha = alpha;
  const size = parseFloat(/([\d.]+)px/.exec(font)[1]), lines = wrap(c, text, max);
  lines.forEach((l, i) => c.fillText(l, x, y + i * size * lead));
  c.globalAlpha = 1;
  return lines.length * size * lead;
}
function fit(c, text, size, max) { c.font = `600 ${size}px ${SANS}`; const w = c.measureText(text).width; return w > max ? Math.floor(size * max / w) : size; }

const ROW = 176, MID = 930, LENS = { x: -46, y: 860, scale: 2 };
// 글자의 왼쪽 끝 x에 닿는 빛살 하나
const ray = (x, y, size, power, seed) => ({ x, y1: y - size * .86, y2: y + size * .2, power, cut: grain(seed) });
export function draw(c, data, t) {
  c.globalAlpha = 1; c.fillStyle = BG; c.fillRect(0, 0, W, H); c.textBaseline = 'alphabetic';
  if (t < CUT.line + .15) {
    const a = fade(t, 0, .25) * (1 - fade(t, CUT.line, CUT.line + .15)), say = data.line ? `“${data.line.text}”` : data.question;
    c.font = `400 64px ${SERIF}`; const tall = wrap(c, say, 900).length * 64 * 1.6;
    const y = 1420 - tall;
    c.font = `400 64px ${SERIF}`; const said = wrap(c, say, 900).map((l, i) => ray((W - c.measureText(l).width) / 2, y + i * 64 * 1.6, 64, 1.5, i + 3));
    shine(c, LENS, said, t, a);
    if (data.line) write(c, data.question, W / 2, y - 100, { font: `400 36px ${SANS}`, fill: SOFT, alpha: a });
    write(c, say, W / 2, y, { font: `400 64px ${SERIF}`, max: 900, alpha: a });
    if (data.line) write(c, `${data.line.ai}의 대답에서`, W / 2, y + tall, { font: `400 36px ${SANS}`, fill: DIM, alpha: a });
  } else if (t >= CUT.black && t < CUT.name + .35) {
    const me = data.rows.findIndex(r => r.me), p = fade(t, CUT.black, CUT.roll), ease = p < .75 ? p * 1.142857 : 1 - (1 - p) ** 2 * 2.285714;
    const from = 1330, to = MID - me * ROW, top = from + (to - from) * ease;
    const lit = fade(t, CUT.roll - .1, CUT.roll + .7), all = fade(t, CUT.black, CUT.black + .5) * (1 - fade(t, CUT.name, CUT.name + .35));
    // 질문이 제목으로 먼저 올라가고 이름이 뒤를 따릅니다.
    c.font = `400 72px ${SERIF}`; const head = top - 250 - (wrap(c, data.question, 880).length - 1) * 72 * 1.5;
    if (head > -200) write(c, data.question, W / 2, head, { font: `400 72px ${SERIF}`, max: 880, lead: 1.5, alpha: all * (1 - .45 * lit) });
    const shade = (y, i) => clamp((H - 190 - y) / 330) * clamp((y - 130) / 130) * (i > me + 3 ? 1 - lit : 1);
    // 내 이름에 닿으면 다른 이름의 빛은 꺼지고 하나만 남습니다
    shine(c, LENS, data.rows.map((r, i) => ray(418, top + i * ROW, 62, shade(top + i * ROW, i) * (r.me ? 1.1 + .7 * lit : 1.1 * (1 - lit)), i * 31 + 5)).filter(b => b.power > .01), t, all);
    data.rows.forEach((r, i) => {
      const y = top + i * ROW;
      if (y < 130 || y > H) return;
      const edge = shade(y, i), a = all * edge * (r.me ? 1 : 1 - .86 * lit), size = fit(c, r.name, r.me ? 62 + 14 * lit : 62, 610);
      if (r.job || r.me) write(c, r.job || r.role, 368, y, { font: `400 40px ${SANS}`, fill: SOFT, align: 'right', max: 340, alpha: r.job ? a : a * lit });
      write(c, r.name, 418, y, { font: `600 ${size}px ${SANS}`, align: 'left', max: 9999, alpha: a });
      if (r.sub) write(c, r.sub, 418, y + 58, { font: `400 34px ${SANS}`, fill: SOFT, align: 'left', alpha: a });
    });
    // 제목이 이미 지나갔으면 이름 아래에 질문을 다시 적습니다.
    if (lit && head < 240) write(c, data.question, W / 2, 1660, { font: `400 46px ${SERIF}`, max: 860, fill: SOFT, alpha: all * fade(lit, .6, 1) });
  } else if (t >= CUT.name + .35) {
    const a = fade(t, CUT.name + .35, CUT.name + .85), [y, m, d] = data.week.split('-').map(Number);
    write(c, '만든 사람들', W / 2, 930, { font: `400 96px ${SERIF}`, alpha: a });
    write(c, `${y}년 ${m}월 ${d}일 측정`, W / 2, 1030, { font: `400 38px ${SANS}`, fill: SOFT, alpha: a });
    write(c, '출처: GenRank.com', W / 2, 1092, { font: `400 38px ${SANS}`, fill: SOFT, alpha: a });
  }
  if (data.test) write(c, '시험 자료', W - 70, 130, { font: `400 34px ${SANS}`, fill: DIM, align: 'right' });
}

const kind = () => ['video/mp4;codecs=avc1.640028', 'video/mp4', 'video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'].find(t => window.MediaRecorder?.isTypeSupported?.(t));

function film(canvas, data, left) {
  return new Promise((ok, no) => {
    const c = canvas.getContext('2d'), type = kind(), stream = canvas.captureStream(30), parts = [];
    const rec = new MediaRecorder(stream, { mimeType: type, videoBitsPerSecond: 8e6 });
    let from = 0, gone = false, raf = 0;
    const stop = why => { if (gone) return; gone = why || 'done'; cancelAnimationFrame(raf); document.removeEventListener('visibilitychange', away); stream.getTracks().forEach(t => t.stop()); if (rec.state !== 'inactive') rec.stop(); };
    const away = () => document.hidden && stop('away');
    rec.ondataavailable = e => e.data.size && parts.push(e.data);
    rec.onerror = () => { stop('error'); no(new Error('error')); };
    rec.onstop = () => { const file = new Blob(parts, { type: type.split(';')[0] }); gone === 'done' && file.size > 1000 ? ok(file) : no(new Error(String(gone))); };
    document.addEventListener('visibilitychange', away);
    draw(c, data, 0); rec.start(500);
    raf = requestAnimationFrame(function step(now) {
      from ||= now;
      const t = (now - from) / 1000;
      if (t >= CUT.end) return rec.state === 'inactive' ? 0 : (rec.requestData(), stop());
      draw(c, data, t); left(Math.ceil(CUT.end - t)); raf = requestAnimationFrame(step);
    });
  });
}
const still = (canvas, data) => { draw(canvas.getContext('2d'), data, CUT.roll + 1); return new Promise((ok, no) => canvas.toBlob(b => b ? ok(b) : no(new Error('png')), 'image/png')); };

const store = document.querySelector('#reel');
if (store) {
  const data = JSON.parse(store.textContent), make = document.querySelector('#make'), canvas = document.querySelector('#screen'), say = document.querySelector('.say');
  const movie = !!(kind() && canvas.captureStream), base = `만든사람들-${data.name.replace(/[\\/:*?"<>|\s]+/g, '-')}`;
  make.hidden = false; make.textContent = movie ? '내 크레딧 영상 저장' : '내 크레딧 그림 저장';
  if (!movie) say.textContent = '이 기기에서는 영상을 만들 수 없어 그림 한 장으로 드립니다';
  const hand = async file => {
    const url = URL.createObjectURL(file), can = navigator.canShare?.({ files: [file] });
    const save = Object.assign(document.createElement('a'), { className: 'line', href: url, download: file.name, textContent: '기기에 저장' });
    const send = Object.assign(document.createElement('button'), { className: 'line', type: 'button', textContent: '공유하기' });
    const share = () => navigator.share({ files: [file], title: '만든 사람들', text: `「${data.question}」의 크레딧에 이름이 올랐습니다. 출처: GenRank.com` });
    send.onclick = () => share().catch(() => {});
    say.replaceChildren(`${file.type.startsWith('video') ? '영상이' : '그림이'} 다 됐습니다`, document.createElement('br'), ...(can ? [send, ' \u00a0 '] : []), save);
    // 만드는 데 10초쯤 걸려 누른 지 오래라고 막는 기기가 있습니다. 그때는 위의 단추가 남습니다.
    if (can) await share().catch(() => {});
  };
  make.onclick = async () => {
    make.hidden = true; canvas.hidden = false; say.textContent = '글꼴을 준비하고 있습니다';
    const text = JSON.stringify(data) + '만든 사람들 출처측정년월일의 대답에서';
    await Promise.all([`400 64px ${SERIF}`, `400 40px ${SANS}`, `600 62px ${SANS}`].map(f => document.fonts.load(f, text))).catch(() => {});
    try {
      const file = movie ? await film(canvas, data, n => { say.textContent = `영상을 만들고 있습니다. ${n}초 남았습니다`; }) : await still(canvas, data);
      if (movie) draw(canvas.getContext('2d'), data, CUT.roll + 1);
      await hand(new File([file], `${base}.${movie ? (file.type.includes('mp4') ? 'mp4' : 'webm') : 'png'}`, { type: file.type }));
    } catch (e) {
      if (e.message === 'away') say.textContent = '다른 화면을 보는 동안 멈췄습니다. 이 화면을 켜 둔 채로 다시 눌러 주십시오';
      else { const png = await still(canvas, data); await hand(new File([png], `${base}.png`, { type: 'image/png' })); say.prepend('영상을 만들지 못해 그림 한 장으로 드립니다. '); }
    }
    make.hidden = false; make.textContent = '다시 만들기';
  };
}
