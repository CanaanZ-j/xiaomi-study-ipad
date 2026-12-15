// ====================================================================
// 📕 英语 AI 智能错题本 & 错因诊断工坊 (支持连续 Cmd+V 多图队列 · 1:1 考卷对开排版)
// ====================================================================
let currentEmImagesQueue = [];
let currentEmCategory = 'all';
let currentEmStatus = 'all';
let isEmRetestMode = false;
let englishMistakesList = [];

function escHtmlStr(s) {
  return String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

// 全局监听 Cmd+V / Ctrl+V 连续粘贴多张错题截图
document.addEventListener('paste', e => {
  const items = (e.clipboardData || e.originalEvent?.clipboardData)?.items;
  if (!items) return;
  let foundImg = false;
  for (const item of items) {
    if (!item.type?.includes('image')) continue;
    const file = item.getAsFile();
    if (!file) continue;
    foundImg = true;
    if (currentMode !== 'en-mistakes') {
      switchMode('en-mistakes');
    }
    loadEmImageFile(file, `截图 #${currentEmImagesQueue.length + 1}`);
  }
  if (foundImg) e.preventDefault();
});

function handleEmFileSelect(event) {
  const files = event.target.files;
  if (!files?.length) return;
  Array.from(files).forEach(f => loadEmImageFile(f, f.name));
  event.target.value = '';
}

function loadEmImageFile(file, labelName) {
  const reader = new FileReader();
  reader.onload = ev => {
    currentEmImagesQueue.push({
      data: ev.target.result,
      mime_type: file.type || 'image/png',
      name: labelName || `截图 #${currentEmImagesQueue.length + 1}`
    });
    renderEmImageQueueUI();
  };
  reader.readAsDataURL(file);
}

function removeEmQueueImage(idx) {
  currentEmImagesQueue.splice(idx, 1);
  renderEmImageQueueUI();
}

function renderEmImageQueueUI() {
  const statusEl = document.getElementById('em-paste-status');
  const zoneEl = document.getElementById('em-paste-zone');
  const queueBar = document.getElementById('em-image-queue-bar');
  const count = currentEmImagesQueue.length;

  if (zoneEl) zoneEl.style.borderColor = count ? '#2b8a3e' : '#f783ac';
  if (!count) {
    if (queueBar) { queueBar.style.display = 'none'; queueBar.innerHTML = ''; }
    if (statusEl) {
      statusEl.innerHTML = `<div style="font-size:24px;">📋 📸 ➕</div>
        <div style="font-size:14px; font-weight:700; color:#c2255c; margin-top:4px;">支持连续多次按 Cmd + V 叠加多张截图</div>
        <div style="font-size:12px; color:#86868b; margin-top:2px;">（比如第1张截长阅读原文、第2张截后面几道题，或点击此处一次多选图片）</div>`;
    }
    return;
  }

  if (statusEl) {
    statusEl.innerHTML = `<div style="font-size:22px;">✅ 📚 已加入 <span style="color:#c2255c; font-size:18px;">${count}</span> 张截图到待解析队列</div>
      <div style="font-size:12px; color:#2b8a3e; font-weight:600; margin-top:3px;">你可以继续按 Cmd + V 追加下一张截图（如阅读下半部分或题目），集齐后点击右下角按钮一键合并拆题！</div>`;
  }
  if (queueBar) {
    queueBar.style.display = 'flex';
    queueBar.innerHTML = currentEmImagesQueue.map((img, i) => `
      <span style="display:inline-flex; align-items:center; gap:6px; background:#fff; border:1.5px solid #2b8a3e; color:#1d1d1f; padding:4px 10px; border-radius:8px; font-size:12px; font-weight:600; box-shadow:0 1px 3px rgba(0,0,0,0.06);">
        🖼️ 第 ${i + 1} 张 (${escHtmlStr(img.name)})
        <button onclick="removeEmQueueImage(${i})" style="background:#fff1f0; color:#e03131; border:none; border-radius:4px; padding:1px 6px; font-size:11px; cursor:pointer;" title="移除这张图">✕</button>
      </span>`).join('');
  }
}

function clearEmPasteInput() {
  currentEmImagesQueue = [];
  ['em-file-input', 'em-user-hint', 'em-raw-text'].forEach(id => {
    const el = document.getElementById(id);
    if (el) el.value = '';
  });
  renderEmImageQueueUI();
}

function runAiParseEnglishMistake() {
  const hint = (document.getElementById('em-user-hint')?.value || '').trim();
  const rawText = (document.getElementById('em-raw-text')?.value || '').trim();
  if (!currentEmImagesQueue.length && !rawText) {
    return alert('请先按 Cmd + V 粘贴 1 张或多张错题截图（或点击虚线框选图 / 在右侧输入题目文字）！');
  }

  const btn = document.getElementById('btn-em-parse');
  const oldTxt = btn?.innerText || '🤖 AI 合并拆题、还原考卷格式并入库';
  if (btn) {
    btn.disabled = true;
    btn.innerText = `🧠 AI 正在合并 ${currentEmImagesQueue.length || 1} 份材料、还原考卷排版并诊断错因...`;
  }

  fetch('/api/ai_parse_english_mistake', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      images: currentEmImagesQueue.map(({ data, mime_type }) => ({ data, mime_type })),
      text: rawText,
      user_hint: hint,
      lang: currentLang === 'es' ? 'es' : 'en',
      auto_save: true
    })
  })
    .then(r => r.json())
    .then(res => {
      if (res.status === 'ok' && res.items?.length) { clearEmPasteInput(); loadEnglishMistakes(); }
      else alert('识别失败：' + (res.message || '请确认截图清晰度后重试'));
    })
    .catch(() => alert('⚠️ 请求超时或本地服务未响应，请稍后重试'))
    .finally(() => { if (btn) { btn.disabled = false; btn.innerText = oldTxt; } });
}

