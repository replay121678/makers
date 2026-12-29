import { longDay } from './ko.js';
import { portrait } from './print.js';
const save = document.querySelector('#save'), status = document.querySelector('#saved');
// 저장하는 그림에는 큰 이름을 얹지 않으므로 이름 자리를 비우지 않은 지문을 새로 그립니다.
const whole = new Image();
whole.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(portrait(JSON.parse(document.querySelector('#portrait').dataset.portrait)));
const data = JSON.parse(document.querySelector('#card').textContent);
let interrupted = false;
function picture() {
  const canvas = document.createElement('canvas');
  canvas.width = 1080;
  canvas.height = 1920;
  const g = canvas.getContext('2d');
  g.fillStyle = '#8e2118';
  g.fillRect(0,0,1080,1920);
  g.fillStyle = '#fff4da';
  g.textAlign = 'center';
  g.font = '800 42px "Gothic A1",sans-serif';
  g.fillText('만든 사람들',540,128);
  g.drawImage(whole,78,196,924,1144);
  g.font = '900 108px "Noto Serif KR",serif';
  g.fillText(data.name,540,1460,960);
  g.font = '600 44px "Gothic A1",sans-serif';
  g.fillText(`AI가 이 사람의 글 ${data.count}편을 인용했다.`,540,1575,970);
  g.fillText(longDay(data.week)+' 측정'+(data.test?' · 시험 자료':''),540,1730);
  g.fillText('출처: GenRank.com',540,1800);
  return new Promise((resolve,reject)=>canvas.toBlob(b=>b ? resolve(b) : reject(Error()),'image/png'));
}
save.hidden = false;
document.addEventListener('visibilitychange',()=>{if (document.hidden && save.disabled) interrupted = true;});
save.onclick = async ()=>{
  interrupted = false;
  save.disabled = true;
  status.textContent = '그림을 만들고 있습니다.';
  try {
    await Promise.all([whole.decode(),document.fonts.ready]);
    const blob = await picture(), name = '만든사람들-'+data.week+'.png';
    if (interrupted) {
      status.textContent = '다른 화면을 보는 동안 멈췄습니다. 이 화면을 켜 둔 채로 다시 눌러 주십시오.';
      return;
    }
    if (navigator.share && matchMedia('(pointer: coarse), (max-width: 768px)').matches) {
      try {
        const files = [new File([blob],name,{type:blob.type})];
        if (!navigator.canShare || navigator.canShare({files})) {
          await navigator.share({files,title:data.name+'의 지문'});
          status.textContent = '그림을 보냈습니다.';
          return;
        }
      } catch (e) {
        if (e.name === 'AbortError') { status.textContent = '보내기를 취소했습니다.'; return; }
      }
    }
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    a.click();
    setTimeout(()=>URL.revokeObjectURL(a.href),60000);
    status.textContent = '지문 그림을 저장합니다.';
  } catch { status.textContent = '그림을 만들지 못했습니다. 다시 눌러 주십시오.'; }
  finally { save.disabled = false; }
};
