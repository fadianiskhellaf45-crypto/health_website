const screens = Array.from(document.querySelectorAll('.app-screen'));
const screenIds = new Set(screens.map(screen => screen.id));
const toast = document.getElementById('toast');
const modalBackdrop = document.getElementById('modalBackdrop');
const modalTitle = document.getElementById('modalTitle');
const modalText = document.getElementById('modalText');
const fileInput = document.getElementById('globalFileInput');
const filePreview = document.getElementById('filePreview');
let historyStack = ['splash'];
let pendingUploadLabel = '';
let activeScreen = 'splash';

const store = {
  get(key, fallback = null) {
    try {
      const raw = localStorage.getItem(key);
      return raw === null ? fallback : JSON.parse(raw);
    } catch {
      return fallback;
    }
  },
  set(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* storage may be unavailable in private mode */ }
  }
};

function hydrateHeaders() {
  const template = document.getElementById('app-header-template');
  if (!template) return;
  document.querySelectorAll('AppHeader').forEach(node => {
    const clone = template.content.cloneNode(true);
    clone.querySelector('[data-title]').textContent = node.getAttribute('title') || '';
    node.replaceWith(clone);
  });
}

function showToast(message) {
  if (!toast) return;
  toast.textContent = message;
  toast.classList.add('show');
  clearTimeout(showToast.timer);
  showToast.timer = setTimeout(() => toast.classList.remove('show'), 2400);
}

function setModalVisible(isVisible) {
  if (!modalBackdrop) return;
  modalBackdrop.hidden = !isVisible;
  modalBackdrop.setAttribute('aria-hidden', String(!isVisible));
  document.body.classList.toggle('modal-open', isVisible);
}

function showModal(title, text) {
  if (!modalTitle || !modalText) return;
  modalTitle.textContent = title;
  modalText.textContent = text;
  setModalVisible(true);
}

function closeModal() {
  setModalVisible(false);
}

function updateNavState(id) {
  document.querySelectorAll('[data-route]').forEach(button => {
    const isCurrent = button.dataset.route === id;
    button.classList.toggle('active-route', isCurrent);
    if (button.tagName === 'BUTTON') button.setAttribute('aria-current', isCurrent ? 'page' : 'false');
  });
}

function showScreen(id, push = true) {
  if (!screenIds.has(id)) id = 'home';
  const target = document.getElementById(id);
  if (!target) return;

  closeModal();
  screens.forEach(screen => {
    const isActive = screen.id === id;
    screen.classList.toggle('active', isActive);
    screen.setAttribute('aria-hidden', String(!isActive));
    if (!isActive) screen.classList.remove('screen-enter');
  });

  target.scrollTop = 0;
  requestAnimationFrame(() => {
    target.classList.remove('screen-enter');
    void target.offsetWidth;
    target.classList.add('screen-enter');
  });

  if (push && historyStack[historyStack.length - 1] !== id) historyStack.push(id);
  activeScreen = id;
  document.getElementById('mainNav')?.classList.remove('open');
  document.querySelector('.mobile-menu-btn')?.setAttribute('aria-expanded', 'false');
  updateNavState(id);

  if (id === 'home') { updateWelcome(); setToday(); animateCounters(); }
  if (id === 'tracking') { populateTrackingFromStore(); updateProgress(); }
  if (id === 'myMedicine') renderOrders();
}

function goBack() {
  closeModal();
  if (historyStack.length > 1) {
    historyStack.pop();
    showScreen(historyStack[historyStack.length - 1], false);
  } else {
    showScreen('home');
  }
}

function validateForm(form) {
  let ok = true;
  form.querySelectorAll('[required]').forEach(input => {
    const valid = input.value.trim() !== '' && (input.type !== 'email' || input.checkValidity());
    input.classList.toggle('invalid', !valid);
    input.setAttribute('aria-invalid', String(!valid));
    ok = ok && valid;
  });
  return ok;
}

