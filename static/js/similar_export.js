// ================= 1. 语种自适应渲染器 (日语NHK声调 vs 英语词性/托业特色标签) =================
const EN_POS_MAP = {
  n: ['n. 名词', 'pos-n'], v: ['v. 动词', 'pos-v'], vt: ['vt. 及物动词', 'pos-v'],
  vi: ['vi. 不及物动词', 'pos-v'], adj: ['adj. 形容词', 'pos-adj'], adv: ['adv. 副词', 'pos-adv'],
  prep: ['prep. 介词', 'pos-prep'], conj: ['conj. 连词', 'pos-prep'], phrase: ['商务词组', 'pos-phrase']
};

function getEnglishFeatureBadges(w) {
  if (!w) return '';
  const trans = (w.trans || '').trim();
  const word = (w.word || '').trim();
  const badges = [];

  let pos = (trans.match(/^([a-zA-Z]+)\./)?.[1] || '').toLowerCase();
  if (!pos) {
    if (word.includes(' ')) pos = 'phrase';
    else if (word.toLowerCase().endsWith('ly')) pos = 'adv';
    else if (/(tion|sion|ment|ness|ity|ance|ence|cy|er|or)$/i.test(word)) pos = 'n';
    else if (/(ous|ive|able|ible|al|ful|ic|ed|ant|ent)$/i.test(word)) pos = 'adj';
  }
  if (EN_POS_MAP[pos]) badges.push(`<span class="pos-badge-en ${EN_POS_MAP[pos][1]}">${EN_POS_MAP[pos][0]}</span>`);

  if (/托业|高频|考点/.test(trans)) badges.push('<span class="toeic-badge-en">💼 托业高频</span>');
  else if (/[；;]/.test(trans)) badges.push('<span class="toeic-badge-en">🔥 多义常考</span>');

  badges.push(`<span class="pos-badge-en" style="background:#f8f9fa; color:#495057; border:1px solid #dee2e6; cursor:pointer;" onclick="speakAccent('${escJsStr(word)}', 'en-GB')" title="点击试听英式口音 (TOEIC 英音特训)">🇬🇧 英音</span>`);
  return badges.join('');
}

// speakAccent 由 local_speech.js 统一提供

const ES_POS_MAP = {
  'f': ['f. 阴性名词', 'pos-n'], 'm': ['m. 阳性名词', 'pos-prep'],
  'n': ['n. 名词', 'pos-n'], 'v': ['v. 动词', 'pos-v'],
  'adj': ['adj. 形容词', 'pos-adj'], 'adv': ['adv. 副词', 'pos-adv'],
  'prep': ['prep. 介词', 'pos-prep'], 'conj': ['conj. 连词', 'pos-prep'],
  'loc': ['高频短语', 'pos-phrase']
};

function getSpanishFeatureBadges(w) {
  if (!w) return '';
  const trans = (w.trans || '').trim();
  const kana = (w.kana || '').trim();
  const word = (w.word || '').trim();
  const badges = [];
  if (/\b阴\b|\bf\./i.test(trans + ' ' + kana) || /^la\s+/i.test(word)) {
    badges.push('<span class="pos-badge-en pos-es-f">♀ 阴性 f.</span>');
  } else if (/\b阳\b|\bm\./i.test(trans + ' ' + kana) || /^el\s+/i.test(word)) {
    badges.push('<span class="pos-badge-en pos-es-m">♂ 阳性 m.</span>');
  } else {
    const pos = ((trans + ' ' + kana).match(/\b(v|adj|adv|prep|conj|loc|n)\./i)?.[1] || '').toLowerCase();
    if (ES_POS_MAP[pos]) badges.push(`<span class="pos-badge-en ${ES_POS_MAP[pos][1]}">${ES_POS_MAP[pos][0]}</span>`);
  }
  if (/不规则|变位/.test(kana + trans)) badges.push('<span class="toeic-badge-en">⚡ 不规则变位</span>');
  badges.push(`<span class="pos-badge-en" style="background:#fff4e6;color:#d9480f;border:1px solid #ffd8a8;cursor:pointer;" onclick="speakAccent('${escJsStr(word)}','es-ES')" title="西班牙本土口音 (es-ES)">🇪🇸 西音</span>`);
  badges.push(`<span class="pos-badge-en" style="background:#f8f9fa;color:#495057;border:1px solid #dee2e6;cursor:pointer;" onclick="speakAccent('${escJsStr(word)}','es-MX')" title="拉丁美洲口音 (es-MX)">🇲🇽 拉美</span>`);
  return badges.join('');
}

