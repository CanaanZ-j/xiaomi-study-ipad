// ================= 2. 试卷拍照/截图/PDF 智能 AI 扫题建库 =================
let currentOcrBase64 = '';
let currentOcrMime = 'image/jpeg';
let extractedOcrWords = [];

function toggleAiOcrBox() {
  const panel = document.getElementById('ai-ocr-panel');
  if (panel) panel.style.display = panel.style.display === 'none' ? 'block' : 'none';
}

function handleOcrImageSelect(event) {
  const file = event.target.files[0];
  if (!file) return;
  currentOcrMime = file.type || 'image/jpeg';
  const reader = new FileReader();
  reader.onload = e => {
    currentOcrBase64 = e.target.result;
    const hintEl = document.getElementById('ocr-upload-hint');
    if (hintEl) {
      hintEl.innerHTML = `<span style="font-size:22px;">✅</span>
        <div style="font-size:13px; font-weight:600; color:var(--success); margin-top:4px;">已加载图片: ${file.name}</div>
        <div style="font-size:11px; color:#86868b;">点击“启动 AI 深度扫描提炼”开始解析</div>`;
    }
  };
  reader.readAsDataURL(file);
}

function runAiOcrExtract() {
  const btn = document.getElementById('btn-run-ocr');
  const textInput = document.getElementById('ocr-text-input').value.trim();
  const level = document.getElementById('ocr-level').value;
  if (!currentOcrBase64 && !textInput) return alert('请先选择试卷图片或粘贴真题文字！');

  btn.disabled = true;
  btn.innerText = '🤖 AI 正在识别提取考点生词中...';
  fetch('/api/ai_extract_words', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ image: currentOcrBase64, mime_type: currentOcrMime, text: textInput, level, lang: currentLang })
  })
    .then(r => r.json())
    .then(res => {
      if (res.status === 'ok' && res.words?.length) {
        extractedOcrWords = res.words;
        renderOcrResultsTable(res.words);
      } else {
        alert(res.message || '未在试卷中检测到有效生词，请检查清晰度');
      }
    })
    .catch(() => alert('AI 解析服务响应超时，请重试'))
    .finally(() => { btn.disabled = false; btn.innerText = '🚀 启动 AI 深度扫描提炼'; });
}

function renderOcrResultsTable(words) {
  const box = document.getElementById('ocr-results-box');
  const wrap = document.getElementById('ocr-table-wrap');
  if (!box || !wrap) return;
  box.style.display = 'block';
  setText('ocr-count-txt', words.length);
  wrap.innerHTML = `<table>
    <thead><tr>
      <th width="35"><input type="checkbox" id="ocr-master-cb" checked onclick="toggleAllOcrItems(this)"></th>
      <th width="140">考点原词 / 假名</th><th width="70">声调</th><th width="180">考点释义</th><th>真题语境短语 / 例句</th>
    </tr></thead>
    <tbody>${words.map((w, idx) => `<tr>
      <td><input type="checkbox" class="ocr-item-cb" data-idx="${idx}" checked></td>
      <td><div style="font-size:12px; color:var(--primary);">${w.kana || ''}</div><strong style="font-size:15px; color:#1d1d1f;">${w.word}</strong></td>
      <td><span class="pitch-badge">${['⓪', '①', '②', '③', '④'][parseInt(w.pitch_accent, 10)] || '⓪'}</span></td>
      <td style="font-size:13px; color:#333;">${w.trans}</td>
      <td style="font-size:12px; color:#666;">${w.example || '-'}</td>
    </tr>`).join('')}</tbody></table>`;
}

function toggleAllOcrItems(master) {
  document.querySelectorAll('.ocr-item-cb').forEach(cb => { cb.checked = master.checked; });
}

function saveOcrWordsToDb() {
  const selectedItems = [...document.querySelectorAll('.ocr-item-cb:checked')]
    .map(cb => extractedOcrWords[parseInt(cb.getAttribute('data-idx'), 10)])
    .filter(Boolean);
  if (!selectedItems.length) return alert('请先勾选需要入库的词汇！');

  fetch('/api/batch_add', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ items: selectedItems, lang: currentLang, skip_existing: true })
  })
    .then(r => r.json())
    .then(res => {
      alert(`🎉 入库成功！已新增 ${res.added} 个真题核心生词，跳过重复 ${res.skipped} 个，高清真人发音已全自动就绪！`);
      document.getElementById('ocr-results-box').style.display = 'none';
      currentOcrBase64 = '';
      const textIn = document.getElementById('ocr-text-input');
      if (textIn) textIn.value = '';
      refresh();
    });
}

