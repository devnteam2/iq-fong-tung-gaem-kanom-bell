(function (global) {
  'use strict';

  const {
    MEMBERS,
    DEFAULT_ALLOWED_IDS,
    createDefaultState,
    loadState,
    saveState
  } = global.LuckySpinData;

  const { SoundFX, FateWheel } = global.LuckySpinWheel;

  const SECRET_TARGET_KEYS = [
    'brand-icon',
    'header-badge',
    'topic-icon',
    'pointer-mount',
    'wheel-hub',
    'history-title',
    'footer-tag'
  ];

  let state = loadState();
  const tappedSecrets = new Set();
  let adminUnlocked = false;
  const soundFX = new SoundFX();
  let wheel;

  const confettiParticles = [];
  let confettiRunning = false;

  const $ = (id) => document.getElementById(id);

  function escapeHTML(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function launchConfetti(count = 70) {
    const canvas = $('confetti-canvas');
    if (!canvas) return;
    canvas.width = global.innerWidth;
    canvas.height = global.innerHeight;
    const colors = MEMBERS.map((m) => m.color).concat(['#E5A922', '#181512']);

    for (let i = 0; i < count; i++) {
      confettiParticles.push({
        x: Math.random() * canvas.width,
        y: -15 - Math.random() * 80,
        vx: (Math.random() - 0.5) * 6,
        vy: 3 + Math.random() * 5,
        size: 6 + Math.random() * 6,
        rot: Math.random() * Math.PI * 2,
        vRot: (Math.random() - 0.5) * 0.25,
        color: colors[i % colors.length]
      });
    }

    if (!confettiRunning) {
      confettiRunning = true;
      requestAnimationFrame(stepConfetti);
    }
  }

  function stepConfetti() {
    const canvas = $('confetti-canvas');
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, canvas.width, canvas.height);

    for (let i = confettiParticles.length - 1; i >= 0; i--) {
      const p = confettiParticles[i];
      p.x += p.vx;
      p.y += p.vy;
      p.vy += 0.12;
      p.rot += p.vRot;
      if (p.y > canvas.height + 30) {
        confettiParticles.splice(i, 1);
        continue;
      }
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.fillStyle = p.color;
      ctx.fillRect(-p.size / 2, -p.size / 3, p.size, p.size * 0.66);
      ctx.restore();
    }

    if (confettiParticles.length > 0) {
      requestAnimationFrame(stepConfetti);
    } else {
      confettiRunning = false;
    }
  }

  function renderTopics() {
    $('active-topic-display').textContent = state.activeTopic;
    $('topic-chips').innerHTML = state.topics.map((topic) => {
      const isActive = topic === state.activeTopic;
      return `
        <button
          type="button"
          class="topic-chip ${isActive ? 'active' : ''}"
          data-topic-select="${escapeHTML(topic)}"
          role="tab"
          aria-selected="${isActive}"
        >
          ${escapeHTML(topic)}
        </button>
      `;
    }).join('');
  }

  function renderHistory() {
    const listEl = $('history-list');
    if (!state.history.length) {
      listEl.innerHTML = '<li class="history-empty">ยังไม่มีประวัติการหมุน ลองหมุนดูสักรอบ!</li>';
      return;
    }
    listEl.innerHTML = state.history.map((item) => `
      <li class="history-item">
        <span><strong>${escapeHTML(item.topic)}</strong> → <strong style="color:${item.color};">${escapeHTML(item.winner)}</strong></span>
        <span class="history-time">${escapeHTML(item.time)}</span>
      </li>
    `).join('');
  }

  function pickTargetSliceIndex() {
    if (state.forcePersonId) {
      const forcedIdx = MEMBERS.findIndex((m) => m.id === state.forcePersonId);
      if (forcedIdx >= 0) return forcedIdx;
    }

    const poolIds = Array.isArray(state.allowedIds) && state.allowedIds.length
      ? state.allowedIds
      : DEFAULT_ALLOWED_IDS;

    const validIndices = MEMBERS
      .map((m, idx) => (poolIds.includes(m.id) ? idx : -1))
      .filter((idx) => idx >= 0);

    if (!validIndices.length) {
      const fallbackIndices = MEMBERS
        .map((m, idx) => (DEFAULT_ALLOWED_IDS.includes(m.id) ? idx : -1))
        .filter((idx) => idx >= 0);
      return fallbackIndices[Math.floor(Math.random() * fallbackIndices.length)];
    }

    return validIndices[Math.floor(Math.random() * validIndices.length)];
  }

  async function handleSpin() {
    if (wheel.isSpinning) return;

    const spinBtn = $('spin-btn');
    spinBtn.disabled = true;
    $('result-badge').textContent = 'กำลังหมุน...';
    $('result-main').textContent = `กำลังตัดสินหัวข้อ “${state.activeTopic}”`;
    $('result-note').textContent = 'ลุ้นเลยใครจะโดน!';

    const targetIndex = pickTargetSliceIndex();
    const res = await wheel.spin({ targetIndex, duration: 4200 });

    spinBtn.disabled = false;
    if (!res) return;

    const winner = MEMBERS[res.index];
    $('result-badge').textContent = 'ผลลัพธ์ออกแล้ว!';
    $('result-main').innerHTML = `🎯 ${escapeHTML(state.activeTopic)} → <span style="color:#E5A922;">${escapeHTML(winner.name)}</span> !!`;
    $('result-note').textContent = `วงล้อชี้ไปที่ ${winner.name} แบบเต็มๆ ไม่มีการแก้ตัว`;

    const time = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    state.history.unshift({
      topic: state.activeTopic,
      winner: winner.name,
      color: winner.color,
      time
    });
    state.history = state.history.slice(0, 12);

    if (state.forcePersonId && state.autoClearForce) {
      state.forcePersonId = '';
      if (adminUnlocked) populateAdminUI();
    }

    saveState(state);
    renderHistory();
    soundFX.win();
    launchConfetti(75);
  }

  /* ==================== 7-Tap Secret Admin Vault ==================== */
  function updateSecretPips() {
    const box = $('secret-pips');
    const count = tappedSecrets.size;
    if (adminUnlocked || count < 3) {
      box.hidden = true;
      return;
    }
    box.hidden = false;
    box.querySelectorAll('.pip').forEach((pip, i) => {
      pip.classList.toggle('lit', i < count);
    });
  }

  function handleSecretTap(el) {
    const key = el.getAttribute('data-secret-target');
    if (!SECRET_TARGET_KEYS.includes(key)) return;

    el.classList.remove('secret-hit');
    void el.offsetWidth;
    el.classList.add('secret-hit');

    if (!tappedSecrets.has(key)) {
      tappedSecrets.add(key);
      soundFX.secretPing(tappedSecrets.size);
    }

    updateSecretPips();

    if (tappedSecrets.size === SECRET_TARGET_KEYS.length && !adminUnlocked) {
      adminUnlocked = true;
      updateSecretPips();
      $('admin-reopen-btn').hidden = false;
      soundFX.win();
      launchConfetti(60);
      openAdminPanel();
    }
  }

  function populateAdminUI() {
    $('admin-allowed-checks').innerHTML = MEMBERS.map((m) => {
      const checked = state.allowedIds.includes(m.id);
      return `
        <label class="allowed-check">
          <input type="checkbox" data-allowed-id="${m.id}" ${checked ? 'checked' : ''} />
          <span style="color:${m.color};">${escapeHTML(m.name)}</span>
        </label>
      `;
    }).join('');

    $('admin-force-person').innerHTML = '<option value="">สุ่มจากรายชื่อที่ติ๊กด้านบน</option>' +
      MEMBERS.map((m) => `<option value="${m.id}">${escapeHTML(m.name)}</option>`).join('');
    $('admin-force-person').value = state.forcePersonId || '';
    $('admin-autoclear-force').checked = Boolean(state.autoClearForce);
  }

  function openAdminPanel() {
    if (!adminUnlocked) return;
    populateAdminUI();
    $('admin-panel').hidden = false;
  }

  function lockAndHideAdmin() {
    adminUnlocked = false;
    tappedSecrets.clear();
    updateSecretPips();
    $('admin-panel').hidden = true;
    $('admin-reopen-btn').hidden = true;
  }

  function bindEvents() {
    document.addEventListener('click', (e) => {
      const secretEl = e.target.closest('[data-secret-target]');
      if (secretEl) {
        e.stopPropagation();
        handleSecretTap(secretEl);
        return;
      }

      const topicBtn = e.target.closest('[data-topic-select]');
      if (topicBtn) {
        state.activeTopic = topicBtn.getAttribute('data-topic-select');
        saveState(state);
        renderTopics();
      }
    });

    $('custom-topic-form').addEventListener('submit', (e) => {
      e.preventDefault();
      const input = $('custom-topic-input');
      const val = input.value.trim();
      if (!val) return;
      state.activeTopic = val;
      if (!state.topics.includes(val)) {
        state.topics.unshift(val);
        state.topics = state.topics.slice(0, 10);
      }
      input.value = '';
      saveState(state);
      renderTopics();
    });

    $('spin-btn').addEventListener('click', handleSpin);

    $('clear-history-btn').addEventListener('click', () => {
      state.history = [];
      saveState(state);
      renderHistory();
    });

    $('sound-toggle').addEventListener('click', () => {
      soundFX.enabled = !soundFX.enabled;
      const btn = $('sound-toggle');
      btn.setAttribute('aria-pressed', String(soundFX.enabled));
      btn.querySelector('.sound-icon').textContent = soundFX.enabled ? '🔊' : '🔇';
      btn.querySelector('.sound-label').textContent = soundFX.enabled ? 'เสียงเปิด' : 'ปิดเสียง';
    });

    // Admin panel controls
    $('admin-reopen-btn').addEventListener('click', openAdminPanel);
    $('admin-close-btn').addEventListener('click', () => { $('admin-panel').hidden = true; });
    $('admin-lock-btn').addEventListener('click', lockAndHideAdmin);
    $('admin-panel').addEventListener('click', (e) => {
      if (e.target === $('admin-panel')) $('admin-panel').hidden = true;
    });

    $('admin-allowed-checks').addEventListener('change', (e) => {
      const id = e.target.getAttribute('data-allowed-id');
      if (!id) return;
      const checkedBoxes = Array.from($('admin-allowed-checks').querySelectorAll('input[type="checkbox"]:checked'))
        .map((cb) => cb.getAttribute('data-allowed-id'));
      if (!checkedBoxes.length) {
        e.target.checked = true;
        return;
      }
      state.allowedIds = checkedBoxes;
      saveState(state);
    });

    $('preset-prank-btn').addEventListener('click', () => {
      state.allowedIds = [...DEFAULT_ALLOWED_IDS];
      saveState(state);
      populateAdminUI();
    });

    $('preset-fair-btn').addEventListener('click', () => {
      state.allowedIds = MEMBERS.map((m) => m.id);
      saveState(state);
      populateAdminUI();
    });

    $('admin-force-person').addEventListener('change', (e) => {
      state.forcePersonId = e.target.value;
      saveState(state);
    });

    $('admin-autoclear-force').addEventListener('change', (e) => {
      state.autoClearForce = e.target.checked;
      saveState(state);
    });

    $('admin-reset-btn').addEventListener('click', () => {
      state = createDefaultState();
      saveState(state);
      renderTopics();
      renderHistory();
      populateAdminUI();
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        $('admin-panel').hidden = true;
      }
    });
  }

  function init() {
    wheel = new FateWheel($('lucky-wheel-canvas'), $('wheel-pointer'), soundFX);
    wheel.setItems(MEMBERS.map((m) => ({ id: m.id, label: m.name, color: m.color })));
    renderTopics();
    renderHistory();
    bindEvents();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})(window);
