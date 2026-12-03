(function (global) {
  'use strict';

  const {
    SKILL_KEYS,
    SKILL_META,
    DEFAULT_TASKS,
    SCENARIOS,
    BRACKET_TOPICS,
    createDefaultState,
    loadState,
    saveState,
    renderAvatarSVG
  } = global.SquadData;

  const { SoundFX, FateWheel } = global.SquadWheel;

  const SECRET_TARGET_KEYS = [
    'nav-crest',
    'hero-stamp',
    'podium-crown',
    'roster-glyph',
    'wheel-hub',
    'vs-bolt',
    'footer-seal'
  ];

  const TASK_PALETTE = [
    '#2457C5',
    '#D94426',
    '#1A7A58',
    '#D98A16',
    '#C43E5C',
    '#146E78',
    '#5D4B3E',
    '#B45309'
  ];

  let state = loadState();
  let activeCategory = 'overall';
  let rosterSort = 'rank';
  let activeWheelMode = 'tasks'; // 'tasks' | 'thisthat'
  let currentScenarioIdx = 0;
  let lastPersonPick = null;
  let lastThingPick = null;

  // Secret 7-tap state
  const tappedSecrets = new Set();
  let adminUnlocked = false;

  // Audio + Wheels
  const soundFX = new SoundFX();
  let personWheel;
  let taskWheel;
  let ttWheel;

  // Bracket state
  let bracketState = null;

  // Reflex state
  let reflexPhase = 'idle'; // 'idle' | 'waiting' | 'go'
  let reflexTimer = null;
  let reflexGoTimestamp = 0;

  // Confetti particles
  const confettiParticles = [];
  let confettiRunning = false;

  function $(id) {
    return document.getElementById(id);
  }

  function escapeHTML(str) {
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function getMember(id) {
    return state.members.find((m) => m.id === id) || state.members[0];
  }

  function computeBaseAverage(member) {
    const sum = SKILL_KEYS.reduce((acc, k) => acc + Number(member.skills[k] || 0), 0);
    return sum / SKILL_KEYS.length;
  }

  function computeMemberScore(member, category = activeCategory) {
    if (category === 'overall') {
      const avg = computeBaseAverage(member);
      const voteBoost = (member.votes || 0) * 0.6;
      const bracketBoost = (state.bracketWins[member.id] || 0) * 1.5;
      const bonus = Number(member.bonus || 0);
      return Math.round((avg + voteBoost + bracketBoost + bonus) * 10) / 10;
    }
    return Number(member.skills[category] || 0);
  }

  function getRankedMembers(category = activeCategory) {
    const list = state.members.map((m) => ({
      member: m,
      score: computeMemberScore(m, category)
    }));

    list.sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      return (b.member.votes || 0) - (a.member.votes || 0);
    });

    if (category === 'overall' && state.admin.forceGoatId) {
      const forcedIdx = list.findIndex((entry) => entry.member.id === state.admin.forceGoatId);
      if (forcedIdx > 0) {
        const [forced] = list.splice(forcedIdx, 1);
        list.unshift(forced);
      }
    }

    return list;
  }

  /* ==================== Confetti ==================== */
  function launchConfetti(count = 65) {
    const canvas = $('confetti-canvas');
    if (!canvas) return;
    canvas.width = global.innerWidth;
    canvas.height = global.innerHeight;
    const colors = state.members.map((m) => m.color).concat(['#E5A922', '#181512']);

    for (let i = 0; i < count; i++) {
      confettiParticles.push({
        x: Math.random() * canvas.width,
        y: -15 - Math.random() * 80,
        vx: (Math.random() - 0.5) * 6,
        vy: 3 + Math.random() * 5,
        size: 6 + Math.random() * 6,
        rot: Math.random() * Math.PI * 2,
        vRot: (Math.random() - 0.5) * 0.25,
        color: colors[i % colors.length],
        life: 1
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

  /* ==================== Broadcast & Stealth UI ==================== */
  function renderBroadcast() {
    const banner = $('broadcast-banner');
    const textEl = $('broadcast-text');
    const msg = (state.admin.broadcastText || '').trim();
    if (msg) {
      textEl.textContent = msg;
      banner.hidden = false;
    } else {
      banner.hidden = true;
    }
  }

  function updateStealthDot() {
    const dot = $('stealth-rig-dot');
    if (!dot) return;
    const anyRigActive = Boolean(
      state.admin.rigPersonId ||
      state.admin.rigTaskIndex !== '' ||
      state.admin.rigThisThatIndex !== ''
    );
    dot.hidden = !(anyRigActive && state.admin.showStealthDot);
  }

  /* ==================== Hero Podium ==================== */
  function renderPodium() {
    const ranked = getRankedMembers(activeCategory);
    const labelMap = {
      overall: 'Overall GOAT Standings',
      brain: 'Brain & Strategy Crown',
      clutch: 'Clutch Pressure Crown',
      carry: 'Carry & Reliability Crown',
      vibes: 'Vibes & Aura Crown',
      chaos: 'Chaos Engine Crown',
      luck: 'Pure RNG Luck Crown'
    };

    $('podium-category-label').textContent = labelMap[activeCategory] || 'GOAT Standings';
    const isForced = activeCategory === 'overall' && Boolean(state.admin.forceGoatId);
    $('podium-status-note').textContent = isForced
      ? 'Official Hall Standings'
      : 'Calculated from stats + votes';

    const top3 = ranked.slice(0, 3);
    const runners = ranked.slice(3);

    $('podium-top3').innerHTML = top3.map((entry, idx) => {
      const rank = idx + 1;
      const m = entry.member;
      const isWinner = rank === 1;
      const crownControl = isWinner
        ? `<button type="button" class="crown-btn secret-node" id="secret-podium-crown" data-secret-target="podium-crown" aria-label="Greatest Crown Emblem" title="Reigning #1">
            <svg viewBox="0 0 36 26" width="28" height="20" aria-hidden="true">
              <path d="M3 22 L6 6 L14 14 L18 3 L22 14 L30 6 L33 22 Z" fill="#E5A922" stroke="#181512" stroke-width="2.2" stroke-linejoin="round"/>
              <rect x="4" y="21" width="28" height="4" rx="1.5" fill="#181512"/>
            </svg>
           </button>`
        : `<span class="podium-rank-num">#${rank}</span>`;

      const decreeHTML = isWinner && isForced && state.admin.goatDecree
        ? `<span class="podium-decree">${escapeHTML(state.admin.goatDecree)}</span>`
        : `<span class="podium-decree">${escapeHTML(m.epithet)}</span>`;

      return `
        <div class="podium-slot rank-${rank}" data-open-member="${m.id}" role="button" tabindex="0">
          ${crownControl}
          <div class="podium-avatar">${renderAvatarSVG(m)}</div>
          <div class="podium-name">${escapeHTML(m.name)}</div>
          <div class="podium-score">${entry.score}</div>
          ${decreeHTML}
        </div>
      `;
    }).join('');

    $('podium-runners').innerHTML = runners.map((entry, idx) => {
      const rank = idx + 4;
      const m = entry.member;
      return `
        <div class="runner-chip" data-open-member="${m.id}" role="button" tabindex="0">
          <span class="runner-left">
            <span class="runner-rank">#${rank}</span>
            <span class="runner-name">${escapeHTML(m.name)}</span>
          </span>
          <span class="runner-score">${entry.score}</span>
        </div>
      `;
    }).join('');
  }

  /* ==================== Specialty Spotlight & Roster ==================== */
  function renderSpecialtySpotlight() {
    $('specialty-spotlight').innerHTML = SKILL_KEYS.map((key) => {
      const sorted = [...state.members].sort((a, b) => (b.skills[key] || 0) - (a.skills[key] || 0));
      const best = sorted[0];
      return `
        <div class="spotlight-pill" style="border-left: 4px solid ${best.color};">
          <span class="spotlight-skill">Best ${SKILL_META[key].label}</span>
          <span class="spotlight-winner">
            <span>${escapeHTML(best.name)}</span>
            <span class="spotlight-val">${best.skills[key]}</span>
          </span>
        </div>
      `;
    }).join('');
  }

  function renderRoster() {
    const overallRankList = getRankedMembers('overall');
    const rankLookup = {};
    overallRankList.forEach((entry, i) => {
      rankLookup[entry.member.id] = { rank: i + 1, score: entry.score };
    });

    let ordered = [...state.members];
    if (rosterSort === 'rank') {
      ordered.sort((a, b) => rankLookup[a.id].rank - rankLookup[b.id].rank);
    } else if (rosterSort === 'alpha') {
      ordered.sort((a, b) => a.name.localeCompare(b.name));
    } else if (rosterSort === 'votes') {
      ordered.sort((a, b) => (b.votes || 0) - (a.votes || 0));
    }

    $('roster-grid').innerHTML = ordered.map((m) => {
      const info = rankLookup[m.id];
      const isGoat = info.rank === 1;
      const strengths = (m.strengths || []).slice(0, 3).map(
        (s) => `<span class="strength-tag">${escapeHTML(s)}</span>`
      ).join('');

      const bars = SKILL_KEYS.map((key) => {
        const val = m.skills[key] || 0;
        return `
          <div class="skill-row">
            <div class="skill-meta">
              <span>${SKILL_META[key].label}</span>
              <span>${val}</span>
            </div>
            <div class="skill-track">
              <div class="skill-fill" style="width:${Math.min(100, Math.max(0, val))}%; background:${m.color};"></div>
            </div>
          </div>
        `;
      }).join('');

      return `
        <article class="member-card" data-member-card="${m.id}">
          <div class="member-card-top">
            <div class="member-identity">
              <div class="member-avatar-box">${renderAvatarSVG(m)}</div>
              <div>
                <h3 class="member-name">${escapeHTML(m.name)}</h3>
                <p class="member-epithet">${escapeHTML(m.epithet)}</p>
              </div>
            </div>
            <span class="member-rank-badge ${isGoat ? 'is-goat' : ''}">#${info.rank} · ${info.score}</span>
          </div>

          <p class="member-tagline">“${escapeHTML(m.tagline)}”</p>

          <div class="good-at-box">
            <span class="good-at-label">REALLY GOOD AT</span>
            <div class="strength-tags">${strengths}</div>
          </div>

          <div class="skill-mini-bars">${bars}</div>

          <p class="member-kryptonite"><strong>Kryptonite:</strong> ${escapeHTML(m.weakness)}</p>

          <div class="member-actions">
            <button type="button" class="vote-btn" data-vote-member="${m.id}">
              <span>👑 Vote GOAT</span>
              <span class="vote-count">${m.votes || 0}</span>
            </button>
            <button type="button" class="btn btn-secondary btn-sm" data-open-member="${m.id}">
              Inspect Stats
            </button>
          </div>
        </article>
      `;
    }).join('');
  }

  /* ==================== SVG Radar Chart ==================== */
  function buildRadarSVG(svgEl, memberA, memberB = null) {
    const cx = 180;
    const cy = 158;
    const maxR = 104;
    const count = SKILL_KEYS.length;

    const getPoint = (idx, pct) => {
      const angle = -Math.PI / 2 + (idx * Math.PI * 2) / count;
      const r = maxR * (pct / 100);
      return [cx + Math.cos(angle) * r, cy + Math.sin(angle) * r];
    };

    const gridRings = [25, 50, 75, 100].map((lvl) => {
      const pts = SKILL_KEYS.map((_, i) => getPoint(i, lvl).join(',')).join(' ');
      return `<polygon points="${pts}" fill="none" stroke="#DED3C1" stroke-width="1.2" />`;
    }).join('');

    const spokes = SKILL_KEYS.map((key, i) => {
      const [px, py] = getPoint(i, 100);
      const [lx, ly] = getPoint(i, 122);
      return `
        <line x1="${cx}" y1="${cy}" x2="${px}" y2="${py}" stroke="#DED3C1" stroke-width="1.2" />
        <text x="${lx}" y="${ly}" text-anchor="middle" dominant-baseline="middle" font-family="JetBrains Mono, monospace" font-size="11" font-weight="700" fill="#5C5349">${SKILL_META[key].label}</text>
      `;
    }).join('');

    const polyFor = (m, opacity) => {
      const pts = SKILL_KEYS.map((k, i) => getPoint(i, m.skills[k] || 0).join(',')).join(' ');
      return `
        <polygon points="${pts}" fill="${m.color}" fill-opacity="${opacity}" stroke="${m.color}" stroke-width="2.5" stroke-linejoin="round" />
      `;
    };

    const squadAvgMember = {
      color: '#877C6F',
      skills: SKILL_KEYS.reduce((acc, k) => {
        const sum = state.members.reduce((s, m) => s + (m.skills[k] || 0), 0);
        acc[k] = Math.round(sum / state.members.length);
        return acc;
      }, {})
    };

    const overlay = memberB ? polyFor(memberB, 0.25) : polyFor(squadAvgMember, 0.14);

    svgEl.innerHTML = `
      ${gridRings}
      ${spokes}
      ${overlay}
      ${polyFor(memberA, 0.34)}
    `;
  }

  /* ==================== Head-to-Head Versus ==================== */
  function populateMemberSelects() {
    const fighterA = $('fighter-a');
    const fighterB = $('fighter-b');
    const reflexPlayer = $('reflex-player');
    const prevA = fighterA.value || 'iq';
    const prevB = fighterB.value || 'fong';
    const prevR = reflexPlayer.value || 'iq';

    const opts = state.members.map(
      (m) => `<option value="${m.id}">${escapeHTML(m.name)} — ${escapeHTML(m.epithet)}</option>`
    ).join('');

    fighterA.innerHTML = opts;
    fighterB.innerHTML = opts;
    reflexPlayer.innerHTML = state.members.map(
      (m) => `<option value="${m.id}">${escapeHTML(m.name)}</option>`
    ).join('');

    fighterA.value = state.members.some((m) => m.id === prevA) ? prevA : state.members[0].id;
    fighterB.value = state.members.some((m) => m.id === prevB) ? prevB : state.members[1].id;
    reflexPlayer.value = state.members.some((m) => m.id === prevR) ? prevR : state.members[0].id;
  }

  function renderVersus() {
    const mA = getMember($('fighter-a').value);
    const mB = getMember($('fighter-b').value);

    buildRadarSVG($('versus-radar-svg'), mA, mB);
    $('versus-legend').innerHTML = `
      <span class="legend-item"><span class="legend-swatch" style="background:${mA.color}"></span>${escapeHTML(mA.name)}</span>
      <span class="legend-item"><span class="legend-swatch" style="background:${mB.color}"></span>${escapeHTML(mB.name)}</span>
    `;

    let aWins = 0;
    let bWins = 0;
    const barsHTML = SKILL_KEYS.map((key) => {
      const vA = mA.skills[key] || 0;
      const vB = mB.skills[key] || 0;
      if (vA > vB) aWins++;
      else if (vB > vA) bWins++;

      return `
        <div class="duel-row">
          <span class="duel-num" style="color:${vA >= vB ? mA.color : '#877C6F'}">${vA}</span>
          <div class="duel-bar-left"><div class="duel-fill" style="width:${vA}%; background:${mA.color};"></div></div>
          <span class="duel-skill">${SKILL_META[key].label}</span>
          <div class="duel-bar-right"><div class="duel-fill" style="width:${vB}%; background:${mB.color};"></div></div>
          <span class="duel-num" style="color:${vB >= vA ? mB.color : '#877C6F'}">${vB}</span>
        </div>
      `;
    }).join('');

    $('versus-bars').innerHTML = barsHTML;

    let verdict;
    if (mA.id === mB.id) {
      verdict = `${mA.name} vs ${mB.name}: A perfect mirror match! Pick two different friends to compare.`;
    } else if (aWins > bWins) {
      verdict = `${mA.name} leads ${aWins}–${bWins} across categories over ${mB.name}.`;
    } else if (bWins > aWins) {
      verdict = `${mB.name} leads ${bWins}–${aWins} across categories over ${mA.name}.`;
    } else {
      const avgA = computeBaseAverage(mA);
      const avgB = computeBaseAverage(mB);
      const edge = avgA >= avgB ? mA : mB;
      verdict = `Deadlocked ${aWins}–${bWins} in category wins! ${edge.name} edges ahead on total stat average.`;
    }
    $('versus-verdict').textContent = verdict;

    // Scenario simulator
    const scenario = SCENARIOS[currentScenarioIdx % SCENARIOS.length];
    const calcScenario = (m) => Object.entries(scenario.weights).reduce(
      (sum, [k, w]) => sum + (m.skills[k] || 0) * w,
      0
    );
    const sA = calcScenario(mA);
    const sB = calcScenario(mB);
    const sWinner = sA >= sB ? mA : mB;
    $('scenario-prompt').textContent = scenario.prompt;
    $('scenario-result').textContent = mA.id === mB.id
      ? `${mA.name} handles it solo (${sA.toFixed(1)} pts).`
      : `${sWinner.name} wins this scenario (${sA.toFixed(1)} vs ${sB.toFixed(1)}). ${scenario.note}`;
  }

  /* ==================== Member Modal ==================== */
  function openMemberModal(memberId) {
    const m = getMember(memberId);
    const ranked = getRankedMembers('overall');
    const idx = ranked.findIndex((r) => r.member.id === m.id);
    const rank = idx + 1;
    const score = ranked[idx].score;

    $('member-modal-body').innerHTML = `
      <div class="modal-detail-head">
        <div class="member-avatar-box">${renderAvatarSVG(m)}</div>
        <div>
          <h2 id="modal-member-name">${escapeHTML(m.name)} <span class="member-rank-badge">#${rank} · ${score} pts</span></h2>
          <p class="member-epithet">${escapeHTML(m.epithet)}</p>
        </div>
      </div>
      <div class="modal-detail-grid">
        <div>
          <svg id="modal-radar-svg" viewBox="0 0 360 320" class="radar-svg" role="img" aria-label="Skill radar for ${escapeHTML(m.name)}"></svg>
          <p style="text-align:center; font-size:12px; color:var(--ink-muted); margin-top:4px;">Colored shape vs Squad Average (grey)</p>
        </div>
        <div style="display:flex; flex-direction:column; gap:12px;">
          <p class="member-tagline">“${escapeHTML(m.tagline)}”</p>
          <div class="good-at-box">
            <span class="good-at-label">REALLY GOOD AT</span>
            <div class="strength-tags">${m.strengths.map((s) => `<span class="strength-tag">${escapeHTML(s)}</span>`).join('')}</div>
          </div>
          <p><strong>Iconic Moment:</strong> ${escapeHTML(m.bestFeat)}</p>
          <p><strong>Kryptonite:</strong> ${escapeHTML(m.weakness)}</p>
          <div style="display:flex; gap:8px; flex-wrap:wrap;">
            <button type="button" class="btn btn-primary btn-sm" id="modal-vote-btn">👑 Vote for ${escapeHTML(m.name)} (${m.votes || 0})</button>
            <button type="button" class="btn btn-secondary btn-sm" id="modal-duel-btn">Put in Head-to-Head</button>
          </div>
        </div>
      </div>
    `;

    buildRadarSVG($('modal-radar-svg'), m, null);
    $('member-modal').hidden = false;

    $('modal-vote-btn').onclick = () => {
      castVote(m.id);
      openMemberModal(m.id);
    };

    $('modal-duel-btn').onclick = () => {
      $('fighter-a').value = m.id;
      if ($('fighter-b').value === m.id) {
        const other = state.members.find((x) => x.id !== m.id);
        if (other) $('fighter-b').value = other.id;
      }
      renderVersus();
      $('member-modal').hidden = true;
      $('versus').scrollIntoView({ behavior: 'smooth' });
    };
  }

  function castVote(memberId) {
    const m = getMember(memberId);
    m.votes = (m.votes || 0) + 1;
    saveState(state);
    soundFX.win();
    renderPodium();
    renderRoster();
  }

  /* ==================== Wheels Minigame ==================== */
  function getIncludedMembers() {
    const list = state.members.filter((m) => state.includedInWheel.includes(m.id));
    return list.length >= 2 ? list : state.members.slice(0, 2);
  }

  function syncWheelData() {
    const members = getIncludedMembers();
    personWheel.setItems(members.map((m) => ({
      id: m.id,
      label: m.name,
      color: m.color,
      textColor: '#FFFDF8'
    })));

    taskWheel.setItems(state.tasks.map((task, idx) => ({
      id: String(idx),
      label: task,
      color: TASK_PALETTE[idx % TASK_PALETTE.length],
      textColor: '#FFFDF8'
    })));

    const optA = ($('option-a-input').value || 'Thing A').trim();
    const optB = ($('option-b-input').value || 'Thing B').trim();
    state.thisOption = optA;
    state.thatOption = optB;

    ttWheel.setItems([
      { id: '0', label: optA, color: '#2457C5', textColor: '#FFFDF8' },
      { id: '1', label: optB, color: '#D94426', textColor: '#FFFDF8' }
    ]);

    renderWheelMemberToggles();
    renderTaskChips();
    updateStealthDot();
  }

  function renderWheelMemberToggles() {
    $('wheel-member-toggles').innerHTML = state.members.map((m) => {
      const included = state.includedInWheel.includes(m.id);
      return `
        <button
          type="button"
          class="member-chip-toggle ${included ? 'included' : ''}"
          data-toggle-wheel-member="${m.id}"
          style="border-color:${included ? m.color : '#DED3C1'};"
        >
          ${escapeHTML(m.name)}
        </button>
      `;
    }).join('');
  }

  function renderTaskChips() {
    $('task-count-badge').textContent = String(state.tasks.length);
    $('task-list-chips').innerHTML = state.tasks.map((t, idx) => `
      <li class="task-chip">
        <span>${escapeHTML(t)}</span>
        ${state.tasks.length > 2 ? `<button type="button" data-remove-task="${idx}" aria-label="Remove task">&times;</button>` : ''}
      </li>
    `).join('');
  }

  function renderHistory() {
    const listEl = $('spin-history-list');
    if (!state.history.length) {
      listEl.innerHTML = '<li class="history-empty">No spins yet—give the wheels a whirl!</li>';
      return;
    }
    listEl.innerHTML = state.history.map((entry) => `
      <li class="history-item">
        <span><strong>${escapeHTML(entry.person)}</strong> → ${escapeHTML(entry.thing)}</span>
        <span class="history-time">${escapeHTML(entry.time)}</span>
      </li>
    `).join('');
  }

  function recordVerdictIfReady() {
    if (lastPersonPick && lastThingPick) {
      $('fate-verdict-text').innerHTML = `🎯 <strong>${escapeHTML(lastPersonPick)}</strong> must: <strong>${escapeHTML(lastThingPick)}</strong>!`;
      const now = new Date();
      const time = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      state.history.unshift({ person: lastPersonPick, thing: lastThingPick, time });
      state.history = state.history.slice(0, 12);
      saveState(state);
      renderHistory();
      launchConfetti(48);
      soundFX.win();
    } else if (lastPersonPick) {
      $('fate-verdict-text').innerHTML = `<strong>${escapeHTML(lastPersonPick)}</strong> was chosen! Now spin the second wheel to see what they do.`;
    } else if (lastThingPick) {
      $('fate-verdict-text').innerHTML = `The task is <strong>${escapeHTML(lastThingPick)}</strong>! Now spin Who Gets Picked.`;
    }
  }

  function getRiggedPersonIndex() {
    if (!state.admin.rigPersonId) return undefined;
    const included = getIncludedMembers();
    const idx = included.findIndex((m) => m.id === state.admin.rigPersonId);
    return idx >= 0 ? idx : undefined;
  }

  function getRiggedRightIndex() {
    if (activeWheelMode === 'tasks') {
      if (state.admin.rigTaskIndex === '' || state.admin.rigTaskIndex === undefined) return undefined;
      const idx = parseInt(state.admin.rigTaskIndex, 10);
      return idx >= 0 && idx < state.tasks.length ? idx : undefined;
    }
    if (state.admin.rigThisThatIndex === '' || state.admin.rigThisThatIndex === undefined) return undefined;
    const idx = parseInt(state.admin.rigThisThatIndex, 10);
    return idx === 0 || idx === 1 ? idx : undefined;
  }

  function maybeAutoClearRigs(clearedTypes) {
    if (!state.admin.autoClearRig) return;
    if (clearedTypes.includes('person')) state.admin.rigPersonId = '';
    if (clearedTypes.includes('task')) state.admin.rigTaskIndex = '';
    if (clearedTypes.includes('thisthat')) state.admin.rigThisThatIndex = '';
    saveState(state);
    populateAdminControls();
    updateStealthDot();
  }

  async function spinPersonOnly() {
    if (personWheel.isSpinning) return null;
    $('person-wheel-result').textContent = 'Spinning...';
    const res = await personWheel.spin({ riggedIndex: getRiggedPersonIndex(), duration: 3900 });
    if (res) {
      lastPersonPick = res.item.label;
      $('person-wheel-result').textContent = `Picked: ${res.item.label}!`;
      maybeAutoClearRigs(['person']);
    }
    return res;
  }

  async function spinRightOnly() {
    if (activeWheelMode === 'tasks') {
      if (taskWheel.isSpinning) return null;
      $('task-wheel-result').textContent = 'Spinning...';
      const res = await taskWheel.spin({ riggedIndex: getRiggedRightIndex(), duration: 4300 });
      if (res) {
        lastThingPick = res.item.label;
        $('task-wheel-result').textContent = res.item.label;
        maybeAutoClearRigs(['task']);
      }
      return res;
    }

    if (ttWheel.isSpinning) return null;
    $('tt-wheel-result').textContent = 'Spinning...';
    const res = await ttWheel.spin({ riggedIndex: getRiggedRightIndex(), duration: 4300 });
    if (res) {
      lastThingPick = res.item.label;
      $('tt-wheel-result').textContent = `Locked: ${res.item.label}!`;
      maybeAutoClearRigs(['thisthat']);
    }
    return res;
  }

  async function spinBothWheels() {
    if (personWheel.isSpinning || taskWheel.isSpinning || ttWheel.isSpinning) return;
    lastPersonPick = null;
    lastThingPick = null;
    $('fate-verdict-text').textContent = 'Fate is spinning...';
    await Promise.all([spinPersonOnly(), spinRightOnly()]);
    recordVerdictIfReady();
  }

  /* ==================== Bracket Tournament Minigame ==================== */
  function startNewBracket() {
    const shuffled = [...state.members].sort(() => Math.random() - 0.5);
    const topic = BRACKET_TOPICS[Math.floor(Math.random() * BRACKET_TOPICS.length)];
    // 6-player single-elim:
    // Match 0: shuffled[0] vs shuffled[1] -> Winner A
    // Match 1: shuffled[2] vs shuffled[3] -> Winner B
    // Match 2: Winner A vs shuffled[4] -> Finalist 1
    // Match 3: Winner B vs shuffled[5] -> Finalist 2
    // Match 4: Finalist 1 vs Finalist 2 -> Champion!
    bracketState = {
      topic,
      players: shuffled,
      winners: [],
      step: 0
    };
    $('bracket-topic').textContent = `Topic: ${topic}`;
    $('bracket-champion').hidden = true;
    $('bracket-arena').hidden = false;
    renderBracketMatch();
  }

  function getCurrentBracketPair() {
    const p = bracketState.players;
    const w = bracketState.winners;
    switch (bracketState.step) {
      case 0: return [p[0], p[1], 'Round 1 of 5 · Play-In Match A'];
      case 1: return [p[2], p[3], 'Round 2 of 5 · Play-In Match B'];
      case 2: return [w[0], p[4], 'Round 3 of 5 · Semifinal 1'];
      case 3: return [w[1], p[5], 'Round 4 of 5 · Semifinal 2'];
      case 4: return [w[2], w[3], 'Round 5 of 5 · GRAND FINAL'];
      default: return null;
    }
  }

  function renderBracketMatch() {
    const pair = getCurrentBracketPair();
    if (!pair) {
      const champ = bracketState.winners[4];
      state.bracketWins[champ.id] = (state.bracketWins[champ.id] || 0) + 1;
      saveState(state);
      renderPodium();
      renderRoster();
      launchConfetti(60);
      soundFX.win();

      $('bracket-progress').textContent = 'Tournament Complete!';
      $('bracket-arena').hidden = true;
      $('bracket-champion').hidden = false;
      $('bracket-champion').innerHTML = `
        <div style="width:72px;height:72px;margin:0 auto 10px;">${renderAvatarSVG(champ)}</div>
        <h3>🏆 ${escapeHTML(champ.name)} Takes the Bracket!</h3>
        <p style="margin-top:6px; color:var(--ink-muted);">+1.5 GOAT bonus points awarded for winning: “${escapeHTML(bracketState.topic)}”</p>
      `;
      return;
    }

    const [a, b, label] = pair;
    $('bracket-progress').textContent = label;
    $('bracket-arena').innerHTML = [a, b].map((fighter) => `
      <button type="button" class="bracket-fighter" data-pick-bracket="${fighter.id}">
        <div style="width:64px;height:64px;">${renderAvatarSVG(fighter)}</div>
        <strong style="font-size:20px;font-family:var(--font-display);">${escapeHTML(fighter.name)}</strong>
        <span style="font-size:13px;color:var(--ink-muted);">${escapeHTML(fighter.epithet)}</span>
      </button>
    `).join('<div class="bracket-vs">VS</div>');
  }

  /* ==================== Reflex Game ==================== */
  function renderReflexBoard() {
    const entries = state.members.map((m) => ({
      member: m,
      ms: state.reflexBest[m.id] || null
    })).sort((a, b) => {
      if (a.ms === null && b.ms === null) return 0;
      if (a.ms === null) return 1;
      if (b.ms === null) return -1;
      return a.ms - b.ms;
    });

    $('reflex-leaderboard').innerHTML = entries.map((e) => `
      <li>
        <div class="reflex-row">
          <span>${escapeHTML(e.member.name)}</span>
          <span style="font-family:var(--font-mono);">${e.ms !== null ? `${e.ms} ms` : '—'}</span>
        </div>
      </li>
    `).join('');
  }

  function handleReflexTap() {
    const pad = $('reflex-pad');
    const title = $('reflex-status-title');
    const hint = $('reflex-status-hint');

    if (reflexPhase === 'idle') {
      reflexPhase = 'waiting';
      pad.className = 'reflex-pad state-waiting';
      title.textContent = 'Wait for GREEN...';
      hint.textContent = 'Do not tap early!';
      const delay = 1300 + Math.random() * 2400;
      reflexTimer = setTimeout(() => {
        reflexPhase = 'go';
        reflexGoTimestamp = performance.now();
        pad.className = 'reflex-pad state-go';
        title.textContent = 'TAP NOW!';
        hint.textContent = 'Click as fast as you can!';
      }, delay);
      return;
    }

    if (reflexPhase === 'waiting') {
      clearTimeout(reflexTimer);
      reflexPhase = 'idle';
      pad.className = 'reflex-pad state-idle';
      title.textContent = 'Too Early! False Start';
      hint.textContent = 'Click again to retry.';
      $('reflex-last-result').textContent = 'Penalty: jumped the gun before green.';
      return;
    }

    if (reflexPhase === 'go') {
      const elapsed = Math.max(1, Math.round(performance.now() - reflexGoTimestamp));
      reflexPhase = 'idle';
      pad.className = 'reflex-pad state-idle';
      title.textContent = `${elapsed} ms!`;
      hint.textContent = 'Click again to beat your record.';

      const playerId = $('reflex-player').value;
      const m = getMember(playerId);
      const prev = state.reflexBest[playerId];
      if (!prev || elapsed < prev) {
        state.reflexBest[playerId] = elapsed;
        saveState(state);
        renderReflexBoard();
        $('reflex-last-result').textContent = `New personal best for ${m.name}: ${elapsed} ms!`;
        soundFX.win();
      } else {
        $('reflex-last-result').textContent = `${m.name} clocked ${elapsed} ms (Best stays ${prev} ms).`;
      }
    }
  }

  /* ==================== Secret 7-Tap Activation ==================== */
  function updateSecretPips() {
    const box = $('secret-pips');
    const count = tappedSecrets.size;
    if (adminUnlocked || count < 3) {
      box.hidden = true;
      return;
    }
    box.hidden = false;
    const pips = box.querySelectorAll('.pip');
    pips.forEach((pip, idx) => {
      pip.classList.toggle('lit', idx < count);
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
      launchConfetti(75);
      openAdminPanel();
    }
  }

  /* ==================== Secret Admin Panel ==================== */
  function populateAdminControls() {
    const memberOpts = state.members.map(
      (m) => `<option value="${m.id}">${escapeHTML(m.name)}</option>`
    ).join('');

    $('admin-force-goat').innerHTML = `<option value="">Fair Calculation (No Override)</option>${memberOpts}`;
    $('admin-force-goat').value = state.admin.forceGoatId || '';
    $('admin-goat-decree').value = state.admin.goatDecree || '';

    $('admin-rig-person').innerHTML = `<option value="">Fair Random Spin</option>${memberOpts}`;
    $('admin-rig-person').value = state.admin.rigPersonId || '';

    $('admin-rig-task').innerHTML = `<option value="">Fair Random Spin</option>` +
      state.tasks.map((t, i) => `<option value="${i}">${escapeHTML(t)}</option>`).join('');
    $('admin-rig-task').value = state.admin.rigTaskIndex !== undefined ? String(state.admin.rigTaskIndex) : '';

    $('admin-rig-thisthat').value = state.admin.rigThisThatIndex !== undefined ? String(state.admin.rigThisThatIndex) : '';
    $('admin-autoclear-rig').checked = Boolean(state.admin.autoClearRig);
    $('admin-stealth-dot').checked = Boolean(state.admin.showStealthDot);
    $('admin-broadcast-input').value = state.admin.broadcastText || '';

    const editMemberSel = $('admin-edit-member');
    const currentEditId = editMemberSel.value || state.members[0].id;
    editMemberSel.innerHTML = memberOpts;
    editMemberSel.value = currentEditId;
    loadMemberIntoAdminEditor(currentEditId);
    refreshAdminJson();
  }

  function loadMemberIntoAdminEditor(memberId) {
    const m = getMember(memberId);
    $('admin-edit-epithet').value = m.epithet || '';
    $('admin-edit-tagline').value = m.tagline || '';
    $('admin-edit-strengths').value = (m.strengths || []).join(', ');
    $('admin-edit-weakness').value = m.weakness || '';
    $('admin-edit-bonus').value = Number(m.bonus || 0);

    $('admin-skill-sliders').innerHTML = SKILL_KEYS.map((key) => {
      const val = m.skills[key] || 0;
      return `
        <div class="slider-item">
          <div class="slider-head">
            <span>${SKILL_META[key].label}</span>
            <span id="slider-val-${key}">${val}</span>
          </div>
          <input type="range" min="0" max="100" value="${val}" data-admin-skill="${key}" />
        </div>
      `;
    }).join('');
  }

  function refreshAdminJson() {
    $('admin-json-box').value = JSON.stringify(state, null, 2);
  }

  function openAdminPanel() {
    if (!adminUnlocked) return;
    populateAdminControls();
    $('admin-panel').hidden = false;
  }

  function lockAndHideAdmin() {
    adminUnlocked = false;
    tappedSecrets.clear();
    updateSecretPips();
    $('admin-panel').hidden = true;
    $('admin-reopen-btn').hidden = true;
  }

  function renderAllUI() {
    renderBroadcast();
    renderPodium();
    renderSpecialtySpotlight();
    renderRoster();
    populateMemberSelects();
    renderVersus();
    syncWheelData();
    renderHistory();
    renderReflexBoard();
  }

  /* ==================== Event Wiring ==================== */
  function bindEvents() {
    // Global click delegation for Secret Targets, Podium clicks, Member actions, Bracket picks
    document.addEventListener('click', (e) => {
      const secretEl = e.target.closest('[data-secret-target]');
      if (secretEl) {
        e.stopPropagation();
        handleSecretTap(secretEl);
        return;
      }

      const voteBtn = e.target.closest('[data-vote-member]');
      if (voteBtn) {
        castVote(voteBtn.getAttribute('data-vote-member'));
        return;
      }

      const openMemberEl = e.target.closest('[data-open-member]');
      if (openMemberEl) {
        openMemberModal(openMemberEl.getAttribute('data-open-member'));
        return;
      }

      const toggleWheelBtn = e.target.closest('[data-toggle-wheel-member]');
      if (toggleWheelBtn) {
        const id = toggleWheelBtn.getAttribute('data-toggle-wheel-member');
        const idx = state.includedInWheel.indexOf(id);
        if (idx >= 0) {
          if (state.includedInWheel.length > 2) {
            state.includedInWheel.splice(idx, 1);
          }
        } else {
          state.includedInWheel.push(id);
        }
        saveState(state);
        syncWheelData();
        return;
      }

      const removeTaskBtn = e.target.closest('[data-remove-task]');
      if (removeTaskBtn) {
        const idx = parseInt(removeTaskBtn.getAttribute('data-remove-task'), 10);
        if (state.tasks.length > 2) {
          state.tasks.splice(idx, 1);
          saveState(state);
          syncWheelData();
        }
        return;
      }

      const bracketPick = e.target.closest('[data-pick-bracket]');
      if (bracketPick && bracketState) {
        const chosen = getMember(bracketPick.getAttribute('data-pick-bracket'));
        bracketState.winners.push(chosen);
        bracketState.step += 1;
        soundFX.tick(1.3);
        renderBracketMatch();
      }
    });

    // Category filter pills
    $('category-pills').addEventListener('click', (e) => {
      const pill = e.target.closest('.lens-pill');
      if (!pill) return;
      activeCategory = pill.getAttribute('data-category');
      $('category-pills').querySelectorAll('.lens-pill').forEach((p) => {
        p.classList.toggle('active', p === pill);
      });
      renderPodium();
    });

    // Roster sort
    $('roster-sort').addEventListener('change', (e) => {
      rosterSort = e.target.value;
      renderRoster();
    });

    // Sound toggle
    $('sound-toggle').addEventListener('click', () => {
      soundFX.enabled = !soundFX.enabled;
      const btn = $('sound-toggle');
      btn.setAttribute('aria-pressed', String(soundFX.enabled));
      btn.querySelector('.sound-icon').textContent = soundFX.enabled ? '🔊' : '🔇';
      btn.querySelector('.sound-label').textContent = soundFX.enabled ? 'SFX On' : 'Muted';
    });

    // Head-to-head controls
    $('fighter-a').addEventListener('change', renderVersus);
    $('fighter-b').addEventListener('change', renderVersus);
    $('swap-fighters-btn').addEventListener('click', () => {
      const a = $('fighter-a').value;
      $('fighter-a').value = $('fighter-b').value;
      $('fighter-b').value = a;
      renderVersus();
    });
    $('next-scenario-btn').addEventListener('click', () => {
      currentScenarioIdx += 1;
      renderVersus();
    });

    // Minigame Tabs
    document.querySelectorAll('.game-tab').forEach((tab) => {
      tab.addEventListener('click', () => {
        const target = tab.getAttribute('data-game');
        document.querySelectorAll('.game-tab').forEach((t) => {
          const isMatch = t === tab;
          t.classList.toggle('active', isMatch);
          t.setAttribute('aria-selected', String(isMatch));
        });
        document.querySelectorAll('.game-panel').forEach((panel) => {
          const isMatch = panel.id === `game-${target}`;
          panel.hidden = !isMatch;
          panel.classList.toggle('active', isMatch);
        });
      });
    });

    // Wheel Mode Switch (Tasks vs This or That)
    document.querySelectorAll('[data-wheel-mode]').forEach((btn) => {
      btn.addEventListener('click', () => {
        activeWheelMode = btn.getAttribute('data-wheel-mode');
        document.querySelectorAll('[data-wheel-mode]').forEach((b) => {
          b.classList.toggle('active', b === btn);
        });
        const isTasks = activeWheelMode === 'tasks';
        $('tasks-wheel-view').hidden = !isTasks;
        $('thisthat-view').hidden = isTasks;
        $('right-wheel-title').textContent = isTasks ? '2. Which Thing?' : '2. This or That?';
        $('bridge-caption').textContent = isTasks ? 'DOES' : 'GETS';
        syncWheelData();
      });
    });

    // Spin Buttons
    $('spin-person-btn').addEventListener('click', async () => {
      await spinPersonOnly();
      recordVerdictIfReady();
    });

    $('spin-task-btn').addEventListener('click', async () => {
      await spinRightOnly();
      recordVerdictIfReady();
    });

    $('spin-both-btn').addEventListener('click', spinBothWheels);

    // Custom tasks form
    $('add-task-form').addEventListener('submit', (e) => {
      e.preventDefault();
      const input = $('new-task-input');
      const val = input.value.trim();
      if (!val) return;
      state.tasks.push(val);
      input.value = '';
      saveState(state);
      syncWheelData();
    });

    $('reset-tasks-btn').addEventListener('click', () => {
      state.tasks = [...DEFAULT_TASKS];
      saveState(state);
      syncWheelData();
    });

    // This vs That live inputs & presets
    $('option-a-input').value = state.thisOption;
    $('option-b-input').value = state.thatOption;
    $('option-a-input').addEventListener('input', () => {
      syncWheelData();
      saveState(state);
    });
    $('option-b-input').addEventListener('input', () => {
      syncWheelData();
      saveState(state);
    });

    document.querySelectorAll('.preset-chip').forEach((chip) => {
      chip.addEventListener('click', () => {
        $('option-a-input').value = chip.getAttribute('data-a');
        $('option-b-input').value = chip.getAttribute('data-b');
        syncWheelData();
        saveState(state);
      });
    });

    $('clear-history-btn').addEventListener('click', () => {
      state.history = [];
      saveState(state);
      renderHistory();
    });

    // Bracket & Reflex
    $('new-bracket-btn').addEventListener('click', startNewBracket);
    $('reflex-pad').addEventListener('click', handleReflexTap);
    $('reset-reflex-btn').addEventListener('click', () => {
      state.reflexBest = {};
      saveState(state);
      renderReflexBoard();
    });

    // Member Modal Close
    $('close-member-modal').addEventListener('click', () => {
      $('member-modal').hidden = true;
    });
    $('member-modal').addEventListener('click', (e) => {
      if (e.target === $('member-modal')) $('member-modal').hidden = true;
    });

    // Admin Modal Controls
    $('admin-reopen-btn').addEventListener('click', openAdminPanel);
    $('admin-close-btn').addEventListener('click', () => {
      $('admin-panel').hidden = true;
    });
    $('admin-lock-btn').addEventListener('click', lockAndHideAdmin);
    $('admin-panel').addEventListener('click', (e) => {
      if (e.target === $('admin-panel')) $('admin-panel').hidden = true;
    });

    // Admin Tabs
    document.querySelectorAll('.admin-tab').forEach((tab) => {
      tab.addEventListener('click', () => {
        const name = tab.getAttribute('data-admin-tab');
        document.querySelectorAll('.admin-tab').forEach((t) => t.classList.toggle('active', t === tab));
        document.querySelectorAll('.admin-pane').forEach((p) => {
          const match = p.id === `admin-pane-${name}`;
          p.hidden = !match;
          p.classList.toggle('active', match);
        });
      });
    });

    // Admin Rig Inputs
    $('admin-force-goat').addEventListener('change', (e) => {
      state.admin.forceGoatId = e.target.value;
      saveState(state);
      renderPodium();
      renderRoster();
    });
    $('admin-goat-decree').addEventListener('input', (e) => {
      state.admin.goatDecree = e.target.value;
      saveState(state);
      renderPodium();
    });
    $('admin-rig-person').addEventListener('change', (e) => {
      state.admin.rigPersonId = e.target.value;
      saveState(state);
      updateStealthDot();
    });
    $('admin-rig-task').addEventListener('change', (e) => {
      state.admin.rigTaskIndex = e.target.value;
      saveState(state);
      updateStealthDot();
    });
    $('admin-rig-thisthat').addEventListener('change', (e) => {
      state.admin.rigThisThatIndex = e.target.value;
      saveState(state);
      updateStealthDot();
    });
    $('admin-autoclear-rig').addEventListener('change', (e) => {
      state.admin.autoClearRig = e.target.checked;
      saveState(state);
    });
    $('admin-stealth-dot').addEventListener('change', (e) => {
      state.admin.showStealthDot = e.target.checked;
      saveState(state);
      updateStealthDot();
    });

    // Admin Member Profile Editor
    $('admin-edit-member').addEventListener('change', (e) => {
      loadMemberIntoAdminEditor(e.target.value);
    });

    const saveEditedMember = () => {
      const m = getMember($('admin-edit-member').value);
      m.epithet = $('admin-edit-epithet').value.trim() || m.epithet;
      m.tagline = $('admin-edit-tagline').value.trim() || m.tagline;
      const parts = $('admin-edit-strengths').value.split(',').map((s) => s.trim()).filter(Boolean);
      if (parts.length) m.strengths = parts.slice(0, 3);
      m.weakness = $('admin-edit-weakness').value.trim() || m.weakness;
      m.bonus = Number($('admin-edit-bonus').value || 0);
      saveState(state);
      renderPodium();
      renderSpecialtySpotlight();
      renderRoster();
      renderVersus();
    };

    ['admin-edit-epithet', 'admin-edit-tagline', 'admin-edit-strengths', 'admin-edit-weakness', 'admin-edit-bonus']
      .forEach((id) => $(id).addEventListener('input', saveEditedMember));

    $('admin-skill-sliders').addEventListener('input', (e) => {
      const skill = e.target.getAttribute('data-admin-skill');
      if (!skill) return;
      const val = Number(e.target.value);
      const m = getMember($('admin-edit-member').value);
      m.skills[skill] = val;
      $(`slider-val-${skill}`).textContent = String(val);
      saveState(state);
      renderPodium();
      renderSpecialtySpotlight();
      renderRoster();
      renderVersus();
    });

    // Admin Broadcast & Chaos
    $('admin-broadcast-input').addEventListener('input', (e) => {
      state.admin.broadcastText = e.target.value;
      saveState(state);
      renderBroadcast();
    });
    $('admin-confetti-btn').addEventListener('click', () => launchConfetti(90));
    $('admin-clear-votes-btn').addEventListener('click', () => {
      state.members.forEach((m) => { m.votes = 0; });
      saveState(state);
      renderPodium();
      renderRoster();
      refreshAdminJson();
    });

    $('admin-export-btn').addEventListener('click', refreshAdminJson);
    $('admin-import-btn').addEventListener('click', () => {
      try {
        const parsed = JSON.parse($('admin-json-box').value);
        if (!parsed || !Array.isArray(parsed.members) || parsed.members.length !== 6) {
          throw new Error('Invalid squad config');
        }
        state = { ...createDefaultState(), ...parsed };
        saveState(state);
        renderAllUI();
        populateAdminControls();
        launchConfetti(40);
      } catch (_err) {
        alert('Invalid JSON config. Check syntax and ensure all 6 members are present.');
      }
    });

    $('admin-reset-all-btn').addEventListener('click', () => {
      state = createDefaultState();
      saveState(state);
      renderAllUI();
      populateAdminControls();
    });

    // Keyboard Escape closes modals; Enter/Space opens focused member slots
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        $('member-modal').hidden = true;
        $('admin-panel').hidden = true;
        return;
      }
      if ((e.key === 'Enter' || e.key === ' ') && e.target.matches('[data-open-member]')) {
        e.preventDefault();
        openMemberModal(e.target.getAttribute('data-open-member'));
      }
    });
  }

  function init() {
    personWheel = new FateWheel($('person-wheel-canvas'), $('person-pointer'), soundFX);
    taskWheel = new FateWheel($('task-wheel-canvas'), $('task-pointer'), soundFX);
    ttWheel = new FateWheel($('tt-wheel-canvas'), $('tt-pointer'), soundFX);

    renderAllUI();
    startNewBracket();
    bindEvents();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})(window);