// ================= 3. AI 麦克风跟读打分引擎 =================
let speechRecognition = null;
let isRecordingSpeech = false;

function startSpeechScoring(mode) {
  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SpeechRecognition) return alert('当前浏览器暂不支持 Web Speech 录音评测，建议在 Chrome 或 Safari 浏览器中体验！');

  const resultEl = document.getElementById(mode === 'review' ? 'review-speech-result' : 'test-speech-result');
  const item = mode === 'review' ? reviewQueue?.[reviewIdx] : testQueue?.[testIdx];
  if (!resultEl || !item) return;
  if (isRecordingSpeech) return speechRecognition?.stop();

  const targetWord = item.word;
  const targetKana = item.kana || item.word;
  const stopMicUi = () => {
    isRecordingSpeech = false;
    document.querySelectorAll('.speech-mic-btn').forEach(b => b.classList.remove('recording'));
  };

  speechRecognition = new SpeechRecognition();
  const itemLang = item.lang || currentLang || 'es';
  speechRecognition.lang = itemLang === 'es' ? (localStorage.getItem('xm_es_accent') || 'es-ES') : (itemLang === 'en' ? 'en-US' : 'ja-JP');
  speechRecognition.continuous = false;
  speechRecognition.interimResults = false;

  const langLabel = itemLang === 'es' ? '西语' : (itemLang === 'en' ? '英语' : '日语');
  resultEl.style.display = 'block';
  resultEl.innerHTML = `<span style="font-size:13px; color:#ff9500; font-weight:600;">🔴 正在聆听您的${langLabel}发音，请大声朗读「${targetWord}${targetKana && targetKana !== targetWord ? ` (${targetKana})` : ''}」...</span>`;
  document.querySelectorAll('.speech-mic-btn').forEach(b => b.classList.add('recording'));
  isRecordingSpeech = true;

  speechRecognition.onresult = event => {
    stopMicUi();
    const spoken = event.results[0][0].transcript.trim();
    const score = calculateSpeechScore(spoken, targetWord, targetKana, event.results[0][0].confidence || 0.9);
    const tier = score >= 90
      ? ['#34c759', '#2e7d32', '#eaffea', `🌟 <strong>${score}分</strong> · 母语级地道声调！你读的是「${spoken}」`]
      : score >= 75
        ? ['#ff9500', '#b76e00', '#fff8ee', `👍 <strong>${score}分</strong> · 良好！听到了「${spoken}」，注意长音与促音节拍`]
        : ['#ff3b30', '#c62828', '#fff1f0', `💡 <strong>${score}分</strong> · 识别到「${spoken}」，建议重新点击发音多听两遍示范`];
    resultEl.innerHTML = `<div class="speech-score-badge" style="border-color:${tier[0]}; color:${tier[1]}; background:${tier[2]};">${tier[3]}</div>`;
  };
  speechRecognition.onerror = () => {
    stopMicUi();
    resultEl.innerHTML = '<span style="color:#86868b; font-size:12px;">⚠️ 未检测到清晰声音，请允许麦克风权限后重试</span>';
  };
  speechRecognition.onend = stopMicUi;
  speechRecognition.start();
}

function calculateSpeechScore(spoken, targetWord, targetKana, confidence) {
  const clean = s => (s || '').toLowerCase().replace(/[\s\.\?？]/g, '');
  const [cs, cw, ck] = [clean(spoken), clean(targetWord), clean(targetKana)];
  if (cs === cw || cs === ck) return Math.min(100, Math.round(92 + confidence * 8));
  if (cs.includes(ck) || ck.includes(cs) || cs.includes(cw)) return Math.min(95, Math.round(85 + confidence * 9));
  let matchCount = 0;
  for (const ch of cs) { if (ck.includes(ch) || cw.includes(ch)) matchCount++; }
  return Math.max(50, Math.round((matchCount / Math.max(cs.length, ck.length, 1)) * 90));
}

// ================= 4. EJU 4选1 & 微读解模拟真题出题机 =================
let currentExamData = null, currentExamAudio = null;
let currentReadingExam = null, currentReadingAudio = null;
const EXAM_LETTERS = ['A', 'B', 'C', 'D'];

