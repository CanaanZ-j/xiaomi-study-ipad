/* ================= 听写 / 看词识义测试逻辑 ================= */
let currentTestSnapshot = null;
let lastTestWrongId = null;

function isEnAutoPlayEnabled() {
  return localStorage.getItem('eju_en_autoplay') !== '0';
}

function syncEnAutoPlayBtn() {
  const btn = document.getElementById('btn-en-autoplay');
  if (!btn) return;
  const on = isEnAutoPlayEnabled();
  btn.innerText = on ? '🔊 出词顺带发音: 开' : '🔇 静音刷词: 开';
  btn.style.background = on ? '#e8f5e9' : '#f5f5f7';
  btn.style.color = on ? '#2e7d32' : '#6e6e73';
  btn.style.borderColor = on ? '#a5d6a7' : '#d2d2d7';
}

function toggleEnAutoPlay() {
  const next = !isEnAutoPlayEnabled();
  localStorage.setItem('eju_en_autoplay', next ? '1' : '0');
  syncEnAutoPlayBtn();
  if (next && testQueue[testIdx] && !testWaitingNext) playTestAudio();
  else if (!next && testAudio) { testAudio.pause(); if ('speechSynthesis' in window) window.speechSynthesis.cancel(); }
}

function onScopeChange() {
  const val = document.getElementById('test-scope').value;
  document.getElementById('opt-min-mistake').style.display = val === 'min_mistake' ? 'inline' : 'none';
  document.getElementById('opt-custom-range').style.display = val === 'custom_range' ? 'inline' : 'none';
  updateReadyCount();
}

function updateReadyCount() {
  const scope = document.getElementById('test-scope').value;
  const nowStr = new Date().toISOString().replace('T', ' ').substring(0, 19);
  const filters = {
    all: () => true,
    due_review: w => !w.next_review_at || w.next_review_at <= nowStr,
    selected: w => selectedWordIds.has(String(w.id)),
    mistakes: w => w.is_mistake === 1,
    min_mistake: w => w.mistake_count >= (parseInt(document.getElementById('test-min-err').value) || 1),
    custom_range: w => {
      const s = parseInt(document.getElementById('test-range-start').value) || 1;
      const e = parseInt(document.getElementById('test-range-end').value) || 50;
      return w.displayIndex >= s && w.displayIndex <= e;
    }
  };
  const pool = filters[scope] ? allWords.filter(filters[scope]) : [];
  setText('test-ready-count', `当前待测池: ${pool.length} 词`);
  return pool;
}

function startSelectedTest() {
  if (!selectedWordIds.size) return alert('请先在表格左侧勾选您想听写的单词！');
  switchMode('test');
  document.getElementById('test-scope').value = 'selected';
  onScopeChange();
  document.getElementById('test-count').value = selectedWordIds.size;
  startTest();
}

function startTest() {
  const pool = updateReadyCount();
  if (!pool.length) return alert('当前选定范围内没有任何词汇，请重新挑选！');
  const count = parseInt(document.getElementById('test-count').value) || 20;
  testQueue = pool.sort(() => 0.5 - Math.random()).slice(0, count);
  testIdx = 0;
  testWaitingNext = false;
  document.getElementById('test-setup').style.display = 'none';
  document.getElementById('test-running').style.display = 'block';
  loadTestQuestion();
}

function stopTest() {
  document.getElementById('test-running').style.display = 'none';
  document.getElementById('test-setup').style.display = 'block';
  refresh();
}

function isEsRecogMode() {
  return localStorage.getItem('xm_es_recog_mode') === '1';
}

function toggleEsTestMode() {
  const next = !isEsRecogMode();
  localStorage.setItem('xm_es_recog_mode', next ? '1' : '0');
  syncEsModeBtn();
  if (testQueue[testIdx] && !testWaitingNext) loadTestQuestion();
}

function syncEsModeBtn() {
  const btn = document.getElementById('btn-es-mode-toggle');
  if (!btn) return;
  const recog = isEsRecogMode();
  btn.innerText = recog ? '👁️ 当前: 看西语写中文（点切换听写）' : '🎧 当前: 听西语默写/写意（点切换看词）';
  btn.style.background = recog ? '#fff4e6' : '#e8f2fc';
  btn.style.color = recog ? '#d9480f' : '#0071e3';
  btn.style.borderColor = recog ? '#ffc078' : '#b9d9fb';
}

