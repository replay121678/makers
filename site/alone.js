import { cast } from './art.js';
import { stack, measureWith } from './layout.js';

const box = document.querySelector('.alone'), figure = box.querySelector('svg');
const title = box.querySelector('h1'), links = [...box.querySelectorAll('.stack a')];
const texts = links.map(a => a.textContent), [k] = cast([title.textContent]);
const c = document.createElement('canvas').getContext('2d');

function lay() {
  box.classList.add('ready');
  const W = box.clientWidth, phone = W < 700, m = box.querySelector('.top').offsetLeft;
  const top = box.querySelector('.top').getBoundingClientRect().bottom-box.getBoundingClientRect().top+14;
  box.style.minHeight = Math.max(600,top+links.length*44+310)+'px';
  const H = box.clientHeight, mid = W/2, measure = measureWith(c);
  const foot = box.querySelector('.foot').offsetTop;
  const ground = phone ? foot-60 : Math.min(H*.93,foot-8);
  const tall = Math.min(H*(phone ? .4 : .5),ground-top-links.length*44, W*.95);
  const z = tall/1000, palm = ground-tall, left = mid-k.hand*z;
  const max = phone ? W-2*m : W*.66;
  const {size,blocks} = stack(texts,max,palm-top,measure,phone ? 44 : 78,44);
  let y = palm;
  for (const [j,b] of blocks.entries()) {
    const a = links[b.i], angle = [0,-.7,1,-.6,.8,-.9][j];
    const x = mid + [0,18,-24,30,-14,20][j]*(phone ? .25 : 1);
    a.textContent = b.lines.join('\n');
    y -= b.height;
    a.style.cssText = `top:${y}px;left:${x-max/2}px;width:${max}px;height:${b.height}px;font-size:${size}px;transform:rotate(${angle}deg)`;
  }
  figure.style.cssText = `left:${left}px;top:${palm}px;height:${tall}px;width:${k.w*z}px`;
  const nameSize = Math.min(phone ? 40 : 110,(phone ? W-2*m : left-m-34)/measure(title.textContent));
  // y와 g처럼 아래로 뻗는 글자가 있는 이름은 그만큼 올려 출처와 떨어뜨립니다.
  c.font = `900 ${nameSize}px "Noto Serif KR"`;
  const tail = Math.max(0,c.measureText(title.textContent).actualBoundingBoxDescent-nameSize*.04);
  title.style.cssText = `left:${m}px;top:${ground+(phone ? 5 : -nameSize-4-tail)}px;font-size:${nameSize}px`;
}
await document.fonts.ready;
lay();
const observer = new ResizeObserver(lay);
observer.observe(box);
observer.observe(box.querySelector('.top'));
if (!matchMedia('(prefers-reduced-motion:reduce)').matches) box.classList.add('lift');