function getPitchAccentHtml(kana, pitch, wordObj) {
  if (currentLang === 'en') return getEnglishFeatureBadges(wordObj || { kana, trans: '' });
  if (currentLang === 'es') return getSpanishFeatureBadges(wordObj || { kana, trans: '' });
  if (!kana) return '';
  const pNum = parseInt((pitch === undefined || pitch === null || pitch === '') ? '0' : pitch, 10);
  const typeName = pNum === 1 ? '头高' : (pNum >= 2 ? '中高' : '平板');
  const circ = ['⓪', '①', '②', '③', '④', '⑤', '⑥', '⑦', '⑧'][pNum] || `[${pNum}]`;
  return `<span class="pitch-badge" title="NHK 声调: ${typeName}型 (${circ})">${circ} ${typeName}</span>`;
}

// ================= 1.5 西/日/英三语界面全方位自适应切换 =================
function syncLangUiTheme() {
  const isEn = currentLang === 'en';
  const isEs = currentLang === 'es';
  document.body.classList.toggle('lang-en', isEn);
  document.body.classList.toggle('lang-es', isEs);
  const pick = (esVal, enVal, jaVal) => (isEs ? esVal : (isEn ? enVal : jaVal));

  const uiMap = [
    ['tab-test', 'innerText', '🇪🇸 西语听写 / 识词实战', '👁️ 看词识义 (TOEIC 认词实战)', '✍️ 实战听写 (听音辨义核心考法)'],
    ['subtab-dictation', 'innerText', '🇪🇸 西语听写 / 看词双模式', '👁️ 看英文写中文 (TOEIC 识义)', '✍️ 听音辨义核心实战'],
    ['subtab-toeic-cloze', 'innerText', '📝 西语 AI 语境填空 (3句×2遍)', '📝 TOEIC AI 语境填空 (3句×2遍)', '📝 日语 AI 语境填空 (3句×2遍)'],
    ['subtab-reading-exam', 'innerText', '📖 DELE 西语微读解 (AI 命题机)', '📖 TOEIC 商务微读解 (AI 命题机)', '📖 EJU 日语微读解 (AI 命题机)'],
    ['btn-start-test', 'innerText', '🚀 开始西语测试', '🚀 开始识义测试', '🚀 开始听写测试'],
    ['new-word', 'placeholder', '输入西语单词或短语（支持自定义释义，如：desarrollar 或 desarrollar: v. 发展）', '输入英语单词或短语 (如：outdated 或 outdated: adj. 过时的)', '输入日语单词 (可带括号注音，如：定着(ていちゃく))'],
    ['th-main-word-col', 'innerText', '西语单词 / 词性阴阳性 & 重音变位', '英语单词 / 国际音标 (IPA) & 词性考点', '内容 / 假名注音 & 声调'],
    ['th-grad-word-col', 'innerText', '西语单词 / 词性阴阳性 & 重音变位', '英语单词 / 国际音标 (IPA) & 词性考点', '内容 / 假名注音 & 声调'],
    ['search-kw', 'placeholder', '🔍 搜索西语单词 / 词性 / 中文释义...', '🔍 搜索英语单词 / 音标 / 释义...', '🔍 搜索日语单词 / 假名 / 释义...'],
    ['grad-search-kw', 'placeholder', '🔍 搜索已毕业西语单词 / 释义...', '🔍 搜索已毕业英语单词 / 音标 / 释义...', '🔍 搜索已毕业日语单词 / 假名 / 释义...'],
    ['btn-export-study-book', 'innerHTML', '📖 导出西语 DELE 词书 / 默写卷 (A4/PDF)', '📖 导出 TOEIC 托业宝典 / 默写卷 (A4/PDF)', '📖 导出 EJU 日语红宝书 / 默写卷 (A4/PDF)'],
    ['ocr-title-txt', 'innerText', '📸 西班牙语教材 / DELE 真题 AI 扫题提词器', '📸 TOEIC 英语真题 / 讲义 AI 扫题提词器', '📸 EJU / JLPT 日语真题 AI 扫题提词器'],
    ['ocr-desc-txt', 'innerText', '拍照上传西语课本、DELE 试卷或粘贴西语段落，AI 自动提炼高频生词并标注阴阳性、重音、不规则变位与西语例句！', '上传英语试卷截图或粘贴英文段落，AI 自动提炼核心词并标注 IPA 音标、词性与商务例句！', '上传日语试卷或粘贴真题段落，AI 自动提炼核心考点词并标注假名、声调与例句！'],
    ['ocr-text-input', 'placeholder', '或在此处粘贴西班牙语文章、新闻或 DELE 阅读段落...', '或在此处粘贴 TOEIC / 英语阅读段落...', '或在此处粘贴 EJU / JLPT 日语真题段落...'],
    ['cloze-loading', 'innerText', '⏳ AI 正在为你现场编写 3 句西班牙语真实语境填空题...', '⏳ AI 正在为你现场编写 3 句 TOEIC 商务语境填空题...', '⏳ AI 正在为你现场编写 3 句日语语境填空题...']
  ];
  uiMap.forEach(([id, prop, esVal, enVal, jaVal]) => {
    const el = document.getElementById(id);
    if (el) el[prop] = pick(esVal, enVal, jaVal);
  });

  ['es-manage-charbar', 'es-oral-charbar'].forEach(id => {
    const bar = document.getElementById(id);
    if (bar) bar.style.display = isEs ? 'flex' : 'none';
  });

  const ocrLevel = document.getElementById('ocr-level');
  if (ocrLevel) {
    const cur = ocrLevel.value || '';
    if (isEs && !cur.startsWith('DELE')) {
      ocrLevel.innerHTML = '<option value="DELE_A2">DELE A2 基础高频词</option><option value="DELE_B1" selected>DELE B1 核心实用词</option><option value="DELE_B2">DELE B2 进阶学术/商务词</option><option value="DELE_C1">DELE C1 高阶地道表达</option>';
    } else if (isEn && !cur.startsWith('TOEIC')) {
      ocrLevel.innerHTML = '<option value="TOEIC_P5">TOEIC Part 5/6 高频语法与词汇</option><option value="TOEIC_P7">TOEIC Part 7 商务阅读核心词</option><option value="TOEIC_900">TOEIC 850+ 熟词僻义与固定搭配</option>';
    } else if (!isEs && !isEn && (cur.startsWith('DELE') || cur.startsWith('TOEIC'))) {
      ocrLevel.innerHTML = '<option value="EJU">EJU 留考核心学术词</option><option value="N1">JLPT N1 难点词</option><option value="N2">JLPT N2 核心词</option>';
    }
  }
}

