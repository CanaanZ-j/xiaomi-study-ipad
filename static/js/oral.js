// ====================================================================
// 🎙️ 口语盲练 & 智能挑刺板块逻辑
// ====================================================================
let oralHistory = [];
let oralAudioObj = null;
let isOralLoading = false;
let bubbleCounter = 0;

function syncOralScenarioLabels() {
  const sel = document.getElementById('oral-scenario');
  if (!sel) return;
  const curVal = sel.value || 'daily';
  const opts = currentLang === 'es'
    ? [
        ['daily', '☕ 马德里咖啡馆朋友闲聊 (地道西班牙口语/破冰)'],
        ['academic', '🇪🇸 DELE 口语考官 / 西语教授 (高分表达与语法纠错)'],
        ['interview', '💼 西语留学与职场面试官 (逻辑追问与变位强化)']
      ]
    : (currentLang === 'en'
      ? [
          ['daily', '☕ 英语母语朋友日常闲聊 (地道口语/连读表达)'],
          ['interview', '💼 外企/留学英语面试官 (高频提问与追问)'],
          ['academic', '📚 英文商务会议 & 学术讨论 (精准专业表达)']
        ]
      : [
          ['interview', '🎓 日本大学学部 EJU 面试官 (严肃提问/追问)'],
          ['daily', '☕ 关东大学同学日常闲聊 (地道口语/破冰)'],
          ['academic', '📚 ゼミ大学教授 Office Hour (严谨学术探究)']
        ]);
  sel.innerHTML = opts.map(([v, t]) => `<option value="${v}">${t}</option>`).join('');
  if ([...sel.options].some(o => o.value === curVal)) sel.value = curVal;
}

function initOralMode() {
  syncOralScenarioLabels();
  bindImeEvents();
  loadOralHistoryAndStart();
}

function bindImeEvents() {
  const input = document.getElementById('oral-user-input');
  if (!input || input.dataset.imeBound) return;
  input.dataset.imeBound = 'true';
  // 仅保留 Cmd/Ctrl + Enter 发送，普通回车纯粹用于输入法选词或换行
  input.addEventListener('keydown', e => {
    if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
      e.preventDefault();
      sendOralMessage();
    }
  });
}

function loadOralHistoryAndStart() {
  bindImeEvents();
  const scenario = document.getElementById('oral-scenario').value;
  const container = document.getElementById('oral-chat-container');
  if (container) container.innerHTML = '<div style="text-align:center; color:#86868b; padding:20px; font-size:13px;">⌛ 正在加载场景历史对话...</div>';

  fetch(`/api/oral_history?scenario=${scenario}&lang=${currentLang}`)
    .then(r => r.json())
    .then(res => {
      if (container) container.innerHTML = '';
      oralHistory = [];
      const list = res?.history || [];
      if (!list.length) return requestOralTurn('');
      list.forEach(item => {
        if (item.role === 'user') {
          oralHistory.push({ role: 'user', text: item.text });
          appendUserBubble(item.text);
        } else {
          oralHistory.push({ role: 'model', text: item.text });
          appendAiOralBubble({
            reply_ja: item.text, kana: item.kana, trans: item.trans,
            audio_url: item.audio_url, feedback: item.feedback
          });
        }
      });
    })
    .catch(() => { if (container) container.innerHTML = ''; requestOralTurn(''); });
}

function clearOralHistorySession() {
  const scenario = document.getElementById('oral-scenario').value;
  if (!confirm('确定要清空当前场景的所有聊天记录并重新开始对话吗？')) return;
  fetch('/api/clear_oral_history', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ scenario, lang: currentLang })
  }).then(() => {
    oralHistory = [];
    const container = document.getElementById('oral-chat-container');
    if (container) container.innerHTML = '';
    if (oralAudioObj) oralAudioObj.pause();
    document.getElementById('oral-user-input').value = '';
    requestOralTurn('');
  });
}

function requestOralTurn(userText) {
  if (isOralLoading) return;
  isOralLoading = true;
  const sendBtn = document.getElementById('oral-send-btn');
  if (sendBtn) { sendBtn.disabled = true; sendBtn.innerText = '正在思考...'; }
  setText('oral-model-indicator', '⚡️ 正在生成地道发音与诊断...');

  fetch('/api/oral_chat', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      message: userText,
      history: oralHistory,
      scenario: document.getElementById('oral-scenario').value,
      lang: currentLang
    })
  })
    .then(r => r.json())
    .then(res => {
      if (res.status !== 'ok') return alert('口语陪练响应提示: ' + (res.message || '未知错误'));
      const data = res.data;
      setText('oral-model-indicator', `✅ 模型: ${data.model_used || 'Gemini 3.1-flash'}`);
      if (userText) oralHistory.push({ role: 'user', text: userText });
      oralHistory.push({ role: 'model', text: data.reply_ja });
      appendAiOralBubble(data);
      replayOralAudio(data.audio_url);
    })
    .catch(err => alert('网络或服务异常: ' + err))
    .finally(() => {
      isOralLoading = false;
      if (sendBtn) { sendBtn.disabled = false; sendBtn.innerText = '发送回答 ↵'; }
    });
}

