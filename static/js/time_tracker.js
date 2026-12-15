// ====================================================================
// ⏱️ 网站各板块真实使用时长智能追踪与全景看板引擎 (防挂机 + SQLite 持久化)
// ====================================================================
const STUDY_MODULE_META = {
  test:          { label: '✍️ 实战听写 & 微读解', color: '#0071e3' },
  review:        { label: '📚 艾宾浩斯翻卡复习', color: '#2b8a3e' },
  listen:        { label: '🎧 连续泛听磨耳朵',   color: '#f59f00' },
  'en-mistakes': { label: '📕 AI 英/西错题本', color: '#c2255c' },
  grammar:       { label: '🧱 西/英语法闯关台', color: '#364fc7' },
  chemistry:     { label: '🧪 EJU 化学考点',     color: '#0b7285' },
  similar:       { label: '🧬 库内相似词对比',   color: '#5f3dc4' },
  oral:          { label: '🎙️ AI 口语盲练 & 挑刺', color: '#1d1d1f' },
  manage:        { label: '🗂️ 词库管理与录入',   color: '#0ca678' },
  graduated:     { label: '🏆 已掌握毕业库',     color: '#b76e00' }
};

let lastUserActivityTs = Date.now();
let pendingModuleSeconds = 0;
let currentTrackedModule = 'test';
let cachedTodayTotalSeconds = 0;
let cachedTimeStatsData = null;
let currentTimeStatsRange = 'today';

function getActiveStudyModuleKey() {
  const revCard = document.getElementById('review-card');
  return (revCard && revCard.style.display !== 'none') ? 'review' : (currentMode || 'test');
}

function formatDurationReadable(totalSec) {
  const s = Math.max(0, Math.floor(Number(totalSec) || 0));
  const hrs = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  const secs = String(s % 60).padStart(2, '0');
  return hrs > 0 ? `${hrs}h ${mins}m ${secs}s` : `${mins}m ${secs}s`;
}

function formatDurationShort(totalSec) {
  const s = Math.max(0, Math.floor(Number(totalSec) || 0));
  const hrs = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  if (hrs > 0) return `${hrs}小时${mins}分`;
  return mins > 0 ? `${mins}分钟` : `${s}秒`;
}

function flushStudyTimeLog(useBeacon = false) {
  if (pendingModuleSeconds <= 0) return;
  const payloadStr = JSON.stringify({
    module: currentTrackedModule,
    lang: currentLang || 'ja',
    seconds: pendingModuleSeconds
  });
  pendingModuleSeconds = 0;

  if (useBeacon && navigator.sendBeacon) {
    navigator.sendBeacon('/api/log_study_time', payloadStr);
    return;
  }
  fetch('/api/log_study_time', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: payloadStr
  })
    .then(r => r.json())
    .then(res => {
      if (typeof res?.today_total === 'number') {
        cachedTodayTotalSeconds = res.today_total;
        updateTopTimePillUI(true);
      }
    })
    .catch(() => {});
}

function updateTopTimePillUI(isActive) {
  const meta = STUDY_MODULE_META[getActiveStudyModuleKey()] || STUDY_MODULE_META.test;
  setText('top-today-time-txt', formatDurationReadable(cachedTodayTotalSeconds + pendingModuleSeconds));
  setText('top-cur-mod-txt', isActive ? `(${meta.label.replace(/^[^\s]+\s/, '')})` : '(⏸ 休息暂停中)');
  const dotEl = document.getElementById('time-dot-indicator');
  if (dotEl) dotEl.style.background = isActive ? '#34c759' : '#ff9500';
}

function initStudyTimeTracker() {
  ['mousedown', 'keydown', 'scroll', 'touchstart', 'click'].forEach(evt => {
    window.addEventListener(evt, () => { lastUserActivityTs = Date.now(); }, { passive: true });
  });
  currentTrackedModule = getActiveStudyModuleKey();

  fetch('/api/time_stats')
    .then(r => r.json())
    .then(res => {
      if (res?.status === 'ok') {
        cachedTimeStatsData = res;
        cachedTodayTotalSeconds = res.today_total || 0;
        updateTopTimePillUI(true);
      }
    })
    .catch(() => {});

  setInterval(() => {
    const nowMod = getActiveStudyModuleKey();
    if (nowMod !== currentTrackedModule) { flushStudyTimeLog(false); currentTrackedModule = nowMod; }
    const isContinuousListening = nowMod === 'listen' && listenQueue.length > 0 && !isListenPaused;
    const active = (document.visibilityState === 'visible' && Date.now() - lastUserActivityTs < 180000) || isContinuousListening;
    if (active) {
      pendingModuleSeconds += 1;
      updateTopTimePillUI(true);
      if (pendingModuleSeconds >= 15) flushStudyTimeLog(false);
    } else {
      updateTopTimePillUI(false);
    }
  }, 1000);

  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') flushStudyTimeLog(true); });
  window.addEventListener('beforeunload', () => flushStudyTimeLog(true));
}