// ================= 1.8 全自动·被动式【词库内相似词多维对比矩阵】逻辑 =================
let similarGroupsData = [];
let currentSimDim = 'all';
let currentSimInlineMode = 'full';

function loadSimilarGroupsPassive(renderNow = false) {
  fetch(`/api/similar_groups?lang=${currentLang}`)
    .then(r => r.json())
    .then(res => {
      if (res.status !== 'ok') return;
      similarGroupsData = res.groups || [];
      const c = res.counts || {};
      [
        ['similar-badge', c.total || 0],
        ['sim-cnt-all', c.total || 0],
        ['sim-cnt-cn', c.cn_similar || 0],
        ['sim-cnt-en', c.en_similar || 0],
        ['sim-cnt-root', c.root_family || 0]
      ].forEach(([id, val]) => setText(id, val));
      if (renderNow || currentMode === 'similar') renderSimilarMatrix();
    })
    .catch(() => {});
}

function filterSimilarDim(dim) {
  currentSimDim = dim;
  ['all', 'cn_similar', 'en_similar', 'root_family'].forEach(d => {
    const btn = document.getElementById('sim-dim-' + d);
    if (!btn) return;
    const active = d === dim;
    btn.style.background = active ? '#5f3dc4' : '';
    btn.style.color = active ? '#fff' : '';
    btn.style.borderColor = active ? '#5f3dc4' : '';
  });
  renderSimilarMatrix();
}