function loadEnglishMistakesBadgeOnly() {
  fetch('/api/english_mistakes')
    .then(r => r.json())
    .then(res => { if (res.status === 'ok') setText('en-mistakes-badge', res.total || 0); })
    .catch(() => {});
}

function loadEnglishMistakes() {
  const kw = (document.getElementById('em-search-kw')?.value || '').trim();
  fetch(`/api/english_mistakes?category=${encodeURIComponent(currentEmCategory)}&status=${encodeURIComponent(currentEmStatus)}&search=${encodeURIComponent(kw)}`)
    .then(r => r.json())
    .then(res => {
      if (res.status !== 'ok') return;
      englishMistakesList = res.items || [];
      setText('en-mistakes-badge', res.total || 0);
      renderEmCategoryPills(res.categories || [], res.total || 0);
      renderEnglishMistakesCards(englishMistakesList);
    })
    .catch(() => {});
}

function renderEmCategoryPills(categories, totalCnt) {
  const bar = document.getElementById('em-category-pills');
  if (!bar) return;
  const activeStyle = 'background:#c2255c;color:#fff;border-color:#c2255c;font-weight:700;';
  const pills = [{ category: 'all', label: `全部错因 (${totalCnt})` }, ...categories.map(c => ({ category: c.category, label: `🏷️ ${c.category} (${c.count})` }))];
  bar.innerHTML = pills.map(p =>
    `<button class="pill-btn" style="${currentEmCategory === p.category ? activeStyle : ''}" onclick="filterEmCategory('${escJsStr(p.category)}')">${p.label}</button>`
  ).join('');
}

function filterEmCategory(cat) {
  currentEmCategory = cat;
  loadEnglishMistakes();
}

function toggleEmRetestMode() {
  isEmRetestMode = !isEmRetestMode;
  const btn = document.getElementById('btn-em-retest-toggle');
  if (btn) {
    btn.style.background = isEmRetestMode ? '#2b8a3e' : '#1d1d1f';
    btn.innerText = isEmRetestMode ? '👁️ 退出二刷自测 (显示全部错因解析)' : '🙈 开启「遮挡答案二刷自测」';
  }
  renderEnglishMistakesCards(englishMistakesList);
}