function openTimeStatsModal() {
  flushStudyTimeLog(false);
  const overlay = document.getElementById('time-stats-modal-overlay');
  if (overlay) overlay.style.display = 'flex';
  fetch('/api/time_stats')
    .then(r => r.json())
    .then(res => {
      if (res?.status === 'ok') {
        cachedTimeStatsData = res;
        cachedTodayTotalSeconds = res.today_total || 0;
        renderTimeStatsModalContent();
      }
    })
    .catch(() => {});
}

function closeTimeStatsModal() {
  const overlay = document.getElementById('time-stats-modal-overlay');
  if (overlay) overlay.style.display = 'none';
}

function switchTimeStatsRange(rangeKey) {
  currentTimeStatsRange = rangeKey;
  ['today', 'week', 'all'].forEach(k => {
    const btn = document.getElementById('ts-tab-' + k);
    if (!btn) return;
    const active = k === rangeKey;
    btn.style.background = active ? '#0071e3' : '';
    btn.style.color = active ? '#fff' : '';
    btn.style.borderColor = active ? '#0071e3' : '';
  });
  renderTimeStatsModalContent();
}

function renderTimeStatsModalContent() {
  if (!cachedTimeStatsData) return;
  const d = cachedTimeStatsData;
  const fmtLangLine = obj => `🇪🇸 西语 ${formatDurationShort(obj?.es || 0)} · 🇯🇵 日语 ${formatDurationShort(obj?.ja || 0)} · 🇺🇸 英语 ${formatDurationShort(obj?.en || 0)}`;

  setText('ts-card-today', formatDurationReadable(d.today_total || 0));
  setText('ts-card-today-lang', fmtLangLine(d.today_by_lang));
  setText('ts-card-week', formatDurationReadable(d.week_total || 0));
  setText('ts-card-all', formatDurationReadable(d.all_total || 0));
  setText('ts-card-all-lang', fmtLangLine(d.all_by_lang));

  const modMap = d[`${currentTimeStatsRange}_by_module`] || {};
  const totalBase = d[`${currentTimeStatsRange}_total`] || 0;
  const curMod = getActiveStudyModuleKey();

  const barsBox = document.getElementById('ts-modules-bars');
  if (barsBox) {
    barsBox.innerHTML = Object.entries(STUDY_MODULE_META)
      .map(([key, meta]) => ({ key, ...meta, sec: Number(modMap[key] || 0) }))
      .sort((a, b) => b.sec - a.sec)
      .map(m => {
        const pct = totalBase > 0 ? Math.round((m.sec / totalBase) * 100) : 0;
        return `<div style="margin-bottom:10px;">
          <div style="display:flex; justify-content:space-between; align-items:center; font-size:13px; margin-bottom:4px;">
            <span style="font-weight:600; color:#1d1d1f;">${m.label}${m.key === curMod ? '<span style="font-size:10.5px; background:#ebfbee; color:#2b8a3e; padding:1px 6px; border-radius:6px; margin-left:6px;">当前所在</span>' : ''}</span>
            <span style="color:#495057; font-weight:700;">${formatDurationReadable(m.sec)} <span style="color:#86868b; font-weight:normal; font-size:12px;">(${pct}%)</span></span>
          </div>
          <div style="height:8px; background:#e9ecef; border-radius:6px; overflow:hidden;">
            <div style="height:100%; width:${Math.max(pct, m.sec > 0 ? 3 : 0)}%; background:${m.color}; border-radius:6px; transition:width 0.3s;"></div>
          </div>
        </div>`;
      }).join('');
  }

  const trendBox = document.getElementById('ts-daily-trend-list');
  if (trendBox) {
    const list = d.daily_trend || [];
    trendBox.innerHTML = list.length
      ? list.map(item => `<div style="background:#fff; border:1px solid #dee2e6; border-radius:8px; padding:6px 11px; font-size:12px; display:flex; align-items:center; gap:8px;"><span style="color:#86868b; font-weight:600;">${item.date.substring(5)}</span><strong style="color:#0071e3;">${formatDurationShort(item.seconds)}</strong></div>`).join('')
      : '<span style="font-size:12px; color:#86868b;">今日刚刚开启学习时长记录，保持每日打卡！</span>';
  }
}

// 页面初始化 & PWA 离线容器 & 网络状态监听
(function initLangRadio() {
  const saved = localStorage.getItem('xm_last_lang') || 'es';
  const radio = document.querySelector(`input[name="lang"][value="${saved}"]`);
  if (radio) radio.checked = true;
})();
setupImeGuards();
refresh();
initStudyTimeTracker();

if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  });
}
window.addEventListener('online', () => refresh());
window.addEventListener('offline', () => setOfflineIndicator(true, allWords.length));