function setSimilarInlineMode(m) {
  currentSimInlineMode = m;
  ['full', 'no_cn', 'no_en'].forEach(k => {
    const btn = document.getElementById('sim-view-' + k);
    if (!btn) return;
    btn.style.background = k === m ? '#1d1d1f' : '';
    btn.style.color = k === m ? '#fff' : '';
  });
  renderSimilarMatrix();
}

function renderSimilarMatrix() {
  const container = document.getElementById('similar-matrix-container');
  if (!container) return;

  const list = currentSimDim === 'all' ? similarGroupsData : similarGroupsData.filter(g => g.dimension === currentSimDim);
  if (!list.length) {
    container.innerHTML = `<div style="text-align:center; padding:45px 20px; color:#86868b;">
      🧬 当前词库在该维度下暂无配对相似词。<br>
      <span style="font-size:12px; color:#aaa;">系统严格只从你词库内部已有的词中自动配对（绝不无中生有）。随着你继续录入新词，后台将自动实时碰撞生成对比表！</span>
    </div>`;
    return;
  }

  const dimColors = { cn_similar: '#0071e3', en_similar: '#d9480f', root_family: '#5f3dc4' };

  container.innerHTML = list.map((g, idx) => {
    const dColor = dimColors[g.dimension] || '#1d1d1f';
    const rowsHtml = g.words.map(w => {
      const misHtml = (w.is_mistake || w.mistake_count > 0) ? `<span class="mistake-badge" style="margin-left:6px;">🚨 错${w.mistake_count || 1}次</span>` : '';
      const badgesHtml = currentLang === 'en' ? getEnglishFeatureBadges(w) : (currentLang === 'es' ? getSpanishFeatureBadges(w) : '');

      const wordDisplay = currentSimInlineMode === 'no_en'
        ? `<div onclick="this.innerHTML='<strong>${escJsStr(w.word)}</strong> <span style=\\'color:#0071e3;font-size:12px;\\'>${escJsStr(w.kana)}</span>'" style="cursor:pointer; border-bottom:1.5px dashed #888; color:#888; font-size:12px; padding:4px 0;" title="点击刮开查看英文原词">📝 [点击刮开默写单词] ${w.pos || ''}</div>`
        : `<div><strong style="font-size:15px; color:#1d1d1f;">${w.word}</strong> ${misHtml}<div style="font-size:12px; color:#0071e3; margin-top:2px;">${w.kana || ''} ${badgesHtml}</div></div>`;

      const transDisplay = currentSimInlineMode === 'no_cn'
        ? `<div onclick="this.innerText='${escJsStr(w.trans)}'; this.style.color='#1d1d1f'; this.style.border='none';" style="cursor:pointer; border-bottom:1.5px dashed #0071e3; color:#0071e3; font-size:12px; padding:4px 0;" title="点击刮开核对中文释义">✍️ [点击刮开核对中文释义]</div>`
        : `<div contenteditable="true" onblur="updateTrans(${w.id}, this); setTimeout(()=>loadSimilarGroupsPassive(true), 300);" style="font-size:13px; color:#222; font-weight:500;" title="点击可直接修改词库释义，对比表实时同步">${w.trans}</div>`;

      const diffDisplay = currentSimInlineMode === 'no_cn'
        ? '<div style="font-size:12px; color:#999;">💡 [默写完点击左侧刮开核对辨析要点]</div>'
        : `<div style="font-size:12px; color:#495057; margin-bottom:4px;"><strong>💡 辨析点：</strong>${w.diff_point}</div>`;

      let exText = w.example || '';
      if (currentSimInlineMode === 'no_en' && exText) {
        const cleanTarget = w.word.replace(/^[\.\s]+|[\.\s]+$/g, '');
        if (cleanTarget) exText = exText.replace(new RegExp(cleanTarget, 'ig'), '________');
      }

      return `<tr>
        <td width="230">${wordDisplay}</td>
        <td width="260">${transDisplay}</td>
        <td>${diffDisplay}${exText ? `<div style="font-size:12px; color:#666; font-style:italic;">📌 ${exText}</div>` : ''}</td>
        <td width="60" style="text-align:center;">${w.path ? `<button class="btn-secondary" style="padding:4px 9px;" onclick="new Audio('/${w.path}').play()">▶️</button>` : ''}</td>
      </tr>`;
    }).join('');

    return `
      <div class="sim-matrix-card">
        <div class="sim-matrix-hdr">
          <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap;">
            <span style="background:${dColor}; color:#fff; font-size:11px; font-weight:700; padding:3px 9px; border-radius:6px;">${g.dimension_label}</span>
            <strong style="font-size:15px; color:#1d1d1f;">第 ${idx + 1} 组：${g.title}</strong>
            ${g.has_mistake ? '<span style="background:#fff1f0; color:#ff3b30; font-size:11px; font-weight:700; padding:2px 7px; border-radius:6px;">🔥 含错题本词汇</span>' : ''}
          </div>
          <div style="font-size:12px; color:#495057; font-weight:600;">${currentSimInlineMode === 'no_cn' ? '🎯 [隐去汉语自测模式]' : `🎯 ${g.summary_tip}`}</div>
        </div>
        <table>
          <thead><tr><th>库内原词 / 音标 & 词性</th><th>中文核心释义 (可点击修改)</th><th>多角度对比辨析 & 语境例句</th><th style="text-align:center;">发音</th></tr></thead>
          <tbody>${rowsHtml}</tbody>
        </table>
      </div>`;
  }).join('');
}