function renderOptionButtonsHtml(options, idPrefix, onClickFn) {
  return options.map((opt, idx) => `
    <button class="eju-option-btn" id="${idPrefix}-${idx}" onclick="${onClickFn}(${idx})">
      <span style="display:inline-block; width:26px; height:26px; line-height:26px; text-align:center; border-radius:50%; background:#e5e5ea; font-size:13px; font-weight:700;">${EXAM_LETTERS[idx]}</span>
      <span>${opt}</span>
    </button>`).join('');
}

function markOptionButtons(options, idPrefix, selectedIdx, correctIdx) {
  options.forEach((_, i) => {
    const btn = document.getElementById(`${idPrefix}-${i}`);
    if (!btn) return;
    btn.disabled = true;
    if (i === correctIdx) btn.classList.add('selected-correct');
    else if (i === selectedIdx) btn.classList.add('selected-wrong');
  });
}

function switchTestSubMode(sub) {
  const tabs = {
    dictation: 'subtab-dictation',
    'toeic-cloze': 'subtab-toeic-cloze',
    'reading-exam': 'subtab-reading-exam',
    'eju-exam': 'subtab-eju-exam'
  };
  const targetKey = tabs[sub] ? sub : 'eju-exam';
  Object.entries(tabs).forEach(([k, id]) => {
    const btn = document.getElementById(id);
    if (!btn) return;
    const active = k === targetKey;
    btn.style.background = active ? '#0071e3' : '#f5f5f7';
    btn.style.color = active ? '#fff' : '#1d1d1f';
  });

  const show = (id, vis) => { const el = document.getElementById(id); if (el) el.style.display = vis ? 'block' : 'none'; };
  const runningBox = document.getElementById('test-running');
  show('eju-exam-running', targetKey === 'eju-exam');
  show('eju-reading-exam-running', targetKey === 'reading-exam');
  show('toeic-cloze-panel', targetKey === 'toeic-cloze');
  if (targetKey === 'dictation') {
    if (runningBox && runningBox.style.display === 'none') show('test-setup', true);
  } else {
    show('test-setup', false);
    show('test-running', false);
    if (targetKey === 'toeic-cloze' && typeof initToeicClozePanel === 'function') initToeicClozePanel();
    if (targetKey === 'reading-exam' && !currentReadingExam) loadAiReadingExam();
    if (targetKey === 'eju-exam' && !currentExamData) loadAiExamQuestion();
  }
}

function loadAiReadingExam(customWords = null) {
  const loadingEl = document.getElementById('reading-exam-loading');
  const cardEl = document.getElementById('reading-exam-card');
  const targetBar = document.getElementById('reading-target-words-bar');
  if (loadingEl) loadingEl.style.display = 'block';
  if (cardEl) cardEl.style.display = 'none';
  if (targetBar) targetBar.innerHTML = '';

  const payload = Array.isArray(customWords) && customWords.length ? { words: customWords, lang: currentLang } : { lang: currentLang };
  fetch('/api/ai_generate_reading_exam', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  })
    .then(r => r.json())
    .then(res => {
      if (res.status === 'ok' && res.exam) {
        currentReadingExam = res.exam;
        renderReadingExam(res.exam);
        if (cardEl) cardEl.style.display = 'block';
      } else {
        alert(res.message || 'AI 微读解命题失败，请稍后重试');
      }
    })
    .catch(() => alert('网络连接超时，请重试'))
    .finally(() => { if (loadingEl) loadingEl.style.display = 'none'; });
}

