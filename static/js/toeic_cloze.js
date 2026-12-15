// ====================================================================
// TOEIC AI 语境填空模块（每词 2 遍不同商务语境，3 句一组，4选1点选 + 预加载）
// ====================================================================
const clozeState = {
  words: [],          // 选中的去重词对象列表
  batches: [],        // [[{id,word,translation,round}, ...], ...] 每批最多3句
  batchIndex: 0,
  cache: {},          // batchIndex -> Promise<questions[]>
  currentQuestions: [],
  userAnswers: {},    // qIdx -> selectedWord
  checked: false,
  results: [],        // { word_id, word, translation, round, ok }
  sessionId: 0
};

function _clozeShuffle(arr) {
  const copy = arr.slice();
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function _clozeEscapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;')
    .replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function getClozeSourcePool() {
  const scopeEl = document.getElementById('cloze-scope');
  const scope = scopeEl ? scopeEl.value : 'selected';
  const vocabList = (typeof allWords !== 'undefined' && Array.isArray(allWords)) ? allWords : [];
  const selSet = (typeof selectedWordIds !== 'undefined' && selectedWordIds instanceof Set) ? selectedWordIds : new Set();

  if (scope === 'selected') {
    return vocabList.filter(v => selSet.has(String(v.id)));
  }
  if (scope === 'mistakes') {
    return vocabList.filter(v => v.is_mistake || (v.mistake_count || 0) > 0);
  }
  if (scope === 'due_review') {
    const nowStr = new Date().toISOString().replace('T', ' ').substring(0, 19);
    return vocabList.filter(v => !v.next_review_at || v.next_review_at <= nowStr);
  }
  return vocabList.slice();
}

function initToeicClozePanel() {
  const scopeEl = document.getElementById('cloze-scope');
  const selSet = (typeof selectedWordIds !== 'undefined' && selectedWordIds instanceof Set) ? selectedWordIds : new Set();
  if (scopeEl && selSet.size === 0 && scopeEl.value === 'selected') {
    scopeEl.value = 'all';
  }
  updateClozePoolHint();
}

function updateClozePoolHint() {
  const hint = document.getElementById('cloze-pool-hint');
  if (!hint) return;
  const pool = getClozeSourcePool();
  const cntInput = document.getElementById('cloze-word-count');
  const want = Math.max(1, parseInt(cntInput ? cntInput.value : '20', 10) || 20);
  const actual = Math.min(pool.length, want);
  const totalQ = actual * 2;
  const groups = Math.ceil(totalQ / 3);
  hint.textContent = pool.length
    ? `当前池 ${pool.length} 词 → 本轮抽 ${actual} 词 × 2 遍 = ${totalQ} 句（共 ${groups} 组，每组 3 句）`
    : '当前范围暂无可用词汇，请先勾选单词或切换词源范围';
}

function buildClozeBatches(words) {
  const round1 = _clozeShuffle(words).map(w => ({ id: w.id, word: w.word, translation: w.trans || w.translation || '', round: 1 }));
  let round2 = _clozeShuffle(words).map(w => ({ id: w.id, word: w.word, translation: w.trans || w.translation || '', round: 2 }));
  if (round1.length > 1 && round2[0].id === round1[round1.length - 1].id) {
    round2.push(round2.shift());
  }
  const full = round1.concat(round2);
  const batches = [];
  for (let i = 0; i < full.length; i += 3) {
    batches.push(full.slice(i, i + 3));
  }
  return batches;
}

function buildClozeOptions(targetWord) {
  const targetLower = String(targetWord || '').trim().toLowerCase();
  const distractors = [];
  const seen = new Set([targetLower]);
  const addFrom = (list) => {
    for (const item of _clozeShuffle(list || [])) {
      const w = String(item.word || '').trim();
      const lw = w.toLowerCase();
      if (!w || seen.has(lw)) continue;
      seen.add(lw);
      distractors.push(w);
      if (distractors.length >= 3) break;
    }
  };
  addFrom(clozeState.words);
  if (distractors.length < 3 && typeof allWords !== 'undefined') addFrom(allWords);
  return _clozeShuffle([targetWord].concat(distractors));
}

function fetchClozeBatch(idx, sid) {
  if (idx < 0 || idx >= clozeState.batches.length) return Promise.resolve([]);
  if (clozeState.cache[idx]) return clozeState.cache[idx];
  const items = clozeState.batches[idx];
  const p = fetch('/api/ai_generate_toeic_cloze', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ items, lang: typeof currentLang !== 'undefined' ? currentLang : 'es' })
  })
    .then(r => r.json())
    .then(res => {
      if (sid !== clozeState.sessionId) return [];
      if (res.status !== 'ok' || !Array.isArray(res.questions)) {
        throw new Error(res.message || 'AI 造句返回异常');
      }
      return res.questions.map(q => ({
        ...q,
        options: buildClozeOptions(q.word)
      }));
    })
    .catch(err => {
      delete clozeState.cache[idx];
      throw err;
    });
  clozeState.cache[idx] = p;
  return p;
}

