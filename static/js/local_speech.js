/* ====================================================================
 * iPad 原生离线语音引擎 + Audio 虚拟播放适配层 (支持 es-ES / es-MX / ja-JP / en-US / en-GB)
 * ==================================================================== */
(function () {
  const NativeAudio = window.Audio;
  let cachedVoices = [];

  function refreshVoices() {
    if ('speechSynthesis' in window) {
      cachedVoices = window.speechSynthesis.getVoices() || [];
    }
  }
  refreshVoices();
  if ('speechSynthesis' in window && window.speechSynthesis.onvoiceschanged !== undefined) {
    window.speechSynthesis.onvoiceschanged = refreshVoices;
  }

  function resolveBcp47(lang) {
    const l = String(lang || window.currentLang || 'es').toLowerCase();
    if (l.includes('-')) return lang;
    if (l === 'es') return localStorage.getItem('xm_es_accent') || 'es-ES';
    if (l === 'en') return 'en-US';
    return 'ja-JP';
  }

  function pickBestVoice(bcp47) {
    if (!cachedVoices.length) refreshVoices();
    const pref = bcp47.toLowerCase();
    const base = pref.split('-')[0];
    const exact = cachedVoices.filter(v => (v.lang || '').toLowerCase().replace('_', '-') === pref);
    const sameBase = cachedVoices.filter(v => (v.lang || '').toLowerCase().startsWith(base));
    const pool = exact.length ? exact : sameBase;
    const priority = ['siri', 'enhanced', 'premium', 'mónica', 'monica', 'jorge', 'paulina', 'luciana', 'kyoko', 'samantha', 'daniel'];
    for (const kw of priority) {
      const hit = pool.find(v => (v.name || '').toLowerCase().includes(kw));
      if (hit) return hit;
    }
    return pool[0] || null;
  }

  function speakText(text, lang, hooks = {}) {
    const clean = String(text || '').replace(/【|】/g, '').trim();
    if (!clean || !('speechSynthesis' in window)) {
      if (hooks.onended) setTimeout(hooks.onended, 50);
      return Promise.resolve();
    }
    try { window.speechSynthesis.cancel(); } catch (_) {}
    const bcp = resolveBcp47(lang);
    const u = new SpeechSynthesisUtterance(clean);
    u.lang = bcp;
    const v = pickBestVoice(bcp);
    if (v) u.voice = v;
    const savedRate = parseFloat(localStorage.getItem('xm_tts_rate') || '0.95');
    u.rate = isFinite(savedRate) ? Math.max(0.5, Math.min(1.5, savedRate)) : 0.95;
    if (hooks.onended) u.onend = hooks.onended;
    if (hooks.onerror) u.onerror = hooks.onerror;
    try { window.speechSynthesis.speak(u); } catch (_) { if (hooks.onended) hooks.onended(); }
    return Promise.resolve();
  }

  class VirtualTtsAudio {
    constructor(src) {
      this.src = String(src || '');
      this.paused = true;
      this.onended = null;
      this.onerror = null;
    }
    play() {
      this.paused = false;
      try {
        const u = new URL(this.src, window.location.origin);
        const text = u.searchParams.get('text') || '';
        const lang = u.searchParams.get('lang') || window.currentLang || 'es';
        return speakText(text, lang, {
          onended: () => { this.paused = true; if (typeof this.onended === 'function') this.onended(); },
          onerror: () => { this.paused = true; if (typeof this.onerror === 'function') this.onerror(); }
        });
      } catch (_) {
        this.paused = true;
        return Promise.resolve();
      }
    }
    pause() {
      this.paused = true;
      if ('speechSynthesis' in window) { try { window.speechSynthesis.cancel(); } catch (_) {} }
    }
  }

  window.Audio = function (src) {
    const s = String(src || '');
    if (s.includes('audio/tts?')) return new VirtualTtsAudio(s);
    return new NativeAudio(s);
  };
  window.Audio.prototype = NativeAudio.prototype;

  window.speakNativeText = (text, lang) => speakText(text, lang);
  window.playAudio = (text, lang) => speakText(text, lang || window.currentLang || 'es');
  window.speakAccent = (text, bcp47 = 'en-GB') => speakText(text, bcp47);
})();