function formatExamPassageBoxHtml(passageRaw, groupHdr, docType) {
  const pTxt = String(passageRaw || '').trim();
  if (!pTxt) return '';
  const hdrHtml = groupHdr ? `<div style="font-family:'Times New Roman',Georgia,serif; font-weight:700; font-size:15.5px; color:#111; margin-bottom:8px;">${escHtmlStr(groupHdr)}</div>` : '';
  const docs = pTxt.split(/\n*---\s*\[?Document\s*\d*\]?\s*---\n*/i);
  const docBoxes = docs.map((dStr, idxD) => {
    const dClean = dStr.trim();
    if (!dClean) return '';
    const topLabel = (idxD === 0 && docType && docType !== 'Single Sentence') ? docType : (docs.length > 1 ? `Document ${idxD + 1}` : '');
    const topBar = topLabel ? `<div style="background:#e9ecef; border-bottom:1.5px solid #222; padding:5px 14px; font-size:12px; font-weight:800; letter-spacing:0.8px; text-transform:uppercase; color:#222;">${escHtmlStr(topLabel)}</div>` : '';
    const lines = dClean.split('\n').map(ln => {
      const lnEsc = escHtmlStr(ln);
      if (/^(To|From|Date|Subject|Re|Attachment|MEMO|MEMORANDUM|NOTICE|ANNOUNCEMENT)\s*:/i.test(ln.trim())) {
        const [k, ...rest] = lnEsc.split(':');
        return `<div style="border-bottom:1px solid #dee2e6; padding-bottom:3px; margin-bottom:4px; font-family:-apple-system,BlinkMacSystemFont,sans-serif; font-size:13.5px;"><strong>${k}:</strong>${rest.join(':')}</div>`;
      }
      return lnEsc.replace(/(---\(\d+\)---|\[?\(\d+\)\]?|\[\d+\]\s*_*)/g, '<strong style="background:#fff3bf; padding:1px 6px; border-bottom:1.5px solid #111; font-family:monospace;">$1</strong>');
    }).join('<br>');
    return `<div style="border:2px solid #222; background:#fcfcfd; margin-bottom:12px; box-shadow:2px 2px 0 rgba(0,0,0,0.08);">${topBar}<div style="padding:16px 20px; font-family:Georgia,'Times New Roman',-apple-system,serif; font-size:15px; line-height:1.7; color:#111; white-space:pre-wrap;">${lines}</div></div>`;
  }).join('');
  return `<div style="margin:6px 0 14px 0;">${hdrHtml}${docBoxes}</div>`;
}

