/* Lab 06 — Prediction and Forecasting: trend + seasonality projection studio */
(function () {
  const Lab = window.Lab;
  const { $, $$, escapeHTML, clamp } = Lab;

  const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const NOISE = [0.3, -0.8, 1.1, -0.4, 0.7, -1.2, 0.2, 0.9, -0.6, 0.5, -0.3, 0.8, -0.5, 0.4, 0.9, -1.0, 0.6, 0.1, -0.7, 0.8, -0.2, 0.5, -0.9, 0.3];
  const START_YEAR = 2025;
  const TOTAL_HISTORY = 24;
  const LAST_ACTUAL = 23;

  const DATASETS = {
    online: {
      key: 'online', label: 'Online store sales', badge: 'Online store sales', unit: '₹ lakh',
      base: 46, trend: 1.35, seasonal: [-6, -4, -1, 1, 2, 3, 4, 5, 6, 9, 12, 8], noiseAmp: 2.0,
      fmt: function (v) { return '₹' + v.toFixed(1) + ' L'; },
      shortFmt: function (v) { return '₹' + v.toFixed(1) + 'L'; },
      axisFmt: function (v) { return '₹' + (Number.isInteger(v) ? v : v.toFixed(1)) + 'L'; },
      rangeFmt: function (lo, hi) { return '₹' + lo.toFixed(1) + '–' + hi.toFixed(1) + ' L'; }
    },
    cold: {
      key: 'cold', label: 'Cold drinks', badge: 'Cold drinks · crates', unit: 'k crates',
      base: 32, trend: 0.35, seasonal: [-4, -3, 0, 5, 11, 15, 12, 7, 3, 0, -2, -4], noiseAmp: 1.2,
      fmt: function (v) { return v.toFixed(1) + 'k crates'; },
      shortFmt: function (v) { return v.toFixed(1) + 'k'; },
      axisFmt: function (v) { return (Number.isInteger(v) ? v : v.toFixed(1)) + 'k'; },
      rangeFmt: function (lo, hi) { return lo.toFixed(1) + '–' + hi.toFixed(1) + 'k crates'; }
    },
    travel: {
      key: 'travel', label: 'Travel bookings', badge: 'Travel bookings', unit: 'k bookings',
      base: 60, trend: 1.1, seasonal: [-7, -4, 0, 3, 6, 9, 12, 9, 4, 0, -2, -6], noiseAmp: 1.6,
      fmt: function (v) { return v.toFixed(1) + 'k'; },
      shortFmt: function (v) { return v.toFixed(1) + 'k'; },
      axisFmt: function (v) { return (Number.isInteger(v) ? v : v.toFixed(1)) + 'k'; },
      rangeFmt: function (lo, hi) { return lo.toFixed(1) + '–' + hi.toFixed(1) + 'k'; }
    }
  };

  function monthShort(idx) { return MONTHS[idx % 12]; }
  function yearOf(idx) { return START_YEAR + Math.floor(idx / 12); }
  function monthYearShort(idx) { return monthShort(idx) + " '" + String(yearOf(idx)).slice(-2); }
  function monthYearFull(idx) { return monthShort(idx) + ' ' + yearOf(idx); }

  function buildModel(ds) {
    const hist = [];
    for (let i = 0; i < TOTAL_HISTORY; i += 1) {
      const value = ds.base + ds.trend * i + ds.seasonal[i % 12] + NOISE[i] * ds.noiseAmp;
      hist.push(Math.round(value * 100) / 100);
    }

    // Year-over-year differences cancel seasonality, so they estimate the true long-term trend.
    let diffSum = 0;
    for (let i = 12; i < TOTAL_HISTORY; i += 1) diffSum += hist[i] - hist[i - 12];
    const slope = diffSum / (12 * 12); // 12 differences, each spanning 12 months

    // De-trend, then average residual per calendar month (two observations each).
    const detrend = hist.map(function (y, i) { return y - slope * i; });
    const overall = detrend.reduce(function (s, v) { return s + v; }, 0) / TOTAL_HISTORY;
    const factors = [];
    for (let m = 0; m < 12; m += 1) {
      const avg = (detrend[m] + detrend[m + 12]) / 2;
      factors.push(avg - overall);
    }

    // Fit quality
    const meanY = hist.reduce(function (s, v) { return s + v; }, 0) / TOTAL_HISTORY;
    let ssRes = 0, ssTot = 0;
    for (let i = 0; i < TOTAL_HISTORY; i += 1) {
      const fit = overall + slope * i + factors[i % 12];
      ssRes += Math.pow(hist[i] - fit, 2);
      ssTot += Math.pow(hist[i] - meanY, 2);
    }
    const rmse = Math.sqrt(ssRes / TOTAL_HISTORY);
    const r2 = ssTot > 0 ? clamp(1 - ssRes / ssTot, 0, 1) : 1;

    let peakIdx = 0;
    for (let m = 1; m < 12; m += 1) if (factors[m] > factors[peakIdx]) peakIdx = m;

    // Raw forecast for horizons 1..9 (no uplift yet).
    const rawForecast = [];
    for (let h = 1; h <= 9; h += 1) {
      const idx = LAST_ACTUAL + h;
      rawForecast.push(overall + slope * idx + factors[idx % 12]);
    }

    return { hist: hist, slope: slope, overall: overall, factors: factors, rmse: rmse, r2: r2, peakIdx: peakIdx, rawForecast: rawForecast };
  }

  function niceStep(raw) {
    if (!isFinite(raw) || raw <= 0) return 1;
    const mag = Math.pow(10, Math.floor(Math.log(raw) / Math.LN10));
    const norm = raw / mag;
    let nice;
    if (norm <= 1) nice = 1;
    else if (norm <= 2) nice = 2;
    else if (norm <= 2.5) nice = 2.5;
    else if (norm <= 5) nice = 5;
    else nice = 10;
    return nice * mag;
  }

  Lab.register('forecast', function initForecast() {
    const chart = $('#forecastChart');
    if (!chart) return;

    const els = {
      chart: chart, wrap: $('#forecastChartWrap'), tip: $('#forecastTip'), desc: $('#forecastChartDesc'),
      legendNote: $('#forecastLegendNote'), datasets: $('#forecastDatasets'), horizons: $('#forecastHorizons'),
      uplift: $('#forecastUplift'), upliftOut: $('#forecastUpliftOut'),
      sideBadge: $('#forecastSideBadge'), nextLabel: $('#forecastNextLabel'), nextVal: $('#forecastNextVal'),
      delta: $('#forecastDelta'), trendVal: $('#forecastTrendVal'), trendLabel: $('#forecastTrendLabel'),
      fit: $('#forecastFit'), range: $('#forecastRange'), peak: $('#forecastPeak'), insight: $('#forecastInsight')
    };

    const state = { key: 'online', horizon: 6, uplift: 0 };
    const modelCache = {};
    let current = null; // { ds, model, horizon, uplift, fc, anchorY, H }

    function getModel(key) {
      if (!modelCache[key]) modelCache[key] = buildModel(DATASETS[key]);
      return modelCache[key];
    }

    function buildRenderData() {
      const ds = DATASETS[state.key];
      const model = getModel(state.key);
      const H = state.horizon;
      const scale = 1 + state.uplift / 100;
      const fc = [];
      for (let h = 1; h <= H; h += 1) {
        const value = model.rawForecast[h - 1] * scale;
        const bandHalf = 1.28 * model.rmse * Math.sqrt(1 + 0.35 * h) * scale;
        fc.push({ h: h, value: value, lo: Math.max(0, value - bandHalf), hi: value + bandHalf });
      }
      return { ds: ds, model: model, H: H, uplift: state.uplift, fc: fc };
    }

    function hideTip() {
      if (els.tip) {
        els.tip.hidden = true;
        els.tip.classList.remove('is-below');
      }
    }

    function showTip(hit) {
      if (!current || !els.tip) return;
      const idx = Number(hit.getAttribute('data-idx'));
      const kind = hit.getAttribute('data-kind');
      let html = '';
      if (kind === 'forecast') {
        const h = idx - LAST_ACTUAL;
        const f = current.fc[h - 1];
        if (!f) return;
        html = '<b>' + escapeHTML(monthYearFull(idx)) + ' · Forecast</b>' +
          '<span class="tip-fc">Forecast: ' + escapeHTML(current.ds.fmt(f.value)) + '</span>' +
          '<span>80% range: ' + escapeHTML(current.ds.fmt(f.lo)) + ' – ' + escapeHTML(current.ds.fmt(f.hi)) + '</span>' +
          (current.uplift > 0 ? '<span class="tip-range">Includes +' + current.uplift + '% what-if uplift</span>' : '');
      } else {
        html = '<b>' + escapeHTML(monthYearFull(idx)) + ' · Actual</b>' +
          '<span>' + escapeHTML(current.ds.fmt(current.model.hist[idx])) + '</span>';
      }
      els.tip.innerHTML = html;
      els.tip.hidden = false;

      const wrapRect = els.wrap.getBoundingClientRect();
      const svgRect = chart.getBoundingClientRect();
      const cx = Number(hit.getAttribute('cx'));
      const cy = Number(hit.getAttribute('cy'));
      const rawPx = (cx / 760) * svgRect.width + (svgRect.left - wrapRect.left);
      const py = (cy / 390) * svgRect.height + (svgRect.top - wrapRect.top);
      const halfW = els.tip.offsetWidth / 2;
      const tipH = els.tip.offsetHeight;
      const px = clamp(rawPx, halfW + 4, Math.max(halfW + 4, wrapRect.width - halfW - 4));
      els.tip.classList.toggle('is-below', py - tipH - 10 < 4);
      els.tip.style.left = px.toFixed(1) + 'px';
      els.tip.style.top = py.toFixed(1) + 'px';
    }

    function render() {
      const H = state.horizon;
      const data = buildRenderData();
      current = data;
      const { ds, model, fc } = data;
      hideTip();

      /* ---- Side panel ---- */
      const next = fc[0];
      const lastActual = model.hist[LAST_ACTUAL];
      const diff = next.value - lastActual;
      const pct = lastActual !== 0 ? (diff / lastActual) * 100 : 0;
      els.sideBadge.textContent = ds.badge;
      els.nextLabel.textContent = 'Next month · ' + monthYearFull(LAST_ACTUAL + 1);
      els.nextVal.textContent = ds.fmt(next.value);
      els.delta.className = 'delta-chip' + (diff > 0.049 ? ' is-up' : (diff < -0.049 ? ' is-down' : ''));
      const deltaSign = diff > 0.049 ? '▲ +' : (diff < -0.049 ? '▼ −' : '');
      els.delta.textContent = deltaSign + Math.abs(pct).toFixed(1) + "% vs Dec '26";
      els.trendVal.textContent = (model.slope >= 0 ? '+' : '−') + ds.fmt(Math.abs(model.slope));
      els.trendLabel.textContent = 'Per month · long-term trend';
      els.fit.textContent = model.r2.toFixed(3);
      els.range.textContent = ds.rangeFmt(next.lo, next.hi);
      const peakFactor = model.factors[model.peakIdx];
      els.peak.textContent = MONTHS[model.peakIdx] + ' (' + (peakFactor >= 0 ? '+' : '−') + Math.abs(peakFactor).toFixed(1) + ')';
      els.insight.textContent = 'The series is rising by about ' + ds.fmt(Math.abs(model.slope)) + ' per month and always peaks in ' + MONTHS[model.peakIdx] +
        '. ' + monthYearFull(LAST_ACTUAL + 1) + ' is forecast at ' + ds.fmt(next.value) +
        (data.uplift > 0 ? ' including your +' + data.uplift + '% uplift' : '') + '. The 80% range runs from ' + ds.fmt(next.lo) + ' to ' + ds.fmt(next.hi) +
        ' and widens the further ahead the model looks.';

      els.upliftOut.textContent = data.uplift + '%';

      /* ---- Chart geometry ---- */
      const W = 760, HGT = 390;
      const M = { l: 56, r: 26, t: 26, b: 42 };
      const PW = W - M.l - M.r;
      const PH = HGT - M.t - M.b;
      const maxIdx = LAST_ACTUAL + H; // last forecast index
      const x = function (idx) { return M.l + (idx / maxIdx) * PW; };

      // Y domain from all drawn values
      const allValues = model.hist.slice();
      fc.forEach(function (f) { allValues.push(f.lo, f.hi, f.value); });
      let minV = Math.min.apply(null, allValues);
      let maxV = Math.max.apply(null, allValues);
      const pad = Math.max(0.8, (maxV - minV) * 0.08);
      minV = Math.max(0, minV - pad);
      maxV = maxV + pad;
      const step = niceStep((maxV - minV) / 4.2);
      const yMin = Math.max(0, Math.floor(minV / step) * step);
      const yMax = Math.ceil(maxV / step) * step;
      const y = function (val) { return M.t + (1 - (val - yMin) / (yMax - yMin || 1)) * PH; };
      const yTicks = [];
      for (let v = yMin; v <= yMax + step * 0.001; v += step) yTicks.push(Math.round(v * 1000) / 1000);

      const parts = [];
      const titleText = ds.label + ' — 24 monthly actuals and AI forecast';
      const descText = ds.label + ': 24 monthly actuals from Jan 2025 to Dec 2026, followed by a ' + H + '-month AI forecast from Jan 2027 to ' +
        monthYearFull(LAST_ACTUAL + H) + ' with a widening 80% confidence band.';
      parts.push('<title id="forecastChartTitle">' + escapeHTML(titleText) + '</title>');
      parts.push('<desc id="forecastChartDesc">' + escapeHTML(descText) + '</desc>');
      parts.push('<defs>');
      parts.push('<linearGradient id="fcArea" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="rgba(226,232,240,0.18)"/><stop offset="100%" stop-color="rgba(226,232,240,0)"/></linearGradient>');
      parts.push('<linearGradient id="fcBand" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="rgba(96,165,250,0.26)"/><stop offset="100%" stop-color="rgba(96,165,250,0.06)"/></linearGradient>');
      parts.push('</defs>');

      // Horizontal grid + y ticks
      yTicks.forEach(function (v) {
        const yy = y(v).toFixed(1);
        parts.push('<line class="fc-grid" x1="' + M.l + '" y1="' + yy + '" x2="' + (W - M.r) + '" y2="' + yy + '"/>');
        parts.push('<text class="fc-tick" x="' + (M.l - 10) + '" y="' + (Number(yy) + 4) + '" text-anchor="end">' + escapeHTML(ds.axisFmt(v)) + '</text>');
      });

      // X ticks every 3 months
      for (let i = 0; i <= maxIdx; i += 3) {
        const xx = x(i).toFixed(1);
        parts.push('<line class="fc-grid" x1="' + xx + '" y1="' + M.t + '" x2="' + xx + '" y2="' + (HGT - M.b) + '" style="stroke:rgba(148,163,184,0.05)"/>');
        parts.push('<text class="fc-tick" x="' + xx + '" y="' + (HGT - M.b + 19) + '" text-anchor="middle">' + escapeHTML(monthYearShort(i)) + '</text>');
      }
      // Baseline
      parts.push('<line class="fc-grid" x1="' + M.l + '" y1="' + (HGT - M.b) + '" x2="' + (W - M.r) + '" y2="' + (HGT - M.b) + '" style="stroke:rgba(148,163,184,0.22)"/>');

      // Forecast boundary + zone labels
      const xBoundary = x(LAST_ACTUAL + 0.5);
      parts.push('<line class="fc-boundary" x1="' + xBoundary.toFixed(1) + '" y1="' + M.t + '" x2="' + xBoundary.toFixed(1) + '" y2="' + (HGT - M.b) + '"/>');
      parts.push('<text class="fc-zone-label" x="' + (M.l + 4) + '" y="' + (M.t + 13) + '" style="fill:rgba(148,163,184,0.55)">HISTORY</text>');
      parts.push('<text class="fc-zone-label" x="' + (W - M.r - 2) + '" y="' + (M.t + 13) + '" text-anchor="end">FORECAST</text>');

      // Historical area + line
      const actualPts = model.hist.map(function (v, i) { return { i: i, v: v }; });
      const areaPath = 'M ' + x(0).toFixed(1) + ' ' + y(actualPts[0].v).toFixed(1) + ' ' +
        actualPts.map(function (p) { return 'L ' + x(p.i).toFixed(1) + ' ' + y(p.v).toFixed(1); }).join(' ') +
        ' L ' + x(LAST_ACTUAL).toFixed(1) + ' ' + (HGT - M.b) + ' L ' + x(0).toFixed(1) + ' ' + (HGT - M.b) + ' Z';
      parts.push('<path class="fc-actual-area" d="' + areaPath + '"/>');

      // Forecast band (cone) anchored at the last actual point
      const anchorY = y(lastActual);
      const anchorX = x(LAST_ACTUAL);
      const upper = fc.map(function (f) { return { x: x(LAST_ACTUAL + f.h), y: y(f.hi) }; });
      const lower = fc.map(function (f) { return { x: x(LAST_ACTUAL + f.h), y: y(f.lo) }; });
      let bandPath = 'M ' + anchorX.toFixed(1) + ' ' + anchorY.toFixed(1);
      upper.forEach(function (p) { bandPath += ' L ' + p.x.toFixed(1) + ' ' + p.y.toFixed(1); });
      for (let k = lower.length - 1; k >= 0; k -= 1) bandPath += ' L ' + lower[k].x.toFixed(1) + ' ' + lower[k].y.toFixed(1);
      bandPath += ' Z';
      parts.push('<path class="fc-band" d="' + bandPath + '"/>');

      // Historical line
      const histPath = actualPts.map(function (p, idx) { return (idx === 0 ? 'M ' : 'L ') + x(p.i).toFixed(1) + ' ' + y(p.v).toFixed(1); }).join(' ');
      parts.push('<path class="fc-actual-line" d="' + histPath + '"/>');

      // Forecast dashed line from last actual through H forecast points
      let fcPath = 'M ' + anchorX.toFixed(1) + ' ' + anchorY.toFixed(1);
      fc.forEach(function (f) { fcPath += ' L ' + x(LAST_ACTUAL + f.h).toFixed(1) + ' ' + y(f.value).toFixed(1); });
      parts.push('<path class="fc-forecast-line" d="' + fcPath + '"/>');

      // Actual dots
      actualPts.forEach(function (p) {
        parts.push('<circle class="fc-dot-actual" cx="' + x(p.i).toFixed(1) + '" cy="' + y(p.v).toFixed(1) + '" r="' + (p.i === LAST_ACTUAL ? 3.8 : 2.6) + '"/>');
      });
      // Forecast dots
      fc.forEach(function (f) {
        parts.push('<circle class="fc-dot-forecast" cx="' + x(LAST_ACTUAL + f.h).toFixed(1) + '" cy="' + y(f.value).toFixed(1) + '" r="3.4"/>');
      });

      // End label pill
      const lastF = fc[H - 1];
      const lastX = x(LAST_ACTUAL + H);
      const lastY = y(lastF.value);
      const labelText = ds.shortFmt(lastF.value);
      const pillW = Math.max(46, labelText.length * 6.4 + 18);
      const pillX = clamp(lastX - pillW - 3, M.l + 4, W - M.r - pillW);
      const pillY = clamp(lastY - 32, M.t + 20, HGT - M.b - 26);
      parts.push('<g><rect class="fc-end-label-bg" x="' + pillX.toFixed(1) + '" y="' + pillY.toFixed(1) + '" width="' + pillW.toFixed(1) + '" height="21" rx="8"/>' +
        '<text class="fc-end-label" x="' + (pillX + pillW / 2).toFixed(1) + '" y="' + (pillY + 14.4).toFixed(1) + '" text-anchor="middle">' + escapeHTML(labelText) + '</text></g>');

      // Transparent hit targets on top (hover + keyboard focus)
      actualPts.forEach(function (p) {
        const val = ds.fmt(p.v);
        parts.push('<circle class="pt-hit" cx="' + x(p.i).toFixed(1) + '" cy="' + y(p.v).toFixed(1) + '" r="9" data-idx="' + p.i + '" data-kind="actual" tabindex="0" role="img" aria-label="' +
          escapeHTML(monthYearFull(p.i) + ', actual ' + val) + '"/>');
      });
      fc.forEach(function (f) {
        const idx = LAST_ACTUAL + f.h;
        const aria = monthYearFull(idx) + ', forecast ' + ds.fmt(f.value) + ', 80 percent range ' + ds.fmt(f.lo) + ' to ' + ds.fmt(f.hi);
        parts.push('<circle class="pt-hit" cx="' + x(idx).toFixed(1) + '" cy="' + y(f.value).toFixed(1) + '" r="9" data-idx="' + idx + '" data-kind="forecast" tabindex="0" role="img" aria-label="' +
          escapeHTML(aria) + '"/>');
      });

      chart.innerHTML = parts.join('');
      els.desc = chart.querySelector('#forecastChartDesc') || els.desc;
      els.legendNote.textContent = 'Forecast window: Jan 2027 – ' + monthYearFull(LAST_ACTUAL + H);
    }

    function syncSegmented(container, attr, value) {
      if (!container) return;
      $$('button', container).forEach(function (btn) {
        const active = btn.getAttribute(attr) === String(value);
        btn.classList.toggle('is-active', active);
        btn.setAttribute('aria-pressed', active ? 'true' : 'false');
      });
    }

    if (els.datasets) {
      $$('button[data-key]', els.datasets).forEach(function (btn) {
        btn.addEventListener('click', function () {
          const key = btn.getAttribute('data-key');
          if (!DATASETS[key] || key === state.key) return;
          state.key = key;
          syncSegmented(els.datasets, 'data-key', key);
          render();
        });
      });
    }
    if (els.horizons) {
      $$('button[data-h]', els.horizons).forEach(function (btn) {
        btn.addEventListener('click', function () {
          const h = Number(btn.getAttribute('data-h'));
          if (!h || h === state.horizon) return;
          state.horizon = h;
          syncSegmented(els.horizons, 'data-h', h);
          render();
        });
      });
    }
    Lab.bindRange(els.uplift, function () {
      state.uplift = Number(els.uplift.value);
      render();
    });

    // Hover + focus tooltip via event delegation
    chart.addEventListener('pointerover', function (event) {
      const hit = event.target.closest ? event.target.closest('.pt-hit') : null;
      if (hit) showTip(hit);
    });
    chart.addEventListener('pointerout', function (event) {
      const hit = event.target.closest ? event.target.closest('.pt-hit') : null;
      if (hit) hideTip();
    });
    chart.addEventListener('focusin', function (event) {
      const hit = event.target.closest ? event.target.closest('.pt-hit') : null;
      if (hit) showTip(hit);
    });
    chart.addEventListener('focusout', function (event) {
      const hit = event.target.closest ? event.target.closest('.pt-hit') : null;
      if (hit) hideTip();
    });

    syncSegmented(els.datasets, 'data-key', state.key);
    syncSegmented(els.horizons, 'data-h', state.horizon);
    render();
  });
})();