function loadTestQuestion() {
  if (testIdx >= testQueue.length) {
    const doneTxt = currentLang === 'en' ? '🎉 本组看词识义测试全部完成！' : (currentLang === 'es' ? '🎉 ¡Enhorabuena! 本组西语实战测试全部完成！' : '🎉 本组听写测试全部完成！');
    document.getElementById('test-feedback').innerHTML = `<div class="correct" style="font-size:22px; margin:20px 0;">${doneTxt}</div>`;
    return setTimeout(stopTest, 2500);
  }
  testWaitingNext = false;
  lastTestWrongId = null;
  setText('btn-submit', '提交判分 [Enter]');
  const item = testQueue[testIdx];
  const itemLang = item.lang || currentLang;
  const isEnMode = itemLang === 'en';
  const isEsMode = itemLang === 'es';
  const showWordCard = isEnMode || (isEsMode && isEsRecogMode());
  currentTestSnapshot = {
    id: item.id,
    consecutive_correct: item.consecutive_correct || 0,
    proficiency_level: item.proficiency_level || 0,
    is_mistake: item.is_mistake || 0,
    mistake_count: item.mistake_count || 0,
    test_count: item.test_count || 0
  };
  setText('test-progress', `进度: 第 ${testIdx + 1} / ${testQueue.length} 题`);

  const promptBox = document.getElementById('test-word-prompt');
  const autoPlayBtn = document.getElementById('btn-en-autoplay');
  const esModeBtn = document.getElementById('btn-es-mode-toggle');
  const esCharBar = document.getElementById('es-test-charbar');
  if (promptBox) {
    if (showWordCard) {
      promptBox.style.display = 'block';
      setText('test-prompt-word', item.word || '');
      const ipaEl = document.getElementById('test-prompt-ipa');
      if (ipaEl) {
        ipaEl.innerText = item.kana || '';
        ipaEl.style.display = item.kana ? 'block' : 'none';
      }
    } else {
      promptBox.style.display = 'none';
    }
  }
  if (autoPlayBtn) {
    autoPlayBtn.style.display = showWordCard ? 'inline-block' : 'none';
    if (showWordCard) syncEnAutoPlayBtn();
  }
  if (esModeBtn) {
    esModeBtn.style.display = isEsMode ? 'inline-block' : 'none';
    if (isEsMode) syncEsModeBtn();
  }
  if (esCharBar) esCharBar.style.display = (isEsMode && !showWordCard) ? 'flex' : 'none';

  const inputEl = document.getElementById('test-input');
  inputEl.disabled = false;
  inputEl.value = '';
  inputEl.placeholder = isEnMode
    ? '看到英文单词后，在此输入中文意思...'
    : (isEsMode
      ? (showWordCard ? '看到西语单词后，在此输入中文意思...' : '听到西语发音后，输入西语拼写或中文释义...')
      : '听到读音后，在此输入对应的中文释义或原词...');
  document.getElementById('test-feedback').innerHTML = '';
  const speechRes = document.getElementById('test-speech-result');
  if (speechRes) speechRes.style.display = 'none';
  inputEl.focus();
  if (!showWordCard || isEnAutoPlayEnabled()) playTestAudio();
}

function playTestAudio() {
  const item = testQueue[testIdx];
  if (!item) return;
  if (testAudio) testAudio.pause();
  const itemLang = item.lang || currentLang;
  const fallbackSpeak = () => window.speakNativeText(itemLang === 'ja' ? (item.kana || item.word) : item.word, itemLang);
  if (item.path) {
    testAudio = new Audio('/' + item.path);
    testAudio.play().catch(fallbackSpeak);
  } else {
    fallbackSpeak();
  }
}

// 注：speakNativeText 已由 local_speech.js 统一接管（完整支持 es-ES / es-MX / ja-JP / en-US）

function normalizeZhMeaning(s) {
  return (s || '')
    .toLowerCase()
    .replace(/(?:^|[\s，,；;、。])(?:adj|adv|prep|conj|pron|abbr|aux|num|art|int|vt|vi|pl|n|v)\./gi, ' ')
    .replace(/预订/g, '预定')
    .replace(/账/g, '帐')
    .replace(/必需/g, '必须')
    .replace(/制订/g, '制定')
    .replace(/登陆/g, '登录')
    .replace(/反映/g, '反应');
}

