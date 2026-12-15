/* ====================================================================
 * 小米多语种智能备考台 · iPad 本地 IndexedDB 持久化存储引擎
 * 零服务器依赖，所有词库/错题/进度/配置永久存储在本地设备
 * ==================================================================== */
(function () {
  const DB_NAME = 'XiaomiVocabAppDB';
  const DB_VERSION = 1;
  const STORES = [
    'words', 'oral_messages', 'mistakes',
    'grammar_progress', 'chem_exams', 'chem_points',
    'study_time', 'meta'
  ];

  let _dbPromise = null;

  function openDB() {
    if (_dbPromise) return _dbPromise;
    _dbPromise = new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = e => {
        const db = e.target.result;
        const autoStores = ['words', 'oral_messages', 'mistakes', 'chem_exams', 'chem_points'];
        autoStores.forEach(s => {
          if (!db.objectStoreNames.contains(s)) db.createObjectStore(s, { keyPath: 'id', autoIncrement: true });
        });
        if (!db.objectStoreNames.contains('grammar_progress')) {
          db.createObjectStore('grammar_progress', { keyPath: 'level_id' });
        }
        if (!db.objectStoreNames.contains('study_time')) {
          db.createObjectStore('study_time', { keyPath: 'key' });
        }
        if (!db.objectStoreNames.contains('meta')) {
          db.createObjectStore('meta', { keyPath: 'key' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    return _dbPromise;
  }

  function txRun(storeName, mode, fn) {
    return openDB().then(db => new Promise((resolve, reject) => {
      const tx = db.transaction(storeName, mode);
      const store = tx.objectStore(storeName);
      const req = fn(store);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    }));
  }

  const getAll = s => txRun(s, 'readonly', st => st.getAll());
  const getOne = (s, k) => txRun(s, 'readonly', st => st.get(k));
  const putOne = (s, obj) => txRun(s, 'readwrite', st => st.put(obj));
  const addOne = (s, obj) => txRun(s, 'readwrite', st => st.add(obj));
  const delOne = (s, k) => txRun(s, 'readwrite', st => st.delete(k));
  const clearStore = s => txRun(s, 'readwrite', st => st.clear());

  function pad2(n) { return String(n).padStart(2, '0'); }
  function localDateStr(d = new Date()) {
    return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
  }
  function nowSqlStr(offsetDays = 0) {
    const d = new Date(Date.now() + offsetDays * 86400000);
    return `${localDateStr(d)} ${pad2(d.getHours())}:${pad2(d.getMinutes())}:${pad2(d.getSeconds())}`;
  }

  function makeTtsPath(word, lang) {
    return `audio/tts?lang=${encodeURIComponent(lang || 'es')}&text=${encodeURIComponent(word || '')}`;
  }

  async function getConfig() {
    const rec = await getOne('meta', 'app_config');
    return Object.assign({
      gemini_api_key: '',
      proxy_url: '',
      es_accent: 'es-ES',
      tts_rate: 0.95
    }, rec?.value || {});
  }

  async function saveConfig(patch) {
    const cur = await getConfig();
    const next = { ...cur };
    if (patch.gemini_api_key !== undefined) next.gemini_api_key = String(patch.gemini_api_key || '').trim();
    if (patch.proxy_url !== undefined) next.proxy_url = String(patch.proxy_url || '').trim();
    if (patch.es_accent !== undefined) next.es_accent = patch.es_accent || 'es-ES';
    if (patch.tts_rate !== undefined) next.tts_rate = Math.max(0.5, Math.min(1.5, Number(patch.tts_rate) || 0.95));
    await putOne('meta', { key: 'app_config', value: next });
    return next;
  }

  function maskKey(k) {
    if (!k) return '';
    if (k.length <= 8) return k.slice(0, 2) + '****';
    return k.slice(0, 6) + '••••' + k.slice(-4);
  }

  async function bumpTodayTestCount(lang) {
    const d = localDateStr();
    const k = `daily_tests_${d}_${lang}`;
    const rec = await getOne('meta', k);
    const val = (rec?.value || 0) + 1;
    await putOne('meta', { key: k, value: val });
    return val;
  }

  async function getTodayTestCount(lang) {
    const rec = await getOne('meta', `daily_tests_${localDateStr()}_${lang}`);
    return rec?.value || 0;
  }

  async function listWords({ lang = 'es', filter = 'all', graduated = 0, search = '' } = {}) {
    const all = await getAll('words');
    const now = nowSqlStr();
    const kw = (search || '').trim().toLowerCase();
    return all
      .filter(w => (w.lang || 'ja') === lang)
      .filter(w => (Number(w.is_graduated) || 0) === Number(graduated))
      .filter(w => {
        if (!kw) return true;
        return (w.word || '').toLowerCase().includes(kw)
          || (w.kana || '').toLowerCase().includes(kw)
          || (w.trans || '').toLowerCase().includes(kw)
          || (w.example || '').toLowerCase().includes(kw);
      })
      .filter(w => {
        if (filter === 'due_review') return !w.next_review_at || w.next_review_at <= now;
        if (filter === 'mistakes') return Number(w.is_mistake) === 1;
        if (filter === 'high_mistakes') return (w.mistake_count || 0) > 0;
        if (filter === 'mastered') return (w.proficiency_level || 0) >= 3;
        return true;
      })
      .sort((a, b) => (b.id || 0) - (a.id || 0))
      .map(w => ({
        ...w,
        path: w.path || makeTtsPath(w.word, w.lang)
      }));
  }

  async function getStats(lang = 'es') {
    const all = (await getAll('words')).filter(w => (w.lang || 'ja') === lang);
    const active = all.filter(w => !w.is_graduated);
    const grad = all.filter(w => w.is_graduated);
    const now = nowSqlStr();
    const due = active.filter(w => !w.next_review_at || w.next_review_at <= now).length;
    const totalTests = all.reduce((s, w) => s + (w.test_count || 0), 0);
    const totalMistakes = all.reduce((s, w) => s + (w.mistake_count || 0), 0);
    const accuracy = totalTests > 0 ? Math.max(0, Math.round(((totalTests - totalMistakes) / totalTests) * 100)) : 100;
    const gradRate = all.length > 0 ? Math.round((grad.length / all.length) * 100) : 0;
    const todayTests = await getTodayTestCount(lang);
    return {
      active_total: active.length,
      graduated_total: grad.length,
      graduated_rate: gradRate,
      due_reviews: due,
      accuracy,
      today_tests: todayTests
    };
  }

  async function findWordByText(word, lang) {
    const target = String(word || '').trim().toLowerCase();
    const all = await getAll('words');
    return all.find(w => (w.lang || 'ja') === lang && String(w.word || '').trim().toLowerCase() === target);
  }

  async function upsertWord(entry, skipExisting = false) {
    const lang = entry.lang || 'es';
    const word = String(entry.word || '').trim();
    if (!word) return { skipped: true, reason: 'empty' };
    const existing = await findWordByText(word, lang);
    if (existing) {
      if (skipExisting) return { skipped: true, id: existing.id };
      const updated = {
        ...existing,
        kana: entry.kana !== undefined && entry.kana !== '' ? entry.kana : existing.kana,
        trans: entry.trans !== undefined && entry.trans !== '' ? entry.trans : existing.trans,
        example: entry.example !== undefined && entry.example !== '' ? entry.example : existing.example,
        pitch_accent: entry.pitch_accent !== undefined ? entry.pitch_accent : existing.pitch_accent,
        is_mistake: entry.is_mistake ? 1 : existing.is_mistake,
        path: makeTtsPath(word, lang)
      };
      await putOne('words', updated);
      return { added: false, updated: true, id: updated.id, item: updated };
    }
    const obj = {
      word,
      kana: String(entry.kana || '').trim(),
      trans: String(entry.trans || '').trim() || '（待补充释义）',
      lang,
      path: makeTtsPath(word, lang),
      example: String(entry.example || '').trim(),
      pitch_accent: Number(entry.pitch_accent) || 0,
      is_mistake: entry.is_mistake ? 1 : 0,
      mistake_count: 0,
      test_count: 0,
      consecutive_correct: 0,
      proficiency_level: 0,
      accuracy: 100,
      is_graduated: 0,
      graduated_at: '',
      next_review_at: nowSqlStr(0),
      created_at: nowSqlStr(0)
    };
    const id = await addOne('words', obj);
    obj.id = id;
    return { added: true, id, item: obj };
  }

  async function recordTest(payload) {
    const id = Number(payload.id);
    const w = await getOne('words', id);
    if (!w) return { status: 'error', message: '词汇不存在' };
    const isCorrect = Number(payload.is_correct) === 1;
    const isOverride = !!payload.is_override;
    const intervals = [0, 1, 2, 4, 7, 15, 30];

    if (isOverride) {
      w.mistake_count = Math.max(0, (w.mistake_count || 0) - 1);
      w.consecutive_correct = (Number(payload.prev_consecutive) || 0) + 1;
      w.proficiency_level = Math.min(5, (Number(payload.prev_proficiency) || 0) + 1);
      w.is_mistake = w.consecutive_correct >= 3 ? 0 : (Number(payload.prev_is_mistake) || 0);
    } else if (isCorrect) {
      w.test_count = (w.test_count || 0) + 1;
      w.consecutive_correct = (w.consecutive_correct || 0) + 1;
      w.proficiency_level = Math.min(5, (w.proficiency_level || 0) + 1);
      if (w.consecutive_correct >= 3) w.is_mistake = 0;
      await bumpTodayTestCount(w.lang || 'es');
    } else {
      w.test_count = (w.test_count || 0) + 1;
      w.mistake_count = (w.mistake_count || 0) + 1;
      w.is_mistake = 1;
      w.consecutive_correct = 0;
      w.proficiency_level = Math.max(0, (w.proficiency_level || 0) - 1);
      await bumpTodayTestCount(w.lang || 'es');
    }

    const correctCnt = Math.max(0, (w.test_count || 1) - (w.mistake_count || 0));
    w.accuracy = Math.round((correctCnt / Math.max(1, w.test_count || 1)) * 100);
    w.next_review_at = nowSqlStr(isCorrect || isOverride ? (intervals[w.proficiency_level] || 1) : 0);

    let graduatedJustNow = false;
    if (!w.is_graduated && (w.consecutive_correct >= 3 || (w.accuracy >= 76 && (w.test_count || 0) >= 3))) {
      w.is_graduated = 1;
      w.graduated_at = nowSqlStr(0);
      graduatedJustNow = true;
    }
    await putOne('words', w);
    return {
      status: 'ok',
      word: w.word,
      test_count: w.test_count,
      mistake_count: w.mistake_count,
      consecutive_correct: w.consecutive_correct,
      is_mistake: w.is_mistake,
      accuracy: w.accuracy,
      is_graduated: w.is_graduated,
      graduated_just_now: graduatedJustNow
    };
  }

  async function quickRateCard(id, rate) {
    const w = await getOne('words', Number(id));
    if (!w) return { status: 'error' };
    const intervals = [0, 1, 2, 4, 7, 15, 30];
    if (rate === 'forget' || rate === 'forgot') {
      w.proficiency_level = 0;
      w.is_mistake = 1;
      w.mistake_count = (w.mistake_count || 0) + 1;
      w.consecutive_correct = 0;
      w.next_review_at = nowSqlStr(0);
    } else if (rate === 'vague' || rate === 'hard') {
      w.proficiency_level = Math.max(1, (w.proficiency_level || 0));
      w.next_review_at = nowSqlStr(1);
    } else {
      w.proficiency_level = Math.min(5, (w.proficiency_level || 0) + 1);
      w.consecutive_correct = (w.consecutive_correct || 0) + 1;
      w.next_review_at = nowSqlStr(intervals[w.proficiency_level] || 2);
    }
    w.test_count = (w.test_count || 0) + 1;
    await bumpTodayTestCount(w.lang || 'es');
    await putOne('words', w);
    return { status: 'ok', word: w };
  }

  async function logStudyTime({ module = 'test', lang = 'es', seconds = 0 }) {
    const sec = Math.max(0, Math.min(3600, Math.floor(Number(seconds) || 0)));
    const date = localDateStr();
    if (sec > 0) {
      const key = `${date}|${module}|${lang}`;
      const rec = await getOne('study_time', key);
      await putOne('study_time', {
        key, date, module, lang,
        seconds: (rec?.seconds || 0) + sec
      });
    }
    const all = await getAll('study_time');
    const todayTotal = all.filter(r => r.date === date).reduce((s, r) => s + (r.seconds || 0), 0);
    return { status: 'ok', today_total: todayTotal };
  }

  async function getTimeStats() {
    const all = await getAll('study_time');
    const today = localDateStr();
    const weekStart = localDateStr(new Date(Date.now() - 6 * 86400000));
    const trendStart = localDateStr(new Date(Date.now() - 13 * 86400000));

    const agg = rows => {
      const byMod = {}, byLang = { ja: 0, en: 0, es: 0 };
      let total = 0;
      rows.forEach(r => {
        const s = Number(r.seconds) || 0;
        total += s;
        byMod[r.module] = (byMod[r.module] || 0) + s;
        byLang[r.lang] = (byLang[r.lang] || 0) + s;
      });
      return { total, byMod, byLang };
    };

    const t = agg(all.filter(r => r.date === today));
    const w = agg(all.filter(r => r.date >= weekStart));
    const a = agg(all);

    const dayMap = {};
    all.filter(r => r.date >= trendStart).forEach(r => {
      dayMap[r.date] = (dayMap[r.date] || 0) + (r.seconds || 0);
    });
    const daily_trend = Object.keys(dayMap).sort().map(date => ({ date, seconds: dayMap[date] }));

    return {
      status: 'ok',
      today_total: t.total, today_by_module: t.byMod, today_by_lang: t.byLang,
      week_total: w.total, week_by_module: w.byMod, week_by_lang: w.byLang,
      all_total: a.total, all_by_module: a.byMod, all_by_lang: a.byLang,
      daily_trend
    };
  }

  const SPANISH_STARTER_WORDS = [
    { word: 'desarrollar', kana: 'v. /de.sa.ro.ˈʝaɾ/', trans: 'v. 发展；开发；培养', example: 'Queremos desarrollar un proyecto nuevo este año.' },
    { word: 'aprovechar', kana: 'v. /a.pɾo.βe.ˈtʃaɾ/', trans: 'v. 利用；把握机会', example: 'Debes aprovechar el tiempo libre para repasar.' },
    { word: 'imprescindible', kana: 'adj. /im.pɾes.θin.ˈdi.βle/', trans: 'adj. 必不可少的；至关重要的', example: 'Es imprescindible practicar la escucha todos los días.' },
    { word: 'sin embargo', kana: 'loc. conj.', trans: 'conj. 然而；不过', example: 'El examen fue difícil; sin embargo, sacó buena nota.' },
    { word: 'la costumbre', kana: 'f. /kos.ˈtum.bɾe/', trans: 'n.(阴) 习惯；风俗', example: 'En España es costumbre cenar bastante tarde.' },
    { word: 'mantener', kana: 'v. (不规则: mantengo)', trans: 'v. 保持；维持；赡养', example: 'Es importante mantener una actitud positiva.' },
    { word: 'cotidiano', kana: 'adj. /ko.ti.ˈðja.no/', trans: 'adj. 日常的；每天的', example: 'Me gusta leer noticias sobre la vida cotidiana.' },
    { word: 'el requisito', kana: 'm. /re.ki.ˈsi.to/', trans: 'n.(阳) 必要条件；要求', example: 'El certificado B2 es un requisito para el máster.' },
    { word: 'lograr', kana: 'v. /lo.ˈɣɾaɾ/', trans: 'v. 达成；成功做到', example: 'Con constancia lograrás hablar español con fluidez.' },
    { word: 'a pesar de', kana: 'loc. prep.', trans: 'prep. 尽管；虽然', example: 'Salimos a caminar a pesar de la lluvia.' }
  ];

  async function seedSpanishStarter() {
    let added = 0;
    for (const item of SPANISH_STARTER_WORDS) {
      const r = await upsertWord({ ...item, lang: 'es' }, true);
      if (r.added) added++;
    }
    return { status: 'ok', added, total: SPANISH_STARTER_WORDS.length };
  }

  async function exportAllBackup() {
    const dump = { app: 'XiaomiVocabApp-iPad', version: 1, exported_at: nowSqlStr(), stores: {} };
    for (const s of STORES) dump.stores[s] = await getAll(s);
    return dump;
  }

  async function importAllBackup(dump) {
    if (!dump || !dump.stores) throw new Error('无效的备份文件格式');
    let importedCount = 0;
    for (const s of STORES) {
      const arr = dump.stores[s];
      if (!Array.isArray(arr)) continue;
      await clearStore(s);
      for (const rec of arr) {
        await putOne(s, rec);
        importedCount++;
      }
    }
    return { status: 'ok', count: importedCount };
  }

  window.LocalDB = {
    openDB, getAll, getOne, putOne, addOne, delOne, clearStore,
    localDateStr, nowSqlStr, makeTtsPath,
    getConfig, saveConfig, maskKey,
    listWords, getStats, findWordByText, upsertWord,
    recordTest, quickRateCard,
    logStudyTime, getTimeStats,
    seedSpanishStarter, exportAllBackup, importAllBackup
  };
})();
