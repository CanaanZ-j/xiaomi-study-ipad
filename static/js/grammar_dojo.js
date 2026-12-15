// ====================================================================
// 🧱 TOEIC 语法底层闯关台交互引擎 (剥洋葱透视 + 错题回炉 + AI 无限变式)
// ====================================================================
const gdState = {
  inited: false,
  lang: 'es',
  progress: {},
  levelIdx: 0,
  queue: [],
  qPos: 0,
  answered: false,
  peelOn: false,
  lessonOpen: false,
  streak: 0,
  sessTotal: 0,
  sessCorrect: 0,
  revengeSet: new Set(),
  weakTagsThisRun: new Set(),
  aiLoading: false
};

function gdGetLevels() {
  return gdState.lang === 'es' ? (window.GRAMMAR_LEVELS_ES || []) : (window.GRAMMAR_LEVELS || []);
}

function gdSwitchLang(lang) {
  gdState.lang = lang === 'en' ? 'en' : 'es';
  gdSelectLevel(0, false);
}

function gdSyncLangMode() {
  const target = currentLang === 'en' ? 'en' : 'es';
  if (gdState.lang !== target) {
    gdState.lang = target;
    gdSelectLevel(0, false);
  }
}

function gdInjectStyles() {
  if (document.getElementById('gd-style-tag')) return;
  const css = `
    .gd-map { display:grid; grid-template-columns:repeat(auto-fit,minmax(160px,1fr)); gap:10px; margin-bottom:14px; }
    .gd-lvl-card { border:1.5px solid #dbe4ff; background:#fff; color:#1d1d1f !important; border-radius:12px; padding:11px 12px; cursor:pointer; transition:.15s; text-align:left; }
    .gd-lvl-card strong { color:#364fc7; }
    .gd-lvl-card:hover { transform:translateY(-1px); border-color:#4c6ef5; background:#f8faff; }
    .gd-lvl-card.active { border-color:#364fc7; background:linear-gradient(135deg,#edf2ff,#ffffff); box-shadow:0 4px 12px rgba(54,79,199,.12); }
    .gd-lvl-card.passed { border-color:#2f9e44; background:linear-gradient(135deg,#ebfbee,#ffffff); }
    .gd-lesson { background:#f8f9fa; border:1px solid #dee2e6; border-radius:12px; padding:12px 14px; margin-bottom:14px; }
    .gd-lesson-grid { display:grid; grid-template-columns:repeat(auto-fit,minmax(220px,1fr)); gap:10px; margin-top:10px; }
    .gd-lesson-item { background:#fff; border:1px solid #e9ecef; border-left:4px solid #364fc7; border-radius:8px; padding:9px 11px; font-size:13px; line-height:1.55; }
    .gd-stage { background:#fff; border:1.5px solid #dee2e6; border-radius:14px; padding:18px 20px; }
    .gd-sent-box { font-size:19px; line-height:1.7; font-weight:600; color:#1d1d1f; background:#f8fafc; border:1px solid #e2e8f0; border-radius:12px; padding:16px 18px; margin:12px 0 14px 0; }
    .gd-peel-on .gd-mod { color:#94a3b8; font-weight:400; text-decoration:line-through; font-size:0.9em; }
    .gd-peel-on .gd-subj { background:#dbeafe; color:#1e3a8a; padding:1px 6px; border-radius:6px; border-bottom:2px solid #2563eb; }
    .gd-peel-on .gd-sig { background:#fef3c7; color:#92400e; padding:1px 6px; border-radius:6px; border-bottom:2px solid #d97706; }
    .gd-opts { display:grid; grid-template-columns:1fr 1fr; gap:10px; margin-bottom:12px; }
    @media (max-width:640px) { .gd-opts { grid-template-columns:1fr; } }
    .gd-opt-btn { border:1.5px solid #cbd5e1; background:#fff; border-radius:10px; padding:13px 15px; font-size:15.5px; font-weight:600; text-align:left; cursor:pointer; transition:.12s; color:#1e293b; }
    .gd-opt-btn:hover:not(:disabled) { border-color:#364fc7; background:#f1f5ff; }
    .gd-opt-btn.ok { border-color:#2b8a3e; background:#ebfbee; color:#1b5e20; }
    .gd-opt-btn.err { border-color:#c92a2a; background:#fff5f5; color:#a61e4d; }
    .gd-fb { border-radius:12px; padding:13px 15px; margin-top:10px; font-size:14px; line-height:1.65; }
    .gd-fb.ok { background:#ebfbee; border:1px solid #8ce99a; color:#1b5e20; }
    .gd-fb.err { background:#fff5f5; border:1px solid #ffa8a8; color:#862e38; }
    .gd-pill { display:inline-flex; align-items:center; gap:4px; font-size:12px; font-weight:700; padding:3px 9px; border-radius:999px; }
  `;
  const st = document.createElement('style');
  st.id = 'gd-style-tag';
  st.textContent = css;
  document.head.appendChild(st);
}