function updateWelcome() {
  const welcome = document.getElementById('welcomeName');
  if (!welcome) return;
  const profile = store.get('profile', {});
  const currentUser = store.get('currentUser', 'زائر');
  const name = profile.fullName && !profile.fullName.includes('[') ? profile.fullName : currentUser;
  welcome.textContent = name || 'زائر';
}

function setToday() {
  const label = document.getElementById('todayLabel');
  if (!label) return;
  label.textContent = new Date().toLocaleDateString('ar', { weekday: 'long', month: 'long', day: 'numeric' });
}

function animateCounters() {
  document.querySelectorAll('[data-count]').forEach(counter => {
    const target = Number(counter.dataset.count) || 0;
    let current = 0;
    const step = Math.max(1, Math.ceil(target / 24));
    clearInterval(counter.timer);
    counter.timer = setInterval(() => {
      current += step;
      if (current >= target) { current = target; clearInterval(counter.timer); }
      counter.textContent = current;
    }, 24);
  });
}

function formToObject(form) {
  return Object.fromEntries(new FormData(form).entries());
}

function fillForm(form, data) {
  if (!form || !data) return;
  Object.entries(data).forEach(([key, value]) => {
    const input = form.elements[key];
    if (input && value !== undefined && value !== null) input.value = value;
  });
}

function initSavedForms() {
  const profileForm = document.getElementById('profileForm');
  if (profileForm) {
    fillForm(profileForm, store.get('profile'));
    profileForm.addEventListener('submit', event => {
      event.preventDefault();
      const data = formToObject(profileForm);
      store.set('profile', data);
      store.set('currentUser', data.fullName || 'زائر');
      updateWelcome();
      showToast('تم حفظ المعلومات بنجاح');
    });
  }

  document.querySelectorAll('.auto-save-form').forEach(form => {
    const key = form.dataset.saveKey;
    fillForm(form, store.get(key));
    form.addEventListener('submit', event => {
      event.preventDefault();
      store.set(key, formToObject(form));
      showToast('تم حفظ البيانات بنجاح');
    });
  });
}

const medicineItems = [
  { name: 'Paracetamol', note: 'مسكن وخافض حرارة' },
  { name: 'Vitamin D', note: 'فيتامين' },
  { name: 'Amoxicillin', note: 'مضاد حيوي' },
  { name: 'Ibuprofen', note: 'مضاد التهاب' },
  { name: 'Cetirizine', note: 'حساسية' },
  { name: 'Iron Syrup', note: 'مكمل حديد' },
  { name: 'ORS Sachets', note: 'أملاح ترطيب' },
  { name: 'Cough Syrup', note: 'شراب السعال' }
];

function renderSuggestions(query = '') {
  const suggestions = document.getElementById('medicineSuggestions');
  if (!suggestions) return;
  const q = query.trim().toLowerCase();
  const filtered = medicineItems
    .filter(item => item.name.toLowerCase().includes(q) || item.note.includes(query))
    .slice(0, 6);
  suggestions.innerHTML = filtered.length
    ? filtered.map(item => `<button type="button" data-med="${item.name}">${item.name}<small>${item.note}</small></button>`).join('')
    : '<button type="button" disabled>لا توجد نتائج</button>';
}

function initMedicine() {
  const search = document.getElementById('medicineSearch');
  const suggestions = document.getElementById('medicineSuggestions');
  const medicineName = document.getElementById('medicineName');
  const orderForm = document.getElementById('orderForm');
  if (!search || !suggestions || !medicineName || !orderForm) return;

  renderSuggestions();
  search.addEventListener('input', () => renderSuggestions(search.value));
  suggestions.addEventListener('click', event => {
    const btn = event.target.closest('button[data-med]');
    if (!btn) return;
    medicineName.value = btn.dataset.med;
    search.value = btn.dataset.med;
    showToast(`تم اختيار: ${btn.dataset.med}`);
  });

  const today = new Date().toISOString().slice(0, 10);
  if (orderForm.elements.orderDate) orderForm.elements.orderDate.value = orderForm.elements.orderDate.value || today;
  orderForm.addEventListener('submit', event => {
    event.preventDefault();
    if (!validateForm(orderForm)) { showToast('أكمل بيانات الطلب أولاً'); return; }
    const orders = store.get('orders', []);
    const order = {
      id: `HBH-${String(Date.now()).slice(-5)}`,
      ...formToObject(orderForm),
      status: 'جاري المعالجة'
    };
    orders.unshift(order);
    store.set('orders', orders);
    store.set('activeOrder', order);
    populateTrackingFromStore(order);
    showToast('تم تأكيد طلب الدواء');
    setTimeout(() => showScreen('tracking'), 360);
  });
}