function stripEsAccents(s) {
  return String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
}

// 智能模糊对比中文意思与日/西原词拼写
function isMeaningMatch(input, standardTrans, word = '', kana = '', opts = {}) {
  const clean = s => normalizeZhMeaning(s).replace(/[\s，,。；;、：:·…~～\(\)（）\[\]【】]/g, '');
  const inClean = clean(input);
  if (!inClean) return false;

  // 1. 仅非“看词写中文”模式（如日语听写 / 西语听写）才允许直接匹配原词或假名
  if (!opts.chineseOnly) {
    if (opts.lang === 'es') {
      const stripArt = s => stripEsAccents(s).replace(/^(el|la|los|las|un|una)\s+/i, '').replace(/[¡!¿?.,;:\s]/g, '');
      const inEs = stripArt(input);
      const tgtEs = stripArt(word);
      if (inEs && tgtEs && (inEs === tgtEs || stripEsAccents(input) === stripEsAccents(word))) return true;
    }
    for (const target of [clean(word), clean(kana)]) {
      if (target && (inClean === target || inClean.includes(target) || target.includes(inClean))) return true;
    }
  } else if (/^[a-záéíóúüñ0-9\-']+$/i.test(inClean)) {
    // 英语/西语看词识义模式要求写中文意思，纯外文输入不算通过
    return false;
  }

  // 2. 中文释义比对（同时兼容去括号版和保留括号内容版）
  const normRaw = normalizeZhMeaning(standardTrans);
  const noBracket = normRaw.replace(/[\(（][^\)）]*[\)）]/g, '');
  const transClean = clean(normRaw);
  const transNoBrClean = clean(noBracket);
  if (!transClean) return false;
  if (inClean === transClean || (transNoBrClean && inClean === transNoBrClean)) return true;

  const stripAux = s => s.replace(/^(?:使|被|让|把|给|感到|变得|成为|令人)+|(?:的|地|得|了|着)+$/g, '');
  const inCore = stripAux(inClean) || inClean;
  if (inCore.length === 1 && '的了着在是有个一人使被让'.includes(inCore)) return false;
  if (inCore.length >= 2 && (transClean.includes(inCore) || transNoBrClean.includes(inCore) || inClean.includes(transNoBrClean || transClean))) {
    return true;
  }

  const splitSegs = txt => (txt || '')
    .split(/[，,；;、：:。\/\\]/)
    .map(s => clean(s).replace(/^[a-z]+(?:的(?:现在分词|过去式|过去分词|复数))?/, ''))
    .filter(Boolean);

  const segments = Array.from(new Set([...splitSegs(noBracket), ...splitSegs(normRaw)]));
  return segments.some(seg => {
    const segCore = stripAux(seg) || seg;
    if (inClean === seg || inCore === segCore) return true;
    if (inCore.length >= 2 && (seg.includes(inCore) || segCore.includes(inCore) || inClean.includes(segCore))) return true;
    if (inCore.length === 1 && segCore === inCore) return true;
    if (segCore.length >= 1 && segCore.length <= 2 && inClean.includes(segCore) && !'的了着在是有个'.includes(segCore)) return true;
    return false;
  });
}

function buildGraduationBannerHtml(word, detailText) {
  return `<div style="margin-top:12px; background:#fff8e6; border:1.5px solid #ffd8a8; color:#b76e00; padding:11px 14px; border-radius:10px; font-size:14px; font-weight:600; text-align:left; box-shadow:0 4px 12px rgba(183,110,0,0.1);">🎉 恭喜！「${word}」达成毕业标准${detailText}，已自动移入【已掌握毕业库】！</div>`;
}

function showGraduationBanner(word, acc) {
  const fb = document.getElementById('test-feedback');
  if (fb) fb.innerHTML += buildGraduationBannerHtml(word, ` (正确率 ${acc}%)`);
}

