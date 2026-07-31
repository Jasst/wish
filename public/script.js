// ============ Глобальные переменные ============
let currentUser = null;
let token = null;
let wishTimers = {};

const API_BASE = '/api';

// ============ Проверка авторизации ============
function checkAuth() {
  const storedToken = localStorage.getItem('token');
  const storedUser = localStorage.getItem('user');
  if (storedToken && storedUser) {
    token = storedToken;
    currentUser = JSON.parse(storedUser);
    return true;
  }
  return false;
}

function redirectTo(page) {
  window.location.href = page;
}

function logout() {
  localStorage.removeItem('token');
  localStorage.removeItem('user');
  redirectTo('login.html');
}

// ============ Тосты ============
function showToast(message, type = 'info', duration = 4000) {
  const container = document.getElementById('toastContainer');
  const toast = document.createElement('div');
  toast.className = `toast ${type}`;
  const iconMap = {
    success: 'fa-check-circle',
    error: 'fa-exclamation-circle',
    info: 'fa-info-circle'
  };
  toast.innerHTML = `<i class="fas ${iconMap[type] || iconMap.info}"></i><span class="toast-text">${message}</span>`;
  container.appendChild(toast);
  setTimeout(() => {
    if (toast.parentNode) toast.remove();
  }, duration);
}

// ============ Загрузка желаний ============
async function loadWishes() {
  if (!token) return;
  try {
    const res = await fetch(`${API_BASE}/wishes`, {
      headers: { 'Authorization': `Bearer ${token}` }
    });
    if (!res.ok) {
      if (res.status === 401) logout();
      throw new Error('Ошибка загрузки');
    }
    const wishes = await res.json();
    renderWishes(wishes);
    updateCounter(wishes);
  } catch (err) {
    console.error(err);
    showToast('Не удалось загрузить желания', 'error');
  }
}

// ============ Обновление счётчика + прогресс-бар ============
function updateCounter(wishes) {
  const active = wishes.filter(w => w.status === 'active').length;
  const remaining = 3 - active;
  const counterEl = document.getElementById('counterText');
  const progressBar = document.getElementById('wishProgress');

  if (remaining > 0) {
    counterEl.innerHTML = `Осталось мест: <strong>${remaining}</strong> из 3`;
  } else {
    counterEl.innerHTML = 'Все 3 желания уже загаданы <i class="fas fa-hourglass-end"></i>';
  }
  // Прогресс-бар
  const percent = (active / 3) * 100;
  progressBar.style.width = Math.min(100, percent) + '%';
  if (active === 3) {
    progressBar.style.background = 'linear-gradient(90deg, #f59e0b, #ef4444)';
  } else {
    progressBar.style.background = 'linear-gradient(90deg, #6c63ff, #8b83ff)';
  }
}

// ============ Рендер списка ============
function renderWishes(wishes) {
  const list = document.getElementById('wishList');
  list.innerHTML = '';
  if (wishes.length === 0) {
    list.innerHTML = '<li class="empty-message"><i class="fas fa-cloud"></i> Пока нет желаний 😔</li>';
    return;
  }

  Object.values(wishTimers).forEach(clearInterval);
  wishTimers = {};

  wishes.forEach(wish => {
    const li = document.createElement('li');
    li.dataset.id = wish.id;
    li.className = `wish-card ${wish.status}`;
    li.addEventListener('click', () => openWishDetails(wish));

    // Верхняя часть
    const topRow = document.createElement('div');
    topRow.className = 'wish-top';

    const textSpan = document.createElement('span');
    textSpan.className = 'wish-text';
    textSpan.textContent = wish.text;

    const statusSpan = document.createElement('span');
    statusSpan.className = `wish-status ${wish.status}`;
    if (wish.status === 'completed') {
      statusSpan.innerHTML = '<i class="fas fa-check-circle"></i> Исполнено!';
    } else {
      statusSpan.innerHTML = '<i class="fas fa-hourglass-half"></i> В процессе';
    }

    topRow.appendChild(textSpan);
    topRow.appendChild(statusSpan);

    // Нижняя часть
    const bottomRow = document.createElement('div');
    bottomRow.className = 'wish-bottom';

    // Вероятность с мини-прогресс-баром
    const probSpan = document.createElement('span');
    probSpan.className = 'wish-prob';
    probSpan.innerHTML = `
      🎯 ${wish.probability}%
      <span class="prob-bar"><span style="width: ${wish.probability}%;"></span></span>
    `;

    const commentSpan = document.createElement('span');
    commentSpan.className = 'wish-comment';
    commentSpan.textContent = wish.llm_comment || '';

    const timerSpan = document.createElement('span');
    timerSpan.className = 'wish-timer';
    if (wish.status === 'active') {
      const estimated = new Date(wish.estimated_date);
      const updateTimer = () => {
        const now = new Date();
        const diff = estimated - now;
        if (diff <= 0) {
          timerSpan.innerHTML = '🎉 Исполнилось!';
          clearInterval(wishTimers[wish.id]);
          delete wishTimers[wish.id];
          loadWishes();
        } else {
          const days = Math.floor(diff / (1000 * 60 * 60 * 24));
          const hours = Math.floor((diff % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
          const minutes = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
          timerSpan.textContent = `⏳ ${days}д ${hours}ч ${minutes}м`;
        }
      };
      updateTimer();
      const interval = setInterval(updateTimer, 60000);
      wishTimers[wish.id] = interval;
    } else {
      timerSpan.textContent = '✅';
    }

    bottomRow.appendChild(probSpan);
    bottomRow.appendChild(commentSpan);
    bottomRow.appendChild(timerSpan);

    // Кнопка "Исполнилось" (только для активных)
    const actionsDiv = document.createElement('div');
    actionsDiv.className = 'wish-actions';
    if (wish.status === 'active') {
      const completeBtn = document.createElement('button');
      completeBtn.className = 'btn-success';
      completeBtn.innerHTML = '<i class="fas fa-check"></i> Исполнилось';
      completeBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        if (confirm('Отметить желание как исполненное?')) {
          completeWish(wish.id);
        }
      });
      actionsDiv.appendChild(completeBtn);
    }
    bottomRow.appendChild(actionsDiv);

    li.appendChild(topRow);
    li.appendChild(bottomRow);
    list.appendChild(li);
  });
}