async function initGrammarDojoMode() {
  gdInjectStyles();
  gdState.lang = currentLang === 'en' ? 'en' : 'es';
  if (!gdState.inited) {
    gdState.inited = true;
    gdBindKeyboard();
    await gdFetchProgress();
    gdSelectLevel(0, false);
  } else {
    await gdFetchProgress();
    gdSelectLevel(0, false);
  }
}

async function gdFetchProgress() {
  try {
    const r = await fetch('/api/grammar_progress');
    const data = await r.json();
    if (data?.status === 'ok' && data.progress) gdState.progress = data.progress;
  } catch (e) {}
  gdUpdateNavBadge();
}

function gdUpdateNavBadge() {
  const levels = gdGetLevels();
  const passedCnt = levels.filter(l => (gdState.progress[l.id]?.passed || 0) === 1).length;
  const el = document.getElementById('grammar-badge');
  if (el) el.innerText = `${passedCnt}/${levels.length}关`;
}
async function gdSaveProgress(levelId) {
  const p = gdState.progress[levelId] || { attempts: 0, correct: 0, best_streak: 0, passed: 0, weak_ids: [] };
  gdState.progress[levelId] = p;
  gdUpdateNavBadge();
  try {
    await fetch('/api/grammar_progress', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ level_id: levelId, ...p })
    });
  } catch (e) {}
}

function gdSelectLevel(idx, onlyWeak = false) {
  const levels = gdGetLevels();
  if (!levels[idx]) return;
  gdState.levelIdx = idx;
  const lvl = levels[idx];
  const prog = gdState.progress[lvl.id] || { weak_ids: [] };
  let pool = lvl.questions.map(q => ({ ...q }));
  if (onlyWeak && prog.weak_ids && prog.weak_ids.length > 0) {
    const wset = new Set(prog.weak_ids);
    const filtered = pool.filter(q => wset.has(q.id));
    if (filtered.length > 0) pool = filtered;
  }
  gdState.queue = pool;
  gdState.qPos = 0;
  gdState.answered = false;
  gdState.peelOn = false;
  gdState.streak = 0;
  gdState.sessTotal = 0;
  gdState.sessCorrect = 0;
  gdState.revengeSet = new Set();
  gdState.weakTagsThisRun = new Set();
  gdRenderAll();
}

