const next = document.querySelector('#next'), note = document.querySelector('.note');
next?.addEventListener('click', async e=>{
  if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
  e.preventDefault();
  if (next.ariaBusy === 'true') return;
  next.ariaBusy = 'true';
  note.textContent = '다음 대답을 가져오고 있습니다.';
  const timer = setTimeout(()=>note.textContent='대답을 가져오는 데 시간이 걸리고 있습니다.',4000);
  try {
    const res = await fetch(next.href);
    if (res.status === 404 || res.status === 410) {
      note.textContent = '그 대답은 이제 없습니다.';
      return;
    }
    if (!res.ok || !(await res.text()).includes('<main>')) throw Error();
    location.assign(next.href);
  } catch {
    const retry = document.createElement('button');
    retry.textContent = '다시 해 보기';
    retry.onclick = ()=>next.click();
    note.replaceChildren(navigator.onLine === false?'인터넷이 끊겨 다음 대답을 가져오지 못했습니다.':'다음 대답을 가져오지 못했습니다.', retry);
  } finally { clearTimeout(timer); next.ariaBusy = 'false'; }
});