// ============ Отметка желания как исполненного ============
async function completeWish(wishId) {
  try {
    const res = await fetch(`${API_BASE}/wishes/${wishId}/complete`, {
      method: 'PUT',
      headers: {
        'Authorization': `Bearer ${token}`
      }
    });
    if (!res.ok) {
      const err = await res.json();
      throw new Error(err.error || 'Ошибка');
    }
    showToast('Желание исполнено! 🎉', 'success');
    loadWishes();
  } catch (err) {
    showToast(err.message || 'Не удалось отметить исполнение', 'error');
  }
}

// ============ Модальное окно с круговым индикатором ============
function openWishDetails(wish) {
  const existingModal = document.getElementById('wishModal');
  if (existingModal) existingModal.remove();

  const modal = document.createElement('div');
  modal.id = 'wishModal';
  modal.className = 'modal-overlay';
  modal.addEventListener('click', (e) => {
    if (e.target === modal) modal.remove();
  });

  const content = document.createElement('div');
  content.className = 'modal-content';

  const title = document.createElement('h2');
  title.textContent = `🧠 Анализ желания: "${wish.text}"`;

  // Круговой индикатор вероятности
  const probContainer = document.createElement('div');
  probContainer.className = 'circular-prob';

  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('viewBox', '0 0 100 100');
  const circleBg = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
  circleBg.setAttribute('cx', '50');
  circleBg.setAttribute('cy', '50');
  circleBg.setAttribute('r', '42');
  circleBg.classList.add('bg-circle');
  const circleProgress = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
  circleProgress.setAttribute('cx', '50');
  circleProgress.setAttribute('cy', '50');
  circleProgress.setAttribute('r', '42');
  circleProgress.classList.add('progress-circle');
  const circumference = 2 * Math.PI * 42;
  circleProgress.style.strokeDasharray = circumference;
  circleProgress.style.strokeDashoffset = circumference - (wish.probability / 100) * circumference;
  svg.appendChild(circleBg);
  svg.appendChild(circleProgress);
  probContainer.appendChild(svg);

  const label = document.createElement('span');
  label.className = 'prob-label';
  label.textContent = wish.probability + '%';
  probContainer.appendChild(label);

  const probDesc = document.createElement('p');
  probDesc.innerHTML = `<strong>Вероятность:</strong> ${wish.probability}%`;

  const comment = document.createElement('p');
  comment.innerHTML = `<strong>Кратко:</strong> ${wish.llm_comment || 'Нет комментария'}`;

  const detailed = document.createElement('p');
  detailed.innerHTML = `<strong>Подробно:</strong> ${wish.llm_detailed || 'Нет подробного объяснения.'}`;

  if (wish.probability < 5) {
    const warning = document.createElement('p');
    warning.className = 'warning';
    warning.innerHTML = '⚠️ <strong>Крайне малая вероятность!</strong> Ожидание может превысить разумные пределы (вплоть до 10^72 лет).';
    content.appendChild(warning);
  }

  const closeBtn = document.createElement('button');
  closeBtn.textContent = 'Закрыть';
  closeBtn.className = 'btn-primary';
  closeBtn.addEventListener('click', () => modal.remove());

  content.appendChild(title);
  content.appendChild(probContainer);
  content.appendChild(probDesc);
  content.appendChild(comment);
  content.appendChild(detailed);
  content.appendChild(closeBtn);

  modal.appendChild(content);
  document.body.appendChild(modal);
}