function prefetchNextClozeBatch(nextIdx, sid) {
  const tag = document.getElementById('cloze-prefetch-tag');
  if (nextIdx >= clozeState.batches.length) {
    if (tag) tag.textContent = '✨ 本组为最后一组';
    return;
  }
  if (tag) tag.textContent = '⏳ 后台预加载下一组中...';
  fetchClozeBatch(nextIdx, sid)
    .then(() => {
      if (sid === clozeState.sessionId && tag) tag.textContent = '⚡️ 下一组已预加载就绪';
    })
    .catch(() => {
      if (sid === clozeState.sessionId && tag) tag.textContent = '';
    });
}

function startToeicCloze(customWords = null) {
  let picked = Array.isArray(customWords) ? customWords : null;
  if (!picked) {
    const pool = getClozeSourcePool();
    if (!pool.length) {
      alert('当前选词范围没有单词，请先在词汇表勾选或切换为「全部词库」。');
      return;
    }
    const cntInput = document.getElementById('cloze-word-count');
    const want = Math.max(1, parseInt(cntInput ? cntInput.value : '20', 10) || 20);
    picked = _clozeShuffle(pool).slice(0, Math.min(pool.length, want));
  }
  clozeState.sessionId += 1;
  clozeState.words = picked;
  clozeState.batches = buildClozeBatches(picked);
  clozeState.batchIndex = 0;
  clozeState.cache = {};
  clozeState.results = [];
  document.getElementById('cloze-summary').style.display = 'none';
  loadClozeBatch(0);
}

function resetToeicCloze() {
  clozeState.sessionId += 1;
  document.getElementById('cloze-loading').style.display = 'none';
  document.getElementById('cloze-stage').style.display = 'none';
  document.getElementById('cloze-summary').style.display = 'none';
  updateClozePoolHint();
}

function loadClozeBatch(idx) {
  const sid = clozeState.sessionId;
  const loadingEl = document.getElementById('cloze-loading');
  const stageEl = document.getElementById('cloze-stage');
  if (!clozeState.cache[idx]) {
    loadingEl.style.display = 'block';
    stageEl.style.display = 'none';
  }
  fetchClozeBatch(idx, sid)
    .then(questions => {
      if (sid !== clozeState.sessionId) return;
      clozeState.batchIndex = idx;
      clozeState.currentQuestions = questions;
      clozeState.userAnswers = {};
      clozeState.checked = false;
      loadingEl.style.display = 'none';
      stageEl.style.display = 'block';
      renderClozeBatch();
      prefetchNextClozeBatch(idx + 1, sid);
    })
    .catch(err => {
      if (sid !== clozeState.sessionId) return;
      loadingEl.style.display = 'none';
      alert('AI 语境造句失败：' + (err.message || err));
    });
}

