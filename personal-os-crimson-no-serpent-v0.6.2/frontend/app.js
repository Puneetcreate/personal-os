/* Personal OS — local-first desktop workspace. Browser preview uses localStorage with IndexedDB fallback;
   the Tauri desktop build uses the bundled SQLite plugin. */
(function () {
  'use strict';

  const TABLES = { notes: 'notes', tasks: 'tasks', projects: 'projects', goals: 'goals', resources: 'resources', habits: 'habits', reviews: 'reviews' };
  const STORAGE_KEY = 'personal-os-preview-v1';
  const state = { notes: [], tasks: [], projects: [], goals: [], resources: [], habits: [], reviews: [], settings: { theme: 'dark', sidebarCollapsed: false, backupReminder: true, ownerName: 'Puneet', launchAtStartup: false, dailyBriefingEnabled: false, taskRemindersEnabled: true, lastDailyBriefingDate: '', autoUpdateChecks: true } };
  let adapter = null;
  let currentPage = 'home';
  let selectedNoteId = null;
  let currentTaskFilter = 'all';
  let plannerView = 'day';
  let selectedPlannerDate = localDateISO();
  let reminderTimer = null;
  let indiaSceneTimer = null;
  let dashboardTimeTimer = null;
  let searchQuery = '';
  let saveTimer = null;
  let editorSaveTimer = null;
  let saveQueue = Promise.resolve();
  let settingsSection = 'appearance';
  let lastFocus = null;
  let availableUpdate = null;
  let updateCheckRunning = false;
  const APP_VERSION = '0.4.0';

  const $ = (id) => document.getElementById(id);
  const esc = (value = '') => String(value).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const id = () => (crypto && crypto.randomUUID ? crypto.randomUUID() : 'id-' + Date.now() + '-' + Math.random().toString(16).slice(2));
  const now = () => new Date().toISOString();
  function localDateISO(date = new Date()) {
    const y = date.getFullYear(); const m = String(date.getMonth() + 1).padStart(2, '0'); const d = String(date.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }
  function parseLocalDate(value) {
    if (!value) return new Date();
    const [y, m, d] = value.split('-').map(Number);
    return new Date(y, (m || 1) - 1, d || 1, 12, 0, 0, 0);
  }
  function addDays(value, days) { const d = parseLocalDate(value); d.setDate(d.getDate() + days); return localDateISO(d); }
  function startOfWeek(value) { const d = parseLocalDate(value); const offset = (d.getDay() + 6) % 7; d.setDate(d.getDate() - offset); return localDateISO(d); }
  function daysInMonth(year, monthIndex) { return new Date(year, monthIndex + 1, 0).getDate(); }
  function addMonths(value, amount) {
    const source = parseLocalDate(value); const day = source.getDate();
    const first = new Date(source.getFullYear(), source.getMonth() + amount, 1, 12);
    first.setDate(Math.min(day, daysInMonth(first.getFullYear(), first.getMonth())));
    return localDateISO(first);
  }
  function dateLong(value) { return new Intl.DateTimeFormat(undefined, { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' }).format(parseLocalDate(value)); }
  function dateShort(value) { return new Intl.DateTimeFormat(undefined, { weekday: 'short', day: 'numeric', month: 'short' }).format(parseLocalDate(value)); }
  function monthLong(value) { return new Intl.DateTimeFormat(undefined, { month: 'long', year: 'numeric' }).format(parseLocalDate(value)); }
  function timeLabel(value) {
    if (!value) return 'Any time';
    const [h, m] = value.split(':').map(Number);
    return new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' }).format(new Date(2000, 0, 1, h || 0, m || 0));
  }
  function sortedTasks(tasks) { return [...tasks].sort((a, b) => (a.dueDate || '9999-12-31').localeCompare(b.dueDate || '9999-12-31') || (a.dueTime || '99:99').localeCompare(b.dueTime || '99:99') || (a.priority === 'high' ? -1 : 0)); }
  function tasksForDate(date) { return sortedTasks(state.tasks.filter((t) => t.dueDate === date)); }
  const dateLabel = (value, opts = {}) => {
    if (!value) return 'No date';
    const d = new Date(value.length === 10 ? value + 'T12:00:00' : value);
    if (Number.isNaN(d.getTime())) return 'No date';
    return new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short', ...(opts.year ? { year: 'numeric' } : {}) }).format(d);
  };
  const relativeDate = (value) => {
    if (!value) return 'No due date';
    const d = new Date(value.length === 10 ? value + 'T12:00:00' : value);
    const today = new Date(); today.setHours(0, 0, 0, 0);
    const target = new Date(d); target.setHours(0, 0, 0, 0);
    const days = Math.round((target - today) / 86400000);
    if (days === 0) return 'Today';
    if (days === 1) return 'Tomorrow';
    if (days === -1) return 'Yesterday';
    return dateLabel(value, { year: d.getFullYear() !== today.getFullYear() });
  };
  function indiaClockParts(date = new Date()) {
    const parts = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' }).formatToParts(date);
    const value = (type) => Number(parts.find((part) => part.type === type)?.value || 0);
    return { hour: value('hour'), minute: value('minute'), second: value('second') };
  }
  const formatGreeting = (date = new Date()) => {
    const h = indiaClockParts(date).hour;
    if (h >= 5 && h < 12) return 'Good morning';
    if (h >= 12 && h < 17) return 'Good afternoon';
    if (h >= 17 && h < 21) return 'Good evening';
    return 'Good night';
  };
  const todayLong = () => new Intl.DateTimeFormat('en-IN', { timeZone: 'Asia/Kolkata', weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' }).format(new Date());

  // Source-linked quotation library. Each entry points to a text/source reference.
  // The list is deliberately curated: reliable attribution matters more than an inflated count.
  const QUOTE_LIBRARY = [
    {
      text: "One does not become enlightened by imagining figures of light, but by making the darkness conscious.",
      author: "Carl Jung", work: "The Philosophical Tree · CW 13, para. 335",
      url: "https://spiritualityandhealth.duke.edu/files/2022/03/JUNG-Religious-Instinct.pdf#page=38"
    },
    {
      text: "One must still have chaos in one to give birth to a dancing star.",
      author: "Friedrich Nietzsche", work: "Thus Spake Zarathustra · Prologue",
      url: "https://www.gutenberg.org/files/1998/1998-h/1998-h.htm"
    },
    {
      text: "Above all, don't lie to yourself.",
      author: "Fyodor Dostoevsky", work: "The Brothers Karamazov · Book II",
      url: "https://www.gutenberg.org/files/28054/28054-h/28054-h.htm"
    },
    {
      text: "Man needs difficulties; they are necessary for health.",
      author: "Carl Jung", work: "The Transcendent Function · CW 8",
      url: "https://www.magicalquote.com/bookquotes/man-needs-difficulties-they-are-necessary-for-health/"
    },
    {
      text: "What does not destroy me, makes me stronger.",
      author: "Friedrich Nietzsche", work: "Twilight of the Idols · Maxims and Arrows",
      url: "https://www.publicappeal.org/library/nietzsche/Nietzsche_twilight_of_the_idols/the_twilight_of_the_Idols.htm"
    },
    {
      text: "I am a sick man. I am a spiteful man.",
      author: "Fyodor Dostoevsky", work: "Notes from the Underground · Part I",
      url: "https://www.gutenberg.org/files/600/600-h/600-h.htm"
    },
    {
      text: "The secret is that only that which can destroy itself is truly alive.",
      author: "Carl Jung", work: "Psychology and Alchemy · CW 12",
      url: "https://www.magicalquote.com/bookquotes/the-secret-is-that-only-that-which-can-destroy-itself-is-truly-alive/"
    },
    {
      text: "He who fights with monsters should be careful lest he thereby become a monster.",
      author: "Friedrich Nietzsche", work: "Beyond Good and Evil · §146",
      url: "https://www.gutenberg.org/files/4363/4363-h/4363-h.htm"
    },
    {
      text: "Beauty is a terrible and awful thing!",
      author: "Fyodor Dostoevsky", work: "The Brothers Karamazov · Book III",
      url: "https://www.gutenberg.org/files/28054/28054-h/28054-h.htm"
    },
    {
      text: "The shoe that fits one person pinches another; there is no recipe for living that suits all cases.",
      author: "Carl Jung", work: "Modern Man in Search of a Soul · ch. III",
      url: "https://www.magicalquote.com/bookquotes/the-shoe-that-fits-one-person-pinches-another/"
    },
    {
      text: "Without music, life would be a mistake.",
      author: "Friedrich Nietzsche", work: "Twilight of the Idols · Maxims and Arrows",
      url: "https://www.gutenberg.org/files/52263/52263-h/52263-h.htm"
    },
    {
      text: "My God, a whole moment of happiness! Is that too little for the whole of a man's life?",
      author: "Fyodor Dostoevsky", work: "White Nights · The Night",
      url: "https://dev.gutenberg.org/files/36034/36034-h/36034-h.htm"
    },
    {
      text: "The goal is important only as an idea; the essential thing is the opus which leads to the goal.",
      author: "Carl Jung", work: "The Practice of Psychotherapy · CW 16, para. 400",
      url: "https://jung.org/news/blog/65/65-Lifes-Work-as-a-Process"
    },
    {
      text: "Only those thoughts that come by walking have any value.",
      author: "Friedrich Nietzsche", work: "Twilight of the Idols · Maxims and Arrows",
      url: "https://www.publicappeal.org/library/nietzsche/Nietzsche_twilight_of_the_idols/the_twilight_of_the_Idols.htm"
    },
    {
      text: "If you want to be respected by others, the great thing is to respect yourself.",
      author: "Fyodor Dostoevsky", work: "The Insulted and Injured · Part III, ch. II",
      url: "https://www.magicalquote.com/bookquotes/if-you-want-to-be-respected-by-others/"
    },
    {
      text: "Remain faithful to the earth.",
      author: "Friedrich Nietzsche", work: "Thus Spake Zarathustra · Prologue",
      url: "https://www.gutenberg.org/files/1998/1998-h/1998-h.htm"
    },
    {
      text: "The higher we soar, the smaller we appear to those who cannot fly.",
      author: "Friedrich Nietzsche", work: "The Dawn of Day · §574",
      url: "https://www.gutenberg.org/cache/epub/39955/pg39955-images.html"
    },
    {
      text: "The snake that cannot cast its skin perishes.",
      author: "Friedrich Nietzsche", work: "The Dawn of Day · §573",
      url: "https://www.gutenberg.org/cache/epub/39955/pg39955-images.html"
    },
    {
      text: "The battlefield is the heart of man.",
      author: "Fyodor Dostoevsky", work: "The Brothers Karamazov · Book III",
      url: "https://www.gutenberg.org/files/28054/28054-h/28054-h.htm"
    },
    {
      text: "Pain and suffering are always inevitable for a large intelligence and a deep heart.",
      author: "Fyodor Dostoevsky", work: "Crime and Punishment · Part III",
      url: "https://en.wikisource.org/wiki/Page:Crime_and_Punishment_-_Garnett_-_Neilson_-_1917.djvu/300"
    },
    {
      text: "The meeting of two personalities is like the contact of two chemical substances: if there is any reaction, both are transformed.",
      author: "Carl Jung", work: "Modern Man in Search of a Soul · p. 49",
      url: "https://typejung.com/jung/quotes"
    },
    {
      text: "The meaning and design of a problem seem not to lie in its solution, but in our working at it incessantly.",
      author: "Carl Jung", work: "Modern Man in Search of a Soul · p. 103",
      url: "https://quotepark.com/works/modern-man-in-search-of-a-soul-2558/"
    }
  ];

  function indiaDateKey(date = new Date()) {
    const parts = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit'
    }).formatToParts(date);
    const value = (type) => parts.find((part) => part.type === type)?.value || '00';
    return `${value('year')}-${value('month')}-${value('day')}`;
  }

  function scheduledQuote(date = new Date()) {
    const { hour } = indiaClockParts(date);
    const isNight = hour >= 21 || hour < 6;
    // Between midnight and 05:59, keep the quotation selected at 21:00 yesterday.
    const cycleDate = hour < 6 ? new Date(date.getTime() - 86400000) : date;
    const dateKey = indiaDateKey(cycleDate);
    const dayNumber = Math.floor(Date.parse(`${dateKey}T00:00:00Z`) / 86400000);
    // Two sequential slots per IST day; no repeats until the whole curated pool cycles.
    const sequence = dayNumber * 2 + (isNight ? 1 : 0);
    const index = ((sequence % QUOTE_LIBRARY.length) + QUOTE_LIBRARY.length) % QUOTE_LIBRARY.length;
    return {
      entry: QUOTE_LIBRARY[index],
      isNight,
      slotKey: `${dateKey}-${isNight ? 'night' : 'morning'}`
    };
  }

  function updateDashboardTimeSensitiveContent() {
    const greeting = $('homeGreeting');
    if (greeting) greeting.textContent = `${formatGreeting()}, ${state.settings.ownerName || 'Puneet'}.`;

    const textNode = $('homeQuoteText');
    if (!textNode) return;
    const selected = scheduledQuote();
    if (textNode.dataset.slotKey === selected.slotKey) return;

    textNode.textContent = selected.entry.text;
    textNode.dataset.slotKey = selected.slotKey;
    const attribution = $('homeQuoteAttribution');
    if (attribution) attribution.textContent = `— ${selected.entry.author} · ${selected.entry.work}`;
    const source = $('homeQuoteSource');
    if (source) {
      source.href = selected.entry.url;
      source.setAttribute('aria-label', `Open source for quote by ${selected.entry.author}`);
    }
    const edition = $('homeQuoteEdition');
    if (edition) edition.textContent = selected.isNight
      ? 'NIGHT QUOTE · CHANGES AT 6:00 AM IST'
      : 'MORNING QUOTE · CHANGES AT 9:00 PM IST';
  }

  // The hero's visual solar cycle follows India Standard Time (Asia/Kolkata),
  // with a consistent 06:00 sunrise and 18:00 sunset for the dashboard artwork.
  // It is a deliberately calm visual cycle, not an astronomical sunrise calculator.
  function updateIndiaScene() {
    const scene = $('indiaScene');
    if (!scene) return;
    const { hour, minute, second } = indiaClockParts();
    const mins = hour * 60 + minute + second / 60;
    const clamp = (v, lo = 0, hi = 1) => Math.max(lo, Math.min(hi, v));
    const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };

    let phase = 'night';
    if (mins >= 315 && mins < 420) phase = 'sunrise';       // 05:15–07:00 IST
    else if (mins >= 420 && mins < 990) phase = 'day';      // 07:00–16:30 IST
    else if (mins >= 990 && mins < 1125) phase = 'sunset';  // 16:30–18:45 IST

    const sunStart = 330; // 05:30 IST
    const sunEnd = 1110;  // 18:30 IST
    const progress = clamp((mins - sunStart) / (sunEnd - sunStart));
    const sunX = 5 + progress * 90;
    const sunY = 51 - 35 * Math.sin(Math.PI * progress);
    const sunOpacity = mins < sunStart || mins > sunEnd ? 0 :
      Math.min(smooth(330, 390, mins), 1 - smooth(1050, 1110, mins));

    let brightness = 0.56, wash = 'rgba(13,17,31,.66)', stars = 0.92, moon = 0.95, saturation = 0.78;
    let clouds = 0.18, rays = 0, haze = 0.16, halo = 0;
    if (phase === 'sunrise') {
      const t = smooth(315, 420, mins);
      brightness = 0.68 + t * 0.24; wash = `rgba(196,74,60,${(0.40 - t * 0.22).toFixed(3)})`;
      stars = 0.55 * (1 - t); moon = 0.40 * (1 - t); saturation = 0.92;
      clouds = 0.48; rays = 0.72; haze = 0.55; halo = 0.82;
    } else if (phase === 'day') {
      brightness = 1.08; wash = 'rgba(112,139,167,.15)'; stars = 0; moon = 0; saturation = 0.90;
      clouds = 0.30; rays = 0.30; haze = 0.34; halo = 0.55;
    } else if (phase === 'sunset') {
      const t = smooth(990, 1125, mins);
      brightness = 0.92 - t * 0.30; wash = `rgba(190,54,50,${(0.22 + t * 0.28).toFixed(3)})`;
      stars = t * 0.42; moon = t * 0.50; saturation = 1.02;
      clouds = 0.56; rays = 0.62 * (1 - t * 0.45); haze = 0.62; halo = 0.76 * (1 - t * 0.25);
    } else {
      clouds = 0.13; rays = 0; haze = 0.12; halo = 0;
    }

    scene.dataset.phase = phase;
    scene.style.setProperty('--sun-x', `${sunX.toFixed(2)}%`);
    scene.style.setProperty('--sun-y', `${sunY.toFixed(2)}%`);
    scene.style.setProperty('--sun-opacity', sunOpacity.toFixed(3));
    scene.style.setProperty('--scene-brightness', brightness.toFixed(3));
    scene.style.setProperty('--scene-saturation', saturation.toFixed(3));
    scene.style.setProperty('--scene-wash', wash);
    scene.style.setProperty('--stars-opacity', stars.toFixed(3));
    scene.style.setProperty('--moon-opacity', moon.toFixed(3));
    scene.style.setProperty('--scene-cloud-opacity', clouds.toFixed(3));
    scene.style.setProperty('--scene-ray-opacity', rays.toFixed(3));
    scene.style.setProperty('--scene-haze-opacity', haze.toFixed(3));
    scene.style.setProperty('--sun-halo-opacity', halo.toFixed(3));
    const clock = $('indiaSceneClock');
    if (clock) clock.textContent = `IST · ${String(hour).padStart(2,'0')}:${String(minute).padStart(2,'0')}`;
    scene.setAttribute('aria-label', `${phase} mountain scene synchronized to India Standard Time`);
  }

  const toast = (message, type = '') => {
    const el = document.createElement('div'); el.className = 'toast ' + type; el.textContent = message; $('toastRegion').appendChild(el);
    setTimeout(() => el.remove(), 2800);
  };
  const setSaveStatus = (text, saved = false) => {
    const node = $('saveState');
    node.innerHTML = `<span class="save-dot" style="background:${saved ? '#72a06d' : '#c08a55'}"></span><span>${esc(text)}</span>`;
  };
  function syncStorageStatus() {
    const node = $('storageStatus');
    if (!node) return;
    const labels = {
      'Browser localStorage': 'Preview storage · this browser',
      'Browser IndexedDB': 'Preview storage · browser database',
      'temporary preview': 'Session only · export a backup',
      'storage error': 'Database unavailable · not saving'
    };
    node.textContent = labels[adapter?.mode] || 'Private · offline ready';
  }

  function openPreviewDatabase() {
    return new Promise((resolve, reject) => {
      if (!('indexedDB' in window)) { reject(new Error('IndexedDB is not available in this browser.')); return; }
      const request = indexedDB.open('personal-os-preview', 1);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains('workspace')) db.createObjectStore('workspace');
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error || new Error('Could not open browser database.'));
      request.onblocked = () => reject(new Error('Browser database is blocked by another open preview tab.'));
    });
  }
  function idbRead(db) {
    return new Promise((resolve, reject) => {
      const tx = db.transaction('workspace', 'readonly');
      const request = tx.objectStore('workspace').get('state');
      request.onsuccess = () => resolve(request.result || null);
      request.onerror = () => reject(request.error || new Error('Could not read browser database.'));
    });
  }
  function idbWrite(db, value) {
    return new Promise((resolve, reject) => {
      const tx = db.transaction('workspace', 'readwrite');
      tx.objectStore('workspace').put(value, 'state');
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error || new Error('Could not save browser database.'));
      tx.onabort = () => reject(tx.error || new Error('Browser database save was interrupted.'));
    });
  }

  class LocalAdapter {
    constructor() {
      this.mode = 'browser preview';
      this.db = null;
      this.idb = null;
      this.memory = null;
      this.isTauri = Boolean(window.__TAURI__?.core || window.__TAURI_INTERNALS__);
      this.storageError = null;
    }
    async init() {
      const tauri = window.__TAURI__;
      if (this.isTauri) {
        if (!tauri?.sql || typeof tauri.sql.load !== 'function') {
          throw new Error('The Tauri SQLite plugin is unavailable. Rebuild the desktop app with the SQL plugin enabled; the app will not silently switch to browser storage.');
        }
        this.db = await tauri.sql.load('sqlite:personal-os.db');
        if (!this.db || typeof this.db.select !== 'function' || typeof this.db.execute !== 'function') {
          throw new Error('SQLite opened without the expected select/execute methods.');
        }
        this.mode = 'SQLite · this device';
        return this.loadAll();
      }

      try {
        const raw = localStorage.getItem(STORAGE_KEY);
        this.mode = 'Browser localStorage';
        if (raw) {
          try { return JSON.parse(raw); }
          catch (error) { console.warn('The browser preview data could not be parsed. A new workspace will be started.', error); }
        }
        return null;
      } catch (localStorageError) {
        try {
          this.idb = await openPreviewDatabase();
          this.mode = 'Browser IndexedDB';
          const saved = await idbRead(this.idb);
          return saved;
        } catch (indexedDbError) {
          this.mode = 'temporary preview';
          this.storageError = indexedDbError || localStorageError;
          console.warn('Persistent browser storage is unavailable; preview data will only last for this session.', localStorageError, indexedDbError);
          return this.memory;
        }
      }
    }
    async loadAll() {
      const data = { notes: [], tasks: [], projects: [], goals: [], resources: [], habits: [], reviews: [], settings: null };
      for (const [kind, table] of Object.entries(TABLES)) {
        const rows = await this.db.select(`SELECT data FROM ${table}`);
        data[kind] = rows.map((r) => JSON.parse(r.data));
      }
      const settingsRows = await this.db.select('SELECT data FROM settings WHERE id = $1', ['preferences']);
      if (settingsRows.length) data.settings = JSON.parse(settingsRows[0].data);
      return data;
    }
    async saveItem(kind, item) {
      if (this.db) {
        const table = TABLES[kind];
        if (!table) throw new Error(`Unknown data collection: ${kind}`);
        await this.db.execute(`INSERT INTO ${table} (id, data) VALUES ($1, $2) ON CONFLICT(id) DO UPDATE SET data = excluded.data`, [item.id, JSON.stringify(item)]);
        return;
      }
      await this.writePreview();
    }
    async deleteItem(kind, itemId) {
      if (this.db) {
        if (!TABLES[kind]) throw new Error(`Unknown data collection: ${kind}`);
        await this.db.execute(`DELETE FROM ${TABLES[kind]} WHERE id = $1`, [itemId]);
        return;
      }
      await this.writePreview();
    }
    async saveSettings() {
      if (this.db) {
        await this.db.execute('INSERT INTO settings (id, data) VALUES ($1, $2) ON CONFLICT(id) DO UPDATE SET data = excluded.data', ['preferences', JSON.stringify(state.settings)]);
        return;
      }
      await this.writePreview();
    }
    async writePreview() {
      if (this.isTauri) throw this.storageError || new Error('SQLite is unavailable. Your changes have not been saved to disk.');
      const snapshot = JSON.parse(JSON.stringify(state));
      const serialized = JSON.stringify(snapshot);
      try {
        if (this.mode !== 'Browser IndexedDB') {
          localStorage.setItem(STORAGE_KEY, serialized);
          this.mode = 'Browser localStorage';
          this.storageError = null;
          return;
        }
      } catch (localStorageError) {
        try {
          if (!this.idb) this.idb = await openPreviewDatabase();
          await idbWrite(this.idb, snapshot);
          this.mode = 'Browser IndexedDB';
          this.storageError = null;
          return;
        } catch (indexedDbError) {
          this.mode = 'temporary preview';
          this.memory = snapshot;
          this.storageError = indexedDbError || localStorageError;
          return;
        }
      }
      if (this.idb) {
        try {
          await idbWrite(this.idb, snapshot);
          this.mode = 'Browser IndexedDB';
          return;
        } catch (error) {
          this.mode = 'temporary preview';
          this.memory = snapshot;
          this.storageError = error;
          return;
        }
      }
      this.mode = 'temporary preview';
      this.memory = snapshot;
    }
    async replaceAll(data) {
      if (this.db) {
        // Validate before touching the live database; use upserts so a retry is safe.
        for (const kind of Object.keys(TABLES)) {
          if (!Array.isArray(data[kind])) throw new Error(`The backup is missing a valid ${kind} collection.`);
          const ids = new Set();
          for (const item of data[kind]) {
            if (!item || typeof item !== 'object' || typeof item.id !== 'string' || !item.id || ids.has(item.id)) throw new Error(`The backup contains an invalid or duplicate ${kind} record.`);
            ids.add(item.id);
          }
        }
        for (const table of [...Object.values(TABLES), 'settings']) await this.db.execute(`DELETE FROM ${table}`);
        for (const kind of Object.keys(TABLES)) {
          for (const item of data[kind] || []) await this.db.execute(`INSERT INTO ${TABLES[kind]} (id, data) VALUES ($1, $2)`, [item.id, JSON.stringify(item)]);
        }
        await this.db.execute('INSERT INTO settings (id, data) VALUES ($1, $2)', ['preferences', JSON.stringify(data.settings || state.settings)]);
      } else {
        for (const kind of Object.keys(TABLES)) state[kind] = data[kind] || [];
        state.settings = data.settings || state.settings;
        await this.writePreview();
      }
    }
    async exportBackup() {
      return { product: 'Personal OS', formatVersion: 1, exportedAt: now(), data: JSON.parse(JSON.stringify(state)) };
    }
  }

  async function init() {
    adapter = new LocalAdapter();
    try {
      const loaded = await adapter.init();
      if (loaded) {
        for (const k of Object.keys(TABLES)) state[k] = Array.isArray(loaded[k]) ? loaded[k] : [];
        if (loaded.settings) state.settings = { ...state.settings, ...loaded.settings };
      }
    } catch (error) {
      console.error(error);
      // Never hide a desktop SQLite failure by silently switching to browser storage.
      adapter = new LocalAdapter();
      adapter.mode = adapter.isTauri ? 'storage error' : 'temporary preview';
      adapter.storageError = error;
      toast(adapter.isTauri ? 'SQLite could not be opened. Changes are not being saved to the desktop database.' : 'Persistent browser storage is unavailable. Preview changes may not survive closing this tab.', 'error');
    }
    applyTheme(); applySidebar();
    syncStorageStatus();
    await syncAutostartSetting();
    render(); bindGlobalEvents();
    updateIndiaScene();
    updateDashboardTimeSensitiveContent();
    if (!indiaSceneTimer) indiaSceneTimer = setInterval(updateIndiaScene, 1000);
    if (!dashboardTimeTimer) dashboardTimeTimer = setInterval(updateDashboardTimeSensitiveContent, 10000);
    await maybeSendDailyBriefing();
    await checkTaskReminders();
    if (!reminderTimer) reminderTimer = setInterval(async () => { await maybeSendDailyBriefing(); await checkTaskReminders(); }, 20000);
  }

  function queueSave(action) {
    setSaveStatus('Saving…');
    const operation = saveQueue.then(action);
    // Keep the serial queue usable after one failed write, but propagate the failure
    // to the action that requested it so forms do not close as if the save succeeded.
    saveQueue = operation.catch(() => undefined);
    return operation.then(() => {
      syncStorageStatus();
      if (adapter?.mode === 'temporary preview') setSaveStatus('Session only · export a backup');
      else setSaveStatus('All changes saved', true);
      return true;
    }, (error) => {
      console.error(error);
      setSaveStatus('Could not save');
      toast(error?.message || 'A change could not be saved. Check storage permissions.', 'error');
      throw error;
    });
  }
  function saveEntity(kind, item) { return queueSave(() => adapter.saveItem(kind, item)); }
  function deleteEntity(kind, itemId) { return queueSave(() => adapter.deleteItem(kind, itemId)); }
  function saveSettings() { return queueSave(() => adapter.saveSettings()); }
  function scheduleNoteSave(note) {
    clearTimeout(editorSaveTimer); setSaveStatus('Saving…');
    editorSaveTimer = setTimeout(() => saveEntity('notes', note).catch(() => undefined), 600);
  }
  function applyTheme() {
    const theme = state.settings.theme || 'light';
    const dark = theme === 'dark' || (theme === 'system' && window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches);
    document.body.classList.toggle('dark', !!dark);
    document.documentElement.classList.toggle('dark', !!dark);
    const themeMeta = document.querySelector('meta[name="theme-color"]');
    if (themeMeta) themeMeta.setAttribute('content', dark ? '#101012' : '#f5f5f1');
    $('themeQuick').textContent = dark ? '☼' : '◐';
  }
  function applySidebar() {
    const collapsed = !!state.settings.sidebarCollapsed;
    document.body.classList.toggle('sidebar-collapsed', collapsed);

    // Keep an explicit, always-visible control for restoring the expanded sidebar.
    const toggle = $('sidebarToggle');
    if (toggle) {
      const label = collapsed ? 'Expand sidebar' : 'Collapse sidebar';
      const glyph = toggle.querySelector('.sidebar-toggle-glyph');
      const labelNode = toggle.querySelector('.sidebar-toggle-label');
      if (glyph) glyph.textContent = collapsed ? '›' : '☰';
      else toggle.textContent = collapsed ? '›' : '‹';
      if (labelNode) labelNode.textContent = label;
      toggle.dataset.tooltip = label;
      toggle.title = label;
      toggle.setAttribute('aria-label', label);
      toggle.setAttribute('aria-expanded', String(!collapsed));
    }

    // Keep accessible names available even when the text labels are visually hidden.
    const sidebar = $('sidebar');
    if (sidebar) {
      sidebar.querySelectorAll('.nav-item[data-page]').forEach((item) => {
        const labelNode = Array.from(item.children).find((child) => !child.classList.contains('nav-icon') && !child.classList.contains('nav-meta') && !child.classList.contains('nav-count') && !child.classList.contains('soon-dot'));
        const label = item.dataset.tooltip || labelNode?.textContent?.trim() || item.getAttribute('aria-label') || 'Navigation';
        item.dataset.tooltip = label;
        item.title = label;
        item.setAttribute('aria-label', label);
      });
    }
  }
  function buildTypeLabel() {
    if (adapter?.mode === 'Browser localStorage') return 'Browser preview · localStorage';
    if (adapter?.mode === 'Browser IndexedDB') return 'Browser preview · IndexedDB';
    if (adapter?.mode === 'temporary preview') return 'Browser preview · session only';
    if (adapter?.mode === 'storage error') return 'Desktop · database unavailable';
    return 'Desktop · Tauri + SQLite';
  }
  async function checkForUpdates({ silent = false } = {}) {
    if (!window.__TAURI__) {
      if (!silent) toast('Update checks are available in the installed desktop application.', 'error');
      return;
    }
    if (updateCheckRunning) return;
    updateCheckRunning = true;
    try {
      const { check } = await import('@tauri-apps/plugin-updater');
      const update = await check();
      availableUpdate = update || null;
      if (!update) {
        if (!silent) toast('You are using the latest version of Personal OS.');
      } else {
        if (silent) toast(`Personal OS ${update.version} is available. Open Settings → About to install it.`);
        else {
          const notes = update.body ? `\n\n${update.body}` : '';
          if (window.confirm(`Personal OS ${update.version} is available. Download and install it now?${notes}`)) {
            await installAvailableUpdate();
          }
        }
      }
    } catch (error) {
      console.error('Update check failed:', error);
      if (!silent) toast('Could not check for updates. Check your internet connection and try again.', 'error');
    } finally {
      updateCheckRunning = false;
      if (currentPage === 'settings' && settingsSection === 'about') render();
    }
  }

  async function installAvailableUpdate() {
    if (!availableUpdate) return checkForUpdates({ silent: false });
    try {
      const update = availableUpdate;
      toast(`Downloading Personal OS ${update.version}…`);
      await update.downloadAndInstall((event) => {
        if (event.event === 'Started') toast('Downloading update…');
        if (event.event === 'Finished') toast('Download complete. Installing update…');
      });
      const { relaunch } = await import('@tauri-apps/plugin-process');
      toast('Update installed. Restarting Personal OS…');
      await relaunch();
    } catch (error) {
      console.error('Update installation failed:', error);
      toast('The update could not be installed. Your current version has been kept.', 'error');
    }
  }

  function setPage(page) {
    currentPage = page; selectedNoteId = page === 'notes' ? selectedNoteId : selectedNoteId;
    document.querySelectorAll('.nav-item[data-page]').forEach((el) => el.classList.toggle('active', el.dataset.page === page));
    const names = { home: 'Dashboard', planner: 'Planner', goals: 'Goals & direction', tasks: 'Tasks', projects: 'Projects', notes: 'Notes & ideas', library: 'Knowledge library', habits: 'Habits & tracking', reviews: 'Reviews & reflection', settings: 'Settings' };
    $('crumbCurrent').textContent = names[page] || 'Home'; $('crumbParent').textContent = page === 'home' ? 'Workspace' : 'Workspace';
    render();
  }
  function pageHeader(eyebrow, title, description, action = '') {
    return `<div class="page-heading"><div><div class="eyebrow">${eyebrow}</div><h1 class="page-title">${title}</h1><p class="page-description">${description}</p></div><div class="heading-actions">${action}</div></div>`;
  }
  function emptyState(icon, title, description, actionLabel = '', action = '') {
    return `<div class="empty-state"><div class="empty-icon">${icon}</div><div class="empty-title">${title}</div><div class="empty-copy">${description}</div>${actionLabel ? `<button class="btn btn-small" ${action}>${actionLabel}</button>` : ''}</div>`;
  }
  function tasksOpen() { return state.tasks.filter((t) => t.status !== 'completed'); }
  function taskProjectName(task) { return state.projects.find((project) => project.id === task.projectId)?.title || task.projectName || 'Personal task'; }
  function projectProgress(projectId) {
    const related = state.tasks.filter((t) => t.projectId === projectId);
    return related.length ? Math.round(related.filter((t) => t.status === 'completed').length / related.length * 100) : 0;
  }
  function render() {
    $('taskNavCount').textContent = tasksOpen().length;
    if ($('plannerNavCount')) $('plannerNavCount').textContent = state.tasks.filter((t) => t.status !== 'completed' && t.dueDate).length;
    const pages = { home: renderHome, planner: renderPlanner, goals: renderGoals, tasks: renderTasks, projects: renderProjects, notes: renderNotes, library: renderComingSoon, habits: renderComingSoon, reviews: renderComingSoon, settings: renderSettings };
    $('pageContainer').innerHTML = (pages[currentPage] || renderHome)();
    if (currentPage === 'notes') bindNoteEditor();
    if (currentPage === 'home') { updateIndiaScene(); updateDashboardTimeSensitiveContent(); }
  }

  function renderHome() {
    const today = localDateISO();
    const todayTasks = tasksForDate(today);
    const openToday = todayTasks.filter((t) => t.status !== 'completed');
    const completeToday = todayTasks.filter((t) => t.status === 'completed').length;
    const progress = todayTasks.length ? Math.round(completeToday / todayTasks.length * 100) : 0;
    const weekStart = startOfWeek(today);
    const weekEnd = addDays(weekStart, 6);
    const weekTasks = state.tasks.filter((t) => t.dueDate && t.dueDate >= weekStart && t.dueDate <= weekEnd);
    const weekComplete = weekTasks.filter((t) => t.status === 'completed').length;
    const weekProgress = weekTasks.length ? Math.round(weekComplete / weekTasks.length * 100) : 0;
    const activeProjects = state.projects.filter((p) => p.status !== 'completed');
    const currentGoal = [...state.goals].filter((g) => g.status !== 'completed').sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''))[0]
      || [...state.goals].sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''))[0];
    const goalProjects = currentGoal ? state.projects.filter((p) => p.goalId === currentGoal.id) : [];
    const goalProgress = goalProjects.length ? Math.round(goalProjects.reduce((sum, p) => sum + projectProgress(p.id), 0) / goalProjects.length) : 0;
    const owner = esc(state.settings.ownerName || 'Puneet');
    const greeting = formatGreeting();
    const quote = scheduledQuote();
    const focusTasks = todayTasks.slice(0, 5);
    const focusMarkup = focusTasks.length ? focusTasks.map((t) => `
      <div class="crimson-task-row ${t.status === 'completed' ? 'is-complete' : ''}">
        <input class="task-check" type="checkbox" ${t.status === 'completed' ? 'checked' : ''} data-complete-task="${esc(t.id)}" aria-label="Complete ${esc(t.title)}">
        <button class="crimson-task-name" data-edit-task="${esc(t.id)}">${esc(t.title)}</button>
        <span class="crimson-task-time">${t.dueTime ? timeLabel(t.dueTime) : (t.priority || 'NORMAL').toUpperCase()}</span>
      </div>`).join('') : `
      <div class="crimson-focus-empty">
        <span class="crimson-empty-mark">✦</span>
        <strong>Make today count.</strong>
        <span>Add the few important things you want to move forward today.</span>
      </div>`;
    return `
      <section class="welcome-panel reference-hero" aria-label="Puneet's daily overview">
        <div class="welcome-copy">
          <div class="welcome-kicker"><span>${esc(todayLong()).toUpperCase()}</span></div>
          <h1 id="homeGreeting">${greeting}, ${owner}.</h1>
          <p>Stay consistent. Small actions compound.</p>
        </div>
      </section>

      <section class="home-stat-grid reference-stats" aria-label="Workspace overview">
        <button class="home-stat-card" data-page="tasks">
          <span class="home-stat-icon red">◎</span>
          <span class="home-stat-copy"><span class="home-stat-label">Tasks completed</span><strong>${completeToday} / ${todayTasks.length}</strong><small>Today's plan</small></span>
          <span class="stat-progress"><i style="width:${progress}%"></i></span>
        </button>
        <button class="home-stat-card" data-page="tasks">
          <span class="home-stat-icon red">⌁</span>
          <span class="home-stat-copy"><span class="home-stat-label">Open tasks</span><strong>${tasksOpen().length}</strong><small>Across your workspace</small></span>
          <span class="stat-progress"><i style="width:${Math.min(100, tasksOpen().length * 8)}%"></i></span>
        </button>
        <button class="home-stat-card" data-page="projects">
          <span class="home-stat-icon red">▤</span>
          <span class="home-stat-copy"><span class="home-stat-label">Active projects</span><strong>${activeProjects.length}</strong><small>Work in progress</small></span>
          <span class="stat-progress"><i style="width:${Math.min(100, activeProjects.length * 18)}%"></i></span>
        </button>
        <button class="home-stat-card" data-page="planner">
          <span class="home-stat-icon red">▥</span>
          <span class="home-stat-copy"><span class="home-stat-label">Weekly progress</span><strong>${weekProgress}%</strong><small>${weekComplete} of ${weekTasks.length} tasks complete</small></span>
          <span class="stat-progress"><i style="width:${weekProgress}%"></i></span>
        </button>
      </section>

      <section class="home-main-grid crimson-home-main reference-home-main">
        <article class="panel crimson-focus-panel reference-focus-panel">
          <div class="panel-head">
            <div><div class="panel-title">Today’s Focus</div><div class="panel-subtitle">A short list. A clear direction.</div></div>
            <button class="text-link" data-page="planner">View day ↗</button>
          </div>
          <div class="crimson-task-list">${focusMarkup}</div>
          <button class="crimson-add-task" data-action="create-task" data-date="${today}">＋ Add task</button>
        </article>
        <div class="crimson-side-stack reference-side-stack">
          <article class="panel crimson-goal-panel reference-goal-panel">
            <div class="panel-head">
              <div class="reference-panel-label"><span class="goal-mark">◎</span><span>Current Goal</span></div>
              <button class="text-link" data-page="goals">All goals ↗</button>
            </div>
            ${currentGoal ? `
              <button class="crimson-goal-title" data-edit-goal="${esc(currentGoal.id)}">${esc(currentGoal.title)}</button>
              <p>${esc(currentGoal.description || 'Keep your daily actions connected to the bigger picture.')}</p>
              <div class="crimson-goal-progress-label"><span>Progress</span><strong>${goalProgress}%</strong></div>
              <div class="crimson-goal-track"><span style="width:${goalProgress}%"></span></div>
            ` : `
              <div class="crimson-goal-empty"><strong>Give your effort a direction.</strong><p>Create a meaningful goal and connect projects to see your progress here.</p><button class="text-link" data-action="create-goal">Create your first goal ↗</button></div>
            `}
          </article>
          <article class="panel crimson-quote-panel reference-quote-panel" aria-label="Twice-daily quotation">
            <span class="crimson-quote-mark">“</span>
            <p id="homeQuoteText" data-slot-key="${esc(quote.slotKey)}">${esc(quote.entry.text)}</p>
            <span class="crimson-quote-rule"></span>
            <div class="quote-footer">
              <span class="quote-attribution" id="homeQuoteAttribution">— ${esc(quote.entry.author)} · ${esc(quote.entry.work)}</span>
              <a class="quote-source-link" id="homeQuoteSource" href="${esc(quote.entry.url)}" target="_blank" rel="noopener noreferrer" aria-label="Open quotation source">Source ↗</a>
            </div>
            <span class="quote-edition" id="homeQuoteEdition">${quote.isNight ? 'NIGHT QUOTE · CHANGES AT 6:00 AM IST' : 'MORNING QUOTE · CHANGES AT 9:00 PM IST'}</span>
          </article>
        </div>
      </section>
    `;
  }

  function taskRow(task) {
    const due = task.dueDate ? relativeDate(task.dueDate) : 'Unscheduled';
    const when = task.dueTime ? ` · ${timeLabel(task.dueTime)}` : '';
    const repeat = task.repeat && task.repeat !== 'none' ? ` · ${task.repeat}` : '';
    return `<div class="task-row"><input class="task-check" type="checkbox" ${task.status === 'completed' ? 'checked' : ''} data-complete-task="${esc(task.id)}" aria-label="Complete ${esc(task.title)}"><div class="task-info"><div class="task-title ${task.status === 'completed' ? 'completed' : ''}">${esc(task.title)}</div><div class="task-meta">${esc(taskProjectName(task))} · ${due}${when}${repeat}</div></div><span class="priority ${esc(task.priority || 'medium')}">${esc((task.priority || 'medium').toUpperCase())}</span></div>`;
  }

  function renderTasks() {
    const tasks = sortedTasks([...state.tasks].filter((t) => currentTaskFilter === 'all' || (currentTaskFilter === 'open' ? t.status !== 'completed' : t.status === currentTaskFilter)));
    const options = `<option value="all" ${currentTaskFilter === 'all' ? 'selected' : ''}>All tasks</option><option value="open" ${currentTaskFilter === 'open' ? 'selected' : ''}>Open</option><option value="in_progress" ${currentTaskFilter === 'in_progress' ? 'selected' : ''}>In progress</option><option value="completed" ${currentTaskFilter === 'completed' ? 'selected' : ''}>Completed</option>`;
    return `${pageHeader('MAKE PROGRESS', 'Tasks', 'Every task has a place. Give important work a date and time in your planner.', '<button class="btn" data-page="planner">Open planner</button><button class="btn btn-primary" data-action="create-task">＋ New task</button>')}
      <div class="list-toolbar"><div class="search-box"><span>⌕</span><input id="taskSearch" placeholder="Find a task…" /></div><select class="filter-select" id="taskFilter">${options}</select></div>
      <div class="panel" id="taskListPanel">${tasks.length ? `<div class="task-list">${tasks.map((t) => `<div class="task-row"><input class="task-check" type="checkbox" ${t.status === 'completed' ? 'checked' : ''} data-complete-task="${esc(t.id)}" aria-label="Complete ${esc(t.title)}"><div class="task-info"><div class="task-title ${t.status === 'completed' ? 'completed' : ''}">${esc(t.title)}</div><div class="task-meta">${esc(t.description || 'No description')} · ${esc(state.projects.find((p) => p.id === t.projectId)?.title || 'Personal task')}${t.dueDate ? ` · ${dateLabel(t.dueDate)}${t.dueTime ? ` at ${timeLabel(t.dueTime)}` : ''}` : ' · Unscheduled'}${t.repeat && t.repeat !== 'none' ? ` · Repeats ${esc(t.repeat)}` : ''}</div></div><span class="priority ${esc(t.priority || 'medium')}">${esc((t.priority || 'medium').toUpperCase())}</span><button class="icon-button" data-edit-task="${esc(t.id)}" title="Edit task">···</button></div>`).join('')}</div>` : emptyState('☷', 'No tasks in this view', 'Create a task or schedule it in your planner.', 'Create task', 'data-action="create-task"')}</div>`;
  }

  function renderPlanner() {
    const selected = selectedPlannerDate || localDateISO();
    const start = startOfWeek(selected);
    const end = addDays(start, 6);
    const title = plannerView === 'month' ? monthLong(selected) : plannerView === 'week' ? `${dateLabel(start)} – ${dateLabel(end)}` : dateLong(selected);
    const views = ['day', 'week', 'month'];
    const toolbar = `<div class="planner-toolbar"><div class="planner-date-controls"><button class="icon-button" data-planner-nav="-1" aria-label="Previous period">‹</button><button class="btn btn-small" data-planner-nav="today">Today</button><button class="icon-button" data-planner-nav="1" aria-label="Next period">›</button><strong>${esc(title)}</strong></div><div class="planner-view-switch">${views.map((v) => `<button class="${plannerView === v ? 'active' : ''}" data-planner-view="${v}">${v[0].toUpperCase() + v.slice(1)}</button>`).join('')}</div></div>`;
    let content = '';
    if (plannerView === 'day') {
      const dayTasks = tasksForDate(selected);
      const open = dayTasks.filter((t) => t.status !== 'completed').length;
      content = `<div class="planner-day-summary"><div><span class="planner-summary-label">DAY PLAN</span><strong>${dayTasks.length} planned ${dayTasks.length === 1 ? 'task' : 'tasks'}</strong><small>${open} left to complete</small></div><button class="btn btn-primary btn-small" data-action="create-task" data-date="${selected}">＋ Add to this day</button></div>
        ${dayTasks.length ? `<div class="planner-day-list">${sortedTasks(dayTasks).map((t, index) => `<article class="planner-task ${t.status === 'completed' ? 'is-complete' : ''}" data-edit-task="${esc(t.id)}"><div class="planner-time-col"><strong>${t.dueTime ? timeLabel(t.dueTime) : 'Anytime'}</strong><span>${t.dueTime ? 'Scheduled' : 'Flexible'}</span></div><span class="planner-time-line"><i></i></span><div class="planner-task-copy"><div class="planner-task-heading"><strong>${esc(t.title)}</strong><span class="priority ${esc(t.priority || 'medium')}">${esc((t.priority || 'medium').toUpperCase())}</span></div><p>${esc(t.description || taskProjectName(t))}</p><div class="planner-task-foot">${t.repeat && t.repeat !== 'none' ? `<span>↻ ${esc(t.repeat)}</span>` : ''}${Number.isFinite(Number(t.reminderMinutes)) && t.reminderMinutes !== 'none' && t.dueTime ? `<span>◉ Reminder ${t.reminderMinutes === '0' ? 'at time' : `${t.reminderMinutes} min before`}</span>` : ''}</div></div><input class="task-check" type="checkbox" ${t.status === 'completed' ? 'checked' : ''} data-complete-task="${esc(t.id)}" aria-label="Complete ${esc(t.title)}"></article>`).join('')}</div>` : `<div class="planner-empty">${emptyState('◷', 'A clear page for today', 'Add tasks with dates and times to build a daily schedule.', 'Schedule a task', `data-action="create-task" data-date="${selected}"`)}</div>`}`;
    } else if (plannerView === 'week') {
      const week = Array.from({ length: 7 }, (_, i) => addDays(start, i));
      content = `<div class="week-board">${week.map((day) => { const dayTasks = tasksForDate(day); const isToday = day === localDateISO(); const isSelected = day === selected; return `<section class="week-column ${isToday ? 'is-today' : ''} ${isSelected ? 'is-selected' : ''}"><button class="week-column-head" data-planner-date="${day}"><span>${new Intl.DateTimeFormat(undefined, { weekday: 'short' }).format(parseLocalDate(day))}</span><strong>${parseLocalDate(day).getDate()}</strong><small>${dayTasks.length} ${dayTasks.length === 1 ? 'task' : 'tasks'}</small></button><div class="week-column-tasks">${dayTasks.length ? dayTasks.map((t) => `<button class="week-task-chip ${t.status === 'completed' ? 'is-complete' : ''}" data-edit-task="${esc(t.id)}"><small>${t.dueTime ? timeLabel(t.dueTime) : 'Anytime'}</small><strong>${esc(t.title)}</strong></button>`).join('') : `<span class="week-no-tasks">No tasks</span>`}<button class="week-add-task" data-action="create-task" data-date="${day}">＋ Add</button></div></section>`; }).join('')}</div>`;
    } else {
      const firstOfMonth = parseLocalDate(`${selected.slice(0, 7)}-01`);
      const offset = (firstOfMonth.getDay() + 6) % 7;
      const gridStart = addDays(localDateISO(firstOfMonth), -offset);
      const cells = Array.from({ length: 42 }, (_, i) => addDays(gridStart, i));
      content = `<div class="month-calendar"><div class="month-weekdays">${['Mon','Tue','Wed','Thu','Fri','Sat','Sun'].map((d) => `<span>${d}</span>`).join('')}</div><div class="month-grid">${cells.map((day) => { const ds = tasksForDate(day); const sameMonth = day.slice(0,7) === selected.slice(0,7); return `<button class="month-cell ${sameMonth ? '' : 'outside-month'} ${day === localDateISO() ? 'is-today' : ''} ${day === selected ? 'is-selected' : ''}" data-planner-date="${day}"><span class="month-cell-day">${parseLocalDate(day).getDate()}</span>${ds.slice(0,2).map((t) => `<span class="month-task ${t.status === 'completed' ? 'is-complete' : ''}">${esc(t.title)}</span>`).join('')}${ds.length > 2 ? `<span class="month-more">+${ds.length - 2} more</span>` : ''}</button>`; }).join('')}</div></div><div class="month-selection"><strong>${esc(dateLong(selected))}</strong><span>${tasksForDate(selected).length} scheduled tasks</span><button class="btn btn-small" data-planner-view="day">Open day</button><button class="btn btn-primary btn-small" data-action="create-task" data-date="${selected}">＋ Add task</button></div>`;
    }
    const unscheduled = state.tasks.filter((t) => !t.dueDate && t.status !== 'completed');
    return `${pageHeader('PLAN YOUR TIME', 'Planner', 'Plan your day, see the shape of your week and look ahead to the month.', '<button class="btn btn-primary" data-action="create-task" data-date="' + selected + '">＋ New task</button>')}${toolbar}<div class="planner-content">${content}</div>${unscheduled.length ? `<section class="planner-unscheduled"><div><strong>Unscheduled tasks</strong><span>${unscheduled.length} tasks still need a date.</span></div><div class="unscheduled-chips">${unscheduled.slice(0,5).map((t) => `<button class="unscheduled-chip" data-edit-task="${esc(t.id)}">${esc(t.title)} <span>↗</span></button>`).join('')}</div></section>` : ''}`;
  }

  function renderProjects() {
    const projects = [...state.projects].sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
    return `${pageHeader('YOUR WORK, IN ONE PLACE', 'Projects', 'Organise the larger things you are working towards.', '<button class="btn btn-primary" data-action="create-project">＋ New project</button>')}
      ${projects.length ? `<div class="cards-grid">${projects.map((p) => { const count = state.tasks.filter((t) => t.projectId === p.id).length; const pct = projectProgress(p.id); return `<article class="project-card"><div class="card-topline"><span class="status-pill ${p.status === 'completed' ? 'done' : 'active'}">${esc((p.status || 'active').replace('_', ' '))}</span><button class="icon-button" data-edit-project="${esc(p.id)}" title="Edit project">···</button></div><div class="card-title" style="margin-top:13px">${esc(p.title)}</div><div class="card-desc">${esc(p.description || 'A focused space for this piece of work.')}</div><div class="progress-track"><div class="progress-fill" style="width:${pct}%"></div></div><div class="card-footer" style="margin-top:9px"><span class="card-date">${count} ${count === 1 ? 'task' : 'tasks'} · ${pct}% complete</span><span class="card-date">${p.targetDate ? 'Due ' + dateLabel(p.targetDate) : ''}</span></div></article>`; }).join('')}</div>` : `<div class="empty-page">${emptyState('▤', 'Your projects start here', 'Create a project for a course, a personal goal, a side project or anything that needs multiple steps.', 'Create your first project', 'data-action="create-project"')}</div>`}`;
  }

  function renderGoals() {
    const goals = [...state.goals].sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
    return `${pageHeader('THE BIGGER PICTURE', 'Goals & direction', 'Keep your long-term ambitions connected to the work you do each day.', '<button class="btn btn-primary" data-action="create-goal">＋ New goal</button>')}
      ${goals.length ? `<div class="cards-grid">${goals.map((g) => { const related = state.projects.filter((p) => p.goalId === g.id); const pct = related.length ? Math.round(related.reduce((sum, p) => sum + projectProgress(p.id), 0) / related.length) : 0; return `<article class="goal-card"><div class="card-topline"><span class="goal-category">${esc(g.category || 'Personal')}</span><button class="icon-button" data-edit-goal="${esc(g.id)}" title="Edit goal">···</button></div><div class="card-title" style="margin-top:12px">${esc(g.title)}</div><div class="card-desc">${esc(g.description || 'A direction worth moving towards.')}</div><div class="goal-progress"><div class="goal-progress-label"><span>${related.length} connected ${related.length === 1 ? 'project' : 'projects'}</span><span>${pct}%</span></div><div class="progress-track"><div class="progress-fill" style="width:${pct}%"></div></div></div><div class="card-footer" style="margin-top:14px"><span class="status-pill ${g.status === 'completed' ? 'done' : 'active'}">${esc(g.status || 'active')}</span><span class="card-date">${g.targetDate ? 'Target ' + dateLabel(g.targetDate) : ''}</span></div></article>`; }).join('')}</div>` : `<div class="empty-page">${emptyState('◎', 'Start with a direction', 'Create a goal that matters to you. You can connect projects and milestones to it as you go.', 'Create your first goal', 'data-action="create-goal"')}</div>`}`;
  }

  function renderNotes() {
    const notes = [...state.notes].filter((n) => !n.archived).sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));
    if (!selectedNoteId || !notes.some((n) => n.id === selectedNoteId)) selectedNoteId = notes[0]?.id || null;
    const note = notes.find((n) => n.id === selectedNoteId);
    const list = notes.length ? notes.map((n) => `<button class="note-list-button ${n.id === selectedNoteId ? 'selected' : ''}" data-select-note="${esc(n.id)}"><span class="note-symbol">▧</span><span class="note-list-copy"><span class="note-list-name">${esc(n.title || 'Untitled note')}</span><span class="note-list-date">${dateLabel(n.updatedAt || n.createdAt)}</span></span></button>`).join('') : emptyState('▧', 'No notes yet', 'Start capturing the ideas you want to keep.', 'Create note', 'data-action="create-note"');
    const editor = note ? `<div class="note-editor"><input class="editor-title" id="noteTitle" value="${esc(note.title)}" placeholder="Untitled note" maxlength="160"/><textarea class="editor-content" id="noteContent" placeholder="Start writing…\n\nA thought, an idea, a useful insight. This space is yours.">${esc(note.content || '')}</textarea><div class="editor-footer"><span>Autosaves as you write · ${esc(note.folder || 'Personal notes')}</span><span class="tag-row"><button class="text-link" data-archive-note="${esc(note.id)}">Archive</button><button class="text-link" data-delete-note="${esc(note.id)}">Delete</button></span></div></div>` : `<div class="note-editor">${emptyState('✎', 'A blank page is a good start', 'Create a note to begin writing.')}</div>`;
    return `${pageHeader('THINK, CAPTURE, CONNECT', 'Notes & ideas', 'A quiet place for thoughts, working notes and things worth remembering.', '<button class="btn btn-primary" data-action="create-note">＋ New note</button>')}<div class="note-layout"><aside class="note-sidebar"><div class="note-nav-head"><span class="note-nav-title">ALL NOTES · ${notes.length}</span><button class="icon-button" data-action="create-note" title="New note">＋</button></div>${list}</aside>${editor}</div>`;
  }

  function renderComingSoon() {
    const config = { library: ['KNOWLEDGE, KEPT CLOSE', 'Knowledge library', 'A home for books, courses, articles and ideas you want to remember.', 'This module is planned for a later release.'], habits: ['BUILD CONSISTENCY', 'Habits & tracking', 'Track the small routines that support the person you are becoming.', 'Habit tracking is planned for a later release.'], reviews: ['PAUSE AND REFLECT', 'Reviews & reflection', 'Make time to notice what is working, what is not and what you are learning.', 'The reflection system is planned for a later release.'] }[currentPage];
    return `${pageHeader(config[0], config[1], config[2])}<div class="empty-page">${emptyState('✧', 'Coming in a later version', config[3])}</div>`;
  }

  function renderSettings() {
    const sections = [{ id: 'appearance', label: 'Appearance' }, { id: 'reminders', label: 'Reminders & startup' }, { id: 'data', label: 'Data & backups' }, { id: 'shortcuts', label: 'Keyboard shortcuts' }, { id: 'about', label: 'About' }];
    let body = '';
    if (settingsSection === 'appearance') body = `<h3 class="settings-section-title">Appearance</h3><p class="settings-section-copy">Choose a theme that feels comfortable. Your preference is saved on this device.</p><div class="setting-row"><div><div class="setting-name">Colour theme</div><div class="setting-description">Use a light, dark or system-matched appearance.</div></div><div class="segmented">${['light','dark','system'].map((t) => `<button class="${state.settings.theme === t ? 'active' : ''}" data-theme="${t}">${t[0].toUpperCase()+t.slice(1)}</button>`).join('')}</div></div><div class="setting-row"><div><div class="setting-name">Sidebar</div><div class="setting-description">Collapse the navigation to give your workspace more room.</div></div><button class="btn btn-small" data-action="toggle-sidebar">${state.settings.sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}</button></div>`;
    if (settingsSection === 'reminders') body = `<h3 class="settings-section-title">Stay on top of your day</h3><p class="settings-section-copy">Personal OS can stay quietly in the Windows system tray, start with your computer and remind you about the work you planned. Close the window to hide it; use the tray menu to quit completely.</p>
      <div class="setting-row"><div><div class="setting-name">Start Personal OS with Windows</div><div class="setting-description">Launch quietly when you sign in. The app will open in the background and appear in the system tray.</div></div><button class="btn btn-small ${state.settings.launchAtStartup ? 'btn-enabled' : ''}" data-action="toggle-autostart">${state.settings.launchAtStartup ? 'Enabled' : 'Enable'}</button></div>
      <div class="setting-row"><div><div class="setting-name">Daily agenda notification</div><div class="setting-description">Show a morning overview once per day when Personal OS starts, including your planned tasks for today.</div></div><button class="btn btn-small ${state.settings.dailyBriefingEnabled ? 'btn-enabled' : ''}" data-action="toggle-daily-briefing">${state.settings.dailyBriefingEnabled ? 'Enabled' : 'Enable'}</button></div>
      <div class="setting-row"><div><div class="setting-name">Task reminders</div><div class="setting-description">Allow individual tasks to notify you at the scheduled time or 5–60 minutes beforehand.</div></div><button class="btn btn-small ${state.settings.taskRemindersEnabled ? 'btn-enabled' : ''}" data-action="toggle-task-reminders">${state.settings.taskRemindersEnabled ? 'On · Turn off' : 'Turn on'}</button></div>
      <div class="setting-row"><div><div class="setting-name">Notification permission</div><div class="setting-description">Windows may ask you to allow notifications the first time you enable the daily agenda.</div></div><button class="btn btn-small" data-action="test-notification">Send test</button></div>
      <div class="reminder-footnote">For automatic startup reminders, install the desktop build and enable “Start Personal OS with Windows.” Browser preview notifications work only while the preview is open. Windows notifications require an installed desktop app.</div>`;
    if (settingsSection === 'data') body = `<h3 class="settings-section-title">Your data stays yours</h3><p class="settings-section-copy">Create a portable backup or restore a previous workspace. Your data is stored locally and no account is required.</p><div class="setting-row"><div><div class="setting-name">Create a backup</div><div class="setting-description">Export notes, tasks, projects, goals, schedules and settings to a JSON backup file.</div></div><button class="btn btn-primary btn-small" data-action="backup">Create backup</button></div><div class="setting-row"><div><div class="setting-name">Restore a backup</div><div class="setting-description">Replace the current workspace with the contents of a valid Personal OS backup.</div></div><button class="btn btn-small" data-action="restore">Choose backup</button></div><div class="setting-row"><div><div class="setting-name">Export notes as Markdown</div><div class="setting-description">Download your notes as individual Markdown files in one text bundle.</div></div><button class="btn btn-small" data-action="export-markdown">Export notes</button></div><div class="setting-row"><div><div class="setting-name">Storage location</div><div class="setting-description">${esc(adapter?.mode || 'Initialising…')}. The desktop build uses a local SQLite database.</div></div><span class="status-pill active">Local-first</span></div>`;
    if (settingsSection === 'shortcuts') body = `<h3 class="settings-section-title">Keyboard shortcuts</h3><p class="settings-section-copy">Move around and capture information without reaching for the mouse.</p>${[['Search anything','Ctrl / ⌘ + K'],['New note','Ctrl / ⌘ + N'],['New task','Ctrl / ⌘ + Shift + N'],['Quick capture','Ctrl / ⌘ + Shift + Space'],['New task of the day','Ctrl / ⌘ + Shift + D'],['Home','Ctrl / ⌘ + 1'],['Planner','Ctrl / ⌘ + 2'],['Tasks','Ctrl / ⌘ + 3'],['Projects','Ctrl / ⌘ + 4'],['Notes','Ctrl / ⌘ + 5'],['Settings','Ctrl / ⌘ + ,'],['Close dialog','Esc']].map(([a,b]) => `<div class="setting-row"><div class="setting-name">${a}</div><span class="tag">${b}</span></div>`).join('')}`;
    if (settingsSection === 'about') body = `<h3 class="settings-section-title">Personal OS</h3><p class="settings-section-copy">A private workspace for thinking, planning, learning and executing. Built for Puneet, stored on this device.</p><div class="setting-row"><div><div class="setting-name">Installed version</div><div class="setting-description">Your current Personal OS release</div></div><span class="tag">${APP_VERSION}</span></div><div class="setting-row"><div><div class="setting-name">Automatic update checks</div><div class="setting-description">Check for signed updates when Personal OS opens.</div></div><span class="status-pill active">${state.settings.autoUpdateChecks === false ? 'Off' : 'On'}</span></div><div class="setting-row"><div><div class="setting-name">Check for updates</div><div class="setting-description">${availableUpdate ? `Version ${esc(availableUpdate.version)} is ready to install.` : 'Look for a newer signed version of Personal OS.'}</div></div><button class="btn btn-small btn-primary" data-action="check-updates" ${updateCheckRunning ? 'disabled' : ''}>${updateCheckRunning ? 'Checking…' : 'Check now'}</button></div>${availableUpdate ? `<div class="setting-row"><div><div class="setting-name">Update available</div><div class="setting-description">Version ${esc(availableUpdate.version)}</div></div><button class="btn btn-small btn-primary" data-action="install-update">Download & install</button></div>` : ''}<div class="setting-row"><div><div class="setting-name">Build type</div><div class="setting-description">${buildTypeLabel()}</div></div><span class="status-pill active">Local-first</span></div><div class="setting-row"><div><div class="setting-name">Product philosophy</div><div class="setting-description">Less time organising your life. More time actually living it.</div></div></div>`;
    return `${pageHeader('MAKE IT YOURS', 'Settings', 'Control how Personal OS looks and how your information is stored.')}<div class="settings-layout"><aside class="settings-nav">${sections.map((s) => `<button class="${settingsSection === s.id ? 'active' : ''}" data-settings-section="${s.id}">${s.label}</button>`).join('')}</aside><section class="settings-panel">${body}</section></div>`;
  }

  function bindNoteEditor() {
    const title = $('noteTitle'), content = $('noteContent');
    if (!title || !content) return;
    const onChange = () => {
      const note = state.notes.find((n) => n.id === selectedNoteId); if (!note) return;
      note.title = title.value; note.content = content.value; note.updatedAt = now(); scheduleNoteSave({ ...note });
    };
    title.addEventListener('input', onChange); content.addEventListener('input', onChange);
    [title, content].forEach((field) => field.addEventListener('blur', () => {
      const note = state.notes.find((n) => n.id === selectedNoteId);
      if (!note) return;
      clearTimeout(editorSaveTimer);
      queueSave(() => adapter.saveItem('notes', { ...note }));
    }));
  }

  function openModal(title, eyebrow, html, onSubmit) {
    lastFocus = document.activeElement; $('modalTitle').textContent = title; $('modalEyebrow').textContent = eyebrow; $('modalBody').innerHTML = html; $('modalBackdrop').classList.remove('hidden');
    const first = $('modalBody').querySelector('input,textarea,select,button'); if (first) first.focus();
    const form = $('modalBody').querySelector('form');
    if (form) form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const submit = form.querySelector('button[type="submit"]');
      if (submit?.disabled) return;
      const stateBefore = JSON.parse(JSON.stringify(state));
      const noteBefore = selectedNoteId;
      if (submit) { submit.disabled = true; submit.textContent = 'Saving…'; }
      try {
        await onSubmit(new FormData(form));
      } catch (error) {
        for (const key of Object.keys(stateBefore)) state[key] = stateBefore[key];
        selectedNoteId = noteBefore;
        // Keep the form open so the user can retry; do not present a failed save as success.
        console.error('Form action failed:', error);
      } finally {
        if (submit && submit.isConnected) { submit.disabled = false; submit.textContent = 'Save'; }
      }
    });
  }
  function closeModal() { $('modalBackdrop').classList.add('hidden'); $('modalBody').innerHTML = ''; if (lastFocus && lastFocus.focus) lastFocus.focus(); }
  function modalActions() { return `<div class="modal-actions"><button type="button" class="btn" data-action="close-modal">Cancel</button><button type="submit" class="btn btn-primary">Save</button></div>`; }
  async function createNote() {
    const note = { id: id(), title: '', content: '', folder: 'Personal notes', tags: [], pinned: false, archived: false, createdAt: now(), updatedAt: now() };
    state.notes.unshift(note); selectedNoteId = note.id;
    try {
      await saveEntity('notes', note);
      setPage('notes');
      setTimeout(() => $('noteTitle')?.focus(), 20);
    } catch (_) {
      state.notes = state.notes.filter((item) => item.id !== note.id);
      selectedNoteId = null;
      render();
    }
  }
  function createTaskModal(task = null, defaults = {}) {
    const editing = !!task;
    const projects = state.projects.map((p) => `<option value="${esc(p.id)}" ${task?.projectId === p.id ? 'selected' : ''}>${esc(p.title)}</option>`).join('');
    const selectedDate = task?.dueDate || defaults.dueDate || '';
    const selectedTime = task?.dueTime || defaults.dueTime || '';
    const repeat = task?.repeat || 'none';
    const reminder = task?.reminderMinutes ?? '10';
    openModal(editing ? 'Edit task' : 'Plan a task', 'TASK & SCHEDULE', `<form>
      <div class="field-group"><label class="field-label" for="taskTitleInput">What needs to get done?</label><input class="field-input" id="taskTitleInput" name="title" required maxlength="180" placeholder="Give this task a clear name" value="${esc(task?.title || '')}" /></div>
      <div class="field-group"><label class="field-label">A little context <span class="optional-label">Optional</span></label><textarea class="field-textarea" name="description" placeholder="Add details, notes or the next step…">${esc(task?.description || '')}</textarea></div>
      <div class="form-row"><div class="field-group"><label class="field-label">Date</label><input class="field-input" type="date" name="dueDate" value="${esc(selectedDate)}" /></div><div class="field-group"><label class="field-label">Time <span class="optional-label">Optional</span></label><input class="field-input" type="time" name="dueTime" value="${esc(selectedTime)}" /></div></div>
      <div class="form-row"><div class="field-group"><label class="field-label">Repeat</label><select class="field-select" name="repeat"><option value="none" ${repeat === 'none' ? 'selected' : ''}>Does not repeat</option><option value="daily" ${repeat === 'daily' ? 'selected' : ''}>Every day</option><option value="weekly" ${repeat === 'weekly' ? 'selected' : ''}>Every week</option><option value="monthly" ${repeat === 'monthly' ? 'selected' : ''}>Every month</option></select></div><div class="field-group"><label class="field-label">Reminder</label><select class="field-select" name="reminderMinutes"><option value="none" ${reminder === 'none' ? 'selected' : ''}>No reminder</option><option value="0" ${String(reminder) === '0' ? 'selected' : ''}>At task time</option><option value="5" ${String(reminder) === '5' ? 'selected' : ''}>5 minutes before</option><option value="10" ${String(reminder) === '10' ? 'selected' : ''}>10 minutes before</option><option value="15" ${String(reminder) === '15' ? 'selected' : ''}>15 minutes before</option><option value="30" ${String(reminder) === '30' ? 'selected' : ''}>30 minutes before</option><option value="60" ${String(reminder) === '60' ? 'selected' : ''}>1 hour before</option></select></div></div>
      <div class="form-row"><div class="field-group"><label class="field-label">Priority</label><select class="field-select" name="priority"><option value="low" ${task?.priority === 'low' ? 'selected' : ''}>Low</option><option value="medium" ${!task || task.priority === 'medium' ? 'selected' : ''}>Medium</option><option value="high" ${task?.priority === 'high' ? 'selected' : ''}>High</option></select></div><div class="field-group"><label class="field-label">Status</label><select class="field-select" name="status"><option value="todo" ${!task || task.status === 'todo' ? 'selected' : ''}>To-do</option><option value="in_progress" ${task?.status === 'in_progress' ? 'selected' : ''}>In progress</option><option value="completed" ${task?.status === 'completed' ? 'selected' : ''}>Completed</option></select></div></div>
      <div class="field-group"><label class="field-label">Project <span class="optional-label">Optional</span></label><select class="field-select" name="projectId"><option value="">Personal task</option>${projects}</select></div>
      <label class="focus-checkbox"><input type="checkbox" name="isFocus" ${task?.isFocus || defaults.isFocus ? 'checked' : ''}><span><strong>Make this my task of the day</strong><small>Highlight this task on Puneet’s home dashboard.</small></span></label>
      ${editing ? `<div style="display:flex;justify-content:flex-start;margin:6px 0 10px"><button type="button" class="btn btn-small btn-danger" data-delete-item="tasks|${esc(task.id)}">Delete task</button></div>` : ''}${modalActions()}</form>`, async (data) => {
      const project = state.projects.find((p) => p.id === data.get('projectId'));
      const dueDate = data.get('dueDate') || '';
      const dueTime = data.get('dueTime') || '';
      const nextStatus = data.get('status');
      const nextRepeat = data.get('repeat') || 'none';
      if (nextRepeat !== 'none' && !dueDate) { toast('Choose a date for a repeating task.', 'error'); return; }
      const item = { ...(task || {}), id: task?.id || id(), title: String(data.get('title')).trim(), description: String(data.get('description') || '').trim(), dueDate, dueTime, repeat: nextRepeat, repeatAnchorDate: nextRepeat === 'monthly' ? (task?.dueDate === dueDate && task?.repeatAnchorDate ? task.repeatAnchorDate : dueDate) : '', reminderMinutes: data.get('reminderMinutes') || 'none', isFocus: data.get('isFocus') === 'on', priority: data.get('priority'), status: nextStatus, projectId: data.get('projectId') || '', projectName: project?.title || '', createdAt: task?.createdAt || now(), updatedAt: now() };
      if (!item.title) { toast('Please enter a task title.', 'error'); return; }
      if (item.isFocus && !item.dueDate) item.dueDate = localDateISO();
      if (item.isFocus) {
        for (const other of state.tasks.filter((t) => t.id !== item.id && t.dueDate === item.dueDate && t.isFocus)) { other.isFocus = false; other.updatedAt = now(); await saveEntity('tasks', { ...other }); }
      }
      const wasComplete = task?.status === 'completed';
      if (nextStatus === 'completed') item.completedAt = task?.completedAt || now(); else item.completedAt = '';
      if (task) state.tasks = state.tasks.map((t) => t.id === task.id ? item : t); else state.tasks.unshift(item);
      await saveEntity('tasks', item);
      // Ensure a newly created or edited task is visible even if the Tasks page was filtered.
      currentTaskFilter = 'all';
      if (!wasComplete && nextStatus === 'completed') await createNextRecurringTask(item);
      closeModal(); render(); toast(editing ? 'Task updated' : 'Task planned');
    });
  }

  function nextRecurringDate(task) {
    if (!task.dueDate || !task.repeat || task.repeat === 'none') return '';
    if (task.repeat === 'daily') return addDays(task.dueDate, 1);
    if (task.repeat === 'weekly') return addDays(task.dueDate, 7);
    if (task.repeat === 'monthly') {
      // Preserve the original day-of-month so Jan 31 -> Feb 28 -> Mar 31,
      // instead of permanently drifting to the 28th after a short month.
      const anchor = parseLocalDate(task.repeatAnchorDate || task.dueDate);
      const current = parseLocalDate(task.dueDate);
      const monthOffset = (current.getFullYear() - anchor.getFullYear()) * 12 + current.getMonth() - anchor.getMonth();
      return addMonths(task.repeatAnchorDate || task.dueDate, monthOffset + 1);
    }
    return '';
  }
  async function createNextRecurringTask(task) {
    const nextDate = nextRecurringDate(task);
    if (!nextDate) return;
    const next = { ...task, id: id(), seriesId: task.seriesId || task.id, repeatAnchorDate: task.repeat === 'monthly' ? (task.repeatAnchorDate || task.dueDate) : '', dueDate: nextDate, status: 'todo', completedAt: '', lastReminderKey: '', isFocus: false, createdAt: now(), updatedAt: now() };
    state.tasks.unshift(next);
    try { await saveEntity('tasks', next); }
    catch (error) {
      state.tasks = state.tasks.filter((item) => item.id !== next.id);
      throw error;
    }
  }

  function createProjectModal(project = null) {
    const editing = !!project;
    openModal(editing ? 'Edit project' : 'Create a project', 'PROJECT DETAILS', `<form><div class="field-group"><label class="field-label">Project name</label><input class="field-input" name="title" required maxlength="140" placeholder="Give this project a name" value="${esc(project?.title || '')}" /></div><div class="field-group"><label class="field-label">Description</label><textarea class="field-textarea" name="description" placeholder="What does this project involve?">${esc(project?.description || '')}</textarea></div><div class="form-row"><div class="field-group"><label class="field-label">Target date</label><input class="field-input" type="date" name="targetDate" value="${esc(project?.targetDate || '')}" /></div><div class="field-group"><label class="field-label">Status</label><select class="field-select" name="status"><option value="active" ${!project || project.status === 'active' ? 'selected' : ''}>Active</option><option value="on_hold" ${project?.status === 'on_hold' ? 'selected' : ''}>On hold</option><option value="completed" ${project?.status === 'completed' ? 'selected' : ''}>Completed</option></select></div></div><div class="field-group"><label class="field-label">Connect to a goal</label><select class="field-select" name="goalId"><option value="">No connected goal</option>${state.goals.map((g) => `<option value="${esc(g.id)}" ${project?.goalId === g.id ? 'selected' : ''}>${esc(g.title)}</option>`).join('')}</select></div>${editing ? `<div style="display:flex;justify-content:flex-start;margin:-2px 0 10px"><button type="button" class="btn btn-small btn-danger" data-delete-item="projects|${esc(project.id)}">Delete project</button></div>` : ''}${modalActions()}</form>`, async (data) => {
      const item = { ...(project || {}), id: project?.id || id(), title: String(data.get('title')).trim(), description: String(data.get('description') || '').trim(), targetDate: data.get('targetDate') || '', status: data.get('status'), goalId: data.get('goalId') || '', createdAt: project?.createdAt || now(), updatedAt: now() };
      if (!item.title) return;
      if (project) state.projects = state.projects.map((p) => p.id === project.id ? item : p); else state.projects.unshift(item);
      await saveEntity('projects', item); closeModal(); render(); toast(editing ? 'Project updated' : 'Project created');
    });
  }
  function createGoalModal(goal = null) {
    const editing = !!goal;
    openModal(editing ? 'Edit goal' : 'Create a goal', 'GOAL & DIRECTION', `<form><div class="field-group"><label class="field-label">Goal title</label><input class="field-input" name="title" required maxlength="140" placeholder="What do you want to work towards?" value="${esc(goal?.title || '')}" /></div><div class="field-group"><label class="field-label">Description</label><textarea class="field-textarea" name="description" placeholder="Why does this matter to you?">${esc(goal?.description || '')}</textarea></div><div class="form-row"><div class="field-group"><label class="field-label">Life area</label><select class="field-select" name="category">${['Career & finances','Health & fitness','Knowledge & development','Relationships & personal life','Other'].map((c) => `<option ${goal?.category === c ? 'selected' : ''}>${c}</option>`).join('')}</select></div><div class="field-group"><label class="field-label">Target date</label><input class="field-input" type="date" name="targetDate" value="${esc(goal?.targetDate || '')}" /></div></div><div class="field-group"><label class="field-label">Status</label><select class="field-select" name="status"><option value="active" ${!goal || goal.status === 'active' ? 'selected' : ''}>Active</option><option value="completed" ${goal?.status === 'completed' ? 'selected' : ''}>Completed</option><option value="paused" ${goal?.status === 'paused' ? 'selected' : ''}>Paused</option></select></div>${editing ? `<div style="display:flex;justify-content:flex-start;margin:-2px 0 10px"><button type="button" class="btn btn-small btn-danger" data-delete-item="goals|${esc(goal.id)}">Delete goal</button></div>` : ''}${modalActions()}</form>`, async (data) => {
      const item = { ...(goal || {}), id: goal?.id || id(), title: String(data.get('title')).trim(), description: String(data.get('description') || '').trim(), category: data.get('category'), targetDate: data.get('targetDate') || '', status: data.get('status'), createdAt: goal?.createdAt || now(), updatedAt: now() };
      if (!item.title) return;
      if (goal) state.goals = state.goals.map((g) => g.id === goal.id ? item : g); else state.goals.unshift(item);
      await saveEntity('goals', item); closeModal(); render(); toast(editing ? 'Goal updated' : 'Goal created');
    });
  }
  function quickCaptureModal() {
    openModal('Quick capture', 'GET IT OUT OF YOUR HEAD', `<form><div class="field-group"><label class="field-label">Capture a thought</label><textarea class="field-textarea" name="content" required autofocus placeholder="An idea, reminder, thing to look into…"></textarea></div><div class="form-row"><div class="field-group"><label class="field-label">Save as</label><select class="field-select" name="kind"><option value="note">Note</option><option value="task">Task</option></select></div></div>${modalActions()}</form>`, async (data) => {
      const content = String(data.get('content')).trim(); if (!content) { toast('Please enter something to capture.', 'error'); return; }
      if (data.get('kind') === 'task') { const item = { id: id(), title: content.split('\n')[0].slice(0, 180), description: content, status: 'todo', priority: 'medium', dueDate: '', projectId: '', projectName: '', createdAt: now(), updatedAt: now() }; state.tasks.unshift(item); await saveEntity('tasks', item); }
      else { const item = { id: id(), title: content.split('\n')[0].slice(0, 100) || 'Untitled note', content, folder: 'Quick capture', tags: [], archived: false, createdAt: now(), updatedAt: now() }; state.notes.unshift(item); selectedNoteId = item.id; await saveEntity('notes', item); }
      closeModal(); render(); toast('Captured and saved');
    });
  }

  function openSearch() {
    openModal('Search your workspace', 'FIND ANYTHING', `<div class="field-group"><input class="field-input" id="globalSearchInput" placeholder="Search notes, tasks, projects and goals…" /></div><div class="search-results" id="globalSearchResults">${renderSearchResults('')}</div><div class="field-help">Search is performed locally on this device.</div>`, async () => {});
    const input = $('globalSearchInput'); input.addEventListener('input', () => { $('globalSearchResults').innerHTML = renderSearchResults(input.value); }); input.focus();
  }
  function renderSearchResults(query) {
    const q = query.trim().toLowerCase(); if (!q) return `<div class="empty-state" style="padding:18px">Start typing to search your workspace.</div>`;
    const matches = [];
    for (const [kind, label] of [['notes','Note'],['tasks','Task'],['projects','Project'],['goals','Goal']]) {
      for (const item of state[kind].filter((entry) => kind !== 'notes' || !entry.archived)) {
        const hay = `${item.title || ''} ${item.content || ''} ${item.description || ''}`.toLowerCase();
        if (hay.includes(q)) matches.push({ kind, label, item });
      }
    }
    if (!matches.length) return `<div class="empty-state" style="padding:18px">No matches found.</div>`;
    return matches.slice(0, 12).map((m) => `<button class="search-result" data-search-open="${m.kind}" data-id="${esc(m.item.id)}"><span class="note-symbol">${m.label === 'Note' ? '▧' : m.label === 'Task' ? '☷' : m.label === 'Project' ? '▤' : '◎'}</span><span><strong>${esc(m.item.title || 'Untitled')}</strong><small>${m.label}</small></span></button>`).join('');
  }

  async function exportBackup() {
    const backup = await adapter.exportBackup(); const text = JSON.stringify(backup, null, 2); const name = `personal-os-backup-${new Date().toISOString().slice(0,10)}.json`;
    const tauri = window.__TAURI__;
    try {
      if (tauri?.dialog?.save && tauri?.fs?.writeTextFile) {
        const path = await tauri.dialog.save({ defaultPath: name, filters: [{ name: 'JSON backup', extensions: ['json'] }] });
        if (!path) return;
        await tauri.fs.writeTextFile(path, text); toast('Backup created successfully');
      } else {
        const blob = new Blob([text], { type: 'application/json' }); const url = URL.createObjectURL(blob); const a = document.createElement('a'); a.href = url; a.download = name; a.click(); URL.revokeObjectURL(url); toast('Backup downloaded');
      }
    } catch (e) { console.error(e); toast('Could not create backup', 'error'); }
  }
  function restoreBackup() { $('importFile').click(); }
  async function importBackupFile(file) {
    if (!file) return;
    try {
      const text = await file.text(); const backup = JSON.parse(text);
      if (backup.product !== 'Personal OS' || backup.formatVersion !== 1 || !backup.data) throw new Error('This file is not a supported Personal OS backup.');
      const ok = window.confirm('Restoring this backup will replace the current workspace. Create a backup of your current data first if you need it. Continue?');
      if (!ok) return;
      const data = backup.data;
      for (const kind of Object.keys(TABLES)) {
        if (!Array.isArray(data[kind])) throw new Error(`The backup is missing a valid ${kind} collection.`);
        if (data[kind].some((item) => !item || typeof item !== 'object' || typeof item.id !== 'string' || !item.id)) throw new Error(`The backup contains an invalid ${kind} record.`);
      }
      if (data.settings !== undefined && (typeof data.settings !== 'object' || data.settings === null || Array.isArray(data.settings))) throw new Error('The backup contains invalid settings.');
      data.settings = data.settings || state.settings;
      await adapter.replaceAll(data);
      for (const kind of Object.keys(TABLES)) state[kind] = data[kind] || [];
      state.settings = { ...state.settings, ...data.settings }; selectedNoteId = null; applyTheme(); render(); toast('Backup restored');
    } catch (e) { console.error(e); toast(e.message || 'Could not restore this backup', 'error'); }
    $('importFile').value = '';
  }
  function exportMarkdown() {
    const md = state.notes.filter((n) => !n.archived).map((n) => `# ${n.title || 'Untitled note'}\n\n${n.content || ''}\n\n---\n`).join('\n');
    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' }); const url = URL.createObjectURL(blob); const a = document.createElement('a'); a.href = url; a.download = 'personal-os-notes.md'; a.click(); URL.revokeObjectURL(url); toast('Notes exported as Markdown');
  }

  async function syncAutostartSetting() {
    const api = window.__TAURI__?.autostart;
    if (!api?.isEnabled) return;
    try {
      const enabled = await api.isEnabled();
      if (state.settings.launchAtStartup !== enabled) { state.settings.launchAtStartup = enabled; await adapter.saveSettings(); }
    } catch (error) { console.warn('Could not read Windows startup setting.', error); }
  }

  async function notificationPermission(request = false) {
    const nativeApi = window.__TAURI__?.notification;
    if (nativeApi?.isPermissionGranted) {
      let granted = await nativeApi.isPermissionGranted();
      if (!granted && request && nativeApi.requestPermission) granted = (await nativeApi.requestPermission()) === 'granted';
      return !!granted;
    }
    if (!('Notification' in window)) return false;
    if (Notification.permission === 'granted') return true;
    if (request && Notification.permission !== 'denied') return (await Notification.requestPermission()) === 'granted';
    return false;
  }

  async function sendDesktopNotification(title, body) {
    try {
      const nativeApi = window.__TAURI__?.notification;
      if (nativeApi?.sendNotification) {
        if (await notificationPermission(false)) { await nativeApi.sendNotification({ title, body }); return true; }
        return false;
      }
      if (await notificationPermission(false)) { new Notification(title, { body, icon: './icons/icon.png' }); return true; }
    } catch (error) { console.warn('Notification could not be sent.', error); }
    return false;
  }

  async function maybeSendDailyBriefing() {
    if (!state.settings.dailyBriefingEnabled) return;
    const today = localDateISO();
    if (state.settings.lastDailyBriefingDate === today) return;
    const planned = tasksForDate(today).filter((t) => t.status !== 'completed');
    const first = sortedTasks(planned)[0];
    const summary = planned.length
      ? `${planned.length} task${planned.length === 1 ? '' : 's'} planned today${first ? `. First up: ${first.title}` : ''}. Open Personal OS to see your plan.`
      : 'Your day is open. Take a moment to choose what matters today.';
    const sent = await sendDesktopNotification(`${formatGreeting()}, ${state.settings.ownerName || 'Puneet'}`, summary);
    if (sent) { state.settings.lastDailyBriefingDate = today; await saveSettings(); }
  }

  async function checkTaskReminders() {
    if (!state.settings.taskRemindersEnabled) return;
    const nowMs = Date.now();
    for (const task of state.tasks) {
      if (task.status === 'completed' || !task.dueDate || !task.dueTime || task.reminderMinutes === 'none' || task.reminderMinutes === undefined || task.reminderMinutes === null) continue;
      const dueAt = new Date(`${task.dueDate}T${task.dueTime}:00`).getTime();
      if (!Number.isFinite(dueAt)) continue;
      const lead = Number(task.reminderMinutes || 0);
      const reminderAt = dueAt - lead * 60000;
      const key = `${task.dueDate}T${task.dueTime}`;
      if (nowMs >= reminderAt && nowMs <= dueAt + 2 * 60000 && task.lastReminderKey !== key) {
        const sent = await sendDesktopNotification(`Puneet · ${task.title}`, `${lead ? `Starting in ${lead} minute${lead === 1 ? '' : 's'}.` : 'It is time to start.'} ${taskProjectName(task)}`);
        if (sent) { task.lastReminderKey = key; task.updatedAt = now(); await saveEntity('tasks', { ...task }); }
      }
    }
  }

  async function enableNotifications() {
    const granted = await notificationPermission(true);
    if (!granted) { toast('Notifications were not enabled. Check your system notification settings.', 'error'); return false; }
    state.settings.dailyBriefingEnabled = true;
    await saveSettings();
    state.settings.lastDailyBriefingDate = '';
    await maybeSendDailyBriefing();
    if (currentPage === 'settings') render();
    toast('Desktop notifications enabled');
    return true;
  }

  async function toggleAutostart() {
    const api = window.__TAURI__?.autostart;
    if (!api?.enable || !api?.disable) { toast('Start with Windows is available in the installed desktop app, not the browser preview.', 'error'); return; }
    try {
      const enabled = await api.isEnabled();
      if (enabled) await api.disable(); else await api.enable();
      state.settings.launchAtStartup = !enabled;
      await saveSettings();
      render();
      toast(state.settings.launchAtStartup ? 'Personal OS will start when you sign in.' : 'Automatic startup disabled.');
    } catch (error) { console.error(error); toast('Could not update the Windows startup setting.', 'error'); }
  }

  function bindGlobalEvents() {
    $('sidebar').addEventListener('click', (e) => { const item = e.target.closest('.nav-item[data-page]'); if (item) setPage(item.dataset.page); });
    $('pageContainer').addEventListener('click', async (e) => {
      const actionEl = e.target.closest('[data-action]'); if (actionEl) {
        const a = actionEl.dataset.action;
        if (a === 'create-note') createNote();
        if (a === 'create-task') createTaskModal(null, { dueDate: actionEl.dataset.date || '', isFocus: actionEl.dataset.focus === 'true' });
        if (a === 'create-project') createProjectModal();
        if (a === 'create-goal') createGoalModal();
        if (a === 'quick-capture') quickCaptureModal();
        if (a === 'backup') await exportBackup();
        if (a === 'check-updates') await checkForUpdates({ silent: false });
        if (a === 'install-update') await installAvailableUpdate();
        if (a === 'restore') restoreBackup();
        if (a === 'export-markdown') exportMarkdown();
        if (a === 'toggle-sidebar') { state.settings.sidebarCollapsed = !state.settings.sidebarCollapsed; applySidebar(); saveSettings(); render(); }
        if (a === 'toggle-autostart') await toggleAutostart();
        if (a === 'toggle-task-reminders') {
          if (state.settings.taskRemindersEnabled) { state.settings.taskRemindersEnabled = false; await saveSettings(); render(); toast('Task reminders disabled'); }
          else { const granted = await notificationPermission(true); if (!granted) { toast('Allow notifications in Windows settings to use task reminders.', 'error'); return; } state.settings.taskRemindersEnabled = true; await saveSettings(); render(); toast('Task reminders enabled'); }
        }
        if (a === 'toggle-daily-briefing') { if (state.settings.dailyBriefingEnabled) { state.settings.dailyBriefingEnabled = false; await saveSettings(); render(); toast('Daily agenda notifications disabled'); } else await enableNotifications(); }
        if (a === 'test-notification') { const granted = await notificationPermission(true); if (granted) { await sendDesktopNotification('Personal OS notifications are working', 'Puneet, your desktop reminders are ready.'); toast('Test notification sent'); } else toast('Notifications are not permitted by your system.', 'error'); }
        return;
      }
      const pageEl = e.target.closest('[data-page]'); if (pageEl) { setPage(pageEl.dataset.page); return; }
      const noteButton = e.target.closest('[data-select-note]'); if (noteButton) { selectedNoteId = noteButton.dataset.selectNote; render(); return; }
      const openNote = e.target.closest('[data-open-note]'); if (openNote) { selectedNoteId = openNote.dataset.openNote; setPage('notes'); return; }
      const plannerDate = e.target.closest('[data-planner-date]'); if (plannerDate) { selectedPlannerDate = plannerDate.dataset.plannerDate; currentPage = 'planner'; plannerView = 'day'; setPage('planner'); return; }
      const plannerViewButton = e.target.closest('[data-planner-view]'); if (plannerViewButton) { plannerView = plannerViewButton.dataset.plannerView; render(); return; }
      const plannerNav = e.target.closest('[data-planner-nav]'); if (plannerNav) { const direction = plannerNav.dataset.plannerNav; selectedPlannerDate = direction === 'today' ? localDateISO() : plannerView === 'month' ? addMonths(selectedPlannerDate, Number(direction)) : addDays(selectedPlannerDate, Number(direction) * (plannerView === 'week' ? 7 : 1)); render(); return; }
      const completeFocus = e.target.closest('[data-complete-focus]');
      if (completeFocus) {
        const task = state.tasks.find((t) => t.id === completeFocus.dataset.completeFocus);
        if (task && task.status !== 'completed') {
          const before = { ...task };
          task.status = 'completed'; task.completedAt = now(); task.updatedAt = now();
          try { await saveEntity('tasks', { ...task }); }
          catch (_) { Object.assign(task, before); render(); return; }
          try { await createNextRecurringTask(task); } catch (_) { /* The completed task remains saved; the failed next occurrence is removed. */ }
          render();
        }
        return;
      }
      const complete = e.target.closest('[data-complete-task]');
      if (complete) {
        const task = state.tasks.find((t) => t.id === complete.dataset.completeTask);
        if (task) {
          const before = { ...task };
          const wasComplete = task.status === 'completed';
          task.status = complete.checked ? 'completed' : 'todo'; task.completedAt = complete.checked ? now() : ''; task.updatedAt = now();
          try { await saveEntity('tasks', { ...task }); }
          catch (_) { Object.assign(task, before); render(); return; }
          if (!wasComplete && complete.checked) {
            try { await createNextRecurringTask(task); } catch (_) { /* The completed task remains saved; the failed next occurrence is removed. */ }
          }
          render();
        }
        return;
      }
      const editTask = e.target.closest('[data-edit-task]'); if (editTask) { const task = state.tasks.find((t) => t.id === editTask.dataset.editTask); if (task) createTaskModal(task); return; }
      const editProject = e.target.closest('[data-edit-project]'); if (editProject) { const p = state.projects.find((x) => x.id === editProject.dataset.editProject); if (p) createProjectModal(p); return; }
      const editGoal = e.target.closest('[data-edit-goal]'); if (editGoal) { const g = state.goals.find((x) => x.id === editGoal.dataset.editGoal); if (g) createGoalModal(g); return; }
      const archiveNote = e.target.closest('[data-archive-note]');
      if (archiveNote) {
        const n = state.notes.find((x) => x.id === archiveNote.dataset.archiveNote);
        if (n) {
          const before = { ...n }; n.archived = true; n.updatedAt = now();
          try { await saveEntity('notes', { ...n }); }
          catch (_) { Object.assign(n, before); render(); return; }
          selectedNoteId = null; render(); toast('Note archived');
        }
        return;
      }
      const deleteNote = e.target.closest('[data-delete-note]');
      if (deleteNote) {
        const itemId = deleteNote.dataset.deleteNote;
        if (window.confirm('Permanently delete this note?')) {
          const before = JSON.parse(JSON.stringify(state.notes));
          state.notes = state.notes.filter((n) => n.id !== itemId);
          try { await deleteEntity('notes', itemId); }
          catch (_) { state.notes = before; render(); return; }
          selectedNoteId = null; render(); toast('Note deleted');
        }
        return;
      }
      const deleteButton = e.target.closest('[data-delete-item]');
      if (deleteButton) {
        const [kind, itemId] = deleteButton.dataset.deleteItem.split('|');
        if (!window.confirm(`Permanently delete this ${kind.slice(0, -1)}?`)) return;
        const before = JSON.parse(JSON.stringify(state));
        try {
          state[kind] = state[kind].filter((x) => x.id !== itemId);
          if (kind === 'projects') {
            for (const t of state.tasks.filter((x) => x.projectId === itemId)) { t.projectId = ''; t.projectName = ''; await saveEntity('tasks', { ...t }); }
          }
          if (kind === 'goals') {
            for (const p of state.projects.filter((x) => x.goalId === itemId)) { p.goalId = ''; await saveEntity('projects', { ...p }); }
          }
          await deleteEntity(kind, itemId);
        } catch (_) {
          for (const key of Object.keys(before)) state[key] = before[key];
          render();
          return;
        }
        closeModal(); render(); toast('Deleted'); return;
      }
      const searchOpen = e.target.closest('[data-search-open]'); if (searchOpen) { const kind = searchOpen.dataset.searchOpen; const itemId = searchOpen.dataset.id; closeModal(); if (kind === 'notes') { selectedNoteId = itemId; setPage('notes'); } else if (kind === 'tasks') setPage('tasks'); else if (kind === 'projects') setPage('projects'); else if (kind === 'goals') setPage('goals'); return; }
    });
    $('pageContainer').addEventListener('change', (e) => { if (e.target.id === 'taskFilter') { currentTaskFilter = e.target.value; render(); } });
    $('pageContainer').addEventListener('input', (e) => {
      if (e.target.id === 'taskSearch') {
        const q = e.target.value.toLowerCase(); document.querySelectorAll('#taskListPanel .task-row').forEach((row) => row.classList.toggle('hidden', !row.textContent.toLowerCase().includes(q)));
      }
    });
    $('pageContainer').addEventListener('click', async (e) => { const theme = e.target.closest('[data-theme]'); if (theme) { state.settings.theme = theme.dataset.theme; applyTheme(); await saveSettings(); render(); } const section = e.target.closest('[data-settings-section]'); if (section) { settingsSection = section.dataset.settingsSection; render(); } });
    $('searchTrigger').addEventListener('click', openSearch);
    $('themeQuick').addEventListener('click', async () => { state.settings.theme = state.settings.theme === 'dark' ? 'light' : 'dark'; applyTheme(); await saveSettings(); if (currentPage === 'settings') render(); });
    $('sidebarToggle').addEventListener('click', async () => { state.settings.sidebarCollapsed = !state.settings.sidebarCollapsed; applySidebar(); await saveSettings(); });
    $('modalClose').addEventListener('click', closeModal);
    $('modalBackdrop').addEventListener('click', (e) => { if (e.target === $('modalBackdrop')) closeModal(); });
    $('modalBody').addEventListener('click', async (e) => {
      if (e.target.closest('[data-action="close-modal"]')) { closeModal(); return; }
      const searchResult = e.target.closest('[data-search-open]');
      if (searchResult) {
        const kind = searchResult.dataset.searchOpen;
        const itemId = searchResult.dataset.id;
        closeModal();
        if (kind === 'notes') { selectedNoteId = itemId; setPage('notes'); }
        else if (['tasks', 'projects', 'goals'].includes(kind)) setPage(kind);
        return;
      }
      const del = e.target.closest('[data-delete-item]');
      if (del) {
        const [kind, itemId] = del.dataset.deleteItem.split('|');
        if (!window.confirm(`Permanently delete this ${kind.slice(0, -1)}?`)) return;
        const before = JSON.parse(JSON.stringify(state));
        try {
          state[kind] = state[kind].filter((x) => x.id !== itemId);
          if (kind === 'projects') {
            for (const t of state.tasks.filter((x) => x.projectId === itemId)) { t.projectId = ''; t.projectName = ''; await saveEntity('tasks', { ...t }); }
          }
          if (kind === 'goals') {
            for (const p of state.projects.filter((x) => x.goalId === itemId)) { p.goalId = ''; await saveEntity('projects', { ...p }); }
          }
          await deleteEntity(kind, itemId);
        } catch (_) {
          for (const key of Object.keys(before)) state[key] = before[key];
          render();
          return;
        }
        closeModal(); render(); toast('Deleted');
      }
    });
    $('importFile').addEventListener('change', (e) => importBackupFile(e.target.files?.[0]));
  }
  function bindGlobalKeys() {
    document.addEventListener('keydown', (e) => {
      const mod = e.ctrlKey || e.metaKey;
      if (e.key === 'Escape' && !$('modalBackdrop').classList.contains('hidden')) { closeModal(); return; }
      if (mod && e.key.toLowerCase() === 'k') { e.preventDefault(); openSearch(); return; }
      if (mod && e.key.toLowerCase() === 'n' && !e.shiftKey) { e.preventDefault(); createNote(); return; }
      if (mod && e.shiftKey && e.key.toLowerCase() === 'n') { e.preventDefault(); createTaskModal(); return; }
      if (mod && e.shiftKey && e.code === 'Space') { e.preventDefault(); quickCaptureModal(); return; }
      if (mod && e.shiftKey && e.key.toLowerCase() === 'd') { e.preventDefault(); createTaskModal(null, { dueDate: localDateISO(), isFocus: true }); return; }
      if (mod && e.key === '1') { e.preventDefault(); setPage('home'); return; }
      if (mod && e.key === '2') { e.preventDefault(); setPage('planner'); return; }
      if (mod && e.key === '3') { e.preventDefault(); setPage('tasks'); return; }
      if (mod && e.key === '4') { e.preventDefault(); setPage('projects'); return; }
      if (mod && e.key === '5') { e.preventDefault(); setPage('notes'); return; }
      if (mod && e.key === ',') { e.preventDefault(); setPage('settings'); return; }
    });
  }

  function bindGlobalEventsOnce() {
    bindGlobalKeys();
    window.addEventListener('unhandledrejection', (event) => {
      // queueSave already gives the user a visible error; prevent a second browser-level failure.
      event.preventDefault();
      console.error('Background action failed:', event.reason);
    });
    window.addEventListener('pagehide', () => {
      clearTimeout(editorSaveTimer);
      const note = state.notes.find((n) => n.id === selectedNoteId);
      if (note && adapter) { adapter.saveItem('notes', { ...note }).catch(() => undefined); }
    });
  }
  init().then(() => {
    bindGlobalEventsOnce();
    if (state.settings.autoUpdateChecks !== false && window.__TAURI__) {
      setTimeout(() => checkForUpdates({ silent: true }), 12000);
    }
  });
})();
