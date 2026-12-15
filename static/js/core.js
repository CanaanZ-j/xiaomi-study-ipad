let currentLang = localStorage.getItem('xm_last_lang') || 'es';
let allWords = [];
let selectedWordIds = new Set();

function insertSpanishChar(inputId, ch) {
  const el = document.getElementById(inputId);
  if (!el || el.disabled) return;
  const s = el.selectionStart ?? el.value.length;
  const e = el.selectionEnd ?? el.value.length;
  el.value = el.value.slice(0, s) + ch + el.value.slice(e);
  el.focus();
  try { el.setSelectionRange(s + ch.length, s + ch.length); } catch (_) {}
}

// 听写 / 泛听 / 艾宾浩斯复习共享状态
let testQueue = [], testIdx = 0, testAudio = null, testWaitingNext = false;
let listenQueue = [], listenIdx = 0, listenAudio = null, listenTimer = null, isListenPaused = false;
let reviewQueue = [], reviewIdx = 0, reviewAudio = null;
let currentMode = 'test';
let isAudioPreloading = false;

// 通用小工具
const setText = (id, val) => { const el = document.getElementById(id); if (el) el.innerText = val; };
const escJsStr = s => String(s || '').replace(/'/g, "\\'");

function fetchWithTimeout(url, options = {}, timeoutMs = 2000) {
  const controller = new AbortController();
  const id = setTimeout(() => controller.abort(), timeoutMs);
  return fetch(url, { ...options, signal: controller.signal }).finally(() => clearTimeout(id));
}

function filterCachedWords(cachedStr, kw = '', filter = 'all') {
  if (!cachedStr) return null;
  try {
    let list = JSON.parse(cachedStr);
    if (kw) {
      const lkw = kw.toLowerCase();
      list = list.filter(w =>
        (w.word || '').toLowerCase().includes(lkw) ||
        (w.kana || '').toLowerCase().includes(lkw) ||
        (w.trans || '').toLowerCase().includes(lkw)
      );
    }
    if (filter === 'mistakes') return list.filter(w => w.is_mistake === 1);
    if (filter === 'high_mistakes') return list.filter(w => (w.mistake_count || 0) > 0);
    if (filter === 'mastered') return list.filter(w => (w.proficiency_level || 0) >= 3);
    return list;
  } catch (e) {
    return null;
  }
}

// 全局快捷键（输入框内不拦截）
document.addEventListener('keydown', e => {
  if (['INPUT', 'TEXTAREA'].includes(e.target.tagName)) return;
  const isVisible = id => { const el = document.getElementById(id); return el && el.style.display !== 'none'; };
  const isReviewing = isVisible('review-card');
  const isTesting = isVisible('test-running');
  const key = e.key.toLowerCase();

  if (e.code === 'Space') {
    if (isReviewing) { e.preventDefault(); toggleReviewTrans(); }
    else if (listenQueue.length > 0) { e.preventDefault(); pauseListen(); }
  } else if (key === 'r') {
    if (isTesting) playTestAudio();
    else if (isReviewing) playReviewAudio();
  } else if (key === 'n' && isTesting) {
    skipTestWord();
  } else if (key === 'y' && isTesting && testWaitingNext) {
    if (typeof overrideLastWrongIfAny === 'function') overrideLastWrongIfAny();
  } else if (e.key === 'Enter' && isTesting && testWaitingNext) {
    testIdx++;
    loadTestQuestion();
  } else if (isReviewing) {
    const rateMap = { '1': 'forgot', '2': 'hard', '3': 'good' };
    if (rateMap[e.key]) rateWord(rateMap[e.key]);
  }
});

const ALL_MODES = ['test', 'listen', 'manage', 'graduated', 'similar', 'en-mistakes', 'grammar', 'chemistry', 'oral'];
const HIDE_TABLE_MODES = new Set(['graduated', 'oral', 'similar', 'en-mistakes', 'grammar', 'chemistry']);
const HIDE_DASH_MODES = new Set(['oral', 'en-mistakes', 'grammar', 'chemistry']);
const MODE_HANDLERS = {
  graduated: () => loadGraduatedList(),
  similar: () => loadSimilarGroupsPassive(true),
  'en-mistakes': () => loadEnglishMistakes(),
  grammar: () => initGrammarDojoMode(),
  chemistry: () => initChemistryMode(),
  oral: () => initOralMode()
};

function switchMode(mode) {
  currentMode = mode;
  const rc = document.getElementById('review-card');
  if (rc) rc.style.display = 'none';
  if (reviewAudio) reviewAudio.pause();

  const toggle = (id, show) => { const el = document.getElementById(id); if (el) el.style.display = show ? 'block' : 'none'; };
  toggle('active-table-card', !HIDE_TABLE_MODES.has(mode));
  toggle('review-dashboard', !HIDE_DASH_MODES.has(mode));

  ALL_MODES.forEach(m => {
    toggle(`mode-${m}`, m === mode);
    const tab = document.getElementById(`tab-${m}`);
    if (tab) tab.className = 'tab-btn' + (m === mode ? ' active' : '');
  });

  (MODE_HANDLERS[mode] || refresh)();
}

function applyStatsData(stats) {
  const goal = Math.max(1, Number(document.getElementById('daily-goal')?.value || localStorage.getItem('eju_daily_goal') || 20));
  const today = stats.today_tests || 0;
  const grad = stats.graduated_total || 0;
  const active = stats.active_total || 0;
  [
    ['due-count', stats.due_reviews || 0],
    ['active-count-txt', active],
    ['active-badge', active],
    ['graduated-count-txt', grad],
    ['graduated-badge', grad],
    ['grad-total-display', grad],
    ['graduated-rate-txt', `${stats.graduated_rate || 0}%`],
    ['daily-progress', `${today} / ${goal}`],
    ['study-summary', `累计正确率 ${stats.accuracy || 0}% · 今日复习 ${today} 词`]
  ].forEach(([id, val]) => setText(id, val));
}

document.addEventListener('change', e => {
  if (e.target?.id !== 'daily-goal') return;
  const goal = Math.max(1, Math.min(500, Number(e.target.value) || 20));
  e.target.value = goal;
  localStorage.setItem('eju_daily_goal', String(goal));
  refreshStatsBadges();
});

function setOfflineIndicator(isOffline, wordCount) {
  const badge = document.getElementById('offline-status-badge');
  const text = document.getElementById('offline-status-text');
  if (!badge || !text) return;
  const cfg = isOffline
    ? { bg: '#fff8e6', bd: '#ffd8a8', fg: '#b76e00', msg: `📱 iPad 纯离线模式运行中（当前语种 ${wordCount} 词 · 断网随时背词）` }
    : { bg: '#eaf5ea', bd: '#c8e6c9', fg: '#2e7d32', msg: `⚡️ iPad 本地独立库已就绪（当前语种 ${wordCount} 词 · 数据永久存于本机）` };
  badge.style.display = 'inline-flex';
  badge.style.background = cfg.bg;
  badge.style.borderColor = cfg.bd;
  badge.style.color = cfg.fg;
  if (badge.children[0]) badge.children[0].style.background = cfg.fg;
  text.innerText = cfg.msg;
}

function preloadAudioFiles(words) {
  // iPad 独立离线版使用系统原生离线 TTS 引擎，无需预下载音频文件
  if (!Array.isArray(words)) return;
  const realFiles = words.filter(w => w?.path && !String(w.path).includes('audio/tts'));
  if (!realFiles.length || isAudioPreloading || !('caches' in window)) return;
  isAudioPreloading = true;
  caches.open('eju-audio-v1').then(cache => {
    let i = 0;
    const next = () => {
      if (i >= realFiles.length) { isAudioPreloading = false; return; }
      const w = realFiles[i++];
      const url = './' + w.path.replace(/^\//, '');
      cache.match(url).then(hit => {
        if (hit) return setTimeout(next, 15);
        fetch(url).then(r => { if (r.ok) cache.put(url, r); }).catch(() => {}).finally(() => setTimeout(next, 50));
      });
    };
    next();
  }).catch(() => { isAudioPreloading = false; });
}

function refreshStatsBadges() {
  const cached = localStorage.getItem('eju_stats_cache_' + currentLang);
  if (cached) { try { applyStatsData(JSON.parse(cached)); } catch (e) {} }
  fetchWithTimeout(`/api/stats?lang=${currentLang}`, {}, 2000)
    .then(r => { if (!r.ok) throw new Error('Offline'); return r.json(); })
    .then(stats => {
      localStorage.setItem('eju_stats_cache_' + currentLang, JSON.stringify(stats));
      applyStatsData(stats);
    })
    .catch(() => {});
}

function applyWordsList(data) {
  allWords = data.map((d, i) => ({ ...d, displayIndex: i + 1 }));
  setText('listen-total-txt', `总计: ${allWords.length} 词`);
  const endIdxEl = document.getElementById('end-idx');
  if (endIdxEl) endIdxEl.value = Math.min(50, allWords.length);
  renderList();
  updateReadyCount();
}

function refresh() {
  const checked = document.querySelector('input[name="lang"]:checked');
  if (checked) currentLang = checked.value;
  localStorage.setItem('xm_last_lang', currentLang);
  syncLangUiTheme();
  if (typeof syncOralScenarioLabels === 'function') syncOralScenarioLabels();
  if (currentMode === 'grammar' && typeof gdSyncLangMode === 'function') gdSyncLangMode();
  if (currentMode === 'oral' && typeof loadOralHistoryAndStart === 'function') loadOralHistoryAndStart();
  if (currentMode === 'en-mistakes' && typeof loadEnglishMistakes === 'function') loadEnglishMistakes();
  const filter = document.getElementById('filter-type').value;
  const kw = document.getElementById('search-kw').value;
  const cachedStr = localStorage.getItem('eju_words_cache_' + currentLang);

  const fallbackOffline = () => {
    const list = filterCachedWords(cachedStr, kw, filter);
    if (list) { applyWordsList(list); setOfflineIndicator(true, list.length); }
  };
  if (allWords.length === 0) fallbackOffline();

  fetchWithTimeout(`/api/list?lang=${currentLang}&filter=${filter}&graduated=0&search=${encodeURIComponent(kw)}`, {}, 2000)
    .then(r => { if (!r.ok) throw new Error('Offline'); return r.json(); })
    .then(data => {
      if (!kw && filter === 'all') localStorage.setItem('eju_words_cache_' + currentLang, JSON.stringify(data));
      applyWordsList(data);
      setOfflineIndicator(false, data.length);
      preloadAudioFiles(data);
    })
    .catch(fallbackOffline);

  refreshStatsBadges();
  loadSimilarGroupsPassive(currentMode === 'similar');
  loadEnglishMistakesBadgeOnly();
}