// ============ Добавление желания ============
async function addWish() {
  const textInput = document.getElementById('wishInput');
  const text = textInput.value.trim();
  if (!text) {
    showToast('Введите текст желания', 'error');
    return;
  }

  const loader = document.getElementById('loadingIndicator');
  loader.style.display = 'block';
  const addBtn = document.getElementById('addBtn');
  addBtn.disabled = true;

  try {
    const res = await fetch(`${API_BASE}/wishes`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`
      },
      body: JSON.stringify({ text })
    });
    const data = await res.json();
    if (!res.ok) {
      showToast(data.error || 'Ошибка при добавлении', 'error');
      return;
    }
    textInput.value = '';
    showToast('Желание добавлено! ✨', 'success');
    await loadWishes();
  } catch (err) {
    console.error(err);
    showToast('Не удалось добавить желание', 'error');
  } finally {
    loader.style.display = 'none';
    addBtn.disabled = false;
  }
}

// ============ Инициализация ============
function initApp() {
  const isAuthPage = window.location.pathname.includes('login') || window.location.pathname.includes('register');
  if (!checkAuth() && !isAuthPage) {
    redirectTo('login.html');
    return;
  }
  if (checkAuth() && isAuthPage) {
    redirectTo('index.html');
    return;
  }

  if (currentUser) {
    document.getElementById('usernameDisplay').textContent = currentUser.username;
    document.getElementById('logoutBtn').addEventListener('click', logout);
    document.getElementById('addBtn').addEventListener('click', addWish);
    document.getElementById('wishInput').addEventListener('keydown', e => {
      if (e.key === 'Enter') addWish();
    });
    loadWishes();
  }
}

// ============ Обработка форм ============
async function handleLogin(e) {
  e.preventDefault();
  const username = document.getElementById('loginUsername').value.trim();
  const password = document.getElementById('loginPassword').value.trim();
  const btn = document.getElementById('loginBtn');
  btn.disabled = true;
  btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Вход...';

  try {
    const res = await fetch(`${API_BASE}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, password })
    });
    const data = await res.json();
    if (!res.ok) {
      showToast(data.error || 'Ошибка входа', 'error');
      return;
    }
    localStorage.setItem('token', data.token);
    localStorage.setItem('user', JSON.stringify(data.user));
    showToast('Успешный вход! 🎉', 'success');
    setTimeout(() => redirectTo('index.html'), 500);
  } catch (err) {
    showToast('Ошибка соединения', 'error');
  } finally {
    btn.disabled = false;
    btn.innerHTML = '<i class="fas fa-sign-in-alt"></i> Войти';
  }
}

async function handleRegister(e) {
  e.preventDefault();
  const username = document.getElementById('regUsername').value.trim();
  const email = document.getElementById('regEmail').value.trim();
  const password = document.getElementById('regPassword').value.trim();
  const btn = document.getElementById('registerBtn');
  btn.disabled = true;
  btn.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Регистрация...';

  try {
    const res = await fetch(`${API_BASE}/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, email, password })
    });
    const data = await res.json();
    if (!res.ok) {
      showToast(data.error || 'Ошибка регистрации', 'error');
      return;
    }
    localStorage.setItem('token', data.token);
    localStorage.setItem('user', JSON.stringify(data.user));
    showToast('Регистрация успешна! 🎉', 'success');
    setTimeout(() => redirectTo('index.html'), 500);
  } catch (err) {
    showToast('Ошибка соединения', 'error');
  } finally {
    btn.disabled = false;
    btn.innerHTML = '<i class="fas fa-user-plus"></i> Зарегистрироваться';
  }
}

if (window.location.pathname.includes('login')) {
  document.getElementById('loginForm').addEventListener('submit', handleLogin);
}
if (window.location.pathname.includes('register')) {
  document.getElementById('registerForm').addEventListener('submit', handleRegister);
}

document.addEventListener('DOMContentLoaded', initApp);