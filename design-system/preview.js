const modal = document.querySelector('dialog');
const trigger = document.querySelector('#open');
trigger.addEventListener('click', () => {
  document.querySelector('#output').textContent = document.querySelector('#caption').value.trim() || 'Caption masih kosong.';
  modal.showModal();
});
modal.addEventListener('close', () => trigger.focus());
modal.addEventListener('click', event => {
  if (event.target !== modal) return;
  const box = modal.getBoundingClientRect();
  if (event.clientX < box.left || event.clientX > box.right ||
      event.clientY < box.top || event.clientY > box.bottom) modal.close();
});

const menu = document.querySelector('.demo-menu');
const sidebar = document.querySelector('#navigation');
function expand(open) {
  sidebar.classList.toggle('expanded', open);
  menu.setAttribute('aria-expanded', String(open));
  if (open) sidebar.querySelector('a').focus();
  else menu.focus();
}
menu.addEventListener('click', () => expand(!sidebar.classList.contains('expanded')));
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && !modal.open && sidebar.classList.contains('expanded')) expand(false);
});
