/* Lab 02 — Decision Making: weighted multi-criteria scoring */
(function () {
  const Lab = window.Lab;
  const { $, $$, escapeHTML } = Lab;

  const CRITERIA = [
    { key: 'price', label: 'Price / value', short: 'Price', hint: 'How friendly the price is on a student budget' },
    { key: 'performance', label: 'Performance', short: 'Perform', hint: 'Speed for coding, gaming and multitasking' },
    { key: 'battery', label: 'Battery life', short: 'Battery', hint: 'Hours of use away from a charger' },
    { key: 'portability', label: 'Portability', short: 'Portable', hint: 'Light and easy to carry every day' }
  ];

  const PRESETS = {
    allround: { label: 'All-rounder', weights: { price: 6, performance: 8, battery: 6, portability: 5 } },
    power: { label: 'Performance seeker', weights: { price: 3, performance: 10, battery: 4, portability: 2 } },
    budget: { label: 'Budget student', weights: { price: 10, performance: 5, battery: 6, portability: 3 } },
    travel: { label: 'Frequent traveler', weights: { price: 5, performance: 5, battery: 8, portability: 10 } }
  };

  const OPTIONS = [
    { name: 'Atlas Air 14', tag: 'Balanced ultrabook', ratings: { price: 4, performance: 3, battery: 4, portability: 5 } },
    { name: 'Nova Pro 16', tag: 'Powerhouse', ratings: { price: 2, performance: 5, battery: 3, portability: 2 } },
    { name: 'Zenith Flex 13', tag: 'Budget long-life', ratings: { price: 5, performance: 2, battery: 5, portability: 4 } }
  ];

  Lab.register('decision', function initDecision() {
    const criteriaEl = $('#decisionCriteria');
    if (!criteriaEl) return;

    const els = {
      criteria: criteriaEl, ranking: $('#decisionRanking'), memo: $('#decisionMemo'),
      presets: $('#decisionPresets'), pick: $('#decPick'), pickSub: $('#decPickSub'),
      score: $('#decScore'), margin: $('#decMargin'), priority: $('#decPriority'), prioritySub: $('#decPrioritySub')
    };

    let weights = Object.assign({}, PRESETS.allround.weights);

    function buildCriteria() {
      criteriaEl.innerHTML = CRITERIA.map(function (c) {
        const value = weights[c.key];
        return '<div class="criterion">' +
          '<div class="criterion-top"><div><b>' + escapeHTML(c.label) + '</b><small>' + escapeHTML(c.hint) + '</small></div>' +
          '<output for="weight-' + c.key + '" id="weightOut-' + c.key + '">' + value + '</output></div>' +
          '<input class="range" style="--range-color: rgb(var(--ar))" type="range" id="weight-' + c.key + '" data-key="' + c.key +
          '" min="1" max="10" step="1" value="' + value + '" aria-label="' + escapeHTML(c.label) + ' priority weight, 1 to 10">' +
          '</div>';
      }).join('');

      CRITERIA.forEach(function (c) {
        const input = criteriaEl.querySelector('#weight-' + c.key);
        Lab.setRangeFill(input);
        input.addEventListener('input', function () {
          weights[c.key] = Number(input.value);
          Lab.setRangeFill(input);
          const out = criteriaEl.querySelector('#weightOut-' + c.key);
          if (out) out.textContent = String(weights[c.key]);
          input.setAttribute('aria-valuetext', weights[c.key] + ' out of 10');
          clearPresetActive();
          update();
        });
      });
    }

    function clearPresetActive() {
      if (!els.presets) return;
      $$('button', els.presets).forEach(function (b) { b.classList.remove('is-active'); b.setAttribute('aria-pressed', 'false'); });
    }

    function setPresetActive(key) {
      if (!els.presets) return;
      $$('button', els.presets).forEach(function (b) {
        const active = b.getAttribute('data-preset') === key;
        b.classList.toggle('is-active', active);
        b.setAttribute('aria-pressed', active ? 'true' : 'false');
      });
    }

    function applyPreset(key) {
      const preset = PRESETS[key];
      if (!preset) return;
      weights = Object.assign({}, preset.weights);
      CRITERIA.forEach(function (c) {
        const input = criteriaEl.querySelector('#weight-' + c.key);
        const out = criteriaEl.querySelector('#weightOut-' + c.key);
        if (input) { input.value = weights[c.key]; Lab.setRangeFill(input); }
        if (out) out.textContent = String(weights[c.key]);
      });
      setPresetActive(key);
      update();
    }

    function update() {
      const weightSum = CRITERIA.reduce(function (sum, c) { return sum + weights[c.key]; }, 0) || 1;
      const results = OPTIONS.map(function (option) {
        const weighted = CRITERIA.reduce(function (sum, c) { return sum + option.ratings[c.key] * weights[c.key]; }, 0);
        return { name: option.name, tag: option.tag, ratings: option.ratings, score: 20 * weighted / weightSum };
      });
      results.sort(function (a, b) { return b.score - a.score; });
      const winner = results[0];
      const runnerUp = results[1];
      const margin = winner.score - runnerUp.score;

      // Ranking panel
      els.ranking.innerHTML = results.map(function (opt, i) {
        const isWinner = i === 0;
        const cells = CRITERIA.map(function (c) {
          return '<div class="rating-cell"><small>' + escapeHTML(c.short) + '</small><b>' + opt.ratings[c.key] + '<i>/5</i></b></div>';
        }).join('');
        return '<div class="rank-item' + (isWinner ? ' is-winner' : '') + '">' +
          '<div class="rank-top"><div class="rank-name"><span class="rank-pos">' + (i + 1) + '</span>' +
          '<div><b>' + escapeHTML(opt.name) + (isWinner ? '<span class="pick-pill">AI pick</span>' : '') + '</b><small>' + escapeHTML(opt.tag) + '</small></div></div>' +
          '<div class="rank-score"><strong>' + opt.score.toFixed(1) + '</strong><span>/100</span></div></div>' +
          '<div class="rank-bar"><span style="width:' + Math.max(0, Math.min(100, opt.score)).toFixed(1) + '%"></span></div>' +
          '<div class="rating-strip">' + cells + '</div></div>';
      }).join('');

      // Top priority / priorities
      const maxWeight = Math.max.apply(null, CRITERIA.map(function (c) { return weights[c.key]; }));
      const topCriteria = CRITERIA.filter(function (c) { return weights[c.key] === maxWeight; });
      const topLabels = topCriteria.map(function (c) { return c.label; });

      // Weakest & strongest criteria for the winner
      const sortedRatings = CRITERIA.slice().sort(function (a, b) { return winner.ratings[b.key] - winner.ratings[a.key]; });
      const bestCriterion = sortedRatings[0];
      const weakCriterion = sortedRatings[sortedRatings.length - 1];

      // Snapshot
      els.pick.textContent = winner.name;
      els.score.textContent = winner.score.toFixed(1);
      els.margin.textContent = margin.toFixed(1);
      els.priority.textContent = topLabels.join(' + ');
      els.prioritySub.textContent = 'Weight ' + maxWeight + ' / 10';

      // Memo
      let memo = 'With your current priorities, <b>' + escapeHTML(winner.name) + '</b> is the best fit at <b>' + winner.score.toFixed(1) + ' / 100</b> — ' +
        (margin < 0.05 ? 'level with ' : margin.toFixed(1) + ' point' + (Math.abs(margin - 1) < 0.001 ? '' : 's') + ' ahead of ') +
        '<b>' + escapeHTML(runnerUp.name) + '</b>. ';
      if (topCriteria.length === 1) {
        memo += 'Your biggest priority is <b>' + escapeHTML(topCriteria[0].label) + '</b> (weight ' + maxWeight + ' / 10), where ' + escapeHTML(winner.name) +
          ' scores <b>' + winner.ratings[topCriteria[0].key] + ' / 5</b>. ';
      } else {
        memo += 'Your biggest priorities are <b>' + escapeHTML(Lab.joinList(topLabels)) + '</b> (weight ' + maxWeight + ' / 10 each), where ' +
          escapeHTML(winner.name) + ' scores <b>' + topCriteria.map(function (c) { return winner.ratings[c.key] + ' / 5'; }).join(' and ') + '</b>. ';
      }
      memo += 'Its strongest area is ' + escapeHTML(bestCriterion.label.toLowerCase()) + ' (' + winner.ratings[bestCriterion.key] + ' / 5), while its weakest is ' +
        escapeHTML(weakCriterion.label.toLowerCase()) + ' (' + winner.ratings[weakCriterion.key] + ' / 5) — worth checking before buying.';
      els.memo.innerHTML = memo;

      // Announce pick changes to assistive tech
      els.pick.setAttribute('aria-live', 'polite');
    }

    if (els.presets) {
      $$('button[data-preset]', els.presets).forEach(function (btn) {
        btn.addEventListener('click', function () { applyPreset(btn.getAttribute('data-preset')); });
      });
    }

    buildCriteria();
    update();
  });
})();
