/* ====================================================================
 * 小米多语种智能备考台 · iPad 本地虚拟后端路由网关
 * 拦截所有 /api/* 请求并在设备本地 IndexedDB + 前端 Gemini API 完成处理
 * ==================================================================== */
(function () {
  const nativeFetch = window.fetch.bind(window);
  window.__NATIVE_FETCH__ = nativeFetch;
  const chemJobs = {};

  function jsonResp(obj, status = 200) {
    return new Response(JSON.stringify(obj), {
      status,
      headers: { 'Content-Type': 'application/json; charset=utf-8' }
    });
  }

  function parseSingleInputLine(raw) {
    const line = String(raw || '').trim();
    let word = line, kana = '', trans = '';
    const colonIdx = line.search(/[:：]/);
    if (colonIdx > 0) {
      word = line.slice(0, colonIdx).trim();
      trans = line.slice(colonIdx + 1).trim();
    } else if (line.includes('\t')) {
      const parts = line.split('\t').map(s => s.trim());
      word = parts[0] || '';
      trans = parts.slice(1).join(' ');
    }
    const m = word.match(/^(.+?)[\(（]([^\)）]+)[\)）]$/);
    if (m) { word = m[1].trim(); kana = m[2].trim(); }
    return { word, kana, trans };
  }

  async function handleConfig(method, body) {
    if (method === 'POST') {
      const saved = await LocalDB.saveConfig(body || {});
      localStorage.setItem('xm_es_accent', saved.es_accent || 'es-ES');
      localStorage.setItem('xm_tts_rate', String(saved.tts_rate || 0.95));
      return {
        status: 'ok',
        has_api_key: !!saved.gemini_api_key,
        masked_api_key: LocalDB.maskKey(saved.gemini_api_key),
        proxy_url: saved.proxy_url,
        es_accent: saved.es_accent,
        tts_rate: saved.tts_rate
      };
    }
    const cfg = await LocalDB.getConfig();
    localStorage.setItem('xm_es_accent', cfg.es_accent || 'es-ES');
    localStorage.setItem('xm_tts_rate', String(cfg.tts_rate || 0.95));
    return {
      status: 'ok',
      has_api_key: !!cfg.gemini_api_key,
      masked_api_key: LocalDB.maskKey(cfg.gemini_api_key),
      proxy_url: cfg.proxy_url || '',
      es_accent: cfg.es_accent || 'es-ES',
      tts_rate: cfg.tts_rate || 0.95,
      data_dir: 'iPad 本地加密存储 (IndexedDB · 离线永久保存)'
    };
  }

  async function handleAddSingle(params) {
    const lang = params.get('lang') || window.currentLang || 'es';
    const rawWord = params.get('word') || '';
    const parsed = parseSingleInputLine(rawWord);
    let entry = {
      word: parsed.word,
      kana: params.get('kana') || parsed.kana,
      trans: params.get('trans') || parsed.trans,
      example: params.get('example') || '',
      is_mistake: Number(params.get('is_mistake') || 0),
      lang
    };
    if (!entry.word) return { status: 'error', message: '单词不能为空' };
    if (!entry.trans) {
      const cfg = await LocalDB.getConfig();
      if (cfg.gemini_api_key) {
        try {
          const enriched = await LocalAI.lookupWordsBatch([entry.word], lang);
          if (enriched[0]) {
            entry.kana = entry.kana || enriched[0].kana || '';
            entry.trans = enriched[0].trans || '';
            entry.example = entry.example || enriched[0].example || '';
            entry.pitch_accent = enriched[0].pitch_accent || 0;
          }
        } catch (_) {}
      }
    }
    const r = await LocalDB.upsertWord(entry, false);
    return { status: 'ok', ...r };
  }

  async function handleBatchAdd(body) {
    const lang = body.lang || window.currentLang || 'es';
    const skip = body.skip_existing !== false;
    let items = [];
    if (Array.isArray(body.items) && body.items.length) {
      items = body.items.map(x => ({ ...x, lang }));
    } else if (body.text) {
      const lines = String(body.text).split(/\r?\n/).map(s => s.trim()).filter(Boolean);
      const parsed = lines.map(parseSingleInputLine).filter(x => x.word);
      const needAi = parsed.filter(x => !x.trans).map(x => x.word);
      const aiMap = new Map();
      if (needAi.length) {
        const cfg = await LocalDB.getConfig();
        if (cfg.gemini_api_key) {
          for (let i = 0; i < needAi.length; i += 20) {
            try {
              const res = await LocalAI.lookupWordsBatch(needAi.slice(i, i + 20), lang);
              res.forEach(r => aiMap.set(String(r.word || '').toLowerCase(), r));
            } catch (_) {}
          }
        }
      }
      items = parsed.map(p => {
        const hit = aiMap.get(p.word.toLowerCase()) || {};
        return {
          word: p.word,
          kana: p.kana || hit.kana || '',
          trans: p.trans || hit.trans || '',
          example: hit.example || '',
          pitch_accent: hit.pitch_accent || 0,
          lang
        };
      });
    }
    let added = 0, skipped = 0;
    for (const it of items) {
      const r = await LocalDB.upsertWord(it, skip);
      if (r.added) added++; else skipped++;
    }
    return { status: 'ok', added, skipped };
  }

  async function handleWordOps(path, params, body) {
    if (path === '/api/list') {
      return LocalDB.listWords({
        lang: params.get('lang') || 'es',
        filter: params.get('filter') || 'all',
        graduated: Number(params.get('graduated') || 0),
        search: params.get('search') || ''
      });
    }
    if (path === '/api/stats') return LocalDB.getStats(params.get('lang') || 'es');
    if (path === '/api/toggle_mistake') {
      const w = await LocalDB.getOne('words', Number(params.get('id')));
      if (w) { w.is_mistake = w.is_mistake ? 0 : 1; await LocalDB.putOne('words', w); }
      return { status: 'ok' };
    }
    if (path === '/api/update_word') {
      const w = await LocalDB.getOne('words', Number(body.id));
      if (w) {
        if (body.word !== undefined && body.word !== '') w.word = body.word;
        if (body.kana !== undefined) w.kana = body.kana;
        if (body.trans !== undefined) w.trans = body.trans;
        w.path = LocalDB.makeTtsPath(w.word, w.lang);
        await LocalDB.putOne('words', w);
      }
      return { status: 'ok' };
    }
    if (path === '/api/delete') {
      for (const id of (body.ids || [])) await LocalDB.delOne('words', Number(id));
      return { status: 'ok' };
    }
    if (path === '/api/restore_word') {
      const ids = body.ids || (body.id ? [body.id] : []);
      for (const id of ids) {
        const w = await LocalDB.getOne('words', Number(id));
        if (w) {
          w.is_graduated = 0; w.consecutive_correct = 0; w.proficiency_level = 1;
          w.next_review_at = LocalDB.nowSqlStr(0);
          await LocalDB.putOne('words', w);
        }
      }
      return { status: 'ok' };
    }
    if (path === '/api/resolve_reading_mistakes') {
      let cnt = 0;
      for (const id of (body.word_ids || [])) {
        const w = await LocalDB.getOne('words', Number(id));
        if (w) { w.is_mistake = 0; w.proficiency_level = Math.min(5, (w.proficiency_level || 0) + 1); await LocalDB.putOne('words', w); cnt++; }
      }
      return { status: 'ok', resolved_count: cnt };
    }
    if (path === '/api/similar_groups') {
      const lang = params.get('lang') || 'es';
      const words = await LocalDB.listWords({ lang, graduated: 0 });
      return LocalExport.computeSimilarGroups(words, lang);
    }
    return null;
  }

  async function handleMistakesAndGrammar(path, method, params, body) {
    if (path === '/api/english_mistakes') {
      const all = await LocalDB.getAll('mistakes');
      const cat = params.get('category') || 'all';
      const st = params.get('status') || 'all';
      const kw = (params.get('search') || '').trim().toLowerCase();
      const langFilter = params.get('lang') || 'all';
      const base = langFilter === 'all' ? all : all.filter(x => (x.lang || 'en') === langFilter);
      const catMap = {};
      base.forEach(x => { const c = x.category || '未分类'; catMap[c] = (catMap[c] || 0) + 1; });
      const categories = Object.entries(catMap).map(([category, count]) => ({ category, count })).sort((a, b) => b.count - a.count);
      const items = base
        .filter(x => cat === 'all' || (x.category || '未分类') === cat)
        .filter(x => st === 'all' || (st === 'mastered' ? x.is_mastered === 1 : x.is_mastered !== 1))
        .filter(x => !kw || `${x.question_text} ${x.passage} ${x.category} ${x.error_reason} ${x.explanation}`.toLowerCase().includes(kw))
        .sort((a, b) => (b.id || 0) - (a.id || 0));
      return { status: 'ok', total: base.length, categories, items };
    }
    if (path === '/api/update_english_mistake') {
      const m = await LocalDB.getOne('mistakes', Number(body.id));
      if (m) {
        Object.keys(body).forEach(k => { if (k !== 'id') m[k] = body[k]; });
        await LocalDB.putOne('mistakes', m);
      }
      return { status: 'ok' };
    }
    if (path === '/api/delete_english_mistake') {
      await LocalDB.delOne('mistakes', Number(body.id));
      return { status: 'ok' };
    }
    if (path === '/api/grammar_progress') {
      if (method === 'POST') {
        await LocalDB.putOne('grammar_progress', {
          level_id: body.level_id,
          attempts: Number(body.attempts) || 0,
          correct: Number(body.correct) || 0,
          best_streak: Number(body.best_streak) || 0,
          passed: Number(body.passed) || 0,
          weak_ids: Array.isArray(body.weak_ids) ? body.weak_ids : []
        });
        return { status: 'ok' };
      }
      const rows = await LocalDB.getAll('grammar_progress');
      const progress = {};
      rows.forEach(r => { progress[r.level_id] = r; });
      return { status: 'ok', progress };
    }
    if (path === '/api/oral_history') {
      const lang = params.get('lang') || window.currentLang || 'es';
      const key = `${lang}:${params.get('scenario') || 'daily'}`;
      const all = (await LocalDB.getAll('oral_messages')).filter(m => m.scenario_key === key).sort((a, b) => a.id - b.id);
      return { status: 'ok', history: all };
    }
    if (path === '/api/clear_oral_history') {
      const lang = body.lang || window.currentLang || 'es';
      const key = `${lang}:${body.scenario || 'daily'}`;
      const all = await LocalDB.getAll('oral_messages');
      for (const m of all) if (m.scenario_key === key) await LocalDB.delOne('oral_messages', m.id);
      return { status: 'ok' };
    }
    return null;
  }

  async function handleChem(path, params, body) {
    if (path === '/api/chem/list') {
      const exams = (await LocalDB.getAll('chem_exams')).sort((a, b) => b.id - a.id);
      const points = (await LocalDB.getAll('chem_points')).sort((a, b) => a.id - b.id);
      const mastery = { 0: 0, 1: 0, 2: 0, 3: 0 };
      let favorites = 0;
      points.forEach(p => { mastery[p.mastery || 0] = (mastery[p.mastery || 0] || 0) + 1; if (p.is_fav) favorites++; });
      return { status: 'ok', exams, points, stats: { total_points: points.length, favorites, mastery } };
    }
    if (path === '/api/chem/update') {
      const p = await LocalDB.getOne('chem_points', Number(body.id));
      if (p) {
        if (body.mastery !== undefined) p.mastery = Number(body.mastery);
        if (body.is_fav !== undefined) p.is_fav = body.is_fav ? 1 : 0;
        if (body.note !== undefined) p.note = String(body.note);
        await LocalDB.putOne('chem_points', p);
      }
      return { status: 'ok' };
    }
    if (path === '/api/chem/delete_exam') {
      const eid = Number(body.exam_id || body.id);
      await LocalDB.delOne('chem_exams', eid);
      const pts = await LocalDB.getAll('chem_points');
      for (const p of pts) if (p.exam_id === eid) await LocalDB.delOne('chem_points', p.id);
      return { status: 'ok' };
    }
    if (path === '/api/chem/add_term_to_vocab') {
      await LocalDB.upsertWord({ word: body.ja, kana: body.kana || '', trans: body.zh || '', lang: 'ja' }, false);
      return { status: 'ok' };
    }
    if (path === '/api/chem/job') {
      return chemJobs[params.get('id')] || { status: 'not_found' };
    }
    if (path === '/api/chem/upload') {
      const jobId = 'job_' + Date.now();
      const label = body.exam_label || String(body.filename || '真题.pdf').replace(/\.pdf$/i, '');
      chemJobs[jobId] = { status: 'running', exam_label: label, current_chunk: 1, total_chunks: 2, points_so_far: 0, message: '🤖 正在通过 Gemini 多模态解析化学 PDF...' };
      (async () => {
        try {
          const parsed = await LocalAI.parseChemPdf(body);
          const pts = Array.isArray(parsed.points) ? parsed.points : [];
          const exId = await LocalDB.addOne('chem_exams', { exam_code: 'EX_' + Date.now(), exam_label: parsed.exam_label || label, point_count: pts.length, created_at: LocalDB.nowSqlStr() });
          for (const pt of pts) {
            await LocalDB.addOne('chem_points', { ...pt, exam_id: exId, exam_code: 'EX_' + exId, exam_label: parsed.exam_label || label, mastery: 0, is_fav: 0, note: '' });
          }
          chemJobs[jobId] = { status: 'done', exam_label: parsed.exam_label || label, current_chunk: 2, total_chunks: 2, points_so_far: pts.length, message: `✅ 解析完成，共收录 ${pts.length} 个考点！` };
        } catch (e) {
          chemJobs[jobId] = { status: 'error', exam_label: label, current_chunk: 1, total_chunks: 2, points_so_far: 0, message: '解析失败', error: e.message };
        }
      })();
      return { status: 'ok', job_id: jobId };
    }
    return null;
  }

  async function handleAiRoutes(path, body) {
    const lang = body.lang || window.currentLang || 'es';
    if (path === '/api/ai_extract_words') {
      const words = await LocalAI.extractWords({ ...body, lang });
      return { status: 'ok', words };
    }
    if (path === '/api/ai_generate_toeic_cloze') {
      const questions = await LocalAI.generateCloze({ items: body.items || [], lang });
      return { status: 'ok', questions };
    }
    if (path === '/api/ai_generate_exam') {
      const words = await LocalDB.listWords({ lang, graduated: 0 });
      if (!words.length) return { status: 'error', message: '当前语种词库为空，请先录入或导入几个单词！' };
      const weighted = words.filter(w => w.is_mistake || (w.mistake_count || 0) > 0);
      const pool = weighted.length ? weighted : words;
      const picked = pool[Math.floor(Math.random() * pool.length)];
      const exam = await LocalAI.generateExam({ targetWord: picked, lang });
      return { status: 'ok', exam };
    }
    if (path === '/api/ai_generate_reading_exam') {
      const words = await LocalDB.listWords({ lang, graduated: 0 });
      let picked = [];
      if (Array.isArray(body.words) && body.words.length) {
        const set = new Set(body.words);
        picked = words.filter(w => set.has(w.word)).slice(0, 5);
        if (!picked.length) picked = body.words.slice(0, 5).map(w => ({ id: 0, word: w, trans: '' }));
      } else {
        const mis = words.filter(w => w.is_mistake || (w.mistake_count || 0) > 0);
        const pool = (mis.length >= 2 ? mis : words).slice().sort(() => 0.5 - Math.random());
        picked = pool.slice(0, Math.min(4, pool.length));
      }
      if (!picked.length) return { status: 'error', message: '当前语种词库为空，请先录入至少 2 个单词！' };
      const exam = await LocalAI.generateReadingExam({ targetWords: picked, lang });
      return { status: 'ok', exam };
    }
    if (path === '/api/ai_mnemonic') {
      const mnemonic = await LocalAI.generateMnemonic({ ...body, lang });
      return { status: 'ok', mnemonic };
    }
    if (path === '/api/ai_parse_english_mistake') {
      const mLang = body.lang || (window.currentLang === 'es' ? 'es' : 'en');
      const items = await LocalAI.parseMistakes({ ...body, lang: mLang });
      const saved = [];
      if (body.auto_save !== false) {
        for (const it of items) {
          const rec = { ...it, lang: mLang, is_mastered: 0, user_note: '', created_at: LocalDB.nowSqlStr() };
          rec.id = await LocalDB.addOne('mistakes', rec);
          saved.push(rec);
        }
      }
      return { status: 'ok', items: saved.length ? saved : items };
    }
    if (path === '/api/grammar_ai_drill') {
      const gLang = body.lang || (window.currentLang === 'es' ? 'es' : 'en');
      const questions = await LocalAI.generateGrammarDrill({ ...body, lang: gLang });
      return { status: 'ok', questions };
    }
    if (path === '/api/oral_chat') {
      const data = await LocalAI.oralChat({ ...body, lang });
      const key = `${lang}:${body.scenario || 'daily'}`;
      if (body.message) {
        await LocalDB.addOne('oral_messages', { scenario_key: key, role: 'user', text: body.message, created_at: LocalDB.nowSqlStr() });
      }
      await LocalDB.addOne('oral_messages', {
        scenario_key: key, role: 'model', text: data.reply_ja, kana: data.kana,
        trans: data.trans, audio_url: data.audio_url, feedback: data.feedback, created_at: LocalDB.nowSqlStr()
      });
      return { status: 'ok', data };
    }
    return null;
  }

  async function dispatchApi(urlStr, options = {}) {
    const u = new URL(urlStr, window.location.origin);
    const path = u.pathname.replace(/^\/.*?(\/api\/)/, '$1');
    const method = (options.method || 'GET').toUpperCase();
    let body = {};
    if (options.body && typeof options.body === 'string') {
      try { body = JSON.parse(options.body); } catch (_) {}
    }
    try {
      let res = null;
      if (path === '/api/config') res = await handleConfig(method, body);
      else if (path === '/api/seed_es') res = await LocalDB.seedSpanishStarter();
      else if (path === '/api/add') res = await handleAddSingle(u.searchParams);
      else if (path === '/api/batch_add') res = await handleBatchAdd(body);
      else if (path === '/api/test_record') res = await LocalDB.recordTest(body);
      else if (path === '/api/quick_rate_card') res = await LocalDB.quickRateCard(body.id, body.rate);
      else if (path === '/api/log_study_time') res = await LocalDB.logStudyTime(body);
      else if (path === '/api/time_stats') res = await LocalDB.getTimeStats();
      else res = (await handleWordOps(path, u.searchParams, body))
        ?? (await handleMistakesAndGrammar(path, method, u.searchParams, body))
        ?? (await handleChem(path, u.searchParams, body))
        ?? (await handleAiRoutes(path, body));
      return jsonResp(res ?? { status: 'error', message: '未识别接口: ' + path });
    } catch (e) {
      return jsonResp({ status: 'error', message: e.message || String(e) });
    }
  }

  window.fetch = function (input, options) {
    const urlStr = typeof input === 'string' ? input : (input?.url || '');
    if (/(^\/|^\.\/)api\//.test(urlStr) || (urlStr.startsWith(window.location.origin) && urlStr.includes('/api/'))) {
      return dispatchApi(urlStr, options);
    }
    return nativeFetch(input, options);
  };

  if (navigator.sendBeacon) {
    const nativeBeacon = navigator.sendBeacon.bind(navigator);
    navigator.sendBeacon = function (url, data) {
      if (String(url).includes('/api/log_study_time')) {
        try {
          const payload = typeof data === 'string' ? JSON.parse(data) : {};
          LocalDB.logStudyTime(payload);
        } catch (_) {}
        return true;
      }
      return nativeBeacon(url, data);
    };
  }
})();
