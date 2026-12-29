import {stamp} from './print.js';

const selected = document.querySelector('.selected a');
function select(link) {
  selected.href = link.href;
  selected.querySelector('b').textContent = link.getAttribute('aria-label');
  selected.querySelector('span').textContent = link.dataset.note;
}

function draw(canvas) {
  const ctx = canvas.getContext('2d');
  if (canvas.dataset.print) {
    stamp(ctx, +canvas.dataset.print, canvas.width/2, canvas.height/2, canvas.width*.92,canvas.dataset.ink);
  } else {
    const row = canvas.dataset.row.split(',');
    // 나선 위의 점을 먼저 놓고, 자국의 끝까지 한 칸 안에 맞춥니다.
    const points = row.map((id,i)=>{
      const r = Math.sqrt(i), a = i*2.4;
      return { seed:parseInt(id,36), x:r*Math.cos(a), y:r*Math.sin(a) };
    });
    const xs=points.map(p=>p.x), ys=points.map(p=>p.y);
    const dx=Math.min(...xs), dy=Math.min(...ys);
    const w=Math.max(...xs)-dx, h=Math.max(...ys)-dy;
    const size=Math.min(116,214/(w+1.15),194/(h+1.34));
    points.forEach(({seed,x,y},i)=>{
      stamp(ctx,seed,110+(x-dx-w/2)*size,100+(y-dy-h/2)*size,size*(.83+i%3*.055),row.length<4?'#ff8358':i%4?'#fff1da':'#ffb183');
    });
  }
  canvas.dataset.ready = '1';
}
const field = document.querySelector('.field');
if (field) field.hidden = false;
const observer = new IntersectionObserver(entries=>{
  for (const entry of entries) if (entry.isIntersecting) {
    observer.unobserve(entry.target);
    draw(entry.target);
  }
});
for (const c of document.querySelectorAll('canvas')) {
  if (c.getBoundingClientRect().top < innerHeight) draw(c);
  else observer.observe(c);
}
for (const link of document.querySelectorAll('.field a')) {
  link.onpointerenter = link.onfocus = ()=>select(link);
}
