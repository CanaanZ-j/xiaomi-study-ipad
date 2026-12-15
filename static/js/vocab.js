/* ================= 词库管理 & 独立毕业库逻辑 ================= */
let graduatedWords = [];
let selectedGraduatedIds = new Set();

// 共享的词条核心单元格 & 操作按钮片段
function buildWordCellHtml(w, isGrad = false) {
  return `
    <td>
      <div style="display:flex; align-items:center; gap:4px; flex-wrap:wrap;">
        <div class="kana-text" contenteditable="true" onblur="updateKana(${w.id}, this)" onkeydown="handleEditableKeydown(event, this)" title="点击可直接编辑修改注音或音标（发音不受影响）">${w.kana || ''}</div>
        ${getPitchAccentHtml(w.kana, w.pitch_accent, w)}
      </div>
      <strong style="font-size:15px; ${isGrad ? 'color:#1d1d1f; ' : ''}display:block;">${w.word}</strong>
      ${w.example ? `<div style="font-size:11px; color:#86868b; margin-top:3px; font-style:italic;">📌 ${w.example}</div>` : ''}
    </td>
    <td contenteditable="true" onblur="updateTrans(${w.id}, this)" onkeydown="handleEditableKeydown(event, this)" ${isGrad ? 'style="color:#333;" ' : ''}title="点击可直接编辑修改释义">${w.trans}</td>`;
}

function buildAudioMnemonicHtml(w, icon = '▶️') {
  return `
    <div style="display:flex; align-items:center; gap:5px;">
      ${w.path ? `<button class="btn-secondary" style="padding:4px 9px;" onclick="new Audio('/${w.path}').play()" title="播放发音">${icon}</button>` : ''}
      <button class="pill-btn" style="padding:3px 7px; font-size:11px; background:#fff3bf; color:#d9480f; border:1px solid #ffe066; font-weight:600;" onclick="openMnemonicModal('${escJsStr(w.word)}', '${escJsStr(w.kana)}', '${escJsStr(w.trans)}', ${w.id})" title="AI 脑洞记忆卡">🧠 记忆</button>
    </div>`;
}

function postWordAction(url, body, confirmMsg, onDone) {
  if (confirmMsg && !confirm(confirmMsg)) return;
  fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  }).then(r => r.json()).then(onDone);
}

/* ---------- 独立已掌握毕业库 ---------- */
function loadGraduatedList() {
  currentLang = document.querySelector('input[name="lang"]:checked').value;
  const kw = document.getElementById('grad-search-kw')?.value.trim() || '';
  const gradCachedStr = localStorage.getItem('eju_grad_cache_' + currentLang);

  const fallback = () => {
    const list = filterCachedWords(gradCachedStr, kw);
    if (list) renderGraduatedData(list);
  };
  if (graduatedWords.length === 0) fallback();

  fetchWithTimeout(`/api/list?lang=${currentLang}&graduated=1&search=${encodeURIComponent(kw)}`, {}, 2000)
    .then(r => { if (!r.ok) throw new Error('Offline'); return r.json(); })
    .then(data => {
      if (!kw) localStorage.setItem('eju_grad_cache_' + currentLang, JSON.stringify(data));
      renderGraduatedData(data);
    })
    .catch(fallback);
}

function renderGraduatedData(data) {
  graduatedWords = data.map((d, i) => ({ ...d, displayIndex: i + 1 }));
  ['graduated-badge', 'grad-total-display', 'graduated-count-txt'].forEach(id => setText(id, graduatedWords.length));
  renderGraduatedList();
  updateGradSelCount();
}

function renderGraduatedList() {
  const tbody = document.getElementById('grad-list-body');
  if (!tbody) return;
  if (graduatedWords.length === 0) {
    tbody.innerHTML = '<tr><td colspan="7" style="text-align:center; color:#86868b; padding:45px 20px;">🏆 暂无已毕业词汇。<br><span style="font-size:12px; color:#aaa; margin-top:6px; display:inline-block;">在日常实战听写中【连续答对 3 次 或 综合正确率 ≥ 76%】的单词会自动移出主词库并保存在这里！</span></td></tr>';
    return;
  }
  tbody.innerHTML = graduatedWords.map(w => `
    <tr id="grad-row-${w.id}">
      <td><input type="checkbox" class="grad-cb" value="${w.id}" ${selectedGraduatedIds.has(String(w.id)) ? 'checked' : ''} onchange="toggleGradSelect(${w.id}, this)"></td>
      <td style="color:#b76e00; font-weight:bold;">${w.displayIndex}</td>
      ${buildWordCellHtml(w, true)}
      <td>
        <span style="display:inline-block; background:#eaf5ea; color:var(--success); padding:3px 8px; border-radius:12px; font-size:12px; font-weight:600;">连对 ${w.consecutive_correct || 3} 次</span>
        <span style="display:inline-block; background:#f0f7ff; color:var(--primary); padding:3px 8px; border-radius:12px; font-size:12px; font-weight:600; margin-left:3px;">正确率 ${w.accuracy || 100}%</span>
        <div style="font-size:11px; color:#86868b; margin-top:4px;">测试 ${w.test_count || 0} 次 · 错 ${w.mistake_count || 0} 次</div>
      </td>
      <td>${buildAudioMnemonicHtml(w, '🔊')}</td>
      <td>
        <button class="pill-btn" style="background:#f4f8ff; color:var(--primary); border-color:#b9d9fb; font-size:12px; padding:4px 10px; font-weight:600;" onclick="restoreSingleWord(${w.id}, '${escJsStr(w.word)}')">↩️ 放回主词库</button>
        <button class="btn-danger" style="font-size:12px; padding:4px 9px; margin-left:5px;" onclick="deleteSingleGraduated(${w.id}, '${escJsStr(w.word)}')">🗑️ 彻底删除</button>
      </td>
    </tr>
  `).join('');
}