function buildSingleEmCardHtml(item, displayNum) {
  const ans = (item.correct_answer || 'A').trim().toUpperCase().substring(0, 1);
  const wrong = (item.user_wrong_answer || '').trim().toUpperCase().substring(0, 1);
  const isMast = item.is_mastered === 1;
  const qNoPrefix = (item.question_no && !String(item.question_text || '').trim().startsWith(item.question_no)) ? `${item.question_no} ` : '';

  const optsHtml = (item.options || []).map(opt => {
    const oStr = String(opt).trim();
    const oLet = (oStr.startsWith('(') && oStr.length > 2 ? oStr[1] : oStr[0] || '').toUpperCase();
    return `<div class="em-inline-opt" data-letter="${escHtmlStr(oLet)}" onclick="checkEmInlineOption(this, ${item.id}, '${escHtmlStr(ans)}')" style="padding:6px 12px; border:1px solid #e5e5ea; border-radius:6px; font-family:Georgia,'Times New Roman',-apple-system,serif; font-size:14.5px; cursor:pointer; background:#fff; transition:all 0.12s;">${escHtmlStr(oStr)}</div>`;
  }).join('');

  const vocabHtml = (item.key_vocab || []).filter(v => v?.word).map(v => `
    <span style="display:inline-flex; align-items:center; gap:5px; background:#fff; border:1px solid #dee2e6; padding:2px 8px; border-radius:6px; font-size:12px;">
      <strong>${escHtmlStr(v.word)}</strong>
      <span style="color:#0071e3;">${escHtmlStr(v.kana || '')}</span>
      <span style="color:#495057;">${escHtmlStr(v.trans || '')}</span>
      <button class="pill-btn" style="padding:1px 6px; font-size:11px; background:#e8f2fc; color:#0071e3; border-color:#b9d9fb; font-weight:600;" onclick="addMistakeVocabToDb('${escJsStr(v.word)}', '${escJsStr(v.kana)}', '${escJsStr(v.trans)}', '${escJsStr(v.example)}', this)">➕ 入词库</button>
    </span>`).join('');

  return `
    <div id="em-card-${item.id}" style="background:#fff; border:1.5px solid ${isMast ? '#b7eb8f' : '#d1d1d6'}; border-radius:10px; padding:13px 16px; margin-bottom:12px; box-shadow:0 1px 4px rgba(0,0,0,0.03);">
      <div style="display:flex; justify-content:space-between; align-items:center; border-bottom:1px dashed #eee; padding-bottom:6px; margin-bottom:9px; flex-wrap:wrap; gap:6px;">
        <div style="display:flex; align-items:center; gap:6px; flex-wrap:wrap;">
          <span style="font-weight:800; font-size:13px; color:#c2255c;">#${displayNum}</span>
          <span style="background:#e8f2fc; color:#0071e3; font-size:11px; font-weight:700; padding:1px 7px; border-radius:5px;">${escHtmlStr(item.part_type)}</span>
          <span contenteditable="true" onblur="updateEmField(${item.id}, 'category', this.innerText)" title="点击可修改错因分类标签" style="background:#fff0f6; color:#c2255c; border:1px solid #fcc2d7; font-size:11.5px; font-weight:700; padding:1px 8px; border-radius:5px; cursor:text;">${escHtmlStr(item.category)}</span>
          ${wrong && !isEmRetestMode ? `<span style="background:#fff5f5; color:#e03131; font-size:11px; font-weight:700; padding:1px 7px; border-radius:5px;">❌ 误选:${escHtmlStr(wrong)}</span>` : ''}
          ${isMast ? '<span style="background:#ebfbee; color:#2b8a3e; font-size:11px; font-weight:700; padding:1px 7px; border-radius:5px;">✅ 已攻克</span>' : ''}
        </div>
        <div style="display:flex; align-items:center; gap:5px;">
          <button id="em-reveal-btn-${item.id}" class="pill-btn" style="font-size:11.5px; padding:2px 9px; color:#c2255c; border-color:#fcc2d7; background:#fff0f6; font-weight:600;" onclick="toggleSingleEmAnalysis(${item.id})">💡 错因 & 解析</button>
          <button class="pill-btn" style="font-size:11.5px; padding:2px 8px; background:${isMast ? '#f8f9fa' : '#ebfbee'}; color:${isMast ? '#495057' : '#2b8a3e'}; border-color:${isMast ? '#dee2e6' : '#b2f2bb'}; font-weight:600;" onclick="toggleEmMastered(${item.id}, ${isMast ? 0 : 1})">${isMast ? '↩️' : '✅ 攻克'}</button>
          <button class="btn-danger" style="font-size:11.5px; padding:2px 7px;" onclick="deleteEmItem(${item.id})" title="删除本题">🗑️</button>
        </div>
      </div>
      <div contenteditable="true" onblur="updateEmField(${item.id}, 'question_text', this.innerText)" title="点击可直接微调题干文字" style="font-family:Georgia,'Times New Roman',-apple-system,serif; font-size:15.5px; font-weight:600; color:#111; line-height:1.5; margin-bottom:8px; white-space:pre-wrap;">${escHtmlStr(qNoPrefix + item.question_text)}</div>
      <div style="display:flex; flex-direction:column; gap:5px; margin-bottom:4px;">${optsHtml}</div>
      ${!isEmRetestMode && item.kill_tip ? `<div style="margin-top:7px; font-size:12px; color:#d9480f; background:#fff9db; border:1px solid #ffe066; padding:4px 9px; border-radius:6px; display:flex; justify-content:space-between; align-items:center;"><span>⚡ <strong>秒杀口诀：</strong><span contenteditable="true" onblur="updateEmField(${item.id}, 'kill_tip', this.innerText)">${escHtmlStr(item.kill_tip)}</span></span><span style="color:#86868b; font-size:11px; cursor:pointer;" onclick="toggleSingleEmAnalysis(${item.id})">展开详情 ▾</span></div>` : ''}
      <div id="em-analysis-${item.id}" style="display:none; margin-top:10px; background:#f8f9fa; border:1px solid #e9ecef; border-radius:8px; padding:11px 14px; font-size:13px; line-height:1.6;">
        <div style="display:flex; justify-content:space-between; align-items:center; flex-wrap:wrap; gap:6px; padding-bottom:6px; margin-bottom:6px; border-bottom:1px solid #e5e5ea;">
          <span style="color:#2b8a3e; font-weight:800; font-size:14px;">✅ 正确答案：${escHtmlStr(ans)}</span>
          <span style="font-size:11px; color:#86868b;">${escHtmlStr(item.created_at)}</span>
        </div>
        <div style="background:#fff5f5; color:#c92a2a; padding:6px 10px; border-radius:6px; margin-bottom:6px; border-left:3px solid #e03131;"><strong>💥 错因与陷阱诊断：</strong><span contenteditable="true" onblur="updateEmField(${item.id}, 'error_reason', this.innerText)">${escHtmlStr(item.error_reason)}</span></div>
        <div style="color:#212529; margin-bottom:6px; white-space:pre-wrap;"><strong>📖 逐项排雷：</strong><span contenteditable="true" onblur="updateEmField(${item.id}, 'explanation', this.innerText)">${escHtmlStr(item.explanation)}</span></div>
        <div style="color:#0071e3; font-weight:500; margin-bottom:6px;"><strong>🇨🇳 商务精译：</strong>${escHtmlStr(item.translation)}</div>
        ${vocabHtml ? `<div style="margin-top:8px; padding-top:8px; border-top:1px dashed #dee2e6; display:flex; flex-wrap:wrap; gap:6px; align-items:center;"><strong style="font-size:12px; color:#495057;">🔑 题眼生词：</strong>${vocabHtml}</div>` : ''}
        <div style="margin-top:6px; padding-top:6px; border-top:1px dashed #dee2e6; font-size:12px; color:#5f3dc4;"><strong>📝 个人笔记：</strong><span contenteditable="true" onblur="updateEmField(${item.id}, 'user_note', this.innerText)" style="border-bottom:1px dashed #b197fc; padding:1px 5px; min-width:100px; display:inline-block;">${escHtmlStr(item.user_note || '点击此处添加个人笔记...')}</span></div>
      </div>
    </div>`;
}

