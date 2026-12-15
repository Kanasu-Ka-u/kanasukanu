/* Shared helpers for AI Capability Lab */
(function () {
  const Lab = (window.Lab = window.Lab || {});
  Lab.modules = Lab.modules || [];

  Lab.$ = function (sel, root) { return (root || document).querySelector(sel); };
  Lab.$$ = function (sel, root) { return Array.from((root || document).querySelectorAll(sel)); };

  Lab.clamp = function (value, min, max) { return Math.min(max, Math.max(min, value)); };

  Lab.escapeHTML = function (value) {
    return String(value).replace(/[&<>"']/g, function (ch) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch];
    });
  };

  Lab.wait = function (ms) { return new Promise(function (resolve) { setTimeout(resolve, ms); }); };

  Lab.reducedMotion = function () {
    return !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  };

  Lab.icon = function (name, cls) {
    return '<svg class="' + (cls || 'icon') + '" aria-hidden="true"><use href="#i-' + name + '"></use></svg>';
  };

  Lab.setRangeFill = function (input) {
    const min = Number(input.min) || 0;
    const max = input.max === '' ? 100 : Number(input.max);
    const value = Number(input.value);
    const pct = max === min ? 0 : ((value - min) / (max - min)) * 100;
    input.style.setProperty('--p', pct.toFixed(2) + '%');
  };

  Lab.bindRange = function (input, handler) {
    if (!input) return;
    Lab.setRangeFill(input);
    input.addEventListener('input', function () {
      Lab.setRangeFill(input);
      if (handler) handler(input);
    });
  };

  Lab.joinList = function (items) {
    if (!items.length) return '';
    if (items.length === 1) return items[0];
    if (items.length === 2) return items[0] + ' and ' + items[1];
    return items.slice(0, -1).join(', ') + ' and ' + items[items.length - 1];
  };

  Lab.register = function (name, init) {
    Lab.modules.push({ name: name, init: init });
  };

  // Convenience globals used by the individual demo modules.
  window.Lab = Lab;
})();