function toggleSetSelect(set, id, checked, onUpdate) {
  checked ? set.add(String(id)) : set.delete(String(id));
  onUpdate();
}

function selectAllByClass(cls, set, master, onUpdate) {
  document.querySelectorAll(cls).forEach(cb => {
    cb.checked = master.checked;
    master.checked ? set.add(String(cb.value)) : set.delete(String(cb.value));
  });
  onUpdate();
}

const selectAllGrad = master => selectAllByClass('.grad-cb', selectedGraduatedIds, master, updateGradSelCount);
const toggleGradSelect = (id, cb) => toggleSetSelect(selectedGraduatedIds, id, cb.checked, updateGradSelCount);
const updateGradSelCount = () => setText('grad-sel-txt', selectedGraduatedIds.size);

const refreshGradAndMain = (clearSel = false) => () => {
  if (clearSel) { selectedGraduatedIds.clear(); updateGradSelCount(); }
  loadGraduatedList();
  refresh();
};

function restoreSingleWord(id, word) {
  postWordAction('/api/restore_word', { id }, `确定将「${word}」放回主词库继续日常听写吗？`, refreshGradAndMain());
}

function batchRestoreGraduated() {
  if (!selectedGraduatedIds.size) return alert('请先勾选需要放回主词库的单词！');
  postWordAction('/api/restore_word', { ids: [...selectedGraduatedIds] },
    `确定将已勾选的 ${selectedGraduatedIds.size} 个单词重新放回主词库继续学习吗？`, refreshGradAndMain(true));
}

function deleteSingleGraduated(id, word) {
  postWordAction('/api/delete', { ids: [id] },
    `⚠️ 彻底删除警告：\n确定要将「${word}」从数据库及本地发音库中彻底永久删除吗？此操作无法撤销！`, refreshGradAndMain());
}

function batchDeleteGraduated() {
  if (!selectedGraduatedIds.size) return alert('请先勾选需要彻底删除的单词！');
  postWordAction('/api/delete', { ids: [...selectedGraduatedIds] },
    `⚠️ 彻底删除警告：\n确定要将已勾选的 ${selectedGraduatedIds.size} 个单词从数据库及发音库中永久销毁吗？此操作不可逆！`, refreshGradAndMain(true));
}

/* ---------- 主词库表格 & 行内编辑 ---------- */
function renderList() {
  const tbody = document.getElementById('list-body');
  if (allWords.length === 0) {
    const seedBtn = currentLang === 'es'
      ? `<div style="margin-top:12px;"><button class="pill-btn" style="background:#fff4e6;color:#d9480f;border:1.5px solid #ffc078;font-weight:700;padding:8px 16px;" onclick="loadSpanishStarterPack()">🇪🇸 一键载入 10 个西语高频体验词</button></div>`
      : '';
    tbody.innerHTML = `<tr><td colspan="7" style="text-align:center;color:#86868b;padding:28px;">暂无匹配词汇，点击上方「📚 攻克中词库」录入或 AI 拍照提词${seedBtn}</td></tr>`;
    return;
  }
  tbody.innerHTML = allWords.map(w => `
    <tr id="row-${w.id}">
      <td><input type="checkbox" class="word-cb" value="${w.id}" ${selectedWordIds.has(String(w.id)) ? 'checked' : ''} onchange="toggleSelect(${w.id}, this)"></td>
      <td><span class="star-btn ${w.is_mistake ? 'active' : ''}" onclick="toggleStar(${w.id})">${w.is_mistake ? '★' : '☆'}</span></td>
      <td style="color:var(--primary); font-weight:bold;">${w.displayIndex}</td>
      ${buildWordCellHtml(w, false)}
      <td>
        ${w.mistake_count > 0 ? `<span class="mistake-badge">错 ${w.mistake_count} 次</span>` : '<span style="color:#c7c7cc;">0</span>'}
        ${w.proficiency_level >= 3
          ? `<span style="display:block; font-size:11px; color:var(--success); font-weight:600; margin-top:3px;">🌟 熟练 Lv.${w.proficiency_level}</span>`
          : (w.proficiency_level > 0 ? `<span style="display:block; font-size:11px; color:var(--subtext); margin-top:3px;">Lv.${w.proficiency_level}</span>` : '')}
      </td>
      <td>${buildAudioMnemonicHtml(w, '▶️')}</td>
    </tr>
  `).join('');
  updateSelectCounts();
}

