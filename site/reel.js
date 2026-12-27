import { cast, colors, paint } from './art.js';
import { measureWith, stack } from './layout.js';

const W = 1080, H = 1920, end = 11, ground = 1600, palm = 860;
const gothic = '600 42px "Gothic A1"';
const progress = t => Math.max(0,Math.min(1,t));

export function timing(t, count) {
  const step = 5.5/count, duration = Math.min(.8,step*.78);
  const starts = Array.from({length:count},(_,i) => 1+(5.5-duration)*i/Math.max(1,count-1));
  const drops = starts.map(start => t>=6.5 ? 1 : progress((t-start)/duration)**2);
  const hit = drops.lastIndexOf(1);
  const age = hit < 0 ? Infinity : t-starts[hit]-duration;
  return { rise:1-(1-progress(t/.9))**3, drops, squash:42*Math.sin(Math.PI*progress(age/.3)), name:t>=6.7, credit:t>=8.5 };
}

export function prepare(c,data) {
  const measure = measureWith(c);
  const {blocks,size} = stack(data.lines,940,palm-110,measure,98);
  const nameSize = Math.min(150,940/measure(data.name));
  const [person] = cast([data.name]);
  const palette = colors[data.tone];
  const [y,m,d] = data.week.split('-').map(Number);
  const write = (text,at,font,color=palette.ink) => {
    c.font = font;
    c.fillStyle = color;
    c.fillText(text,W/2,at,960);
  };
  return t => {
    const {rise,drops,squash,name,credit} = timing(t,blocks.length);
    c.textAlign = 'center';
    c.fillStyle = palette.ground;
    c.fillRect(0,0,W,H);
    if (credit) {
      write('만든 사람들',940,'900 140px "Noto Serif KR"');
      write(`${y}년 ${m}월 ${d}일에 측정했습니다`,1050,gothic);
      write('출처: GenRank.com',1124,gothic);
    } else {
      const top = palm+squash;
      paint(c,person,W/2,top+(H-palm)*(1-rise),ground-top,palette,true);
      let bottom = top;
      const font = `900 ${size}px "Noto Serif KR"`;
      c.font = font;
      const desc = c.measureText('를').actualBoundingBoxDescent;
      blocks.forEach((b,i) => {
        const at = bottom-(bottom+size)*(1-drops[i]);
        b.lines.forEach((line,j) => write(line,at-desc-size*(.04+(b.lines.length-j-1)*1.14),font));
        bottom -= b.height;
      });
      if (name) write(data.name,ground+80+nameSize*.75,`900 ${nameSize}px "Noto Serif KR"`,palette.one);
    }
    if (data.test) write('시험 자료',72,'600 32px "Gothic A1"');
  };
}

const kind = () => ['video/mp4;codecs=avc1.640028','video/mp4','video/webm;codecs=vp9','video/webm;codecs=vp8','video/webm'].find(t => window.MediaRecorder?.isTypeSupported?.(t));

function record(canvas,draw,type,left) {
  return new Promise((ok,no) => {
    const stream = canvas.captureStream(30), parts = [];
    let rec, stopped, raf;
    const stop = why => {
      if (stopped) return;
      stopped = why;
      cancelAnimationFrame(raf);
      document.removeEventListener('visibilitychange',away);
      if (rec?.state === 'recording') rec.stop();
      stream.getTracks().forEach(t => t.stop());
      if (why !== 'done') no(new Error(why));
    };
    const away = () => document.hidden && stop('away');
    try {
      rec = new MediaRecorder(stream,{mimeType:type,videoBitsPerSecond:8e6});
      rec.ondataavailable = e => { if (e.data.size) parts.push(e.data); };
      rec.onerror = () => stop('error');
      rec.onstop = () => {
        const blob = new Blob(parts,{type:type.split(';')[0]});
        if (stopped === 'done' && blob.size > 1000 && blob.size < 32000000) ok(blob);
        else { stop('error'); no(new Error('record')); }
      };
      document.addEventListener('visibilitychange',away);
      draw(0);
      rec.start(500);
      const start = performance.now();
      raf = requestAnimationFrame(function step(now) {
        const t = (now-start)/1000;
        if (t >= end) return stop('done');
        draw(t);
        left(Math.ceil(end-t));
        raf = requestAnimationFrame(step);
      });
    } catch { stop('error'); }
  });
}

const store = typeof document !== 'undefined' && document.querySelector('#reel');
if (store) {
  const data = JSON.parse(store.textContent), button = document.querySelector('#make');
  const canvas = document.querySelector('#screen'), status = document.querySelector('.status');
  const type = canvas.captureStream && kind();
  let url;
  button.hidden = false;
  if (!type) {
    button.textContent = '내 그림 저장';
    status.textContent = '이 기기에서는 영상을 만들 수 없어 그림 한 장으로 드립니다';
  }
  function offer(blob) {
    const ext = blob.type.includes('mp4') ? 'mp4' : blob.type.includes('webm') ? 'webm' : 'png';
    const base = data.name.replace(/[\\/:*?"<>|\s]+/g,'-');
    const file = new File([blob],`만든사람들-${base}.${ext}`,{type:blob.type});
    if (url) URL.revokeObjectURL(url);
    url = URL.createObjectURL(file);
    const save = Object.assign(document.createElement('a'),{href:url,download:file.name,textContent:'기기에 저장'});
    status.replaceChildren(ext === 'png' ? '영상 대신 그림 한 장을 준비했습니다' : '영상이 다 됐습니다',document.createElement('br'),save);
    if (navigator.canShare?.({files:[file]})) {
      const send = Object.assign(document.createElement('button'),{textContent:'공유하기'});
      send.onclick = () => navigator.share({files:[file],title:'만든 사람들',text:`「${data.question}」에 이름이 올랐습니다. 출처: GenRank.com`}).catch(()=>{});
      status.append(send);
    }
  }
  button.onclick = async () => {
    button.disabled = true;
    canvas.hidden = false;
    status.textContent = '글꼴을 준비하고 있습니다';
    status.scrollIntoView({block:'start'});
    const text = JSON.stringify(data)+'만든 사람들 출처 년월일에 측정했습니다';
    await Promise.all(['900 96px "Noto Serif KR"',gothic].map(f=>document.fonts.load(f,text))).catch(()=>{});
    try {
      const draw = prepare(canvas.getContext('2d'),data);
      let blob;
      if (type) {
        try {
          blob = await record(canvas,draw,type,n=>{status.textContent = `영상을 만들고 있습니다. ${n}초 남았습니다`;});
        } catch (e) {
          if (e.message === 'away') {
            status.textContent = '다른 화면을 보는 동안 멈췄습니다. 이 화면을 켜 둔 채로 다시 눌러 주십시오';
            return;
          }
        }
      }
      draw(8);
      if (!blob) {
        const c = canvas.getContext('2d');
        c.fillStyle = colors[data.tone].ink;
        c.font = gothic;
        c.fillText('만든 사람들, 출처: GenRank.com',W/2,1870);
        blob = await new Promise(ok=>canvas.toBlob(ok,'image/png'));
      }
      offer(blob);
    } catch { status.textContent = '그림을 만들지 못했습니다. 다시 눌러 주십시오'; }
    finally { button.disabled = false; button.textContent = '다시 만들기'; }
  };
}
