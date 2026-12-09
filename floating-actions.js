(() => {
  const COLLAPSED_KEY = 'fg_floating_actions_collapsed';
  const readCollapsedState = () => {
    try { return localStorage.getItem(COLLAPSED_KEY) === 'true'; }
    catch { return false; }
  };
  const applyCollapsedState = (actions, collapsed) => {
    actions.classList.toggle('is-collapsed', collapsed);
    const button = actions.querySelector('[data-global-fab-toggle]');
    if (!button) return;
    button.setAttribute('aria-expanded', String(!collapsed));
    button.setAttribute('aria-label', collapsed ? 'Mở nút liên hệ' : 'Thu gọn nút liên hệ');
  };

  const init = () => {
    if (document.body.classList.contains('login-page') || document.querySelector('.admin-shell')) return;

    let actions = document.getElementById('floating-actions');

    if (!actions) {
      actions = document.createElement('div');
      actions.id = 'floating-actions';
      actions.className = 'floating-actions';
      actions.setAttribute('aria-label', 'Liên hệ nhanh');
      document.body.append(actions);
    }

    if (!actions.querySelector('.fab-phone')) {
      actions.insertAdjacentHTML('afterbegin', `<a href="tel:19002075" class="fab fab-phone" aria-label="Gọi hotline Fresh Garden">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="white" aria-hidden="true"><path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07A19.5 19.5 0 0 1 3.07 9.81 19.79 19.79 0 0 1 0 1.18 2 2 0 0 1 2 0h3a2 2 0 0 1 2 1.72c.13.96.36 1.9.7 2.81a2 2 0 0 1-.45 2.11L5.91 8.09a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45c.91.34 1.85.57 2.81.7A2 2 0 0 1 20 15.08z" transform="translate(2 1)"/></svg>
      </a>`);
    }

    let toggleButton = actions.querySelector('#fab-toggle, [data-global-fab-toggle], #fab-top');
    if (!actions.querySelector('.fab-zalo')) {
      const link = document.createElement('a');
      link.className = 'fab fab-zalo';
      link.href = 'https://zalo.me/2707171837252678167';
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      link.setAttribute('aria-label', 'Nhắn tin với Fresh Garden qua Zalo');
      link.innerHTML = '<span aria-hidden="true">Zalo</span>';
      actions.insertBefore(link, toggleButton);
    }

    if (!actions.querySelector('.fab-messenger')) {
      const link = document.createElement('a');
      link.className = 'fab fab-messenger';
      link.href = 'https://m.me/107733003944258';
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      link.setAttribute('aria-label', 'Nhắn tin với Fresh Garden qua Messenger');
      link.innerHTML = '<svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true"><path fill="#fff" d="M12 2C6.48 2 2 6.16 2 11.3c0 2.92 1.47 5.52 3.77 7.2V22l3.45-1.9c.88.24 1.81.37 2.78.37 5.52 0 10-4.17 10-9.3S17.52 2 12 2Z"/><path fill="#0866ff" d="m6.5 13.45 4.05-4.3 3.02 2.33 3.93-2.33-4.05 4.3-3.02-2.33z"/></svg>';
      actions.insertBefore(link, toggleButton);
    }

    toggleButton = actions.querySelector('#fab-toggle, [data-global-fab-toggle], #fab-top');
    if (!toggleButton) {
      toggleButton = document.createElement('button');
      toggleButton.type = 'button';
      toggleButton.className = 'fab fab-toggle';
      toggleButton.id = 'fab-toggle';
      toggleButton.dataset.globalFabToggle = '';
      toggleButton.innerHTML = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="2.5" stroke-linecap="round" aria-hidden="true"><polyline points="18 15 12 9 6 15"/></svg>';
      actions.append(toggleButton);
    }

    toggleButton.id = 'fab-toggle';
    toggleButton.classList.remove('fab-top');
    toggleButton.classList.add('fab-toggle');
    toggleButton.removeAttribute('data-global-fab-top');
    toggleButton.dataset.globalFabToggle = '';
    toggleButton.setAttribute('aria-controls', 'floating-actions');
    applyCollapsedState(actions, readCollapsedState());

    if (!actions.dataset.collapseBound) {
      actions.addEventListener('click', (event) => {
        const button = event.target.closest('[data-global-fab-toggle]');
        if (!button || !actions.contains(button)) return;
        const collapsed = actions.classList.toggle('is-collapsed');
        applyCollapsedState(actions, collapsed);
        try { localStorage.setItem(COLLAPSED_KEY, String(collapsed)); } catch {}
      });
      actions.dataset.collapseBound = 'true';
    }

    window.addEventListener('storage', (event) => {
      if (event.key === COLLAPSED_KEY) applyCollapsedState(actions, event.newValue === 'true');
    });
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, { once: true });
  else init();
})();