const syncMainSel = () => { updateSelectCounts(); updateReadyCount(); };
const toggleSelect = (id, cb) => toggleSetSelect(selectedWordIds, id, cb.checked, syncMainSel);
const selectAll = master => selectAllByClass('.word-cb', selectedWordIds, master, syncMainSel);

function updateSelectCounts() {
  const count = selectedWordIds.size;
  ['sel-count-txt', 'table-sel-txt', 'table-sel-reading-txt'].forEach(id => setText(id, count));
}

function toggleStar(id) {
  fetch(`/api/toggle_mistake?id=${id}`).then(() => refresh());
}

function handleEditableKeydown(e, el) {
  if (e.key === 'Enter' && !e.isComposing && e.keyCode !== 229) {
    e.preventDefault();
    el.blur();
  }
}

function updateWordField(id, el, field) {
  const val = el.innerText.trim();
  const wordObj = allWords.find(w => w.id === id) || graduatedWords.find(w => w.id === id);
  if (wordObj) wordObj[field] = val;

  // 同步更新主词库与毕业库的离线缓存
  ['eju_words_cache_', 'eju_grad_cache_'].forEach(prefix => {
    try {
      const key = prefix + currentLang;
      const raw = localStorage.getItem(key);
      if (!raw) return;
      const list = JSON.parse(raw);
      const target = list.find(w => w.id === id);
      if (target) { target[field] = val; localStorage.setItem(key, JSON.stringify(list)); }
    } catch (e) {}
  });

  fetch('/api/update_word', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      id,
      word: wordObj?.word || '',
      kana: field === 'kana' ? val : (wordObj?.kana || ''),
      trans: field === 'trans' ? val : (wordObj?.trans || ''),
      regenerate_audio: false
    })
  }).then(r => r.json()).catch(() => {});
}

const updateKana = (id, el) => updateWordField(id, el, 'kana');
const updateTrans = (id, el) => updateWordField(id, el, 'trans');

function deleteSelected() {
  const ids = [...selectedWordIds];
  if (!ids.length) return alert('请先勾选需要删除的词汇');
  postWordAction('/api/delete', { ids }, `确定要彻底删除选中的 ${ids.length} 个单词吗？`, () => {
    selectedWordIds.clear();
    refresh();
  });
}

/* ---------- 录入与导出 ---------- */
function runAddRequest(btnSelector, loadingText, fetchFn, onSuccess, failLabel) {
  const checked = document.querySelector('input[name="lang"]:checked');
  if (checked) currentLang = checked.value;
  const btn = document.querySelector(btnSelector);
  const oldTxt = btn?.innerText || '';
  if (btn) { btn.disabled = true; btn.innerText = loadingText; }

  fetchFn()
    .then(r => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
    .then(res => {
      if (res.status === 'ok') onSuccess(res);
      else alert(`${failLabel}失败：` + (res.message || '未知错误'));
    })
    .catch(err => alert('⚠️ 操作异常：' + (err?.message || '请稍后重试')))
    .finally(() => { if (btn) { btn.disabled = false; btn.innerText = oldTxt; } });
}

function loadSpanishStarterPack() {
  fetch('/api/seed_es', { method: 'POST' })
    .then(r => r.json())
    .then(res => {
      alert(`🎉 已载入 ${res.added || 0} 个精选西语高频词！现在可以直接去试听写、翻卡或 AI 语境填空啦。`);
      refresh();
    });
}

function addSingleWord() {
  const input = document.getElementById('new-word');
  const w = input.value.trim();
  if (!w) return;
  runAddRequest(
    'button[onclick="addSingleWord()"]',
    '⏳ 录入中...',
    () => fetch(`/api/add?word=${encodeURIComponent(w)}&lang=${currentLang}`),
    () => { input.value = ''; refresh(); },
    '录入'
  );
}

function toggleBatch() {
  const box = document.getElementById('batch-box');
  box.style.display = box.style.display === 'none' ? 'block' : 'none';
}

function addBatchWords() {
  const text = document.getElementById('batch-text').value.trim();
  if (!text) return;
  runAddRequest(
    'button[onclick="addBatchWords()"]',
    '⏳ 正在批量获取音标、释义与发音...',
    () => fetch('/api/batch_add', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text, lang: currentLang, skip_existing: true })
    }),
    res => {
      alert(`批量录入完成！新增 ${res.added} 个，跳过已存在 ${res.skipped} 个`);
      document.getElementById('batch-text').value = '';
      document.getElementById('batch-box').style.display = 'none';
      refresh();
    },
    '批量录入'
  );
}

function exportData(format) {
  if (typeof LocalExport !== 'undefined') {
    LocalExport.exportVocabCsv(allWords, currentLang);
  }
}