function gdRenderAll() {
  const root = document.getElementById('grammar-dojo-root');
  const levels = gdGetLevels();
  if (!root || !levels.length) return;
  const lvl = levels[gdState.levelIdx] || levels[0];
  const prog = gdState.progress[lvl.id] || { attempts: 0, correct: 0, best_streak: 0, passed: 0, weak_ids: [] };

  const langBarHtml = `<div style="display:flex;gap:8px;margin-bottom:12px;flex-wrap:wrap;align-items:center;">
    <button class="pill-btn" style="padding:6px 14px;font-weight:700;${gdState.lang === 'es' ? 'background:#d9480f;color:#fff;border-color:#d9480f;' : ''}" onclick="gdSwitchLang('es')">🇪🇸 西语 DELE 5 大核心语法关</button>
    <button class="pill-btn" style="padding:6px 14px;font-weight:700;${gdState.lang === 'en' ? 'background:#364fc7;color:#fff;border-color:#364fc7;' : ''}" onclick="gdSwitchLang('en')">🇺🇸 英语 TOEIC 5 大底层语法关</button>
  </div>`;

  const mapHtml = levels.map((lv, i) => {
    const p = gdState.progress[lv.id] || {};
    const acc = p.attempts ? Math.round((p.correct / p.attempts) * 100) : 0;
    const cls = `gd-lvl-card ${i === gdState.levelIdx ? 'active' : ''} ${p.passed ? 'passed' : ''}`;
    const stTag = p.passed ? '<span style="color:#2b8a3e;font-weight:800;">✅ 已通关</span>' : '<span style="color:#868e96;">未通关</span>';
    const weakCnt = (p.weak_ids || []).length;
    return `<button class="${cls}" onclick="gdSelectLevel(${i}, false)">
      <div style="display:flex;justify-content:space-between;font-size:12px;margin-bottom:3px;"><strong>${lv.badge}</strong>${stTag}</div>
      <div style="font-size:13.5px;font-weight:800;color:#1d1d1f;margin-bottom:4px;">${lv.title.split('（')[0]}</div>
      <div style="font-size:11.5px;color:#495057;">正确率 ${acc}% · 连胜 ${p.best_streak || 0}${weakCnt ? ` · <span style="color:#c92a2a;">错${weakCnt}</span>` : ''}</div>
    </button>`;
  }).join('');

  const lessonHtml = gdState.lessonOpen ? `<div class="gd-lesson-grid">${lvl.lesson.map(it =>
    `<div class="gd-lesson-item"><div style="font-size:11px;font-weight:800;color:#364fc7;">${it.k}</div><div style="font-weight:800;color:#1d1d1f;margin:2px 0 4px 0;">${it.t}</div><div style="color:#495057;">${it.d}</div></div>`
  ).join('')}</div>` : '';

  const weakCount = (prog.weak_ids || []).length;
  root.innerHTML = `
    ${langBarHtml}
    <div class="gd-map">${mapHtml}</div>
    <div class="gd-lesson">
      <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;">
        <div><strong style="font-size:15px;color:#1d1d1f;">📖 ${lvl.badge}：${lvl.title}</strong> <span style="font-size:12.5px;color:#64748b;">— ${lvl.subtitle}</span></div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">
          <button class="btn-secondary" style="font-size:12px;padding:5px 11px;" onclick="gdToggleLesson()">${gdState.lessonOpen ? '收起图解 ▲' : '展开 2 分钟大白话图解 ▼'}</button>
          ${weakCount ? `<button class="pill-btn" style="font-size:12px;padding:5px 11px;background:#fff5f5;color:#c92a2a;border-color:#ffa8a8;" onclick="gdSelectLevel(${gdState.levelIdx}, true)">🎯 专刷本关错题 (${weakCount}题)</button>` : ''}
          <button class="pill-btn" style="font-size:12px;padding:5px 11px;background:#eef2ff;color:#364fc7;border-color:#bac8ff;font-weight:700;" onclick="gdGenAiDrill()" ${gdState.aiLoading ? 'disabled' : ''}>${gdState.aiLoading ? '⏳ AI 正在现场出 5 道新题...' : '🤖 AI 现场出 5 道同类新题'}</button>
        </div>
      </div>
      ${lessonHtml}
    </div>
    <div id="gd-stage-box" class="gd-stage"></div>
  `;
  gdRenderQuestion();
}
function gdRenderQuestion() {
  const box = document.getElementById('gd-stage-box');
  if (!box) return;
  const levels = gdGetLevels();
  const lvl = levels[gdState.levelIdx];
  if (gdState.qPos >= gdState.queue.length) {
    const acc = gdState.sessTotal ? Math.round((gdState.sessCorrect / gdState.sessTotal) * 100) : 0;
    const isPass = acc >= 85 && gdState.revengeSet.size === 0;
    if (isPass) {
      const p = gdState.progress[lvl.id] || { attempts: 0, correct: 0, best_streak: 0, passed: 0, weak_ids: [] };
      p.passed = 1;
      gdSaveProgress(lvl.id);
  const streakEl = document.getElementById('gd-streak-txt');
  if (streakEl) streakEl.textContent = `🔥 连胜: ${gdState.streak}`;
    }
    box.innerHTML = `<div style="text-align:center;padding:24px 12px;">
      <div style="font-size:38px;margin-bottom:8px;">${isPass ? '🏆' : '💪'}</div>
      <h3 style="margin:0 0 8px 0;color:#1d1d1f;">${isPass ? `恭喜通关 ${lvl.badge}！底层逻辑已焊死！` : `${lvl.badge} 本轮完成（正确率 ${acc}%，达到 85% 即可通关）`}</h3>
      <p style="color:#495057;font-size:14px;margin-bottom:16px;">本轮共答 ${gdState.sessTotal} 题，答对 ${gdState.sessCorrect} 题，最高连胜 ${gdState.streak} 题。</p>
      <div style="display:flex;justify-content:center;gap:10px;flex-wrap:wrap;">
        <button class="btn-primary" onclick="gdSelectLevel(${gdState.levelIdx}, false)">🔄 再刷一轮巩固</button>
        <button class="pill-btn" style="background:#eef2ff;color:#364fc7;border-color:#bac8ff;font-weight:700;padding:8px 16px;" onclick="gdGenAiDrill()">🤖 AI 现场出 5 道新变式题</button>
        ${gdState.levelIdx + 1 < levels.length ? `<button class="btn-secondary" onclick="gdSelectLevel(${gdState.levelIdx + 1}, false)">➡️ 进入下一关</button>` : ''}
      </div>
    </div>`;
    return;
  }

  const item = gdState.queue[gdState.qPos];
  const isRev = item._isRevenge;
  const tierColor = item.tier === '基础' ? '#2b8a3e' : (item.tier === '进阶' ? '#e67700' : '#c92a2a');
  const sentHtml = gdState.peelOn ? (item.peel || item.q) : item.q;
  const optsHtml = item.opts.map((opt, idx) => {
    const letter = ['A', 'B', 'C', 'D'][idx];
    return `<button class="gd-opt-btn" id="gd-opt-${letter}" onclick="gdPick('${letter}')">${opt}</button>`;
  }).join('');

  box.innerHTML = `
    <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;">
      <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">
        <span class="gd-pill" style="background:#edf2ff;color:#364fc7;">第 ${gdState.qPos + 1} / ${gdState.queue.length} 题</span>
        <span class="gd-pill" style="background:${tierColor}18;color:${tierColor};">${item.tier}</span>
        ${isRev ? '<span class="gd-pill" style="background:#fff5f5;color:#c92a2a;">🔁 错题回炉复仇</span>' : ''}
      </div>
      <div style="display:flex;align-items:center;gap:10px;font-size:13px;">
        <span id="gd-streak-txt" style="font-weight:700;color:#e67700;">🔥 连胜: ${gdState.streak}</span>
        ${gdState.revengeSet.size ? `<span style="font-weight:700;color:#c92a2a;">🔁 待复仇: ${gdState.revengeSet.size}</span>` : ''}
        <button class="pill-btn" style="font-size:12px;padding:4px 10px;background:${gdState.peelOn ? '#fef3c7' : '#f8f9fa'};color:${gdState.peelOn ? '#92400e' : '#495057'};border-color:${gdState.peelOn ? '#f59f00' : '#ced4da'};font-weight:700;" onclick="gdTogglePeel()">🧅 ${gdState.peelOn ? '已开启剥洋葱透视' : '剥洋葱透视 [H]'}</button>
      </div>
    </div>
    <div class="gd-sent-box ${gdState.peelOn ? 'gd-peel-on' : ''}" id="gd-sent-display">${sentHtml}</div>
    ${gdState.peelOn ? '<div style="font-size:12px;color:#64748b;margin:-8px 0 12px 2px;">图例：<span style="background:#dbeafe;color:#1e3a8a;padding:1px 5px;border-radius:4px;">蓝底=真正主语</span> · <span style="text-decoration:line-through;color:#94a3b8;">灰删除线=干扰修饰语</span> · <span style="background:#fef3c7;color:#92400e;padding:1px 5px;border-radius:4px;">黄底=破题信号词</span></div>' : ''}
    <div class="gd-opts">${optsHtml}</div>
    <div id="gd-feedback-slot"></div>
  `;
}