function recordTestOffline(item, isCorrect, isOverride, prevConsec, prevProf, prevIsMis) {
  if (isOverride) {
    item.mistake_count = Math.max(0, (item.mistake_count || 0) - 1);
    item.consecutive_correct = (prevConsec ?? (item.consecutive_correct || 0)) + 1;
    item.proficiency_level = Math.min(4, (prevProf ?? (item.proficiency_level || 0)) + 1);
    item.is_mistake = prevIsMis !== undefined ? prevIsMis : (item.mistake_count > 0 ? 1 : 0);
    if (item.consecutive_correct >= 3) item.is_mistake = 0;
  } else if (isCorrect) {
    item.test_count = (item.test_count || 0) + 1;
    item.consecutive_correct = (item.consecutive_correct || 0) + 1;
    item.proficiency_level = Math.min(4, (item.proficiency_level || 0) + 1);
    if (item.consecutive_correct >= 3) item.is_mistake = 0;
  } else {
    item.test_count = (item.test_count || 0) + 1;
    item.mistake_count = (item.mistake_count || 0) + 1;
    item.is_mistake = 1;
    item.consecutive_correct = 0;
    item.proficiency_level = Math.max(0, (item.proficiency_level || 0) - 1);
  }

  const correctCount = Math.max(0, (item.test_count || 1) - (item.mistake_count || 0));
  const acc = Math.round((correctCount / Math.max(1, item.test_count || 1)) * 100);
  item.accuracy = acc;

  let graduatedJustNow = false;
  if (!item.is_graduated && (item.consecutive_correct >= 3 || (acc >= 76 && (item.test_count || 0) >= 3))) {
    item.is_graduated = 1;
    item.graduated_at = new Date().toLocaleString();
    graduatedJustNow = true;
  }
  return { graduated_just_now: graduatedJustNow, accuracy: acc };
}

function submitAnswer() {
  if (testWaitingNext) { testIdx++; return loadTestQuestion(); }
  const inputEl = document.getElementById('test-input');
  const input = inputEl.value.trim();
  const item = testQueue[testIdx];
  if (!item) return;

  const itemLang = item.lang || currentLang;
  const isEnMode = itemLang === 'en';
  const isEsMode = itemLang === 'es';
  const isChineseOnly = isEnMode || (isEsMode && isEsRecogMode());
  const isCorrect = isMeaningMatch(input, item.trans, item.word, item.kana, { chineseOnly: isChineseOnly, lang: itemLang });
  const accentTip = (isEsMode && isCorrect && !isChineseOnly && /[áéíóúüñ]/i.test(item.word) && input.toLowerCase() !== item.word.toLowerCase() && !/[\u4e00-\u9fa5]/.test(input))
    ? `<div style="margin-top:5px;color:#d9480f;font-size:12.5px;">💡 注意西语标准重音拼写：<strong>${item.word}</strong></div>` : '';
  lastTestWrongId = isCorrect ? null : item.id;

  fetch('/api/test_record', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ id: item.id, is_correct: isCorrect ? 1 : 0, user_input: input })
  })
    .then(r => { if (!r.ok) throw new Error('Offline'); return r.json(); })
    .then(res => {
      if (res?.graduated_just_now) { showGraduationBanner(item.word, res.accuracy); refreshStatsBadges(); }
    })
    .catch(() => {
      const localRes = recordTestOffline(item, isCorrect);
      if (localRes?.graduated_just_now) showGraduationBanner(item.word, localRes.accuracy);
    });

  const paHtml = getPitchAccentHtml(item.kana, item.pitch_accent, item);
  const exHtml = item.example ? `<br>考点例句: <span style="color:#666; font-size:13px; font-style:italic;">📌 ${item.example}</span>` : '';
  const wordLbl = isEnMode ? '英文原词' : (isEsMode ? '西语原词' : '汉字原词');
  const subKanaTxt = (isEnMode || isEsMode) ? (item.kana ? `<span style="color:#0071e3;">${item.kana}</span>` : '') : `(${item.kana || '无假名'})`;
  const wordStyle = isCorrect ? '' : ' style="color:var(--danger); font-size:17px;"';
  const okMsg = isChineseOnly ? '✅ 回答正确！精准识别词义！' : (isEsMode ? '✅ ¡Muy bien! 西语听写/释义答对了！' : '✅ 回答正确！精准听懂了！');
  const errMsg = isChineseOnly ? '❌ 没答出词义！已记入重点错题本' : '❌ 没反应出来！已记入重点错题本';

  document.getElementById('test-feedback').innerHTML = `
    <div class="${isCorrect ? 'correct' : 'incorrect'}">${isCorrect ? okMsg : errMsg}</div>
    ${accentTip}
    <div class="word-reveal">
      ${isCorrect ? '' : `你的回答: <span style="color:#86868b;">${input || '(空)'}</span><br>`}${wordLbl}: <strong${wordStyle}>${item.word}</strong> ${subKanaTxt} ${paHtml}
      <br>标准释义: <span style="color:var(--primary); font-weight:600;">${item.trans}</span>
      ${exHtml}
    </div>
    ${isCorrect ? '' : `
      <div style="margin-top:10px; display:flex; gap:8px; justify-content:center; flex-wrap:wrap;">
        <button class="pill-btn" onclick="overrideCorrect(${item.id})">💡 意思对，算我过 [Y]</button>
        <button class="pill-btn" style="background:#fff3bf; color:#d9480f; border:1.5px solid #ffe066; font-weight:700;" onclick="openMnemonicModal('${escJsStr(item.word)}', '${escJsStr(item.kana)}', '${escJsStr(item.trans)}', ${item.id})">🧠 记不住？看 AI 脑洞谐音梗</button>
      </div>`}`;

  testWaitingNext = true;
  inputEl.disabled = true;
  setText('btn-submit', '下一题 [Enter]');
}

