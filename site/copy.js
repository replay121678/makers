const category = new URLSearchParams(location.search).get('c');
for (const group of document.querySelectorAll('[data-category]')) {
  if (group.dataset.category === category) group.parentNode.prepend(group);
}
function enable(button) {
  button.ariaLabel = button.textContent+' · '+button.closest('li').querySelector('a').textContent;
  button.hidden = false;
}
document.querySelector('#none')?.content.querySelectorAll('button.copy').forEach(enable);
for (const b of document.querySelectorAll('button.copy')) enable(b);
document.addEventListener('change',e=>{
  if (e.target.matches('.choices')) {
    for (const section of e.target.closest('.writer,.part,.answer').querySelectorAll('[data-field]')) section.hidden = section.dataset.field !== e.target.value;
  }
});
document.addEventListener('click',async e=>{
  const button = e.target.closest('button.copy');
  if (!button) return;
  const item = button.closest('li'), link = item.querySelector('a');
  const text = (link.querySelector('b') || link).textContent + '\n' + link.href;
  try {
    await navigator.clipboard.writeText(text);
    button.textContent = '복사했습니다.';
    item.querySelector('textarea')?.remove();
  } catch {
    const field = item.querySelector('textarea') || document.createElement('textarea');
    field.readOnly = true;
    field.setAttribute('aria-label','복사할 질문과 주소');
    field.value = text;
    item.append(field);
    field.focus();
    field.select();
    button.textContent = '복사할 글을 선택했습니다.';
  }
  button.ariaLabel = button.textContent+' · '+link.textContent;
});