function populateTrackingFromStore(order = store.get('activeOrder')) {
  if (!order) return;
  const trackOrderId = document.getElementById('trackOrderId');
  const deliveryPlace = document.getElementById('deliveryPlace');
  const orderStatus = document.getElementById('orderStatus');
  if (trackOrderId) trackOrderId.value = order.id || 'HBH-0001';
  if (deliveryPlace) deliveryPlace.value = order.pickup || '';
  if (orderStatus) orderStatus.value = order.status || 'جاري المعالجة';
}

function renderOrders() {
  const list = document.getElementById('ordersList');
  if (!list) return;
  const orders = store.get('orders', []);
  list.innerHTML = orders.length
    ? orders.slice(0, 4).map(order => `<article><strong>${order.medicine}</strong><span> رقم الطلب: ${order.id} • الحالة: ${order.status}</span></article>`).join('')
    : '<article>لا توجد طلبات محفوظة بعد.</article>';
}

function updateProgress() {
  const status = document.getElementById('orderStatus')?.value || 'جاري المعالجة';
  const steps = Array.from(document.querySelectorAll('#progressSteps span'));
  const indexMap = { 'جاري المعالجة': 0, 'قيد التحضير': 1, 'قيد التوصيل': 2, 'مكتمل': 2 };
  const activeIndex = indexMap[status] ?? 0;
  steps.forEach((step, index) => step.classList.toggle('done', index <= activeIndex));
}

function initTracking() {
  const status = document.getElementById('orderStatus');
  if (!status) return;
  populateTrackingFromStore();
  status.addEventListener('change', () => {
    updateProgress();
    const active = store.get('activeOrder');
    if (active) {
      active.status = status.value;
      store.set('activeOrder', active);
      const orders = store.get('orders', []).map(order => order.id === active.id ? { ...order, status: status.value } : order);
      store.set('orders', orders);
    }
    showToast(`حالة الطلب: ${status.value}`);
  });
}

function initVaccines() {
  const form = document.getElementById('vaccineForm');
  const list = document.getElementById('vaccineList');
  if (!form || !list) return;
  const render = () => {
    const items = store.get('vaccines', []);
    list.innerHTML = items.length
      ? items.map(item => `<article><strong>${item.type}</strong><span>${item.date} • ${item.time} • ${item.place}</span></article>`).join('')
      : '<article>لا توجد مواعيد لقاح محفوظة بعد.</article>';
  };
  form.addEventListener('submit', event => {
    event.preventDefault();
    if (!validateForm(form)) { showToast('أكمل بيانات موعد التلقيح'); return; }
    const items = store.get('vaccines', []);
    items.unshift(formToObject(form));
    store.set('vaccines', items);
    render();
    form.reset();
    showToast('تمت إضافة موعد التلقيح');
  });
  render();
}

function initUploads() {
  if (!fileInput || !filePreview) return;
  fileInput.addEventListener('change', () => {
    const file = fileInput.files[0];
    if (!file) return;
    filePreview.hidden = false;
    filePreview.innerHTML = `<article><strong>${pendingUploadLabel || 'ملف مرفوع'}</strong><span>تم اختيار الملف: ${file.name}</span></article>`;
    showToast('تم اختيار الملف بنجاح');
    fileInput.value = '';
  });
}

function addButtonFeedback(event) {
  const button = event.target.closest('button');
  if (!button || button.disabled) return;
  button.classList.remove('tap-feedback');
  void button.offsetWidth;
  button.classList.add('tap-feedback');
}