function overrideLastWrongIfAny() {
  if (!lastTestWrongId) return;
  const id = lastTestWrongId;
  lastTestWrongId = null;
  overrideCorrect(id);
}

function overrideCorrect(id) {
  lastTestWrongId = null;
  const item = testQueue[testIdx];
  const snap = currentTestSnapshot || {};
  fetch('/api/test_record', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      id, is_correct: 1, is_override: true, user_input: 'override',
      prev_consecutive: snap.consecutive_correct ?? 0,
      prev_proficiency: snap.proficiency_level ?? 0,
      prev_is_mistake: snap.is_mistake ?? 0
    })
  })
    .then(r => { if (!r.ok) throw new Error('Offline'); return r.json(); })
    .then(res => {
      if (res && item) {
        Object.assign(item, {
          test_count: res.test_count, mistake_count: res.mistake_count,
          consecutive_correct: res.consecutive_correct, is_mistake: res.is_mistake,
          accuracy: res.accuracy, is_graduated: res.is_graduated
        });
      }
      const gradHtml = res?.graduated_just_now
        ? (refreshStatsBadges(), buildGraduationBannerHtml(res.word || item.word, ` (连对 ${res.consecutive_correct} 次 / 正确率 ${res.accuracy}%)`))
        : '';
      document.getElementById('test-feedback').innerHTML = `<div class="correct">✅ 已手动改判为【正确】！(已撤回错题记录，正确率计为 100%)</div>` + gradHtml;
    })
    .catch(() => {
      if (!item) return;
      const localRes = recordTestOffline(item, true, true, snap.consecutive_correct, snap.proficiency_level, snap.is_mistake);
      const gradHtml = localRes?.graduated_just_now ? buildGraduationBannerHtml(item.word, '') : '';
      document.getElementById('test-feedback').innerHTML = `<div class="correct">✅ 已手动改判为【正确】！(离线保存，已撤回错题)</div>` + gradHtml;
    });
}

function skipTestWord() {
  if (!testWaitingNext) submitAnswer();
  else { testIdx++; loadTestQuestion(); }
}

/* ================= 泛听磨耳朵逻辑 ================= */
function setListenRange(s, e) {
  document.getElementById('start-idx').value = s;
  document.getElementById('end-idx').value = Math.min(e, allWords.length);
}

function startListen() {
  stopListen();
  const s = parseInt(document.getElementById('start-idx').value) || 1;
  const e = parseInt(document.getElementById('end-idx').value) || 50;
  listenQueue = allWords.filter(w => w.displayIndex >= s && w.displayIndex <= e);
  if (!listenQueue.length) return alert('该区间没有词汇！');
  listenIdx = 0;
  isListenPaused = false;
  playNextListen();
}

function playNextListen() {
  if (isListenPaused || listenIdx >= listenQueue.length) {
    if (listenIdx >= listenQueue.length) {
      setText('listen-status', '✅ 泛听完成！');
      document.querySelectorAll('tr.playing-row').forEach(r => r.classList.remove('playing-row'));
    }
    return;
  }
  const item = listenQueue[listenIdx];
  setText('listen-status', `🔊 正在播放: [${item.displayIndex}号] ${item.word} (${item.kana || ''}) - ${item.trans}`);

  document.querySelectorAll('tr.playing-row').forEach(r => r.classList.remove('playing-row'));
  const row = document.getElementById(`row-${item.id}`);
  if (row) { row.classList.add('playing-row'); row.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); }

  const scheduleNext = () => {
    listenIdx++;
    listenTimer = setTimeout(playNextListen, (parseFloat(document.getElementById('interval-sec').value) || 1) * 1000);
  };
  if (!item.path) return scheduleNext();

  listenAudio = new Audio('/' + item.path);
  listenAudio.onended = scheduleNext;
  listenAudio.onerror = scheduleNext;
  listenAudio.play();
}