function gdToggleLesson() { gdState.lessonOpen = !gdState.lessonOpen; gdRenderAll(); }
function gdTogglePeel() {
  gdState.peelOn = !gdState.peelOn;
  if (!gdState.answered) { gdRenderQuestion(); return; }
  const el = document.getElementById('gd-sent-display');
  const item = gdState.queue[gdState.qPos];
  if (el && item) {
    el.className = 'gd-sent-box' + (gdState.peelOn ? ' gd-peel-on' : '');
    el.innerHTML = gdState.peelOn ? (item.peel || item.q) : item.q;
  }
}
function gdPick(letter) {
  if (gdState.answered) return;
  const item = gdState.queue[gdState.qPos];
  if (!item) return;
  gdState.answered = true;
  gdState.sessTotal++;
  const lvl = gdGetLevels()[gdState.levelIdx];
  const prog = gdState.progress[lvl.id] || { attempts: 0, correct: 0, best_streak: 0, passed: 0, weak_ids: [] };
  prog.attempts = (prog.attempts || 0) + 1;
  const isOk = letter === item.ans;

  ['A', 'B', 'C', 'D'].forEach(L => {
    const b = document.getElementById(`gd-opt-${L}`);
    if (!b) return;
    b.disabled = true;
    if (L === item.ans) b.classList.add('ok');
    else if (L === letter && !isOk) b.classList.add('err');
  });

  // 答完自动展示剥洋葱骨架，让你亲眼看清结构
  const sentEl = document.getElementById('gd-sent-display');
  if (sentEl && item.peel) {
    sentEl.className = 'gd-sent-box gd-peel-on';
    sentEl.innerHTML = item.peel;
  }

  if (isOk) {
    gdState.sessCorrect++;
    gdState.streak++;
    prog.correct = (prog.correct || 0) + 1;
    prog.best_streak = Math.max(prog.best_streak || 0, gdState.streak);
    if (item._isRevenge) gdState.revengeSet.delete(item.id);
    prog.weak_ids = (prog.weak_ids || []).filter(id => id !== item.id);
  } else {
    gdState.streak = 0;
    gdState.weakTagsThisRun.add(item.tag);
    if (!item.id.startsWith('AI-')) {
      prog.weak_ids = Array.from(new Set([...(prog.weak_ids || []), item.id]));
    }
    if (!gdState.revengeSet.has(item.id)) {
      gdState.revengeSet.add(item.id);
      const insertAt = Math.min(gdState.qPos + 3, gdState.queue.length);
      gdState.queue.splice(insertAt, 0, { ...item, _isRevenge: true });
    }
  }
  gdSaveProgress(lvl.id);
  const streakEl = document.getElementById('gd-streak-txt');
  if (streakEl) streakEl.textContent = `🔥 连胜: ${gdState.streak}`;

  const fb = document.getElementById('gd-feedback-slot');
  if (fb) {
    fb.innerHTML = `<div class="gd-fb ${isOk ? 'ok' : 'err'}">
      <div style="font-weight:800;margin-bottom:4px;">${isOk ? '✅ 答对了！骨架抓得非常准！' : `❌ 选错了（正解 ${item.ans}）— 已自动加入「2 题后回炉复仇队列」`} <span class="gd-pill" style="background:rgba(0,0,0,.07);color:inherit;margin-left:4px;">考点：${item.tag}</span></div>
      <div><strong>🧠 大白话拆解：</strong>${item.why}</div>
      <div style="margin-top:4px;font-size:13px;opacity:.9;"><strong>译文：</strong>${item.cn}</div>
      <div style="margin-top:10px;text-align:right;">
        <button class="btn-primary" style="padding:7px 18px;font-size:14px;" onclick="gdNext()">下一题 [Enter] →</button>
      </div>
    </div>`;
  }
}