function renderReadingExam(exam) {
  setText('reading-scenario-badge', '🎓 ' + (exam.scenario || 'EJU 大学学部講義'));
  setText('reading-passage-title', exam.title || '学術読解');
  setText('reading-question-title', exam.question || '設問：筆者の主張と最も合致するものを一つ選びなさい。');
  setText('reading-audio-play-btn', '🔊 播放讲义全文原声朗读');

  const explBox = document.getElementById('reading-expl-container');
  if (explBox) explBox.style.display = 'none';
  const resolveBtn = document.getElementById('reading-resolve-btn');
  if (resolveBtn) {
    resolveBtn.disabled = false;
    resolveBtn.style.opacity = '1';
    resolveBtn.innerText = '✨ 这篇学术阅读我读懂了！一键自愈移出错题本';
  }

  const targetBar = document.getElementById('reading-target-words-bar');
  if (targetBar && exam.target_words) {
    targetBar.innerHTML = exam.target_words.map(w => `
      <div class="eju-word-chip">
        <strong>${w.word}</strong>
        ${w.kana ? `<span style="color:#86868b; font-size:12px;">(${w.kana})</span>` : ''}
        <span style="color:#555;">: ${w.trans || ''}</span>
        <span class="chip-audio" onclick="playAudio('${escJsStr(w.word)}')" title="听发音">🔊</span>
      </div>`).join('');
  }

  const formatted = (exam.passage || '')
    .replace(/「【(.*?)】」/g, '<span class="eju-reading-kw" onclick="playAudio(\'$1\')" title="点击朗读该词">$1</span>')
    .replace(/【(.*?)】/g, '<span class="eju-reading-kw" onclick="playAudio(\'$1\')" title="点击朗读该词">$1</span>');
  const paras = formatted.split(/\n+/).map(p => p.trim()).filter(Boolean);
  document.getElementById('reading-passage-body').innerHTML =
    (paras.length ? paras : [formatted]).map(p => `<p class="reading-para">${p}</p>`).join('');

  const optionsEl = document.getElementById('reading-options-container');
  if (optionsEl && exam.options) {
    optionsEl.innerHTML = renderOptionButtonsHtml(exam.options, 'reading-opt', 'selectReadingOption');
  }
}

function selectReadingOption(selectedIdx) {
  if (!currentReadingExam) return;
  const correctIdx = currentReadingExam.correct_index;
  markOptionButtons(currentReadingExam.options, 'reading-opt', selectedIdx, correctIdx);

  const explBox = document.getElementById('reading-expl-container');
  const statusEl = document.getElementById('reading-eval-status');
  const bodyEl = document.getElementById('reading-expl-body');
  if (!explBox || !statusEl || !bodyEl) return;

  explBox.style.display = 'block';
  statusEl.innerHTML = selectedIdx === correctIdx
    ? '<span style="color:var(--success); font-size:16px;">🎉 回答正确！精准抓住学术论述核心逻辑与同义替换！</span>'
    : `<span style="color:var(--danger); font-size:16px;">❌ 回答错误！正确选项为【选项 ${EXAM_LETTERS[correctIdx]}】</span>`;

  const a = currentReadingExam.analysis;
  if (a && typeof a === 'object') {
    const sections = [];
    if (a.passage_logic) {
      sections.push(`<div class="eju-expl-section"><div class="eju-expl-section-title">🧭【文章宏观脉络与论证逻辑解构】</div><div style="color:#2c3e50; line-height:1.75; font-size:14px;">${a.passage_logic}</div></div>`);
    }
    if (a.question_focus) {
      sections.push(`<div class="eju-expl-section"><div class="eju-expl-section-title">🔍【設問剖析与原文证据定位】</div><div style="color:#2c3e50; line-height:1.75; font-size:14px; background:#fbfbfd; padding:10px 14px; border-radius:6px; border-left:3px solid #0071e3;">${a.question_focus}</div></div>`);
    }
    if (Array.isArray(a.options_breakdown) && a.options_breakdown.length) {
      const optsHtml = a.options_breakdown.map((item, idx) => {
        const ok = item.is_correct || idx === correctIdx;
        return `<div class="eju-opt-card ${ok ? 'correct' : 'wrong'}">
          <div style="font-weight:700; margin-bottom:5px; color:#1d1d1f;">
            <span class="eju-trap-tag ${ok ? 'tag-correct' : 'tag-wrong'}">${ok ? '✅ 正确答案' : `⚠️ 陷阱：${item.trap_type || '干扰项'}`}</span>
            <span>选项 ${EXAM_LETTERS[idx] || idx + 1}：${item.option || currentReadingExam.options?.[idx] || ''}</span>
          </div>
          <div style="color:#555; padding-left:2px;">${item.detail || ''}</div>
        </div>`;
      }).join('');
      sections.push(`<div class="eju-expl-section"><div class="eju-expl-section-title">💣【4 大备选选项逐项排雷·干扰陷阱硬核解剖】</div><div>${optsHtml}</div></div>`);
    }
    if (Array.isArray(a.vocab_academic_tips) && a.vocab_academic_tips.length) {
      const tipsHtml = a.vocab_academic_tips.map(vt => `<div class="eju-vocab-item"><strong style="color:#0071e3;">【${vt.word}】</strong><span style="color:#333; margin-left:4px;">${vt.tip}</span></div>`).join('');
      sections.push(`<div class="eju-expl-section" style="margin-bottom:0;"><div class="eju-expl-section-title">💡【本篇考点生词·学术读解高分搭配精讲】</div><div>${tipsHtml}</div></div>`);
    }
    bodyEl.innerHTML = sections.join('');
  } else {
    bodyEl.innerHTML = `<div style="white-space:pre-wrap; font-size:14px; line-height:1.7;">${currentReadingExam.explanation || '暂无详细解析'}</div>`;
  }
  explBox.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}