function initTheme() {
  const saved = store.get('theme', 'light');
  document.body.classList.toggle('dark', saved === 'dark');
  const themeButton = document.querySelector('[data-action="theme"]');
  if (themeButton) themeButton.textContent = saved === 'dark' ? '☀' : '☾';
}

function initActions() {
  document.addEventListener('pointerdown', addButtonFeedback);
  document.addEventListener('click', event => {
    const route = event.target.closest('[data-route]');
    if (route) {
      event.preventDefault();
      showScreen(route.dataset.route);
      return;
    }

    const back = event.target.closest('[data-back]');
    if (back) { event.preventDefault(); goBack(); return; }

    const upload = event.target.closest('[data-upload]');
    if (upload) {
      pendingUploadLabel = upload.dataset.upload;
      fileInput?.click();
      return;
    }

    if (event.target === modalBackdrop) { closeModal(); return; }

    const action = event.target.closest('[data-action]');
    if (!action) return;
    event.preventDefault();
    const name = action.dataset.action;
    const messages = {
      notify: ['الإشعارات', 'لا توجد إشعارات جديدة الآن. سيتم عرض تنبيهات الدواء واللقاحات هنا.'],
      settings: ['الإعدادات', 'يمكنك تغيير الوضع الليلي من زر القمر، وكل البيانات التجريبية تحفظ محلياً داخل المتصفح.'],
      openMenu: ['القائمة', 'كل الأزرار أصبحت تفاعلية: يمكنك الرجوع، حفظ البيانات، طلب الدواء، تتبع الطلب ورفع الملفات.'],
      forgot: ['استعادة كلمة المرور', 'هذه نسخة تجريبية. في النسخة الحقيقية سيتم إرسال رابط استعادة إلى بريدك الإلكتروني.'],
      pay: ['الدفع الإلكتروني', 'تم تأكيد الدفع بعد التحقق من البيانات بنجاح.'],
      womenList: ['قائمتي', 'قائمة صحة المرأة ستضم التذكيرات والنصائح المهمة.'],
      womenDiary: ['مذكرتي', 'يمكن تدوين الملاحظات الصحية اليومية في النسخة الكاملة.']
    };
    if (name === 'closeModal') { closeModal(); return; }
    if (name === 'theme') {
      const isDark = !document.body.classList.contains('dark');
      document.body.classList.toggle('dark', isDark);
      store.set('theme', isDark ? 'dark' : 'light');
      action.textContent = isDark ? '☀' : '☾';
      showToast(isDark ? 'تم تفعيل الوضع الليلي' : 'تم تفعيل الوضع الفاتح');
      return;
    }
    if (name === 'toggleNav') {
      const nav = document.getElementById('mainNav');
      nav?.classList.toggle('open');
      action.setAttribute('aria-expanded', nav?.classList.contains('open') ? 'true' : 'false');
      return;
    }
    if (name === 'lang') { showToast('Language switch demo: EN / AR'); return; }
    if (messages[name]) showModal(messages[name][0], messages[name][1]);
  });

  document.querySelectorAll('[data-form]').forEach(form => {
    form.addEventListener('submit', event => {
      event.preventDefault();
      if (!validateForm(form)) { showToast('Please complete the form'); return; }
      const data = formToObject(form);
      store.set('currentUser', data.name || 'زائر');
      updateWelcome();
      showToast(form.dataset.form === 'login' ? 'تم تسجيل الدخول' : 'تم إنشاء الحساب');
      showScreen('home');
    });
  });

  window.addEventListener('keydown', event => {
    if (event.key === 'Escape') modalBackdrop && !modalBackdrop.hidden ? closeModal() : goBack();
  });
}

function boot() {
  hydrateHeaders();
  closeModal();
  document.body.classList.add('js-ready');
  initTheme();
  setToday();
  initSavedForms();
  initMedicine();
  initTracking();
  initVaccines();
  initUploads();
  initActions();
  updateWelcome();
  animateCounters();
  showScreen(activeScreen, false);
}

boot();
