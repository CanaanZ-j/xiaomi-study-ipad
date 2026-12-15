/* 小米多语种备考台 · iPad 独立配置中心（Gemini Key / 反代 / 西语口音 / JSON全量备份恢复） */
(function () {
  async function loadAppConfig() {
    try {
      const res = await fetch('/api/config');
      const data = await res.json();
      if (data.status !== 'ok') return;

      const badge = document.getElementById('top-key-status-badge');
      if (badge) {
        badge.textContent = data.has_api_key ? '已配置' : '未配 Key';
        badge.style.background = data.has_api_key ? '#e6f4ea' : '#fff3e0';
        badge.style.color = data.has_api_key ? '#137333' : '#c5221f';
      }
      const statusEl = document.getElementById('cfg-key-current-status');
      if (statusEl) {
        statusEl.textContent = data.has_api_key
          ? `当前已保存 Key：${data.masked_api_key}（留空保存则保持不变）`
          : '当前未配置 Gemini API Key（词库/听写/复习/西语语法闯关可完全离线使用；AI 提词/填空/口语/错题拆解需填 Key）';
        statusEl.style.color = data.has_api_key ? '#137333' : '#c5221f';
      }
      const proxyInput = document.getElementById('cfg-proxy-input');
      if (proxyInput) proxyInput.value = data.proxy_url || '';
      const accentSel = document.getElementById('cfg-es-accent');
      if (accentSel) accentSel.value = data.es_accent || 'es-ES';
      const rateSel = document.getElementById('cfg-tts-rate');
      if (rateSel) rateSel.value = String(data.tts_rate || 0.95);
      const dirEl = document.getElementById('cfg-data-dir-text');
      if (dirEl) dirEl.textContent = data.data_dir || 'iPad 本地加密存储 (IndexedDB)';
    } catch (e) {
      console.warn('加载系统配置失败:', e);
    }
  }

  window.openAppSettingsModal = async function () {
    const modal = document.getElementById('app-settings-modal');
    const msg = document.getElementById('cfg-save-msg');
    const keyInput = document.getElementById('cfg-gemini-key-input');
    if (msg) msg.textContent = '';
    if (keyInput) keyInput.value = '';
    await loadAppConfig();
    if (modal) modal.style.display = 'flex';
  };

  window.closeAppSettingsModal = function () {
    const modal = document.getElementById('app-settings-modal');
    if (modal) modal.style.display = 'none';
  };

  window.toggleCfgKeyVisibility = function () {
    const input = document.getElementById('cfg-gemini-key-input');
    const btn = document.getElementById('cfg-key-eye-btn');
    if (!input) return;
    const isPwd = input.type === 'password';
    input.type = isPwd ? 'text' : 'password';
    if (btn) btn.textContent = isPwd ? '🙈 隐藏' : '👁️ 显示';
  };

  window.saveAppSettings = async function (clearKey = false) {
    const keyInput = document.getElementById('cfg-gemini-key-input');
    const proxyInput = document.getElementById('cfg-proxy-input');
    const accentSel = document.getElementById('cfg-es-accent');
    const rateSel = document.getElementById('cfg-tts-rate');
    const msg = document.getElementById('cfg-save-msg');
    const payload = {
      proxy_url: (proxyInput ? proxyInput.value : '').trim(),
      es_accent: accentSel ? accentSel.value : 'es-ES',
      tts_rate: rateSel ? parseFloat(rateSel.value) : 0.95
    };
    const newKey = (keyInput ? keyInput.value : '').trim();
    if (clearKey) payload.gemini_api_key = '';
    else if (newKey) payload.gemini_api_key = newKey;

    try {
      const res = await fetch('/api/config', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      const data = await res.json();
      if (data.status === 'ok') {
        if (keyInput) keyInput.value = '';
        await loadAppConfig();
        if (msg) { msg.style.color = '#137333'; msg.textContent = clearKey ? '✅ 已清空 API Key' : '✅ 配置已保存到本机，立即生效！'; }
      }
    } catch (e) {
      if (msg) { msg.style.color = '#c5221f'; msg.textContent = '❌ 保存失败：' + e.message; }
    }
  };

  window.downloadJsonBackup = async function () {
    const dump = await LocalDB.exportAllBackup();
    LocalExport.downloadBlob(`小米多语种备考台_完整备份_${LocalDB.localDateStr()}.json`, JSON.stringify(dump, null, 2), 'application/json;charset=utf-8');
  };

  window.handleImportJsonBackup = async function (ev) {
    const file = ev.target?.files?.[0];
    if (!file) return;
    try {
      const txt = await file.text();
      const dump = JSON.parse(txt);
      if (!confirm('导入备份将覆盖当前设备里的词库与进度，确定恢复吗？')) return;
      const res = await LocalDB.importAllBackup(dump);
      alert(`🎉 恢复成功！共恢复 ${res.count} 条记录。`);
      location.reload();
    } catch (e) {
      alert('❌ 备份文件解析失败：' + e.message);
    } finally {
      ev.target.value = '';
    }
  };

  window.addEventListener('DOMContentLoaded', loadAppConfig);
})();
