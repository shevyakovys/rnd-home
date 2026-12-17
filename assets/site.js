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
  window.matchMedia('(min-width: 761px)').addEventListener('change', event => { if (event.matches) closeMenu(); });
}

const slides = [
  ['/assets/hero.jpg', 'Архитектурная концепция', 'Визуализация современного загородного дома на Дону'],
  ['/assets/stepnoy.jpg', 'Концепция «Степной»', 'Визуализация дома Степной'],
  ['/assets/yuzhny.jpg', 'Концепция «Южный»', 'Визуализация дома Южный'],
  ['/assets/azov.jpg', 'Концепция «Азов»', 'Визуализация дома Азов']
];
const heroImage = document.querySelector('#hero-image');
if (heroImage) {
  let current = 0;
  function showSlide(index) {
    current = (index + slides.length) % slides.length;
    const [src, caption, alt] = slides[current];
    heroImage.src = siteBase + src;
    heroImage.alt = alt;
    document.querySelector('#hero-caption').textContent = caption;
    document.querySelector('#slide-count').textContent = String(current + 1).padStart(2, '0') + ' / 04';
  }
  document.querySelector('#prev-slide').addEventListener('click', () => showSlide(current - 1));
  document.querySelector('#next-slide').addEventListener('click', () => showSlide(current + 1));
}

const filters = document.querySelectorAll('[data-filter]');
filters.forEach(button => button.addEventListener('click', () => {
  filters.forEach(item => {
    item.classList.toggle('active', item === button);
    item.setAttribute('aria-pressed', String(item === button));
  });
  document.querySelectorAll('.project-card').forEach(card => {
    card.hidden = button.dataset.filter !== 'all' && card.dataset.floor !== button.dataset.filter;
  });
}));

const area = document.querySelector('#area');
const packageSelect = document.querySelector('#package');
let estimateMessage = '';
if (area && packageSelect) {
  const format = new Intl.NumberFormat('ru-RU');
  function updateEstimate() {
    const amount = Number(area.value) * Number(packageSelect.value);
    const label = packageSelect.options[packageSelect.selectedIndex].text;
    document.querySelector('#area-value').textContent = area.value + ' м²';
    document.querySelector('#estimate').textContent = format.format(amount) + ' ₽';
    estimateMessage = 'Расчёт: ' + area.value + ' м², ' + label + ', ориентир ' + format.format(amount) + ' ₽';
  }
  area.addEventListener('input', updateEstimate);
  packageSelect.addEventListener('change', updateEstimate);
  updateEstimate();
  document.querySelector('#send-estimate').addEventListener('click', () => {
    document.querySelector('#lead-message').value = estimateMessage;
    location.hash = 'lead';
    document.querySelector('#lead-name').focus({ preventScroll: true });
  });
}

const projectNames = { stepnoy: 'Степной', yuzhny: 'Южный', azov: 'Азов' };
const selectedProject = new URLSearchParams(location.search).get('project');
const project = Object.hasOwn(projectNames, selectedProject) ? projectNames[selectedProject] : '';
if (project && document.querySelector('#lead-message')) {
  document.querySelector('#lead-message').value = 'Хочу обсудить проект «' + project + '».';
}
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
