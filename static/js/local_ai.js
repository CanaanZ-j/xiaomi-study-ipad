/* ====================================================================
 * 小米多语种智能备考台 · 前端直连 Gemini AI 引擎（支持 西语 / 日语 / 英语）
 * 支持自定义反代 Base URL，多模型自动回退，零中间服务器
 * ==================================================================== */
(function () {
  const DEFAULT_MODELS = ['gemini-3-flash-preview', 'gemini-2.5-flash', 'gemini-flash-latest'];

  function rawFetch(url, opts) {
    return (window.__NATIVE_FETCH__ || window.fetch)(url, opts);
  }

  function stripDataUrlPrefix(b64) {
    const s = String(b64 || '');
    const idx = s.indexOf(',');
    return idx >= 0 ? s.slice(idx + 1) : s;
  }

  function parseAiJson(text) {
    let s = String(text || '').trim();
    s = s.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/i, '').trim();
    try { return JSON.parse(s); } catch (_) {}
    const mObj = s.match(/\{[\s\S]*\}/);
    if (mObj) { try { return JSON.parse(mObj[0]); } catch (_) {} }
    const mArr = s.match(/\[[\s\S]*\]/);
    if (mArr) { try { return JSON.parse(mArr[0]); } catch (_) {} }
    throw new Error('AI 返回格式解析失败，请重试');
  }

  async function callGemini(prompt, { extraParts = [], models = DEFAULT_MODELS, temperature = 0.7 } = {}) {
    const cfg = await LocalDB.getConfig();
    const apiKey = (cfg.gemini_api_key || '').trim();
    if (!apiKey) {
      throw new Error('请先点击右上角「⚙️ API Key 与设置」填入你的 Gemini API Key！');
    }
    let base = (cfg.proxy_url || '').trim().replace(/\/+$/, '');
    if (!base || !/^https?:\/\//i.test(base)) {
      base = 'https://generativelanguage.googleapis.com';
    }
    const parts = [{ text: prompt }, ...extraParts];
    let lastErr = null;
    for (const model of models) {
      const url = `${base}/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`;
      try {
        const resp = await rawFetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ role: 'user', parts }],
            generationConfig: { temperature, responseMimeType: 'application/json' }
          })
        });
        if (!resp.ok) {
          const errTxt = await resp.text().catch(() => '');
          lastErr = new Error(`模型 ${model} 返回 HTTP ${resp.status}: ${errTxt.slice(0, 160)}`);
          continue;
        }
        const json = await resp.json();
        const text = json?.candidates?.[0]?.content?.parts?.map(p => p.text || '').join('') || '';
        if (!text) { lastErr = new Error(`模型 ${model} 返回为空`); continue; }
        return { text, model };
      } catch (e) {
        lastErr = e;
      }
    }
    throw lastErr || new Error('Gemini API 请求失败，请检查网络或 API Key');
  }

  function langMeta(lang) {
    if (lang === 'es') return { name: '西班牙语', exam: 'DELE (A2-C1)', kanaHint: '词性/阴阳性(m./f./v./adj.)与IPA重音或关键不规则变位' };
    if (lang === 'en') return { name: '英语', exam: 'TOEIC 商务英语', kanaHint: '国际音标 IPA (如 /ˈreɡjʊleɪt/)' };
    return { name: '日语', exam: 'EJU 日本留学考试 / JLPT N1-N2', kanaHint: '平假名读音(kana)' };
  }

  async function lookupWordsBatch(words, lang = 'es') {
    const lm = langMeta(lang);
    const prompt = `你是专业${lm.name}词典编纂老师。请为以下 ${words.length} 个${lm.name}词条补全精准信息，严格返回 JSON 数组：
输入词条：${JSON.stringify(words)}
返回格式：[{"word":"原词(若西语名词可保留或补充常见搭配)","kana":"${lm.kanaHint}","trans":"词性+简洁精准中文释义(多义用分号分隔)","example":"一条地道自然的${lm.name}实用例句","pitch_accent":0}]
要求：日语务必填平假名和0-4声调数字；西语务必在trans标明词性(如 n.(阴)/n.(阳)/v./adj.)并在kana注明重音或关键不规则变位；英语在kana填IPA音标。`;
    const { text } = await callGemini(prompt, { temperature: 0.3 });
    const parsed = parseAiJson(text);
    return Array.isArray(parsed) ? parsed : (parsed.words || parsed.items || []);
  }

  async function extractWords({ image, mime_type, text, level = 'DELE_B1', lang = 'es' }) {
    const lm = langMeta(lang);
    const extraParts = [];
    if (image) {
      extraParts.push({ inlineData: { mimeType: mime_type || 'image/jpeg', data: stripDataUrlPrefix(image) } });
    }
    const prompt = `你是资深 ${lm.name}（${lm.exam}）教研老师。请从提供的图片或文本中提取 ${level} 难度的核心高频生词（最多 20 个，过滤掉过于基础的冠词/代词/常见初级词）。
${text ? `用户提供文本：\n${text.slice(0, 6000)}` : ''}
严格返回 JSON：{"words":[{"word":"原词","kana":"${lm.kanaHint}","pitch_accent":0,"trans":"词性+精准中文释义","example":"语境例句或短语"}]}`;
    const { text: out } = await callGemini(prompt, { extraParts, temperature: 0.4 });
    const parsed = parseAiJson(out);
    return Array.isArray(parsed) ? parsed : (parsed.words || []);
  }

  async function generateCloze({ items = [], lang = 'es' }) {
    const lm = langMeta(lang);
    const sceneRule = lang === 'es'
      ? '西班牙语真实生活/留学/职场/DELE B1-B2场景（如日常交流、租房旅行、校园讨论、职场邮件、社会新闻等，round=1与round=2必须使用完全不同的生活或商务场景！）'
      : (lang === 'en'
        ? 'TOEIC 商务职场场景（如内部邮件、会议纪要、供应链、差旅通知、客户沟通等，round=1与round=2必须使用完全不同的场景！）'
        : 'EJU 大学讲义、校园日常、日本社会评论等真实日语场景（round=1与round=2场景完全不同！）');
    const prompt = `你是资深 ${lm.name} 命题老师。请为下面 ${items.length} 个目标词各编写 1 道地道的高质量语境填空题：
目标词列表：${JSON.stringify(items)}
要求：
1. 每题生成 1 句自然地道的 ${lm.name} 句子，将目标词所在位置严格替换为五个下划线 _____（句中只能有一个 _____，且不能泄露原词）。
2. 场景要求：${sceneRule}
3. 若句子语法需要动词变位/复数/阴阳性变化，在 answer_form 写出句中实际变形形式，同时 word 字段保持输入原词不变。
4. 给出精准中文翻译 zh_translation、高频固定搭配/变位要点 collocation、2-6字场景标签 scene。
严格返回 JSON：
{"questions":[{"word_id":1,"word":"原词","answer_form":"句中正确形式","translation":"中文释义","round":1,"scene":"场景标签","sentence":"含 _____ 的完整句子","zh_translation":"整句中文翻译","collocation":"核心搭配或变位要点"}]}`;
    const { text } = await callGemini(prompt, { temperature: 0.75 });
    const parsed = parseAiJson(text);
    const qs = Array.isArray(parsed) ? parsed : (parsed.questions || []);
    return qs.map((q, idx) => {
      const src = items[idx] || {};
      return {
        word_id: q.word_id ?? src.id,
        word: src.word || q.word || '',
        answer_form: q.answer_form || src.word || q.word || '',
        translation: src.translation || q.translation || '',
        round: q.round || src.round || 1,
        scene: q.scene || (lang === 'es' ? '西语语境' : '商务语境'),
        sentence: String(q.sentence || '').includes('___') ? q.sentence : `${q.sentence || ''} _____`,
        zh_translation: q.zh_translation || '',
        collocation: q.collocation || ''
      };
    });
  }

  async function generateExam({ targetWord, lang = 'es' }) {
    const lm = langMeta(lang);
    const prompt = `你是资深 ${lm.name}（${lm.exam}）命题专家。请以目标词「${targetWord.word}」（释义：${targetWord.trans}）为核心，出一道高质量 4 选 1 语境词汇题：
要求：
1. 写一段 2-3 句自然地道的 ${lm.name} 语境，把目标词用「」包起来（如「${targetWord.word}」）。
2. 设计 4 个中文或同语种释义选项（options 数组，4个），其中 1 个精准正确，3 个具迷惑性。
3. 提供详细考点深度剖析（explanation，含该词搭配、易混辨析、西语如有变位/阴阳性一并说明）。
严格返回 JSON：
{"scenario":"语境标签","target_word":"${targetWord.word}","context_passage":"含「目标词」的段落","question":"题目问法","options":["A选项","B选项","C选项","D选项"],"correct_index":0,"explanation":"详细中文解析"}`;
    const { text } = await callGemini(prompt, { temperature: 0.7 });
    const exam = parseAiJson(text);
    exam.audio_url = LocalDB.makeTtsPath((exam.context_passage || '').replace(/[「」]/g, ''), lang);
    return exam;
  }

  async function generateReadingExam({ targetWords, lang = 'es' }) {
    const lm = langMeta(lang);
    const wordsInfo = targetWords.map(w => `${w.word}(${w.trans})`).join('、');
    const prompt = `你是资深 ${lm.name}（${lm.exam}）阅读命题官。请将以下目标生词自然融入一篇 160-240 词的高品质 ${lm.name} 阅读短文：${wordsInfo}。
要求：
1. 文章中出现每个目标词时，用【词】标注出来（例如【${targetWords[0]?.word || ''}】）。
2. 设计一道考察作者核心观点或细节逻辑的 4 选 1 单选题（options 为 4 个字符串，correct_index 为 0-3）。
3. 给出结构化深度解析 analysis（passage_logic、question_focus、options_breakdown[4]、vocab_academic_tips）。
严格返回 JSON：
{"scenario":"场景标签","title":"文章标题","passage":"正文(可用\\n分段)","question":"设问","options":["选项1","选项2","选项3","选项4"],"correct_index":0,"analysis":{"passage_logic":"脉络解构","question_focus":"定位证据","options_breakdown":[{"option":"选项1","is_correct":true,"trap_type":"","detail":"解析"}],"vocab_academic_tips":[{"word":"目标词","tip":"核心用法与搭配"}]}}`;
    const { text } = await callGemini(prompt, { temperature: 0.7 });
    const exam = parseAiJson(text);
    exam.target_words = targetWords;
    exam.audio_url = LocalDB.makeTtsPath((exam.passage || '').replace(/[【】]/g, ''), lang);
    return exam;
  }

  async function generateMnemonic({ word, kana, trans, lang = 'es' }) {
    const lm = langMeta(lang);
    const extraHint = lang === 'es'
      ? '请特别结合西班牙语读音谐音、英语/拉丁词根同源联想（若有关联）、以及阴阳性或变位坑点来设计，让学习者一眼秒记！'
      : (lang === 'en' ? '结合词根词缀、爆笑谐音与 TOEIC 商务搭配设计。' : '结合日语假名空耳谐音与汉字画面联想设计。');
    const prompt = `你是超有创意的 ${lm.name} 记忆大师。请为单词「${word}」（注音/词性：${kana || '无'}，释义：${trans || '无'}）设计一张爆笑好记的脑洞记忆卡。
${extraHint}
严格返回 JSON：{"pun":"1句魔性空耳谐音或词根拆分口诀","story":"2-3句画面感极强的微剧场联想故事","tip":"1-2句实战考点/搭配/变位秒杀提醒","tag":"4字以内风格标签"}`;
    const { text } = await callGemini(prompt, { temperature: 0.9 });
    return parseAiJson(text);
  }

  async function parseMistakes({ images = [], text = '', user_hint = '', lang = 'en' }) {
    const isEs = lang === 'es';
    const extraParts = (images || []).map(img => ({
      inlineData: { mimeType: img.mime_type || 'image/png', data: stripDataUrlPrefix(img.data) }
    }));
    const catHint = isEs
      ? '西班牙语错因标签（如：动词变位、ser/estar、por/para、虚拟式、过去时态、阴阳性与冠词、前置词搭配、阅读细节）'
      : '英语错因标签（如：词性辨析、时态语态、从句结构、固定搭配、熟词僻义、阅读同义替换）';
    const prompt = `你是资深 ${isEs ? '西班牙语 DELE' : 'TOEIC / 英语'} 错题诊断专家。请把提供的图片/文本完整还原为干净文字试题，拆出每一道题并深度剖析错因。
${text ? `文字内容：\n${text.slice(0, 6000)}` : ''}
${user_hint ? `用户补充说明：${user_hint}` : ''}
要求：
1. 若多道题共用同一篇阅读材料，请把完整原文放入每题的 passage 字段，并用同一个 group_id 关联。
2. 错因分类 category 请使用简洁规范的 ${catHint}。
3. 为每道题提炼 1-3 个题眼生词 key_vocab（含 word, kana, trans, example）。
严格返回 JSON：
{"items":[{"group_id":"","group_header":"","doc_type":"Single Sentence","part_type":"${isEs ? 'DELE 语法/阅读' : 'Part 5'}","category":"错因标签","question_no":"","passage":"","question_text":"完整题干","options":["(A) ...","(B) ...","(C) ...","(D) ..."],"correct_answer":"A","user_wrong_answer":"","error_reason":"精准错因诊断","explanation":"逐项排雷解析","kill_tip":"1句考场秒杀口诀","translation":"精准中文翻译","key_vocab":[{"word":"","kana":"","trans":"","example":""}]}]}`;
    const { text: out } = await callGemini(prompt, { extraParts, temperature: 0.35 });
    const parsed = parseAiJson(out);
    return Array.isArray(parsed) ? parsed : (parsed.items || []);
  }

  async function generateGrammarDrill({ level_title, focus_desc, weak_tags = [], lang = 'en' }) {
    const isEs = lang === 'es';
    const prompt = `你是超强 ${isEs ? '西班牙语 DELE' : 'TOEIC 英语'} 语法教练。请围绕关卡「${level_title}」（核心考点：${focus_desc || level_title}）现场原创 5 道高质量 4 选 1 实战单选题。
${weak_tags.length ? `请重点加强以下薄弱点：${weak_tags.join('、')}` : ''}
要求：
1. 每题给出干净题干 q（空位用 _______ 表示），并给出带“剥洋葱骨架透视”标注的 peel 版本：用 <span class="gd-subj">主语</span>、<span class="gd-mod">修饰语</span>、<span class="gd-sig">破题信号词</span> 标出核心结构。
2. opts 为 4 个选项数组（如 ["A. ...","B. ...","C. ...","D. ..."]），ans 为单个大写字母 "A"/"B"/"C"/"D"。
3. why 用零术语大白话 2 句话讲透为什么选这个，cn 给出准确中文翻译。
严格返回 JSON：
{"questions":[{"tier":"进阶","tag":"细分考点","q":"含 _______ 的原句","peel":"带 span 骨架标注的原句","opts":["A. ...","B. ...","C. ...","D. ..."],"ans":"A","why":"大白话拆解","cn":"中文译文"}]}`;
    const { text } = await callGemini(prompt, { temperature: 0.8 });
    const parsed = parseAiJson(text);
    return Array.isArray(parsed) ? parsed : (parsed.questions || []);
  }

  async function oralChat({ message = '', history = [], scenario = 'daily', lang = 'es' }) {
    const lm = langMeta(lang);
    const scenDesc = {
      interview: lang === 'es' ? '西班牙/拉美大学或公司面试官' : (lang === 'en' ? '外企英语面试官' : '日本大学学部 EJU 面试官'),
      daily: lang === 'es' ? '马德里/巴塞罗那当地朋友日常咖啡馆闲聊' : (lang === 'en' ? '英语母语朋友日常交流' : '关东大学同学日常闲聊'),
      academic: lang === 'es' ? '西班牙语专业教授 / DELE 口语考官' : (lang === 'en' ? '职场/学术导师' : 'ゼミ大学教授 Office Hour')
    }[scenario] || `${lm.name}母语对话伙伴`;

    const histTxt = (history || []).slice(-8).map(h => `${h.role === 'user' ? '学习者' : '你'}: ${h.text}`).join('\n');
    const prompt = `你现在扮演【${scenDesc}】，正在用自然地道的【${lm.name}】与学习者“小米”进行口语盲听对练。
历史对话：
${histTxt || '（这是开场第一轮，请先用自然亲切的开场白向小米打招呼并提一个引导性问题）'}
${message ? `小米刚刚说：${message}` : ''}
要求：
1. reply_ja 字段存放你用【${lm.name}】回复的 2-3 句自然口语（保持字段名 reply_ja 不变以兼容界面）。
2. kana 字段：日语填平假名读音；西语填关键重音或难词提示；英语填重点短语提示。
3. trans 字段：你回复的流畅中文翻译。
4. 如果小米本轮有发言，在 feedback 中做精准挑刺诊断（grammar_correction 指出语法/变位/用词问题，native_upgrades 给 2 条更地道的 ${lm.name} 表达，explanation 给简明中文点拨）；如果是开场白，feedback 留空对象 {}。
严格返回 JSON：
{"reply_ja":"${lm.name}回复","kana":"读音/关键词提示","trans":"中文翻译","feedback":{"grammar_correction":"","native_upgrades":[],"explanation":""}}`;
    const { text, model } = await callGemini(prompt, { temperature: 0.8 });
    const data = parseAiJson(text);
    data.model_used = model;
    data.audio_url = LocalDB.makeTtsPath(data.reply_ja || '', lang);
    return data;
  }

  async function parseChemPdf({ pdf_base64, filename, exam_label }) {
    const prompt = `你是 EJU 日本留学考试化学名师。请通读这份化学试卷 PDF，提取其中所有核心高频考点（15-35条），每条做成填空式考点卡片（留空用 ____ 表示）。
严格返回 JSON：
{"exam_label":"${exam_label || filename}","points":[{"category":"理论化学|无机化学|有机化学|高分子化合物","q_no":"大题/小题号","prompt_zh":"中文填空题干(含____)","answer_zh":"中文答案","prompt_ja":"日文填空题干(含____)","answer_ja":"日文答案","formula":"核心化学式或方程式","tip":"易错点与秒杀口诀","is_high_freq":1,"terms":[{"ja":"日语术语","kana":"假名","zh":"中文"}]}]}`;
    const { text } = await callGemini(prompt, {
      extraParts: [{ inlineData: { mimeType: 'application/pdf', data: stripDataUrlPrefix(pdf_base64) } }],
      temperature: 0.3
    });
    return parseAiJson(text);
  }

  window.LocalAI = {
    callGemini, lookupWordsBatch, extractWords, generateCloze,
    generateExam, generateReadingExam, generateMnemonic,
    parseMistakes, generateGrammarDrill, oralChat, parseChemPdf
  };
})();
