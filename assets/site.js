const siteBase = new URL(document.currentScript.src).pathname.replace(/\/assets\/site\.js$/, '');
const deployment = window.DONDOM_CONFIG || {};
document.documentElement.classList.add('js');

const nav = document.querySelector('.main-nav');
if (nav) {
  let toggle = document.querySelector('.menu-toggle');
  if (!toggle) {
    toggle = document.createElement('button');
    toggle.type = 'button';
    toggle.className = 'menu-toggle';
    toggle.innerHTML = 'Меню <span aria-hidden="true">☰</span>';
    nav.before(toggle);
  }
  nav.id ||= 'main-nav';
  toggle.setAttribute('aria-controls', nav.id);
  toggle.setAttribute('aria-expanded', 'false');
  function closeMenu() {
    nav.classList.remove('open');
    toggle.setAttribute('aria-expanded', 'false');
  }
  toggle.addEventListener('click', () => {
    const open = nav.classList.toggle('open');
    toggle.setAttribute('aria-expanded', String(open));
  });
  nav.addEventListener('click', event => { if (event.target.closest('a')) closeMenu(); });
  document.addEventListener('keydown', event => { if (event.key === 'Escape') closeMenu(); });
  window.matchMedia('(min-width: 901px)').addEventListener('change', event => { if (event.matches) closeMenu(); });
}

const objectNames = {
  'orehovaya-vasilevskiy': 'КП Ореховая Роща, Васильевский',
  'aksay': 'Аксай',
  'krasny-krym-yantarnaya': 'Красный Крым, Янтарная',
  'orehovaya-prohladnyy': 'КП Ореховая Роща, Прохладный',
  'krasny-krym-olimpiyskaya': 'Красный Крым, Олимпийская'
};
const selectedObject = new URLSearchParams(location.search).get('object');
const project = Object.hasOwn(objectNames, selectedObject) ? objectNames[selectedObject] : '';
const message = document.querySelector('#lead-message');
if (project && message) message.value = 'Интересует подбор похожего дома: ' + project + '.';

const selection = document.querySelector('#send-selection');
if (selection && message) selection.addEventListener('click', () => {
  const type = document.querySelector('#selection-type').value;
  const area = document.querySelector('#selection-area');
  if (!area.reportValidity()) return;
  message.value = 'Интересует: ' + type + (area.value ? ', площадь около ' + area.value + ' м²' : '') + '.';
  location.hash = 'lead';
  document.querySelector('#lead-name').focus({ preventScroll: true });
});

const form = document.querySelector('#lead-form');
if (form && deployment.staticPages && !deployment.leadEndpoint) {
  const submit = form.querySelector('button[type="submit"]');
  submit.disabled = true;
  form.querySelector('.form-status').textContent = 'Отправка заявок на этой версии сайта пока не подключена.';
}

if (form) form.addEventListener('submit', async event => {
  event.preventDefault();
  if (deployment.staticPages && !deployment.leadEndpoint) return;
  const status = form.querySelector('.form-status');
  const submit = form.querySelector('button[type="submit"]');
  const data = new FormData(form);
  const phone = String(data.get('phone') || '').trim();
  const digits = phone.replace(/\D/g, '');
  if (!/^[+\d\s().-]+$/.test(phone) || digits.length < 10 || digits.length > 15) {
    status.textContent = 'Проверьте номер телефона.';
    form.elements.phone.focus();
    return;
  }
  submit.disabled = true;
  status.textContent = 'Отправляем заявку…';
  try {
    const response = await fetch(deployment.leadEndpoint || siteBase + '/api/lead', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: data.get('name'), phone, message: data.get('message'),
        project, consent: data.get('consent') === 'on', website: data.get('website')
      })
    });
    const result = await response.json();
    if (!response.ok || !result.ok) throw new Error(result.error || 'Не удалось отправить заявку.');
    status.textContent = 'Заявка отправлена. Спасибо!';
    form.reset();
  } catch (error) {
    status.textContent = error.message && !/JSON|fetch|network/i.test(error.message)
      ? error.message : 'Не удалось отправить заявку. Попробуйте позже.';
  } finally {
    submit.disabled = false;
  }
});
