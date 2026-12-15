// ====================================================================
// 🧪 EJU 化学真题双语考点填空模块 (PDF 异步拆解 + 双语切换 + 有机术语联动)
// ====================================================================
let chemExams = [];
let chemPoints = [];
let chemStats = {};
let chemLangMode = localStorage.getItem('eju_chem_lang') || 'zh'; // 'zh' | 'ja' | 'both'
let chemViewMode = localStorage.getItem('eju_chem_view') || 'list'; // 'list' | 'focus'
let chemQuickFilters = { fav: false, weak: false, freq: false, archived: false };
let chemRevealedIds = new Set();
let chemUserInputs = {};
let chemRevealAll = false;
let chemFocusIdx = 0;
let chemListLimit = 40;
let chemShuffledOrder = null;
let chemTermsOpen = false;
let chemActivePollers = {};

const CHEM_CAT_STYLE = {
  '理论化学': { bg: '#e7f5ff', fg: '#1971c2', border: '#a5d8ff' },
  '无机化学': { bg: '#f3f0ff', fg: '#6741d9', border: '#d0bfff' },
  '有机化学': { bg: '#fff4e6', fg: '#d9480f', border: '#ffd8a8' },
  '高分子化合物': { bg: '#ebfbee', fg: '#2b8a3e', border: '#b2f2bb' }
};