function gdNext() {
  if (!gdState.answered) return;
  gdState.qPos++;
  gdState.answered = false;
  gdState.peelOn = false;
  if (gdState.qPos >= gdState.queue.length) gdRenderAll();
  else gdRenderQuestion();
}

async function gdGenAiDrill() {
  if (gdState.aiLoading) return;
  const lvl = gdGetLevels()[gdState.levelIdx];
  gdState.aiLoading = true;
  gdRenderAll();
  try {
    const r = await fetch('/api/grammar_ai_drill', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        lang: gdState.lang,
        level_title: lvl.title,
        focus_desc: lvl.focusDesc,
        weak_tags: Array.from(gdState.weakTagsThisRun)
      })
    });
    const data = await r.json();
    if (data?.status === 'ok' && Array.isArray(data.questions) && data.questions.length > 0) {
      const fresh = data.questions.map((q, i) => ({ ...q, id: `AI-${lvl.id}-${Date.now()}-${i}` }));
      gdState.queue = fresh;
      gdState.qPos = 0;
      gdState.answered = false;
      gdState.peelOn = false;
    } else {
      alert(data?.message || 'AI 出题暂时失败，请稍后重试');
    }
  } catch (e) {
    alert('请求 AI 出题出错：' + e.message);
  } finally {
    gdState.aiLoading = false;
    gdRenderAll();
  }
}

function gdBindKeyboard() {
  document.addEventListener('keydown', e => {
    if (currentMode !== 'grammar') return;
    if (['INPUT', 'TEXTAREA'].includes(e.target.tagName)) return;
    const k = e.key.toLowerCase();
    const map = { a: 'A', b: 'B', c: 'C', d: 'D', '1': 'A', '2': 'B', '3': 'C', '4': 'D' };
    if (map[k] && !gdState.answered) { e.preventDefault(); gdPick(map[k]); }
    else if (k === 'h') { e.preventDefault(); gdTogglePeel(); }
    else if (e.key === 'Enter' && gdState.answered) { e.preventDefault(); gdNext(); }
  });
}

document.addEventListener('DOMContentLoaded', () => { gdFetchProgress(); });
