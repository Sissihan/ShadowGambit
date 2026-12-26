window.ShadowChess = window.ShadowChess || {};

(function (SC) {
  function rulesSections() {
    const sections = SC.tv ? SC.tv('rules.sections') : null;
    return Array.isArray(sections) ? sections : [];
  }

  function renderRulesBody(container) {
    if (!container) return;
    container.innerHTML = '';
    rulesSections().forEach((section) => {
      const block = document.createElement('section');
      block.className = 'rules-section';
      const h3 = document.createElement('h3');
      h3.textContent = section.title;
      block.appendChild(h3);
      const ul = document.createElement('ul');
      ul.className = 'rules';
      (section.items || []).forEach((text) => {
        const li = document.createElement('li');
        li.textContent = text;
        ul.appendChild(li);
      });
      block.appendChild(ul);
      container.appendChild(block);
    });
  }

  function openRulesModal() {
    const modal = document.getElementById('rules-modal');
    if (!modal) return;
    renderRulesBody(document.getElementById('rules-modal-body'));
    modal.classList.remove('hidden');
    document.body.classList.add('modal-open');
  }

  function closeRulesModal() {
    const modal = document.getElementById('rules-modal');
    if (!modal) return;
    modal.classList.add('hidden');
    document.body.classList.remove('modal-open');
  }

  function bindRulesModal() {
    const modal = document.getElementById('rules-modal');
    const body = document.getElementById('rules-modal-body');
    if (!modal || modal.dataset.bound) return;
    modal.dataset.bound = '1';

    renderRulesBody(body);

    document.querySelectorAll('[data-action="show-rules"]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.preventDefault();
        openRulesModal();
      });
    });

    document.getElementById('btn-close-rules')?.addEventListener('click', closeRulesModal);

    modal.addEventListener('click', (e) => {
      if (e.target === modal) closeRulesModal();
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && !modal.classList.contains('hidden')) {
        closeRulesModal();
      }
    });

    document.addEventListener('localechange', () => {
      renderRulesBody(body);
    });
  }

  SC.bindRulesModal = bindRulesModal;
  SC.openRulesModal = openRulesModal;
  SC.closeRulesModal = closeRulesModal;
})(window.ShadowChess);
