window.ShadowChess = window.ShadowChess || {};

(function (SC) {
  const STORAGE_KEY = 'yingqi_locale';
  const SUPPORTED = ['zh-CN', 'zh-TW'];

  SC.i18n = {
    locale: 'zh-CN',
    dict: {},
    fallback: {},
    ready: false,
  };

  function detectLocale() {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (SUPPORTED.includes(saved)) return saved;
    } catch {
      /* ignore */
    }
    const nav = String(navigator.language || navigator.userLanguage || '').toLowerCase();
    if (nav.startsWith('zh-tw') || nav.startsWith('zh-hk') || nav.startsWith('zh-mo') || nav.includes('hant')) {
      return 'zh-TW';
    }
    return 'zh-CN';
  }

  function lookup(dict, key) {
    if (!dict) return undefined;
    if (Object.prototype.hasOwnProperty.call(dict, key)) return dict[key];
    return undefined;
  }

  SC.t = (key, vars) => {
    let text = lookup(SC.i18n.dict, key);
    if (text == null) text = lookup(SC.i18n.fallback, key);
    if (text == null) text = key;
    if (vars && typeof text === 'string') {
      Object.keys(vars).forEach((name) => {
        text = text.split('{' + name + '}').join(String(vars[name]));
      });
    }
    return text;
  };

  SC.tv = (key) => {
    const value = lookup(SC.i18n.dict, key);
    if (value != null) return value;
    return lookup(SC.i18n.fallback, key);
  };

  async function fetchLocale(locale) {
    const res = await fetch('locales/' + locale + '.json?v=20261226i18n');
    if (!res.ok) throw new Error('locale ' + locale);
    return res.json();
  }

  function applyDom(root) {
    const scope = root || document;
    scope.querySelectorAll('[data-i18n]').forEach((el) => {
      el.textContent = SC.t(el.getAttribute('data-i18n'));
    });
    scope.querySelectorAll('[data-i18n-html]').forEach((el) => {
      el.innerHTML = SC.t(el.getAttribute('data-i18n-html'));
    });
    scope.querySelectorAll('[data-i18n-placeholder]').forEach((el) => {
      el.setAttribute('placeholder', SC.t(el.getAttribute('data-i18n-placeholder')));
    });
    scope.querySelectorAll('[data-i18n-aria]').forEach((el) => {
      el.setAttribute('aria-label', SC.t(el.getAttribute('data-i18n-aria')));
    });
    document.documentElement.lang = SC.i18n.locale;
    document.title = SC.t('meta.title');
    document.body.classList.toggle('locale-zh-tw', SC.i18n.locale === 'zh-TW');
    document.querySelectorAll('[data-locale]').forEach((btn) => {
      btn.classList.toggle('active', btn.getAttribute('data-locale') === SC.i18n.locale);
    });
  }

  function bindSwitchers() {
    document.querySelectorAll('[data-locale]').forEach((btn) => {
      if (btn.dataset.boundLocale) return;
      btn.dataset.boundLocale = '1';
      btn.addEventListener('click', () => {
        SC.setLocale(btn.getAttribute('data-locale'));
      });
    });
  }

  SC.applyI18n = applyDom;

  SC.setLocale = async (locale) => {
    const next = SUPPORTED.includes(locale) ? locale : 'zh-CN';
    const dict = await fetchLocale(next);
    SC.i18n.locale = next;
    SC.i18n.dict = dict;
    SC.i18n.ready = true;
    try {
      localStorage.setItem(STORAGE_KEY, next);
    } catch {
      /* ignore */
    }
    applyDom();
    bindSwitchers();
    document.dispatchEvent(new CustomEvent('localechange', { detail: { locale: next } }));
    return next;
  };

  SC.initI18n = async () => {
    try {
      SC.i18n.fallback = await fetchLocale('zh-CN');
    } catch (err) {
      console.error(err);
      SC.i18n.fallback = {};
    }
    const locale = detectLocale();
    if (locale === 'zh-CN') {
      SC.i18n.locale = 'zh-CN';
      SC.i18n.dict = SC.i18n.fallback;
      SC.i18n.ready = true;
      applyDom();
      bindSwitchers();
    } else {
      await SC.setLocale(locale);
    }
    document.body.classList.add('i18n-ready');
  };
})(window.ShadowChess);