function escChemHtml(s) {
  return String(s || '')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

function formatChemCloze(text) {
  return escChemHtml(text).replace(/_{2,}/g, '<span style="display:inline-block;min-width:58px;padding:0 8px;margin:0 3px;border-bottom:2.5px solid #0b7285;background:#e3fafc;color:#0b7285;border-radius:4px;text-align:center;font-weight:700;">（　）</span>');
}

async function initChemistryMode() {
  updateChemLangButtons();
  updateChemViewButtons();
  await loadChemData();
}

async function loadChemData() {
  try {
    const r = await fetch('/api/chem/list');
    const data = await r.json();
    if (data.status !== 'ok') return;
    chemExams = data.exams || [];
    chemPoints = data.points || [];
    chemStats = data.stats || {};
    chemShuffledOrder = null;
    updateChemHeaderUI();
    renderChemExamSelect();
    renderChemExamChips();
    renderChemView();
    if (chemTermsOpen) renderChemTermsDrawer();
  } catch (e) {
    console.error('loadChemData error:', e);
  }
}

function updateChemHeaderUI() {
  const totalPts = chemStats.total_points || chemPoints.length || 0;
  const m = chemStats.mastery || {};
  const archivedCnt = m[3] || 0;
  const activeCnt = Math.max(0, totalPts - archivedCnt);
  setText('chem-badge', activeCnt);
  setText(
    'chem-stats-bar',
    `已收录 ${chemExams.length} 套真题 · 待刷 ${activeCnt} / 共 ${totalPts} 个考点 · ⭐ 收藏 ${chemStats.favorites || 0} · 💤 已归档睡觉 ${archivedCnt} · 🟡 模糊 ${m[2] || 0} · ❌ 不会 ${m[1] || 0}`
  );
  const archBtn = document.getElementById('chem-pill-archived');
  if (archBtn) {
    archBtn.innerText = chemQuickFilters.archived ? `💤 退出归档库 (${archivedCnt})` : `💤 已归档 (${archivedCnt})`;
  }
}

function renderChemExamSelect() {
  const sel = document.getElementById('chem-filter-exam');
  if (!sel) return;
  const prev = sel.value || 'all';
  sel.innerHTML = `<option value="all">📚 全部年份/套题 (${chemExams.length}套)</option>` +
    chemExams.map(ex => `<option value="${escChemHtml(ex.exam_code)}">${escChemHtml(ex.exam_label)} (${ex.point_count}考点)</option>`).join('');
  if ([...sel.options].some(o => o.value === prev)) sel.value = prev;
}

function renderChemExamChips() {
  const box = document.getElementById('chem-exams-chips');
  if (!box) return;
  if (!chemExams.length) {
    box.innerHTML = '<span style="font-size:12px;color:#868e96;">暂无已导入试卷，请选择 PDF 文件开始拆解。</span>';
    return;
  }
  box.innerHTML = chemExams.map(ex => `
    <span style="display:inline-flex;align-items:center;gap:6px;background:#fff;border:1px solid #99e9f2;color:#0b7285;padding:4px 10px;border-radius:16px;font-size:12px;font-weight:600;">
      📄 ${escChemHtml(ex.exam_label)} (${ex.point_count}点)
      <button onclick="deleteChemExam(${ex.id}, '${escJsStr(ex.exam_label)}')" title="删除该套试卷" style="background:none;border:none;color:#fa5252;cursor:pointer;font-weight:800;padding:0 2px;">×</button>
    </span>
  `).join('');
}

function setChemLangMode(mode) {
  chemLangMode = mode;
  localStorage.setItem('eju_chem_lang', mode);
  updateChemLangButtons();
  renderChemView();
}

function updateChemLangButtons() {
  ['zh', 'ja', 'both'].forEach(m => {
    const btn = document.getElementById(`chem-lang-${m}`);
    if (!btn) return;
    const active = chemLangMode === m;
    btn.style.background = active ? '#0b7285' : 'transparent';
    btn.style.color = active ? '#fff' : '#495057';
    btn.style.fontWeight = active ? '700' : '500';
  });
}

function setChemViewMode(mode) {
  chemViewMode = mode;
  localStorage.setItem('eju_chem_view', mode);
  chemFocusIdx = 0;
  updateChemViewButtons();
  renderChemView();
}

function updateChemViewButtons() {
  ['list', 'focus'].forEach(m => {
    const btn = document.getElementById(`chem-view-${m}`);
    if (!btn) return;
    const active = chemViewMode === m;
    btn.style.background = active ? '#0b7285' : '#fff';
    btn.style.color = active ? '#fff' : '#1d1d1f';
    btn.style.borderColor = active ? '#0b7285' : '#dee2e6';
    btn.style.fontWeight = active ? '700' : '500';
  });
}

function toggleChemQuickFilter(key) {
  chemQuickFilters[key] = !chemQuickFilters[key];
  const btn = document.getElementById(`chem-pill-${key}`);
  if (btn) {
    const on = chemQuickFilters[key];
    btn.style.background = on ? (key === 'archived' ? '#2b8a3e' : '#0b7285') : (key === 'archived' ? '#f1f3f5' : '#fff');
    btn.style.color = on ? '#fff' : (key === 'archived' ? '#495057' : '#1d1d1f');
    btn.style.borderColor = on ? (key === 'archived' ? '#2b8a3e' : '#0b7285') : (key === 'archived' ? '#ced4da' : '#dee2e6');
  }
  updateChemHeaderUI();
  chemFocusIdx = 0;
  chemListLimit = 40;
  renderChemView();
}

function toggleChemUploadPanel() {
  const el = document.getElementById('chem-upload-panel');
  if (el) el.style.display = el.style.display === 'none' ? 'block' : 'none';
}

function toggleChemRevealAll() {
  chemRevealAll = !chemRevealAll;
  const btn = document.getElementById('chem-reveal-all-btn');
  if (btn) btn.innerText = chemRevealAll ? '🙈 隐藏全部答案' : '👁️ 展开全部答案';
  if (!chemRevealAll) chemRevealedIds.clear();
  renderChemView();
}

function shuffleChemPoints() {
  const list = getFilteredChemPoints();
  const ids = list.map(p => p.id);
  for (let i = ids.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [ids[i], ids[j]] = [ids[j], ids[i]];
  }
  chemShuffledOrder = ids;
  chemFocusIdx = 0;
  renderChemView();
}

function getFilteredChemPoints() {
  const exVal = document.getElementById('chem-filter-exam')?.value || 'all';
  const catVal = document.getElementById('chem-filter-cat')?.value || 'all';
  const kw = (document.getElementById('chem-search-input')?.value || '').trim().toLowerCase();

  let list = chemPoints.filter(p => {
    const isArchived = p.mastery === 3;
    if (chemQuickFilters.archived) {
      if (!isArchived) return false;
    } else {
      if (isArchived) return false;
    }
    if (exVal !== 'all' && p.exam_code !== exVal) return false;
    if (catVal !== 'all' && p.category !== catVal) return false;
    if (chemQuickFilters.fav && !p.is_favorite) return false;
    if (chemQuickFilters.weak && !(p.mastery === 1 || p.mastery === 2)) return false;
    if (chemQuickFilters.freq && (p.freq_count || 1) < 2) return false;
    if (kw) {
      const hay = `${p.exam_label} ${p.concept_tag} ${p.sub_category} ${p.cloze_zh} ${p.answer_zh} ${p.cloze_ja} ${p.answer_ja} ${p.user_note} ${(p.organic_terms || []).map(t => t.ja + t.zh).join(' ')}`.toLowerCase();
      if (!hay.includes(kw)) return false;
    }
    return true;
  });

  if (chemShuffledOrder && chemShuffledOrder.length) {
    const pos = new Map(chemShuffledOrder.map((id, i) => [id, i]));
    list.sort((a, b) => (pos.get(a.id) ?? 999999) - (pos.get(b.id) ?? 999999));
  }
  return list;
}

function renderChemPointCard(p) {
  const cs = CHEM_CAT_STYLE[p.category] || CHEM_CAT_STYLE['理论化学'];
  const revealed = chemRevealAll || chemRevealedIds.has(p.id);
  const favStar = p.is_favorite ? '⭐' : '☆';
  const freqHtml = (p.freq_count || 1) >= 2
    ? `<span style="background:#fff0f6;color:#c2255c;border:1px solid #fcc2d7;padding:2px 8px;border-radius:10px;font-size:11.5px;font-weight:700;" title="出现试卷: ${escChemHtml((p.freq_exams || []).join(', '))}">🔥 考频 ×${p.freq_count}</span>`
    : '';
  const optBadge = p.question_no
    ? `<span style="background:#f1f3f5;color:#495057;padding:2px 8px;border-radius:10px;font-size:11.5px;font-weight:600;">第${p.question_no}题${p.option_label ? ' · ' + escChemHtml(p.option_label) : ''}</span>`
    : '';
  const corrTag = p.is_correct_option === 1
    ? '<span style="background:#ebfbee;color:#2b8a3e;padding:2px 7px;border-radius:8px;font-size:11px;font-weight:700;">原题正确项</span>'
    : (p.is_correct_option === 0 ? '<span style="background:#fff5f5;color:#c92a2a;padding:2px 7px;border-radius:8px;font-size:11px;font-weight:700;">原题干扰项</span>' : '');

  let clozeHtml = '';
  if (chemLangMode === 'zh' || chemLangMode === 'both') {
    clozeHtml += `<div style="font-size:15.5px;line-height:1.75;color:#1d1d1f;font-weight:600;">${chemLangMode === 'both' ? '<span style="font-size:11px;color:#0b7285;margin-right:6px;">[中]</span>' : ''}${formatChemCloze(p.cloze_zh)}</div>`;
  }
  if (chemLangMode === 'ja' || chemLangMode === 'both') {
    clozeHtml += `<div style="font-size:15px;line-height:1.75;color:#212529;font-weight:600;${chemLangMode === 'both' ? 'margin-top:6px;padding-top:6px;border-top:1px dashed #e9ecef;' : ''}">${chemLangMode === 'both' ? '<span style="font-size:11px;color:#5f3dc4;margin-right:6px;">[日]</span>' : ''}${formatChemCloze(p.cloze_ja || p.cloze_zh)}</div>`;
  }

  let answerHtml = '';
  if (revealed) {
    const ansLines = [];
    if (chemLangMode === 'zh' || chemLangMode === 'both') {
      ansLines.push(`<div><strong style="color:#0b7285;">✅ 中文答案：</strong><span style="font-size:15.5px;font-weight:800;color:#087f5b;">${escChemHtml(p.answer_zh)}</span></div>`);
    }
    if (chemLangMode === 'ja' || chemLangMode === 'both') {
      ansLines.push(`<div><strong style="color:#5f3dc4;">✅ 日本語解答：</strong><span style="font-size:15px;font-weight:800;color:#364fc7;">${escChemHtml(p.answer_ja || p.answer_zh)}</span></div>`);
    }
    const trapTxt = chemLangMode === 'ja'
      ? (p.trap_ja || p.trap_zh)
      : (chemLangMode === 'both' ? `${p.trap_zh || ''}${p.trap_ja ? ' / ' + p.trap_ja : ''}` : (p.trap_zh || p.trap_ja));
    const trapHtml = trapTxt ? `<div style="margin-top:6px;font-size:13px;color:#862e9c;background:#f8f0fc;padding:7px 10px;border-radius:8px;">⚠️ <strong>考点精析 / 陷阱：</strong>${escChemHtml(trapTxt)}</div>` : '';

    const terms = Array.isArray(p.organic_terms) ? p.organic_terms : [];
    const termsHtml = (p.category === '有机化学' || p.category === '高分子化合物') && terms.length
      ? `<div style="margin-top:8px;display:flex;flex-wrap:wrap;gap:6px;align-items:center;">
          <span style="font-size:12px;font-weight:700;color:#d9480f;">🧬 有机日语术语：</span>
          ${terms.map(t => `<span style="display:inline-flex;align-items:center;gap:5px;background:#fff4e6;border:1px solid #ffd8a8;padding:3px 8px;border-radius:12px;font-size:12px;">
            <strong>${escChemHtml(t.ja)}</strong>${t.kana ? `<span style="color:#868e96;">(${escChemHtml(t.kana)})</span>` : ''}${t.zh ? `<span>${escChemHtml(t.zh)}</span>` : ''}
            <button onclick="addChemTermToVocab('${escJsStr(t.ja)}','${escJsStr(t.kana)}','${escJsStr(t.zh)}', this)" style="background:#fd7e14;color:#fff;border:none;border-radius:8px;padding:1px 6px;font-size:11px;cursor:pointer;font-weight:700;">+词库</button>
          </span>`).join('')}
        </div>`
      : '';

    const srcHtml = p.source_excerpt
      ? `<details style="margin-top:7px;font-size:12px;color:#666;"><summary style="cursor:pointer;color:#495057;">📖 查看原题摘录</summary><div style="margin-top:4px;padding:6px 8px;background:#f8f9fa;border-radius:6px;">${escChemHtml(p.source_excerpt)}</div></details>`
      : '';

    const mBtn = (val, lbl, col) => `<button onclick="rateChemPoint(${p.id}, ${val})" style="padding:4px 10px;border-radius:8px;font-size:12px;cursor:pointer;font-weight:700;border:1.5px solid ${p.mastery === val ? col : '#dee2e6'};background:${p.mastery === val ? col : '#fff'};color:${p.mastery === val ? '#fff' : '#495057'};">${lbl}</button>`;

    answerHtml = `
      <div style="margin-top:10px;padding:12px 14px;background:#f1fbfd;border:1px solid #99e9f2;border-radius:10px;">
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px;margin-bottom:4px;">
          <div style="display:flex;flex-direction:column;gap:4px;">${ansLines.join('')}</div>
          ${corrTag}
        </div>
        ${trapHtml}
        ${termsHtml}
        ${srcHtml}
        <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:8px;margin-top:10px;padding-top:8px;border-top:1px solid #d0ebff;">
          <div style="display:flex;gap:6px;align-items:center;">
            <span style="font-size:12px;color:#666;">自评：</span>
            ${mBtn(1, '❌ 不会', '#e03131')}
            ${mBtn(2, '🟡 模糊', '#f08c00')}
            ${p.mastery === 3
              ? `<button onclick="rateChemPoint(${p.id}, 0)" style="padding:4px 10px;border-radius:8px;font-size:12px;cursor:pointer;font-weight:700;border:1.5px solid #0b7285;background:#e3fafc;color:#0b7285;">🔄 唤醒重刷</button>`
              : `<button onclick="rateChemPoint(${p.id}, 3)" style="padding:4px 10px;border-radius:8px;font-size:12px;cursor:pointer;font-weight:700;border:1.5px solid #2f9e44;background:#2f9e44;color:#fff;">✅ 正确 · 归档</button>`}
          </div>
          <div style="display:flex;gap:6px;align-items:center;flex:1;min-width:180px;justify-content:flex-end;">
            <input type="text" value="${escChemHtml(p.user_note || '')}" placeholder="📝 随手记口诀/笔记..." onchange="saveChemNote(${p.id}, this.value)" style="flex:1;max-width:260px;padding:4px 8px;border:1px solid #ced4da;border-radius:6px;font-size:12px;">
          </div>
        </div>
      </div>`;
  }

  return `
    <div style="background:#fff;border:1.5px solid ${p.is_favorite ? '#ffd43b' : '#e9ecef'};border-radius:12px;padding:14px 16px;margin-bottom:12px;box-shadow:0 2px 6px rgba(0,0,0,0.03);">
      <div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:6px;margin-bottom:8px;">
        <div style="display:flex;align-items:center;flex-wrap:wrap;gap:6px;">
          <span style="background:#0b7285;color:#fff;padding:3px 9px;border-radius:8px;font-size:12px;font-weight:700;">${escChemHtml(p.exam_label)} · 第${p.point_index}个考点</span>
          ${optBadge}
          <span style="background:${cs.bg};color:${cs.fg};border:1px solid ${cs.border};padding:2px 8px;border-radius:10px;font-size:11.5px;font-weight:700;">${escChemHtml(p.category)}${p.sub_category ? ' · ' + escChemHtml(p.sub_category) : ''}</span>
          ${p.concept_tag ? `<span style="font-size:11.5px;color:#495057;background:#f8f9fa;padding:2px 7px;border-radius:8px;">#${escChemHtml(p.concept_tag)}</span>` : ''}
          ${freqHtml}
        </div>
        <button onclick="toggleChemFavorite(${p.id}, ${p.is_favorite ? 0 : 1})" style="background:${p.is_favorite ? '#fff9db' : '#f8f9fa'};border:1px solid ${p.is_favorite ? '#fcc419' : '#dee2e6'};border-radius:16px;padding:3px 10px;font-size:12.5px;cursor:pointer;font-weight:700;color:${p.is_favorite ? '#e67700' : '#495057'};">${favStar} ${p.is_favorite ? '已收藏' : '收藏'}</button>
      </div>
      ${clozeHtml}
      <div style="display:flex;gap:8px;align-items:center;margin-top:10px;flex-wrap:wrap;">
        <input type="text" value="${escChemHtml(chemUserInputs[p.id] || '')}" oninput="chemUserInputs[${p.id}] = this.value" placeholder="填写你的答案（或直接默想后点击核对）..." onkeydown="if(event.key==='Enter'){revealChemPoint(${p.id});}" style="flex:1;min-width:180px;padding:7px 11px;border:1.5px solid #dee2e6;border-radius:8px;font-size:13.5px;">
        <button onclick="revealChemPoint(${p.id})" style="background:${revealed ? '#e9ecef' : '#0b7285'};color:${revealed ? '#495057' : '#fff'};border:none;border-radius:8px;padding:7px 14px;font-size:13px;font-weight:700;cursor:pointer;">${revealed ? '🙈 收起答案' : '👁️ 核对答案'}</button>
        ${p.mastery === 3
          ? `<button onclick="rateChemPoint(${p.id}, 0)" title="移出归档睡眠库，重新回到刷题列表" style="background:#e3fafc;color:#0b7285;border:1.5px solid #99e9f2;border-radius:8px;padding:7px 13px;font-size:13px;font-weight:700;cursor:pointer;">🔄 唤醒</button>`
          : `<button onclick="rateChemPoint(${p.id}, 3)" title="答对了！立即归档去睡眠库，以后不再出现" style="background:#2f9e44;color:#fff;border:none;border-radius:8px;padding:7px 14px;font-size:13px;font-weight:700;cursor:pointer;">✅ 正确</button>`}
      </div>
      ${answerHtml}
    </div>`;
}

function renderChemView() {
  const area = document.getElementById('chem-content-area');
  if (!area) return;
  const list = getFilteredChemPoints();
  const archivedTotal = chemPoints.filter(p => p.mastery === 3).length;
  const activeTotal = chemPoints.length - archivedTotal;
  setText(
    'chem-filtered-count',
    chemQuickFilters.archived
      ? `💤 归档睡眠库：当前显示 ${list.length} / ${archivedTotal} 个已掌握考点`
      : `当前待刷 ${list.length} / ${activeTotal} 个考点（已归档睡觉 ${archivedTotal} 个）`
  );

  if (!list.length) {
    area.innerHTML = `<div style="text-align:center;padding:42px 20px;color:#868e96;background:#f8f9fa;border-radius:12px;">
      <div style="font-size:32px;margin-bottom:8px;">🧪</div>
      <div style="font-size:15px;font-weight:700;color:#495057;">暂无符合条件的化学考点</div>
      <div style="font-size:13px;margin-top:4px;">点击右上角「📄 导入化学真题 PDF」上传试题，或调整筛选条件。</div>
    </div>`;
    return;
  }

  if (chemViewMode === 'focus') {
    if (chemFocusIdx >= list.length) chemFocusIdx = 0;
    if (chemFocusIdx < 0) chemFocusIdx = list.length - 1;
    const cur = list[chemFocusIdx];
    area.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;">
        <button class="pill-btn" onclick="moveChemFocus(-1)">⬅️ 上一个考点</button>
        <span style="font-size:13.5px;font-weight:700;color:#0b7285;">专注刷卡进度：${chemFocusIdx + 1} / ${list.length}</span>
        <button class="pill-btn" onclick="moveChemFocus(1)">下一个考点 ➡️</button>
      </div>
      ${renderChemPointCard(cur)}
    `;
    return;
  }

  const slice = list.slice(0, chemListLimit);
  let html = slice.map(renderChemPointCard).join('');
  if (list.length > chemListLimit) {
    html += `<div style="text-align:center;margin:14px 0;">
      <button class="pill-btn" onclick="chemListLimit += 40; renderChemView();" style="padding:8px 24px;font-size:13.5px;font-weight:700;color:#0b7285;border-color:#99e9f2;">展开更多考点（还有 ${list.length - chemListLimit} 个）</button>
    </div>`;
  }
  area.innerHTML = html;
}