function renderEnglishMistakesCards(list) {
  const container = document.getElementById('em-cards-container');
  if (!container) return;
  if (!list?.length) {
    container.innerHTML = `<div style="text-align:center; padding:45px 20px; color:#86868b; background:#fff; border-radius:12px; border:1px solid #f1f3f5;">
      📕 当前筛选条件下暂无英语错题记录。<br>
      <span style="font-size:12px; color:#aaa; margin-top:6px; display:inline-block;">遇到做错的托业/英语题，可连续多次按 <strong>Cmd + V</strong> 粘贴多张截图（比如一张阅读长文 + 一张题目），AI 会自动合并还原为 1:1 考场左文右题对开排版！</span>
    </div>`;
    return;
  }

  // 按阅读原文聚合分组：带阅读原文的题组采用【左文固定 + 右题并排】对开考卷布局
  const groups = [];
  const passageMap = new Map();
  list.forEach((item, idx) => {
    const entry = { item, displayNum: list.length - idx };
    const pTxt = (item.passage || '').trim();
    if (!pTxt) return groups.push({ type: 'single', items: [entry] });
    const pKey = item.group_id || pTxt;
    if (passageMap.has(pKey)) {
      passageMap.get(pKey).items.push(entry);
    } else {
      const g = { type: 'passage_split', passage: item.passage, group_header: item.group_header, doc_type: item.doc_type, items: [entry] };
      passageMap.set(pKey, g);
      groups.push(g);
    }
  });

  container.innerHTML = groups.map(g => {
    if (g.type === 'single') return buildSingleEmCardHtml(g.items[0].item, g.items[0].displayNum);
    g.items.sort((a, b) => a.item.id - b.item.id);
    return `
      <div style="display:grid; grid-template-columns:minmax(340px, 1.08fr) minmax(320px, 0.92fr); gap:18px; align-items:start; background:#f8f9fa; border:1.5px solid #dee2e6; border-radius:14px; padding:16px; margin-bottom:20px;">
        <div style="position:sticky; top:14px; max-height:84vh; overflow-y:auto; padding-right:4px;">${formatExamPassageBoxHtml(g.passage, g.group_header, g.doc_type)}</div>
        <div>${g.items.map(x => buildSingleEmCardHtml(x.item, x.displayNum)).join('')}</div>
      </div>`;
  }).join('');
}

