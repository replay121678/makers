import { portrait } from './print.js';

function draw(node) {
  const art = portrait({ ...JSON.parse(node.dataset.portrait), big: 'big' in node.dataset });
  const url = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(art);
  if (node.matches('.letter')) node.style.setProperty('--plate', `url("${url}")`);
  else node.src = url;
  node.dataset.ready = '1';
}

// 공동 수상자가 많아도 화면 가까이에 온 사람부터 그립니다.
const later = new IntersectionObserver(entries => {
  for (const entry of entries) if (entry.isIntersecting) {
    later.unobserve(entry.target);
    draw(entry.target);
  }
}, { rootMargin: '250px' });
for (const node of document.querySelectorAll('[data-portrait]')) {
  if (node.closest('.leaders') && node.getBoundingClientRect().top > innerHeight) later.observe(node);
  else draw(node);
}