function toggleReadingPassageAudio() {
  if (!currentReadingExam?.audio_url) return alert('该文章暂无朗读音频');
  if (currentReadingAudio && !currentReadingAudio.paused) {
    currentReadingAudio.pause();
    return setText('reading-audio-play-btn', '🔊 播放讲义全文原声朗读');
  }
  currentReadingAudio = new Audio(currentReadingExam.audio_url);
  currentReadingAudio.play().then(() => setText('reading-audio-play-btn', '⏸️ 正在朗读讲义全文...')).catch(() => {});
  currentReadingAudio.onended = () => setText('reading-audio-play-btn', '🔊 重新播放讲义朗读');
}

function resolveCurrentReadingMistakes() {
  const wordIds = (currentReadingExam?.target_words || []).map(w => w.id).filter(Boolean);
  if (!wordIds.length) return alert('未找到需要自愈的词汇记录');
  const btn = document.getElementById('reading-resolve-btn');
  if (btn) { btn.disabled = true; btn.innerText = '⏳ 正在自愈标记中...'; }

  fetch('/api/resolve_reading_mistakes', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ word_ids: wordIds })
  })
    .then(r => r.json())
    .then(res => {
      if (res.status === 'ok') {
        if (btn) { btn.innerText = `🎉 恭喜！已将本篇 ${res.resolved_count} 个重点错题自愈并移出错题本！`; btn.style.background = '#28a745'; }
        refresh();
      } else {
        if (btn) { btn.disabled = false; btn.innerText = '自愈失败，点击重试'; }
        alert(res.message || '自愈失败');
      }
    })
    .catch(() => { if (btn) { btn.disabled = false; btn.innerText = '网络异常，点击重试'; } });
}

function startSelectedReadingExam() {
  if (!selectedWordIds.size) return alert('请先在下方词库列表中勾选 2~5 个想要命题突破的重点词汇！');
  const selectedWords = allWords.filter(w => selectedWordIds.has(String(w.id))).map(w => w.word);
  switchMode('test');
  switchTestSubMode('reading-exam');
  loadAiReadingExam(selectedWords);
}

function loadAiExamQuestion() {
  const passageEl = document.getElementById('eju-passage-txt');
  const optionsEl = document.getElementById('eju-options-container');
  const explEl = document.getElementById('eju-expl-box');
  if (explEl) explEl.style.display = 'none';
  if (passageEl) passageEl.innerHTML = '<span style="color:#0071e3;">🤖 正在根据您的词库弱项智能命制 EJU 真题试题...</span>';
  if (optionsEl) optionsEl.innerHTML = '';

  fetch('/api/ai_generate_exam', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ lang: currentLang })
  })
    .then(r => r.json())
    .then(res => {
      if (res.status !== 'ok' || !res.exam) {
        passageEl.innerHTML = `<span style="color:var(--danger);">试题生成失败: ${res.message || '请稍后重试'}</span>`;
        return;
      }
      currentExamData = res.exam;
      setText('eju-scenario-tag', currentExamData.scenario || 'EJU 大学真题语境');
      setText('eju-target-word-txt', currentExamData.target_word || '');
      passageEl.innerHTML = currentExamData.context_passage.replace(/「(.*?)」/g, '<u style="color:#0071e3; font-weight:700; text-underline-offset:4px;">$1</u>');
      setText('eju-question-txt', currentExamData.question || '設問：下線部の意味として最も適切なものを一つ選びなさい。');
      optionsEl.innerHTML = renderOptionButtonsHtml(currentExamData.options, 'eju-opt', 'selectExamOption');
      if (currentExamData.audio_url) playExamAudio();
    })
    .catch(() => { passageEl.innerHTML = '<span style="color:var(--danger);">网络连接超时，请重试</span>'; });
}

