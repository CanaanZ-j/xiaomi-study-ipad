/* ====================================================================
 * 纯前端相似词多维碰撞引擎 & CSV / A4 精美默写卷导出引擎 (支持 西/日/英三语)
 * ==================================================================== */
(function () {
  function esc(s) {
    return String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }

  function stripAccents(s) {
    return String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  }

  function levenshtein(a, b) {
    const m = a.length, n = b.length;
    if (!m) return n;
    if (!n) return m;
    const dp = Array.from({ length: m + 1 }, (_, i) => [i]);
    for (let j = 1; j <= n; j++) dp[0][j] = j;
    for (let i = 1; i <= m; i++) {
      for (let j = 1; j <= n; j++) {
        dp[i][j] = a[i - 1] === b[j - 1]
          ? dp[i - 1][j - 1]
          : 1 + Math.min(dp[i - 1][j], dp[i][j - 1], dp[i - 1][j - 1]);
      }
    }
    return dp[m][n];
  }

  function extractCnTokens(trans) {
    const clean = String(trans || '')
      .replace(/[a-zA-Z]+\.|[\(\)（）\[\]【】0-9]/g, ' ')
      .replace(/[的了着是在有一人这那个]/g, ' ');
    return Array.from(new Set(
      clean.split(/[，,；;、。\/\\\s]+/).map(s => s.trim()).filter(s => s.length >= 2 && /[\u4e00-\u9fa5]/.test(s))
    ));
  }

  function computeSimilarGroups(words, lang = 'es') {
    const groups = [];
    const cnMap = new Map();
    const rootMap = new Map();

    words.forEach(w => {
      extractCnTokens(w.trans).forEach(tok => {
        if (!cnMap.has(tok)) cnMap.set(tok, []);
        cnMap.get(tok).push(w);
      });
      const norm = stripAccents(w.word).replace(/^(el|la|los|las|un|una|to)\s+/i, '').trim();
      const rootKey = lang === 'ja'
        ? (String(w.word || '').match(/[\u4e00-\u9fff]{2}/)?.[0] || '')
        : (norm.length >= 5 && !norm.includes(' ') ? norm.slice(0, 5) : '');
      if (rootKey) {
        if (!rootMap.has(rootKey)) rootMap.set(rootKey, []);
        rootMap.get(rootKey).push(w);
      }
    });

    const addGroup = (dim, label, title, tip, list) => {
      const uniq = [];
      const seen = new Set();
      list.forEach(x => { if (!seen.has(x.id)) { seen.add(x.id); uniq.push(x); } });
      if (uniq.length < 2) return;
      groups.push({
        dimension: dim,
        dimension_label: label,
        title,
        summary_tip: tip,
        has_mistake: uniq.some(x => x.is_mistake || (x.mistake_count || 0) > 0),
        words: uniq.map(x => ({
          ...x,
          diff_point: x.kana ? `读音/词性提示：${x.kana}` : `核心释义：${x.trans}`
        }))
      });
    };

    cnMap.forEach((list, tok) => {
      if (list.length >= 2) addGroup('cn_similar', '🇨🇳 汉语近义辨析', `「${tok}」相关近义词`, `注意这 ${list.length} 个词在语境与搭配上的细微差异`, list);
    });

    rootMap.forEach((list, rk) => {
      if (list.length >= 2) addGroup('root_family', '📐 同根派生词族', `词根「${rk}-」家族`, '同词根不同词性/变体，连串记效率翻倍', list);
    });

    const usedPairs = new Set();
    const formLabel = lang === 'es' ? '🔤 西语形近易混' : (lang === 'ja' ? '🔤 日语形近/音近' : '🔤 英语形近易混');
    for (let i = 0; i < words.length; i++) {
      const a = stripAccents(words[i].word).replace(/^(el|la|los|las)\s+/i, '');
      if (a.length < 4) continue;
      const cluster = [words[i]];
      for (let j = i + 1; j < words.length; j++) {
        const b = stripAccents(words[j].word).replace(/^(el|la|los|las)\s+/i, '');
        if (b.length < 4 || Math.abs(a.length - b.length) > 2) continue;
        if (levenshtein(a, b) <= 2 && a !== b) {
          const pk = `${words[i].id}-${words[j].id}`;
          if (!usedPairs.has(pk)) { usedPairs.add(pk); cluster.push(words[j]); }
        }
      }
      if (cluster.length >= 2) {
        addGroup('en_similar', formLabel, `${cluster.map(x => x.word).slice(0, 3).join(' / ')}`, '拼写极易混淆，听写与阅读时重点区分字母与重音', cluster);
      }
    }

    const counts = {
      total: groups.length,
      cn_similar: groups.filter(g => g.dimension === 'cn_similar').length,
      en_similar: groups.filter(g => g.dimension === 'en_similar').length,
      root_family: groups.filter(g => g.dimension === 'root_family').length
    };
    return { status: 'ok', groups, counts };
  }

  function downloadBlob(filename, content, mime = 'text/plain;charset=utf-8') {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { document.body.removeChild(a); URL.revokeObjectURL(url); }, 1000);
  }

  function openPrintPreview(title, bodyHtml) {
    const html = `<!DOCTYPE html><html lang="zh-CN"><head><meta charset="UTF-8">
      <meta name="viewport" content="width=device-width,initial-scale=1">
      <title>${esc(title)}</title>
      <style>
        body{font-family:-apple-system,BlinkMacSystemFont,"PingFang SC",sans-serif;margin:0;padding:24px;color:#1d1d1f;background:#f5f5f7;}
        .sheet{max-width:860px;margin:0 auto;background:#fff;padding:28px 32px;border-radius:12px;box-shadow:0 6px 24px rgba(0,0,0,.08);}
        .bar{max-width:860px;margin:0 auto 14px;display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;}
        .btn{background:#0071e3;color:#fff;border:none;padding:9px 18px;border-radius:8px;font-size:14px;font-weight:700;cursor:pointer;}
        table{width:100%;border-collapse:collapse;margin-top:12px;font-size:13.5px;}
        th,td{border:1px solid #d1d5db;padding:8px 10px;text-align:left;vertical-align:top;}
        th{background:#f1f5f9;font-weight:700;}
        .blank{display:inline-block;min-width:130px;border-bottom:1.5px solid #444;color:transparent;}
        @media print{.bar{display:none!important;} body{background:#fff;padding:0;} .sheet{box-shadow:none;padding:10px;}}
      </style></head><body>
      <div class="bar">
        <strong>📄 ${esc(title)}</strong>
        <div><button class="btn" onclick="window.print()">🖨️ 打印 / 存为 A4 PDF</button></div>
      </div>
      <div class="sheet">${bodyHtml}</div></body></html>`;
    const win = window.open('', '_blank');
    if (win) { win.document.write(html); win.document.close(); }
    else { downloadBlob(title + '.html', html, 'text/html;charset=utf-8'); }
  }

  function exportVocabCsv(words, lang) {
    const headers = ['序号', '原词', '音标/假名/词性', '中文释义', '例句', '做错次数', '熟练度'];
    const csvEsc = v => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const rows = [headers.join(',')].concat(
      words.map((w, i) => [i + 1, w.word, w.kana, w.trans, w.example, w.mistake_count || 0, w.proficiency_level || 0].map(csvEsc).join(','))
    );
    downloadBlob(`小米词库_${lang}_${LocalDB.localDateStr()}.csv`, '\uFEFF' + rows.join('\n'), 'text/csv;charset=utf-8');
  }

  function exportStudyBook(words, lang, mode = 'no_cn') {
    const langLabel = lang === 'es' ? '西班牙语 DELE' : (lang === 'en' ? 'TOEIC 英语' : 'EJU 日语');
    const modeLabel = mode === 'no_cn' ? '无汉语默写卷' : (mode === 'no_en' ? '无外文拼写卷' : '完整背诵宝典');
    const rows = words.map((w, i) => {
      const wCell = mode === 'no_en' ? `<span class="blank">________</span><div style="font-size:11px;color:#888;">${esc(w.kana)}</div>`
        : `<strong>${esc(w.word)}</strong><div style="font-size:11.5px;color:#0071e3;">${esc(w.kana)}</div>`;
      const tCell = mode === 'no_cn' ? `<span class="blank">________________</span>` : esc(w.trans);
      let ex = esc(w.example || '');
      if (mode === 'no_en' && w.word && ex) {
        const re = new RegExp(w.word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'ig');
        ex = ex.replace(re, '________');
      }
      return `<tr><td width="38">${i + 1}</td><td width="210">${wCell}</td><td width="230">${tCell}</td><td style="font-size:12px;color:#444;">${ex}</td></tr>`;
    }).join('');
    const html = `<h2 style="margin:0 0 6px;">📖 小米 · ${langLabel} ${modeLabel}</h2>
      <div style="font-size:12px;color:#666;">共 ${words.length} 词 · 导出日期 ${LocalDB.localDateStr()}</div>
      <table><thead><tr><th>#</th><th>词汇 / 读音</th><th>中文释义</th><th>考点例句</th></tr></thead><tbody>${rows}</tbody></table>`;
    openPrintPreview(`小米_${langLabel}_${modeLabel}`, html);
  }

  function exportSimilarBook(groups, lang, mode = 'no_cn') {
    const body = groups.map((g, gi) => {
      const trs = g.words.map(w => `<tr>
        <td>${mode === 'no_en' ? '<span class="blank">________</span>' : `<strong>${esc(w.word)}</strong> <small>${esc(w.kana)}</small>`}</td>
        <td>${mode === 'no_cn' ? '<span class="blank">____________</span>' : esc(w.trans)}</td>
        <td style="font-size:12px;">${esc(w.example || '')}</td></tr>`).join('');
      return `<h3 style="margin:16px 0 6px;">第 ${gi + 1} 组：${esc(g.title)} <small style="color:#666;">(${esc(g.dimension_label)})</small></h3>
        <table><thead><tr><th width="220">原词</th><th width="240">中文释义</th><th>例句</th></tr></thead><tbody>${trs}</tbody></table>`;
    }).join('');
    openPrintPreview(`小米相似词对比卷_${lang}`, `<h2>🧬 相似词多维对比卷（共 ${groups.length} 组）</h2>${body || '<p>暂无配对组</p>'}`);
  }

  function exportMistakes(items, mode = 'full', format = 'html') {
    if (format === 'csv') {
      const csvEsc = v => `"${String(v ?? '').replace(/"/g, '""')}"`;
      const rows = ['语种,题型,错因分类,题干,选项,正解,错因诊断,解析'].concat(
        items.map(it => [it.lang || 'en', it.part_type, it.category, it.question_text, (it.options || []).join(' | '), it.correct_answer, it.error_reason, it.explanation].map(csvEsc).join(','))
      );
      return downloadBlob(`小米错题本_${LocalDB.localDateStr()}.csv`, '\uFEFF' + rows.join('\n'), 'text/csv;charset=utf-8');
    }
    const body = items.map((it, idx) => `<div style="border:1px solid #d1d5db;border-radius:8px;padding:12px 14px;margin-bottom:12px;page-break-inside:avoid;">
      <div style="font-weight:700;margin-bottom:6px;">#${idx + 1} [${esc(it.part_type)}] ${esc(it.category)}</div>
      ${it.passage ? `<div style="background:#f8fafc;border-left:3px solid #333;padding:8px 10px;margin-bottom:8px;white-space:pre-wrap;font-size:13px;">${esc(it.passage)}</div>` : ''}
      <div style="font-weight:600;margin-bottom:6px;">${esc(it.question_text)}</div>
      <div style="margin-bottom:6px;">${(it.options || []).map(o => `<div>${esc(o)}</div>`).join('')}</div>
      ${mode === 'blank' ? '' : `<div style="background:#f8f9fa;padding:8px 10px;border-radius:6px;font-size:12.5px;">
        <div><strong>✅ 答案：${esc(it.correct_answer)}</strong> · ⚡ ${esc(it.kill_tip)}</div>
        <div>💥 错因：${esc(it.error_reason)}</div><div>📖 解析：${esc(it.explanation)}</div></div>`}
    </div>`).join('');
    openPrintPreview(`小米AI错题本_${mode}`, `<h2>📕 小米 AI 错题本（共 ${items.length} 题）</h2>${body || '<p>暂无错题</p>'}`);
  }

  window.LocalExport = { computeSimilarGroups, downloadBlob, exportVocabCsv, exportStudyBook, exportSimilarBook, exportMistakes };
})();