function toggleSingleEmAnalysis(id) {
  const box = document.getElementById('em-analysis-' + id);
  if (box) box.style.display = box.style.display === 'none' ? 'block' : 'none';
}

function checkEmInlineOption(el, id, stdAns) {
  const card = document.getElementById('em-card-' + id);
  if (!card) return;
  const setOptStyle = (node, bg, bd, fg, bold) => Object.assign(node.style, { background: bg, borderColor: bd, color: fg, fontWeight: bold ? '700' : 'normal' });
  const picked = (el.getAttribute('data-letter') || '').toUpperCase();
  card.querySelectorAll('.em-inline-opt').forEach(o => {
    const isAns = (o.getAttribute('data-letter') || '').toUpperCase() === stdAns;
    setOptStyle(o, isAns ? '#ebfbee' : '#fbfbfd', isAns ? '#2b8a3e' : '#e5e5ea', isAns ? '#2b8a3e' : '#1d1d1f', isAns);
  });
  if (picked !== stdAns) setOptStyle(el, '#fff5f5', '#e03131', '#c92a2a', true);
  const analysisBox = document.getElementById('em-analysis-' + id);
  if (analysisBox) analysisBox.style.display = 'block';
  const revBtn = document.getElementById('em-reveal-btn-' + id);
  if (revBtn) revBtn.style.display = 'none';
}

function postEmApi(url, payload, reload = true) {
  fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  }).then(() => { if (reload) loadEnglishMistakes(); });
}

function updateEmField(id, field, val) {
  const cleanVal = String(val || '').trim();
  if (field === 'user_note' && cleanVal === '点击此处添加个人笔记...') return;
  postEmApi('/api/update_english_mistake', { id, [field]: cleanVal }, field === 'category');
}

const toggleEmMastered = (id, newStatus) => postEmApi('/api/update_english_mistake', { id, is_mastered: newStatus });

function deleteEmItem(id) {
  if (confirm('确定要从错题本中删除这道题吗？')) postEmApi('/api/delete_english_mistake', { id });
}

function exportMistakesLocal(mode = 'full', format = 'html') {
  if (typeof LocalExport !== 'undefined') {
    LocalExport.exportMistakes(englishMistakesList || [], mode, format);
  }
}

function addMistakeVocabToDb(word, kana, trans, example, btnEl) {
  if (btnEl) { btnEl.disabled = true; btnEl.innerText = '⏳...'; }
  const mLang = currentLang === 'es' ? 'es' : 'en';
  fetch(`/api/add?word=${encodeURIComponent(word)}&lang=${mLang}&kana=${encodeURIComponent(kana)}&trans=${encodeURIComponent(trans)}&example=${encodeURIComponent(example)}&is_mistake=1`)
    .then(r => r.json())
    .then(() => {
      if (btnEl) Object.assign(btnEl.style, { background: '#ebfbee', color: '#2b8a3e' });
      if (btnEl) btnEl.innerText = '✅ 已入库';
    })
    .catch(() => { if (btnEl) { btnEl.disabled = false; btnEl.innerText = '➕ 入词库'; } });
}