function renderClozeBatch() {
  const idx = clozeState.batchIndex;
  const totalBatches = clozeState.batches.length;
  const qs = clozeState.currentQuestions;
  const progEl = document.getElementById('cloze-progress-txt');
  const doneCount = clozeState.results.length;
  const totalQ = clozeState.words.length * 2;
  if (progEl) {
    progEl.textContent = `第 ${idx + 1} / ${totalBatches} 组（本组 ${qs.length} 句 · 进度 ${doneCount}/${totalQ}）`;
  }

  const box = document.getElementById('cloze-cards-box');
  box.innerHTML = qs.map((q, qi) => {
    const picked = clozeState.userAnswers[qi] || '';
    const blankHtml = picked
      ? `<span style="display:inline-block;padding:1px 10px;border-bottom:2.5px solid #0071e3;color:#0071e3;font-weight:800;">${_clozeEscapeHtml(picked)}</span>`
      : `<span style="display:inline-block;min-width:86px;border-bottom:2.5px solid #86868b;color:#86868b;text-align:center;">_____</span>`;
    const sentHtml = _clozeEscapeHtml(q.sentence).replace(/_{3,}/, blankHtml);
    const roundBadge = q.round === 1
      ? `<span style="background:#e8f2fc;color:#0071e3;padding:2px 8px;border-radius:6px;font-size:12px;font-weight:700;">第 1 遍</span>`
      : `<span style="background:#fff3bf;color:#d9480f;padding:2px 8px;border-radius:6px;font-size:12px;font-weight:700;">第 2 遍 · 新语境</span>`;

    const optsHtml = (q.options || []).map(opt => {
      const isSel = picked === opt;
      let style = 'background:#fff;color:#1d1d1f;border:1.5px solid #d2d2d7;';
      if (!clozeState.checked && isSel) {
        style = 'background:#0071e3;color:#fff;border:1.5px solid #0071e3;font-weight:700;';
      } else if (clozeState.checked) {
        const isAns = opt.toLowerCase() === String(q.word || '').toLowerCase();
        if (isAns) style = 'background:#d3f9d8;color:#2b8a3e;border:1.5px solid #34c759;font-weight:800;';
        else if (isSel) style = 'background:#ffe3e3;color:#c92a2a;border:1.5px solid #fa5252;font-weight:700;';
      }
      return `<button type="button" class="pill-btn" style="${style}padding:7px 14px;font-size:14px;" onclick="selectClozeOption(${qi}, '${_clozeEscapeHtml(opt).replace(/'/g, "\\'")}')">${_clozeEscapeHtml(opt)}</button>`;
    }).join('');

    let explHtml = '';
    if (clozeState.checked) {
      const ok = picked.toLowerCase() === String(q.word || '').toLowerCase();
      const formNote = (q.answer_form && q.answer_form.toLowerCase() !== String(q.word || '').toLowerCase())
        ? `（句中变形: <strong>${_clozeEscapeHtml(q.answer_form)}</strong>）` : '';
      explHtml = `
        <div style="margin-top:12px;padding:10px 14px;border-radius:10px;background:${ok ? '#f0fdf4' : '#fff5f5'};border:1px solid ${ok ? '#bbf7d0' : '#fecaca'};font-size:13.5px;line-height:1.6;">
          <div style="font-weight:700;color:${ok ? '#15803d' : '#b91c1c'};">
            ${ok ? '✅ 回答正确' : '❌ 回答错误'} · 正解: ${_clozeEscapeHtml(q.word)}${formNote} — ${_clozeEscapeHtml(q.translation)}
          </div>
          <div style="color:#1d1d1f;margin-top:4px;">🇨🇳 ${_clozeEscapeHtml(q.zh_translation)}</div>
          ${q.collocation ? `<div style="color:#0071e3;margin-top:3px;font-weight:600;">💡 搭配: ${_clozeEscapeHtml(q.collocation)}</div>` : ''}
        </div>`;
    }

    const fullSentForSpeech = String(q.sentence || '').replace(/_{3,}/, q.answer_form || q.word || '');
    return `
      <div style="background:#fff;border:1.5px solid #e5e5ea;border-radius:12px;padding:16px 18px;box-shadow:0 2px 8px rgba(0,0,0,0.03);">
        <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;margin-bottom:8px;flex-wrap:wrap;">
          <div style="display:flex;align-items:center;gap:8px;">
            <span style="font-weight:800;color:#86868b;font-size:13px;">Q${qi + 1}</span>
            ${roundBadge}
            <span style="background:#f5f5f7;color:#495057;padding:2px 8px;border-radius:6px;font-size:12px;">${_clozeEscapeHtml(q.scene || '真实语境')}</span>
          </div>
          ${clozeState.checked ? `<button type="button" class="pill-btn" style="padding:3px 10px;font-size:12px;" onclick="playAudio('${_clozeEscapeHtml(fullSentForSpeech).replace(/'/g, "\\'")}')">🔊 朗读完整句</button>` : ''}
        </div>
        <div style="font-size:16.5px;line-height:1.7;color:#1d1d1f;margin-bottom:12px;font-weight:500;">${sentHtml}</div>
        <div style="display:flex;gap:8px;flex-wrap:wrap;">${optsHtml}</div>
        ${explHtml}
      </div>`;
  }).join('');

  const btnCheck = document.getElementById('btn-cloze-check');
  const btnNext = document.getElementById('btn-cloze-next');
  if (btnCheck) btnCheck.style.display = clozeState.checked ? 'none' : 'inline-block';
  if (btnNext) {
    btnNext.style.display = clozeState.checked ? 'inline-block' : 'none';
    btnNext.textContent = (idx + 1 < totalBatches) ? '➡️ 下一组 (3句)' : '🏁 查看本轮结算报告';
  }
}

function selectClozeOption(qIdx, word) {
  if (clozeState.checked) return;
  clozeState.userAnswers[qIdx] = word;
  renderClozeBatch();
}

function checkToeicClozeBatch() {
  if (clozeState.checked) return;
  const qs = clozeState.currentQuestions;
  for (let i = 0; i < qs.length; i++) {
    if (!clozeState.userAnswers[i]) {
      alert(`请先完成第 ${i + 1} 句的填空选择！`);
      return;
    }
  }
  clozeState.checked = true;
  qs.forEach((q, i) => {
    const picked = clozeState.userAnswers[i] || '';
    const ok = picked.toLowerCase() === String(q.word || '').toLowerCase();
    clozeState.results.push({
      word_id: q.word_id,
      word: q.word,
      translation: q.translation,
      round: q.round,
      ok
    });
  });
  renderClozeBatch();
}

function nextToeicClozeBatch() {
  const nextIdx = clozeState.batchIndex + 1;
  if (nextIdx < clozeState.batches.length) {
    loadClozeBatch(nextIdx);
  } else {
    renderClozeSummary();
  }
}

function renderClozeSummary() {
  document.getElementById('cloze-stage').style.display = 'none';
  const sumEl = document.getElementById('cloze-summary');
  const total = clozeState.results.length;
  const okCnt = clozeState.results.filter(r => r.ok).length;
  const rate = total ? Math.round((okCnt / total) * 100) : 0;

  const wrongMap = new Map();
  clozeState.results.forEach(r => {
    if (!r.ok && !wrongMap.has(r.word_id)) {
      wrongMap.set(r.word_id, { id: r.word_id, word: r.word, translation: r.translation });
    }
  });
  const wrongWords = Array.from(wrongMap.values());
  window._clozeLastWrongWords = wrongWords;

  const wrongHtml = wrongWords.length
    ? `<div style="margin-top:14px;text-align:left;max-width:560px;margin-left:auto;margin-right:auto;background:#fff;border:1px solid #fecaca;border-radius:10px;padding:12px 16px;">
         <div style="font-weight:700;color:#b91c1c;margin-bottom:6px;">❌ 本轮做错的词 (${wrongWords.length} 个):</div>
         ${wrongWords.map(w => `<div style="font-size:14px;padding:3px 0;"><strong>${_clozeEscapeHtml(w.word)}</strong> — ${_clozeEscapeHtml(w.translation)}</div>`).join('')}
       </div>`
    : `<div style="margin-top:12px;color:#15803d;font-weight:700;font-size:15px;">🎉 全部 2 遍语境填空全对！这些词已经彻底吃透了！</div>`;

  const langTitle = currentLang === 'es' ? '🇪🇸 西语语境填空结算' : (currentLang === 'ja' ? '🇯🇵 日语语境填空结算' : '🇺🇸 TOEIC 语境填空结算');
  sumEl.innerHTML = `
    <div style="font-size:22px;font-weight:800;color:#1d1d1f;">🏁 ${langTitle}</div>
    <div style="font-size:16px;color:#0071e3;font-weight:700;margin-top:8px;">总正确率: ${rate}%（${okCnt} / ${total} 句）</div>
    ${wrongHtml}
    <div style="display:flex;justify-content:center;gap:12px;margin-top:18px;flex-wrap:wrap;">
      ${wrongWords.length ? `<button style="background:#e8590c;padding:9px 20px;font-weight:700;" onclick="retryClozeWrongWords()">🔁 只重刷这 ${wrongWords.length} 个错词 (各2句)</button>` : ''}
      <button style="padding:9px 20px;font-weight:700;" onclick="resetToeicCloze()">📚 返回重新选词</button>
    </div>`;
  sumEl.style.display = 'block';
}

function retryClozeWrongWords() {
  const wrong = window._clozeLastWrongWords || [];
  if (wrong.length) startToeicCloze(wrong);
}
