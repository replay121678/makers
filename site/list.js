import { FOLK } from './folk.js';
import { colors, paint, PAPER } from './art.js';

function draw(canvas) {
  const ids = canvas.dataset.row.split(',').map(Number);
  const w = canvas.clientWidth, h = canvas.clientHeight, scale = Math.min(devicePixelRatio,2);
  canvas.width = w*scale;
  canvas.height = h*scale;
  const c = canvas.getContext('2d'), spread = canvas.hasAttribute('data-spread'), open = canvas.hasAttribute('data-open');
  const height = Math.min(h,w/(ids.length*.28+.1));
  c.scale(scale,scale);
  ids.forEach((id,i) => {
    const x = spread ? w*(i+.5)/ids.length : height*(.2+i*.28);
    paint(c,FOLK[Math.abs(id)-1],x,0,height,colors[PAPER],id>0,open && !i);
  });
}

const observer = new IntersectionObserver(entries => {
  for (const {target,isIntersecting} of entries) {
    if (isIntersecting) draw(target);
    else target.width = target.height = 1;
  }
});
const rows = document.querySelectorAll('[data-row]');
for (const row of rows) observer.observe(row);
addEventListener('resize', () => {
  for (const row of rows) if (row.width > 1) draw(row);
});