function moveChemFocus(delta) {
  chemFocusIdx += delta;
  renderChemView();
}

function revealChemPoint(id) {
  if (chemRevealedIds.has(id)) chemRevealedIds.delete(id);
  else chemRevealedIds.add(id);
  renderChemView();
}

async function toggleChemFavorite(id, val) {
  const pt = chemPoints.find(x => x.id === id);
  if (pt) pt.is_favorite = val;
  chemStats.favorites = chemPoints.filter(x => x.is_favorite).length;
  updateChemHeaderUI();
  renderChemView();
  await fetch('/api/chem/update', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ id, is_favorite: val })
  });
}

async function rateChemPoint(id, mastery) {
  const pt = chemPoints.find(x => x.id === id);
  if (pt) pt.mastery = mastery;
  if (mastery === 3) {
    chemRevealedIds.delete(id);
    delete chemUserInputs[id];
  }
  const m = { 0: 0, 1: 0, 2: 0, 3: 0 };
  chemPoints.forEach(x => { m[x.mastery || 0] = (m[x.mastery || 0] || 0) + 1; });
  chemStats.mastery = m;
  updateChemHeaderUI();
  renderChemView();
  await fetch('/api/chem/update', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ id, mastery })
  });
}

async function saveChemNote(id, note) {
  const pt = chemPoints.find(x => x.id === id);
  if (pt) pt.user_note = note;
  await fetch('/api/chem/update', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ id, user_note: note })
  });
}

