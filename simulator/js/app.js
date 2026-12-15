/* Navigation, pagers and module bootstrapping */
(function () {
  const { $, $$, icon } = window.Lab;

  const ITEMS = [
    { id: 'overview', label: 'Overview' },
    { id: '1', label: 'Learning from Data' },
    { id: '2', label: 'Natural Language Processing (NLP)' },
    { id: '3', label: 'Computer Vision' },
    { id: '4', label: 'Speech Recognition' },
    { id: '5', label: 'Decision Making' },
    { id: '6', label: 'Prediction and Forecasting' },
    { id: '7', label: 'Automation' },
    { id: '8', label: 'Problem Solving and Reasoning' }
  ];

  const BASE_TITLE = 'AI Capability Lab — 8 Capabilities of Artificial Intelligence, Demonstrated';
  let currentIndex = 0;

  function pagerMarkup(index) {
    const prev = index > 0 ? ITEMS[index - 1] : null;
    const next = index < 8 ? ITEMS[index + 1] : ITEMS[0];
    const prevBtn = prev
      ? '<button class="pager-btn pager-prev" type="button" data-nav="' + prev.id + '">' + icon('arrow-left') +
        '<span><small>Previous</small><b>' + prev.label + '</b></span></button>'
      : '';
    const nextLabel = index < 8 ? 'Next' : 'Finish';
    const nextBtn = '<button class="pager-btn pager-next" type="button" data-nav="' + next.id + '">' +
      '<span><small>' + nextLabel + '</small><b>' + next.label + '</b></span>' + icon('arrow-right') + '</button>';
    return '<div class="pager">' + prevBtn + nextBtn + '</div>';
  }

  function buildPagers() {
    $$('.pager-slot').forEach(function (slot) {
      const lab = slot.closest('.lab');
      if (!lab) return;
      const idx = Number(lab.dataset.view);
      slot.innerHTML = pagerMarkup(idx);
    });
  }

  function navigate(viewId) {
    const idx = ITEMS.findIndex(function (item) { return item.id === String(viewId); });
    if (idx < 0) return;
    const item = ITEMS[idx];
    currentIndex = idx;

    // Let modules stop audio, timers or animations before leaving.
    (leaveFns || []).forEach(function (fn) { try { fn(); } catch (err) { /* noop */ } });

    $$('.view').forEach(function (view) {
      const active = view.dataset.view === item.id;
      view.hidden = !active;
      view.classList.toggle('is-active', active);
    });

    $$('.nav-item').forEach(function (btn) {
      const active = btn.dataset.nav === item.id;
      btn.classList.toggle('is-active', active);
      if (active) btn.setAttribute('aria-current', 'page');
      else btn.removeAttribute('aria-current');
    });

    const kicker = $('#topbarKicker');
    const title = $('#topbarTitle');
    if (kicker) kicker.textContent = idx === 0 ? 'Interactive demo' : 'Lab 0' + idx + ' of 08';
    if (title) title.textContent = idx === 0 ? 'Overview' : ITEMS[idx].label;

    const prev = idx > 0 ? ITEMS[idx - 1] : null;
    const next = idx < 8 ? ITEMS[idx + 1] : ITEMS[0];
    const prevTop = $('#prevTop');
    const nextTop = $('#nextTop');
    if (prevTop) {
      prevTop.disabled = !prev;
      prevTop.setAttribute('aria-label', prev ? 'Previous: ' + prev.label : 'Previous (none)');
      prevTop.title = prev ? 'Previous: ' + prev.label : '';
    }
    if (nextTop) {
      nextTop.setAttribute('aria-label', 'Next: ' + next.label);
      nextTop.title = 'Next: ' + next.label;
    }

    document.title = idx === 0 ? BASE_TITLE : ITEMS[idx].label + ' · AI Capability Lab';

    try {
      const hash = idx === 0 ? '#overview' : '#lab-' + item.id;
      if (window.location.hash !== hash) window.history.replaceState(null, '', hash);
    } catch (err) { /* file:// in some browsers */ }

    window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
  }

  let leaveFns = [];

  window.Lab.navigate = navigate;

  // Build static pagers for every lab, then wire global click delegation.
  buildPagers();

  document.addEventListener('click', function (event) {
    const navEl = event.target.closest('[data-nav]');
    if (navEl) {
      if (navEl.tagName === 'A') event.preventDefault();
      const target = navEl.getAttribute('data-nav');
      if (target === 'overview' || target === String(currentIndex)) {
        // Same view: still close nav state, run cleanup and jump to the top.
        navigate(target);
      } else {
        navigate(target);
      }
      return;
    }

    const stepEl = event.target.closest('[data-step]');
    if (stepEl && !stepEl.disabled) {
      const step = Number(stepEl.getAttribute('data-step'));
      let target = currentIndex + step;
      if (target < 0) target = 0;
      if (target > 8) target = 0;
      navigate(ITEMS[target].id);
    }
  });

  const explore = $('#exploreBtn');
  if (explore) {
    explore.addEventListener('click', function () {
      const section = $('#capabilities');
      if (section) section.scrollIntoView({ behavior: window.Lab.reducedMotion() ? 'auto' : 'smooth', block: 'start' });
    });
  }

  // Initial view from the URL hash.
  let initialId = 'overview';
  const hashMatch = (window.location.hash || '').match(/^#lab-([1-8])$/);
  if (hashMatch) initialId = hashMatch[1];
  navigate(initialId);

  // Initialise every demo module; keep any returned cleanup callbacks.
  window.Lab.modules.forEach(function (mod) {
    try {
      const leave = mod.init();
      if (typeof leave === 'function') leaveFns.push(leave);
    } catch (err) {
      console.error('[AI Capability Lab] Failed to initialise "' + mod.name + '":', err);
    }
  });
})();
