(function (global) {
  'use strict';

  const STORAGE_KEY = 'the_six_lucky_spin_v2';

  const MEMBERS = [
    { id: 'iq', name: 'ไอคิว', color: '#2457C5' },
    { id: 'fong', name: 'ฟง', color: '#D94426' },
    { id: 'tung', name: 'ตัง', color: '#1A7A58' },
    { id: 'kanom', name: 'ขนม', color: '#C43E5C' },
    { id: 'bell', name: 'เบล', color: '#146E78' },
    { id: 'gaem', name: 'แก้ม', color: '#D98A16' }
  ];

  const DEFAULT_ALLOWED_IDS = ['kanom', 'bell', 'gaem'];

  const DEFAULT_TOPICS = [
    'ใครกากตด',
    'ใครต้องเลี้ยงน้ำเพื่อน',
    'ใครตัวถ่วงสุดในแก๊ง',
    'ใครขี้โม้ที่สุด',
    'ใครจ่ายรอบนี้',
    'ใครต้องทำตามคำสั่ง 1 อย่าง'
  ];

  function createDefaultState() {
    return {
      activeTopic: DEFAULT_TOPICS[0],
      topics: [...DEFAULT_TOPICS],
      allowedIds: [...DEFAULT_ALLOWED_IDS],
      forcePersonId: '',
      autoClearForce: true,
      history: []
    };
  }

  function loadState() {
    const fallback = createDefaultState();
    try {
      const raw = global.localStorage.getItem(STORAGE_KEY);
      if (!raw) return fallback;
      const parsed = JSON.parse(raw);
      const validIds = new Set(MEMBERS.map((m) => m.id));
      const allowed = Array.isArray(parsed.allowedIds)
        ? parsed.allowedIds.filter((id) => validIds.has(id))
        : fallback.allowedIds;
      return {
        ...fallback,
        ...parsed,
        activeTopic: parsed.activeTopic || fallback.activeTopic,
        topics: Array.isArray(parsed.topics) && parsed.topics.length ? parsed.topics : fallback.topics,
        allowedIds: allowed.length ? allowed : [...DEFAULT_ALLOWED_IDS],
        history: Array.isArray(parsed.history) ? parsed.history.slice(0, 20) : []
      };
    } catch (_err) {
      return fallback;
    }
  }

  function saveState(state) {
    try {
      global.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (_err) {
      // Ignore storage quota errors
    }
  }

  global.LuckySpinData = {
    STORAGE_KEY,
    MEMBERS,
    DEFAULT_ALLOWED_IDS,
    DEFAULT_TOPICS,
    createDefaultState,
    loadState,
    saveState
  };
})(window);