async function deleteChemExam(examId, label) {
  if (!confirm(`确定删除《${label}》及其全部考点吗？此操作不可撤销。`)) return;
  await fetch('/api/chem/delete_exam', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ exam_id: examId })
  });
  await loadChemData();
}

async function addChemTermToVocab(ja, kana, zh, btnEl) {
  if (btnEl) { btnEl.disabled = true; btnEl.innerText = '添加中...'; }
  try {
    const r = await fetch('/api/chem/add_term_to_vocab', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ja, kana, zh })
    });
    const res = await r.json();
    if (btnEl) {
      btnEl.innerText = res.status === 'exists' ? '已在库' : '✓ 已入库';
      btnEl.style.background = '#2f9e44';
    }
  } catch (e) {
    if (btnEl) { btnEl.disabled = false; btnEl.innerText = '+词库'; }
  }
}

function toggleChemTermsModal() {
  chemTermsOpen = !chemTermsOpen;
  const drawer = document.getElementById('chem-terms-drawer');
  if (!drawer) return;
  drawer.style.display = chemTermsOpen ? 'block' : 'none';
  if (chemTermsOpen) renderChemTermsDrawer();
}

function renderChemTermsDrawer() {
  const drawer = document.getElementById('chem-terms-drawer');
  if (!drawer) return;
  const termMap = new Map();
  chemPoints.forEach(p => {
    if (p.category !== '有机化学' && p.category !== '高分子化合物') return;
    (p.organic_terms || []).forEach(t => {
      if (!t.ja) return;
      if (!termMap.has(t.ja)) termMap.set(t.ja, { ...t, count: 1 });
      else termMap.get(t.ja).count += 1;
    });
  });
  const terms = [...termMap.values()].sort((a, b) => b.count - a.count);
  if (!terms.length) {
    drawer.innerHTML = '<div style="font-size:13px;color:#868e96;">暂未收录有机化学专业术语，导入含大题的真题后会自动汇总于此。</div>';
    return;
  }
  drawer.innerHTML = `
    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
      <strong style="color:#d9480f;font-size:14px;">🧬 有机化学 & 高分子 · 日语专业术语汇总（共 ${terms.length} 词，按考频排序）</strong>
      <button onclick="toggleChemTermsModal()" style="background:none;border:none;cursor:pointer;font-size:16px;color:#868e96;">✕</button>
    </div>
    <div style="display:flex;flex-wrap:wrap;gap:7px;max-height:240px;overflow-y:auto;">
      ${terms.map(t => `<span style="display:inline-flex;align-items:center;gap:5px;background:#fff;border:1px solid #ffd8a8;padding:4px 9px;border-radius:12px;font-size:12.5px;">
        <strong style="color:#1d1d1f;">${escChemHtml(t.ja)}</strong>
        ${t.kana ? `<span style="color:#868e96;font-size:11.5px;">(${escChemHtml(t.kana)})</span>` : ''}
        <span style="color:#495057;">${escChemHtml(t.zh)}</span>
        <span style="color:#d9480f;font-size:11px;font-weight:700;">×${t.count}</span>
        <button onclick="addChemTermToVocab('${escJsStr(t.ja)}','${escJsStr(t.kana)}','${escJsStr(t.zh)}', this)" style="background:#fd7e14;color:#fff;border:none;border-radius:8px;padding:1px 6px;font-size:11px;cursor:pointer;font-weight:700;">+词库</button>
      </span>`).join('')}
    </div>`;
}

function readFileAsBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

async function startChemPdfUpload() {
  const input = document.getElementById('chem-pdf-input');
  const files = input?.files ? [...input.files] : [];
  if (!files.length) { alert('请先选择至少一个化学真题 PDF 文件'); return; }
  const customLabel = (document.getElementById('chem-custom-label')?.value || '').trim();
  const overwrite = !!document.getElementById('chem-overwrite-chk')?.checked;
  const prog = document.getElementById('chem-upload-progress');
  const btn = document.getElementById('chem-upload-btn');
  if (prog) { prog.style.display = 'block'; prog.innerHTML = '⏳ 正在上传 PDF 并启动精密解析...'; }
  if (btn) btn.disabled = true;

  for (let i = 0; i < files.length; i++) {
    const f = files[i];
    try {
      const b64 = await readFileAsBase64(f);
      const r = await fetch('/api/chem/upload', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          filename: f.name, pdf_base64: b64,
          exam_label: files.length === 1 ? customLabel : '',
          overwrite
        })
      });
      const res = await r.json();
      if (res.status !== 'ok') {
        if (prog) prog.innerHTML = `<span style="color:#c92a2a;">❌ ${escChemHtml(f.name)} 上传失败: ${escChemHtml(res.msg || '未知错误')}</span>`;
        continue;
      }
      await pollChemJobUntilDone(res.job_id, f.name, i + 1, files.length);
    } catch (e) {
      if (prog) prog.innerHTML = `<span style="color:#c92a2a;">❌ 上传异常: ${escChemHtml(e.message)}</span>`;
    }
  }
  if (btn) btn.disabled = false;
  if (input) input.value = '';
  await loadChemData();
}