function playExamAudio() {
  if (!currentExamData?.audio_url) return;
  if (currentExamAudio) currentExamAudio.pause();
  currentExamAudio = new Audio(currentExamData.audio_url);
  currentExamAudio.play().catch(() => {});
}

function selectExamOption(idx) {
  if (!currentExamData) return;
  const correctIdx = currentExamData.correct_index;
  markOptionButtons(currentExamData.options, 'eju-opt', idx, correctIdx);

  const explEl = document.getElementById('eju-expl-box');
  if (!explEl) return;
  explEl.style.display = 'block';
  const statusHeader = idx === correctIdx
    ? '<div style="color:var(--success); font-weight:700; font-size:16px; margin-bottom:6px;">🎉 回答正确！精准拿下一道 EJU 真题！</div>'
    : `<div style="color:var(--danger); font-weight:700; font-size:16px; margin-bottom:6px;">❌ 回答错误！正确答案是选项 ${EXAM_LETTERS[correctIdx]}</div>`;
  explEl.innerHTML = `${statusHeader}<div style="color:#1d1d1f; margin-top:6px;"><strong>💡 考点深度剖析:</strong> ${currentExamData.explanation || ''}</div>`;
}

// ================= 输入法 (IME) 回车防误触 =================
function bindImeEnter(inputId, onSubmit) {
  const el = document.getElementById(inputId);
  if (!el) return;
  let composing = false;
  el.addEventListener('compositionstart', () => { composing = true; });
  el.addEventListener('compositionend', () => { composing = false; });
  el.addEventListener('keydown', e => {
    if (e.key === 'Enter' && !e.isComposing && e.keyCode !== 229 && !composing) {
      e.preventDefault();
      onSubmit();
    }
  });
}

function setupImeGuards() {
  bindImeEnter('test-input', submitAnswer);
  bindImeEnter('new-word', addSingleWord);
}

// ====================================================================
// 🧠 AI 脑洞暴击【离谱谐音梗 & 视觉记忆卡】引擎 (Gemini 驱动)
// ====================================================================
const mnemonicCache = {};

function openMnemonicModal(word, kana, trans, wid) {
  const modal = document.getElementById('mnemonic-modal');
  if (!modal) return;

  setText('mnem-word', word);
  setText('mnem-kana', kana || '');
  setText('mnem-trans', trans || '');
  document.getElementById('mnem-pitch-badge').innerHTML = getPitchAccentHtml(kana, 0);
  modal.style.display = 'flex';

  const cacheKey = `${word}_${kana}`;
  if (mnemonicCache[cacheKey]) return renderMnemonicData(mnemonicCache[cacheKey]);

  document.getElementById('mnem-loading').style.display = 'block';
  document.getElementById('mnem-body').style.display = 'none';
  const fallbackMnemonic = () => renderMnemonicData({
    pun: `发音谐音巧记：${kana || word}`,
    story: `将「${word}」结合词义「${trans}」，在脑海中刻画一个夸张中二的定格画面！`,
    tip: 'EJU 必背考点词，注意核心搭配、接续与听力音调。',
    tag: '实战速记'
  });

  fetch('/api/ai_mnemonic', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ word, kana, trans, word_id: wid, lang: currentLang })
  })
    .then(r => r.json())
    .then(data => {
      if (data.status === 'ok' && data.mnemonic) {
        mnemonicCache[cacheKey] = data.mnemonic;
        renderMnemonicData(data.mnemonic);
      } else {
        fallbackMnemonic();
      }
    })
    .catch(fallbackMnemonic);
}

function renderMnemonicData(m) {
  document.getElementById('mnem-loading').style.display = 'none';
  document.getElementById('mnem-body').style.display = 'block';
  setText('mnem-pun', m.pun || '');
  setText('mnem-story', m.story || '');
  setText('mnem-tip', m.tip || '');
  setText('mnem-tag-badge', m.tag || '爆笑空耳速记');
}

function closeMnemonicModal() {
  const modal = document.getElementById('mnemonic-modal');
  if (modal) modal.style.display = 'none';
}

function playMnemonicAudio() {
  const word = document.getElementById('mnem-word').innerText;
  if (!word) return;
  const item = allWords.find(w => w.word === word);
  if (item?.path) new Audio('/' + item.path).play();
  else speakNativeText(word, currentLang);
}

function openReviewMnemonic() {
  const w = reviewQueue?.[reviewIdx];
  if (w) openMnemonicModal(w.word, w.kana, w.trans || w.translation, w.id);
}
