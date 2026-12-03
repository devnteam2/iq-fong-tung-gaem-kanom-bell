(function (global) {
  'use strict';

  const STORAGE_KEY = 'the_six_archive_v1';

  const SKILL_KEYS = ['brain', 'clutch', 'carry', 'vibes', 'chaos', 'luck'];

  const SKILL_META = {
    brain: { label: 'Brain', desc: 'Strategy, logic & loopholes' },
    clutch: { label: 'Clutch', desc: 'Performing under pressure' },
    carry: { label: 'Carry', desc: 'Reliability & team rescue' },
    vibes: { label: 'Vibes', desc: 'Charisma, hype & persuasion' },
    chaos: { label: 'Chaos', desc: 'Unpredictable comedy & energy' },
    luck: { label: 'Luck', desc: 'Suspiciously good RNG' }
  };

  const DEFAULT_MEMBERS = [
    {
      id: 'iq',
      name: 'Iq',
      color: '#2457C5',
      tint: '#E9F0FC',
      epithet: 'The Calculated Overthinker',
      tagline: 'Already simulated 14 timelines before picking lunch.',
      strengths: ['Mental Math & Logic', '3AM Strategy Calls', 'Finding Loopholes'],
      weakness: 'Over-analyzing simple 50/50 choices',
      skills: { brain: 95, clutch: 78, carry: 84, vibes: 74, chaos: 62, luck: 68 },
      votes: 3,
      bonus: 0,
      bestFeat: 'Won an argument using a spreadsheet mid-dinner.',
      accessory: 'glasses'
    },
    {
      id: 'fong',
      name: 'Fong',
      color: '#D94426',
      tint: '#FDECE8',
      epithet: 'Zero-Hesitation Rusher',
      tagline: 'Plan? I already pressed ready.',
      strengths: ['Instant Decisions', 'Clutch Under Pressure', 'Momentum & Hype'],
      weakness: 'Patience during long explanations',
      skills: { brain: 72, clutch: 94, carry: 82, vibes: 85, chaos: 86, luck: 76 },
      votes: 3,
      bonus: 0,
      bestFeat: 'Saved a 1v4 round with 0.4 seconds left on the clock.',
      accessory: 'headband'
    },
    {
      id: 'tung',
      name: 'Tung',
      color: '#1A7A58',
      tint: '#E7F5EF',
      epithet: 'Silent Carry Architect',
      tagline: 'Says two words, quietly fixes the entire disaster.',
      strengths: ['Reliable Execution', 'Fixing Everyone’s Mess', 'Deadpan One-Liners'],
      weakness: 'Saying no to "one quick favor"',
      skills: { brain: 85, clutch: 88, carry: 96, vibes: 79, chaos: 54, luck: 73 },
      votes: 3,
      bonus: 0,
      bestFeat: 'Carried the whole group project while pretending to be half asleep.',
      accessory: 'cap'
    },
    {
      id: 'gaem',
      name: 'Gaem',
      color: '#D98A16',
      tint: '#FEF4E2',
      epithet: 'Main Character Aura',
      tagline: 'Turns a random Tuesday errand into a full side-quest.',
      strengths: ['Social Engineering', 'Group Photo Direction', 'Making Anything Fun'],
      weakness: 'Being ready within 5 minutes of "I’m outside"',
      skills: { brain: 76, clutch: 80, carry: 75, vibes: 96, chaos: 83, luck: 84 },
      votes: 3,
      bonus: 0,
      bestFeat: 'Got everyone free extra toppings just by smiling.',
      accessory: 'shades'
    },
    {
      id: 'kanom',
      name: 'Kanom',
      color: '#C43E5C',
      tint: '#FCEBF0',
      epithet: 'Sweet-Talk Chaos Engine',
      tagline: 'Somehow convinced everyone else to pay for dessert.',
      strengths: ['Snack Logistics & Food Spots', 'Friendly Persuasion', 'Unpredictable Comebacks'],
      weakness: 'Keeping a straight face while bluffing',
      skills: { brain: 79, clutch: 77, carry: 74, vibes: 91, chaos: 93, luck: 90 },
      votes: 3,
      bonus: 0,
      bestFeat: 'Ordered "just one small bite" and ended up eating half the table.',
      accessory: 'ribbon'
    },
    {
      id: 'bell',
      name: 'Bell',
      color: '#146E78',
      tint: '#E6F4F5',
      epithet: 'The Midnight Wildcard',
      tagline: 'Quiet all evening, drops a 10/10 roast, vanishes.',
      strengths: ['Precision Timing', 'Sharp Observations', 'Suspiciously Good RNG'],
      weakness: 'Waking up before noon on weekends',
      skills: { brain: 84, clutch: 89, carry: 80, vibes: 82, chaos: 81, luck: 95 },
      votes: 3,
      bonus: 0,
      bestFeat: 'Rolled maximum luck three games in a row without blinking.',
      accessory: 'headphones'
    }
  ];

  const DEFAULT_TASKS = [
    'Buy squad drinks',
    'Sing chorus loud',
    'Do 15 push-ups',
    'Pick tonight food',
    'Send risky text',
    '10s roast of #1',
    'Carry next game',
    'Pay extra tip'
  ];

  const SCENARIOS = [
    {
      prompt: 'Splitting an impossible restaurant bill with weird discounts:',
      weights: { brain: 0.6, carry: 0.3, luck: 0.1 },
      note: 'Pure mental math and patience decide this one.'
    },
    {
      prompt: 'Last second tie-breaker match with everyone watching:',
      weights: { clutch: 0.55, carry: 0.25, luck: 0.2 },
      note: 'Nerves of steel under high pressure take the crown.'
    },
    {
      prompt: 'Talking the group into a spontaneous midnight road trip:',
      weights: { vibes: 0.5, chaos: 0.35, clutch: 0.15 },
      note: 'High charisma plus fearless chaos wins the vote.'
    },
    {
      prompt: 'Guessing the right answer on a multiple-choice blind fold:',
      weights: { luck: 0.7, brain: 0.15, chaos: 0.15 },
      note: 'Pure RNG blessing overrides everything.'
    },
    {
      prompt: 'Rescuing a trip itinerary after everyone missed the alarm:',
      weights: { carry: 0.5, brain: 0.3, clutch: 0.2 },
      note: 'Reliability and calm problem-solving save the day.'
    }
  ];

  const BRACKET_TOPICS = [
    'Who survives the longest in a horror movie?',
    'Who actually reads every single group chat message?',
    'Who becomes a billionaire by pure accident?',
    'Who is most likely to convince a stranger to join the squad?',
    'Who clutches the final boss at 1 HP?',
    'Who picks the absolute best late-night food?',
    'Who keeps a straight face during the wildest lie?'
  ];

  function createDefaultState() {
    return {
      members: JSON.parse(JSON.stringify(DEFAULT_MEMBERS)),
      tasks: [...DEFAULT_TASKS],
      thisOption: "Pay for everyone's boba",
      thatOption: 'Pick the restaurant & walk first',
      includedInWheel: DEFAULT_MEMBERS.map((m) => m.id),
      history: [],
      reflexBest: {},
      bracketWins: {},
      admin: {
        forceGoatId: '',
        goatDecree: '',
        rigPersonId: '',
        rigTaskIndex: '',
        rigThisThatIndex: '',
        autoClearRig: true,
        showStealthDot: true,
        broadcastText: ''
      }
    };
  }

  function loadState() {
    const fallback = createDefaultState();
    try {
      const raw = global.localStorage.getItem(STORAGE_KEY);
      if (!raw) return fallback;
      const parsed = JSON.parse(raw);
      return {
        ...fallback,
        ...parsed,
        members: Array.isArray(parsed.members) && parsed.members.length === 6 ? parsed.members : fallback.members,
        tasks: Array.isArray(parsed.tasks) && parsed.tasks.length >= 2 ? parsed.tasks : fallback.tasks,
        includedInWheel: Array.isArray(parsed.includedInWheel) && parsed.includedInWheel.length >= 2
          ? parsed.includedInWheel
          : fallback.includedInWheel,
        history: Array.isArray(parsed.history) ? parsed.history.slice(0, 20) : [],
        reflexBest: parsed.reflexBest && typeof parsed.reflexBest === 'object' ? parsed.reflexBest : {},
        bracketWins: parsed.bracketWins && typeof parsed.bracketWins === 'object' ? parsed.bracketWins : {},
        admin: { ...fallback.admin, ...(parsed.admin || {}) }
      };
    } catch (_err) {
      return fallback;
    }
  }

  function saveState(state) {
    try {
      global.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (_err) {
      // Ignore storage quota errors cleanly
    }
  }

  function renderAvatarSVG(member, sizeClass) {
    const c = member.color || '#2457C5';
    const bg = member.tint || '#FAF6EE';
    const initial = (member.name || '?').slice(0, 1).toUpperCase();
    let accessoryMarkup = '';

    switch (member.accessory) {
      case 'glasses':
        accessoryMarkup = `
          <rect x="17" y="25" width="11" height="8" rx="2.5" fill="none" stroke="#181512" stroke-width="2.2"/>
          <rect x="32" y="25" width="11" height="8" rx="2.5" fill="none" stroke="#181512" stroke-width="2.2"/>
          <line x1="28" y1="29" x2="32" y2="29" stroke="#181512" stroke-width="2.2"/>
        `;
        break;
      case 'headband':
        accessoryMarkup = `
          <path d="M15 22 Q30 15 45 22" fill="none" stroke="${c}" stroke-width="4.5" stroke-linecap="round"/>
          <circle cx="24" cy="29" r="2" fill="#181512"/>
          <circle cx="36" cy="29" r="2" fill="#181512"/>
        `;
        break;
      case 'cap':
        accessoryMarkup = `
          <path d="M15 22 C16 12, 44 12, 45 22 Z" fill="${c}" stroke="#181512" stroke-width="2"/>
          <line x1="13" y1="22" x2="49" y2="22" stroke="#181512" stroke-width="2.4" stroke-linecap="round"/>
          <circle cx="24" cy="30" r="2" fill="#181512"/>
          <circle cx="36" cy="30" r="2" fill="#181512"/>
        `;
        break;
      case 'shades':
        accessoryMarkup = `
          <path d="M16 25 H28 L27 33 H18 Z" fill="#181512"/>
          <path d="M32 25 H44 L42 33 H33 Z" fill="#181512"/>
          <line x1="28" y1="27" x2="32" y2="27" stroke="#181512" stroke-width="2.2"/>
        `;
        break;
      case 'ribbon':
        accessoryMarkup = `
          <polygon points="41,11 49,15 41,19" fill="${c}" stroke="#181512" stroke-width="1.6"/>
          <polygon points="39,15 31,11 31,19" fill="${c}" stroke="#181512" stroke-width="1.6"/>
          <circle cx="36" cy="15" r="2.2" fill="#E5A922" stroke="#181512" stroke-width="1.3"/>
          <circle cx="24" cy="29" r="2" fill="#181512"/>
          <circle cx="36" cy="29" r="2" fill="#181512"/>
        `;
        break;
      case 'headphones':
      default:
        accessoryMarkup = `
          <path d="M13 30 C13 15, 47 15, 47 30" fill="none" stroke="#181512" stroke-width="2.5"/>
          <rect x="10" y="26" width="5" height="11" rx="2.5" fill="${c}" stroke="#181512" stroke-width="1.6"/>
          <rect x="45" y="26" width="5" height="11" rx="2.5" fill="${c}" stroke="#181512" stroke-width="1.6"/>
          <circle cx="24" cy="29" r="2" fill="#181512"/>
          <circle cx="36" cy="29" r="2" fill="#181512"/>
        `;
        break;
    }

    return `
      <svg viewBox="0 0 60 60" class="${sizeClass || ''}" aria-hidden="true">
        <rect x="2" y="2" width="56" height="56" rx="14" fill="${bg}" stroke="#181512" stroke-width="2.2"/>
        <circle cx="30" cy="31" r="15" fill="#FFFDF8" stroke="#181512" stroke-width="2.2"/>
        ${accessoryMarkup}
        <path d="M25 38 Q30 42 35 38" fill="none" stroke="#181512" stroke-width="2.1" stroke-linecap="round"/>
        <circle cx="48" cy="48" r="8" fill="${c}" stroke="#181512" stroke-width="1.8"/>
        <text x="48" y="51.5" text-anchor="middle" font-family="Plus Jakarta Sans, sans-serif" font-size="9" font-weight="800" fill="#FFFDF8">${initial}</text>
      </svg>
    `;
  }

  global.SquadData = {
    STORAGE_KEY,
    SKILL_KEYS,
    SKILL_META,
    DEFAULT_MEMBERS,
    DEFAULT_TASKS,
    SCENARIOS,
    BRACKET_TOPICS,
    createDefaultState,
    loadState,
    saveState,
    renderAvatarSVG
  };
})(window);