function pollChemJobUntilDone(jobId, filename, idx, total) {
  return new Promise(resolve => {
    const prog = document.getElementById('chem-upload-progress');
    const timer = setInterval(async () => {
      try {
        const r = await fetch(`/api/chem/job?id=${encodeURIComponent(jobId)}`);
        const j = await r.json();
        const pct = j.total_chunks ? Math.min(100, Math.round((j.current_chunk / j.total_chunks) * 100)) : 5;
        if (prog) {
          prog.innerHTML = `
            <div style="font-weight:700;color:#0b7285;">📄 [${idx}/${total}] ${escChemHtml(j.exam_label || filename)}</div>
            <div style="margin:5px 0;font-size:12.5px;color:#495057;">${escChemHtml(j.message || '')}（已提取 <strong>${j.points_so_far || 0}</strong> 个考点）</div>
            <div style="height:8px;background:#e9ecef;border-radius:6px;overflow:hidden;">
              <div style="height:100%;width:${pct}%;background:linear-gradient(90deg,#15aabf,#0b7285);transition:width 0.3s;"></div>
            </div>
            ${j.error ? `<div style="margin-top:6px;color:#c92a2a;font-size:12px;">⚠️ ${escChemHtml(j.error)}</div>` : ''}`;
        }
        if (j.status === 'done' || j.status === 'error' || j.status === 'not_found') {
          clearInterval(timer);
          resolve(j);
        }
      } catch (e) {
        clearInterval(timer);
        resolve();
      }
    }, 1500);
  });
}

// 启动时静默同步顶部化学考点徽标数量
window.addEventListener('DOMContentLoaded', () => {
  fetch('/api/chem/list').then(r => r.json()).then(d => {
    if (d?.status === 'ok') {
      const total = d.stats?.total_points || 0;
      const arch = d.stats?.mastery?.[3] || 0;
      setText('chem-badge', Math.max(0, total - arch));
    }
  }).catch(() => {});
});