function pauseListen() {
  isListenPaused = !isListenPaused;
  if (isListenPaused) {
    if (listenAudio) listenAudio.pause();
    clearTimeout(listenTimer);
    setText('listen-status', '⏸ 暂停中...');
  } else {
    listenAudio ? listenAudio.play() : playNextListen();
  }
}

function stopListen() {
  isListenPaused = false;
  listenQueue = [];
  if (listenAudio) listenAudio.pause();
  clearTimeout(listenTimer);
  document.querySelectorAll('tr.playing-row').forEach(r => r.classList.remove('playing-row'));
  setText('listen-status', '⏹ 已停止');
}

/* ================= 艾宾浩斯复习卡片逻辑 ================= */
function startReview() {
  fetch(`/api/list?lang=${currentLang}&filter=due_review`)
    .then(r => r.json())
    .then(words => {
      if (!words?.length) return alert('🎉 太棒了！当前没有到期需要复习的词汇。');
      reviewQueue = words;
      reviewIdx = 0;
      ['test', 'listen', 'manage'].forEach(m => {
        const el = document.getElementById(`mode-${m}`);
        if (el) el.style.display = 'none';
        const tab = document.getElementById(`tab-${m}`);
        if (tab) tab.className = 'tab-btn';
      });
      document.getElementById('review-card').style.display = 'block';
      loadReviewCard();
    })
    .catch(() => alert('加载待复习词汇失败，请稍后重试'));
}

function stopReview() {
  document.getElementById('review-card').style.display = 'none';
  if (reviewAudio) reviewAudio.pause();
  switchMode('test'); // switchMode 内部已触发 refresh()，避免重复请求
}

function loadReviewCard() {
  if (reviewIdx >= reviewQueue.length) {
    document.getElementById('review-card').style.display = 'none';
    alert('🎉 本轮复习完成！已根据艾宾浩斯曲线自动更新下次复习时间。');
    return stopReview();
  }
  const item = reviewQueue[reviewIdx];
  setText('review-progress', `复习进度: 第 ${reviewIdx + 1} / ${reviewQueue.length} 词`);
  setText('review-word', item.word);
  document.getElementById('review-kana').innerHTML = `${item.kana || ''} ${getPitchAccentHtml(item.kana, item.pitch_accent)}`;
  const speechRes = document.getElementById('review-speech-result');
  if (speechRes) speechRes.style.display = 'none';
  const transEl = document.getElementById('review-trans');
  if (transEl) { transEl.innerText = item.trans; transEl.style.display = 'none'; }
  const revealBtn = document.getElementById('review-reveal-btn');
  if (revealBtn) revealBtn.style.display = 'inline-block';
  playReviewAudio();
}

function toggleReviewTrans() {
  const transEl = document.getElementById('review-trans');
  const revealBtn = document.getElementById('review-reveal-btn');
  if (!transEl) return;
  const show = transEl.style.display === 'none';
  transEl.style.display = show ? 'block' : 'none';
  if (revealBtn) revealBtn.style.display = show ? 'none' : 'inline-block';
}

function playReviewAudio() {
  const item = reviewQueue[reviewIdx];
  if (!item?.path) return;
  if (reviewAudio) reviewAudio.pause();
  reviewAudio = new Audio('/' + item.path);
  reviewAudio.play();
}

function rateWord(rate) {
  if (reviewIdx >= reviewQueue.length) return;
  const backendRate = { forgot: 'forget', hard: 'vague', good: 'easy' }[rate] || rate;
  fetch('/api/quick_rate_card', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ id: reviewQueue[reviewIdx].id, rate: backendRate })
  })
    .then(r => r.json())
    .then(() => refreshStatsBadges())
    .catch(console.error)
    .finally(() => { reviewIdx++; loadReviewCard(); });
}

document.addEventListener('visibilitychange', () => {
  if (!document.hidden) refresh();
});