function sendOralMessage() {
  const input = document.getElementById('oral-user-input');
  const text = input.value.trim();
  if (!text) return;
  input.value = '';
  appendUserBubble(text);
  requestOralTurn(text);
}

function appendUserBubble(text) {
  const container = document.getElementById('oral-chat-container');
  const bubble = document.createElement('div');
  bubble.className = 'chat-bubble-user';
  bubble.innerText = text;
  container.appendChild(bubble);
  container.scrollTop = container.scrollHeight;
}

function appendAiOralBubble(data) {
  const container = document.getElementById('oral-chat-container');
  const bid = 'bubble-' + (++bubbleCounter);
  const bubble = document.createElement('div');
  bubble.className = 'chat-bubble-ai';

  const fb = data.feedback || {};
  let feedbackHtml = '';
  if (fb.grammar_correction) {
    const upgradesHtml = (fb.native_upgrades || []).map(u => `
      <li style="margin-bottom:4px; display:flex; align-items:center; justify-content:space-between;">
        <span>👉 <strong>${u}</strong></span>
        <button class="pill-btn" style="padding:2px 7px; font-size:11px; margin-left:8px;" onclick="addQuickWord('${escJsStr(u)}')">+ 加听写库</button>
      </li>`).join('');
    feedbackHtml = `
      <div class="diag-panel">
        <div style="font-weight:600; color:#1d1d1f; margin-bottom:5px; display:flex; align-items:center; gap:5px;">
          <span>💡 表达升级助手 (挑刺诊断)</span>
          <span style="font-size:11px; font-weight:normal; color:#86868b;">(对你上一句的诊断)</span>
        </div>
        <div style="font-size:12px; margin-bottom:4px; color:#d70015;"><strong>🔴 语法/用词分析:</strong> ${fb.grammar_correction}</div>
        <div style="font-size:12px; color:#0071e3; margin-top:6px;">
          <strong>🟢 母语者地道说法:</strong>
          <ul style="margin:4px 0 6px 18px; padding:0;">${upgradesHtml}</ul>
        </div>
        <div style="font-size:12px; color:#6e6e73; background:#fff; padding:6px 8px; border-radius:6px; border:1px dashed #e5e5ea;">
          📝 <strong>点拨:</strong> ${fb.explanation || '沉着表达，突出思考深度。'}
        </div>
      </div>`;
  }

  const roleName = document.getElementById('oral-scenario').selectedOptions[0].text.split(' ')[0];
  bubble.innerHTML = `
    <div style="display:flex; align-items:center; justify-content:space-between; margin-bottom:8px;">
      <span style="font-weight:600; font-size:13px; color:var(--subtext);">${roleName} 考官</span>
      <button class="btn-secondary" style="padding:3px 8px; font-size:12px;" onclick="replayOralAudio('${data.audio_url || ''}')">🔊 重新播放</button>
    </div>
    <div id="${bid}-sub" class="blur-subtitle" onclick="revealSubtitle('${bid}')" title="点击刮开中日双语字幕">
      <div style="font-size:12px; color:var(--primary); margin-bottom:3px;">${data.kana || ''}</div>
      <div style="font-size:16px; font-weight:600; color:#1d1d1f; line-height:1.4;">${data.reply_ja || ''}</div>
      <div style="font-size:13px; color:#6e6e73; margin-top:5px; border-top:1px dashed #eee; padding-top:4px;">${data.trans || ''}</div>
    </div>
    <div><span id="${bid}-hint" class="reveal-hint-pill" onclick="revealSubtitle('${bid}')">👁️ 听不懂？点击刮开原文字幕与中文翻译</span></div>
    ${feedbackHtml}`;

  container.appendChild(bubble);
  container.scrollTop = container.scrollHeight;
}

function revealSubtitle(bid) {
  const el = document.getElementById(bid + '-sub');
  const hint = document.getElementById(bid + '-hint');
  if (el) el.classList.toggle('revealed');
  if (hint) hint.style.display = hint.style.display === 'none' ? 'inline-flex' : 'none';
}

function replayOralAudio(url) {
  if (!url) return;
  if (oralAudioObj) oralAudioObj.pause();
  oralAudioObj = new Audio(url);
  oralAudioObj.play().catch(() => {});
}

function addQuickWord(word) {
  if (!word) return;
  fetch(`/api/add?word=${encodeURIComponent(word)}&lang=${currentLang}`)
    .then(r => r.json())
    .then(() => { alert(`已成功将「${word}」纳入听写词库与复习曲线！`); refresh(); });
}