// ================= 1.9 A4 导出与默写版本选择器弹窗 =================
let currentExportTarget = 'vocab';

function openExportBookModal(targetType) {
  currentExportTarget = targetType || 'vocab';
  const overlay = document.getElementById('export-modal-overlay');
  if (!overlay) return;
  const isSim = currentExportTarget === 'similar';
  setText('export-modal-title', isSim
    ? '🧬 导出 A4 相似词多维对比 & 默写卷 (PDF)'
    : (currentLang === 'es' ? '📖 导出西班牙语 DELE 词汇宝典 & 默写卷 (A4/PDF)' : (currentLang === 'en' ? '📖 导出 TOEIC 托业词汇宝典 & 默写卷 (A4/PDF)' : '📖 导出 EJU 留考冲刺红宝书 & 默写卷 (A4/PDF)')));
  const scopeBox = document.getElementById('export-scope-box');
  if (scopeBox) scopeBox.style.display = isSim ? 'none' : 'block';
  overlay.style.display = 'flex';
}

function closeExportBookModal() {
  const overlay = document.getElementById('export-modal-overlay');
  if (overlay) overlay.style.display = 'none';
}

function highlightExportRadio(labelEl) {
  const container = labelEl.parentElement;
  if (!container) return;
  container.querySelectorAll('label').forEach(l => { l.style.border = '1.5px solid #e5e5ea'; l.style.background = '#fff'; });
  labelEl.style.border = '2px solid #0071e3';
  labelEl.style.background = '#f4f9ff';
}

function confirmExportBook() {
  const mode = document.querySelector('input[name="export_dict_mode"]:checked')?.value || 'no_cn';
  if (currentExportTarget === 'similar') {
    const groups = currentSimDim === 'all' ? similarGroupsData : similarGroupsData.filter(g => g.dimension === currentSimDim);
    LocalExport.exportSimilarBook(groups, currentLang, mode);
  } else {
    const scope = document.getElementById('export-scope-select')?.value || 'all';
    if (scope === 'selected' && !selectedWordIds.size) {
      return alert('请先在词库列表中勾选需要导出的单词，或选择“全部词库 / 仅重点错题本”！');
    }
    let list = allWords.slice();
    if (scope === 'selected') list = allWords.filter(w => selectedWordIds.has(String(w.id)));
    else if (scope === 'mistakes') list = allWords.filter(w => w.is_mistake === 1 || (w.mistake_count || 0) > 0);
    LocalExport.exportStudyBook(list, currentLang, mode);
  }
  closeExportBookModal();
}
