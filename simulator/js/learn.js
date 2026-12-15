/* Lab 01 — Learning from Data: interactive gradient descent on a scatter plot */
(function () {
  const Lab = window.Lab;
  const $ = Lab.$;

  Lab.register('learn', function initLearn() {
    const svg = $('#learnChart');
    if (!svg) return;

    const els = {
      hours: $('#learnHours'), hoursOut: $('#learnHoursOut'), pred: $('#learnPred'),
      epoch: $('#learnEpoch'), loss: $('#learnLoss'), count: $('#learnCount'),
      train: $('#learnTrain'), trainLabel: $('#learnTrainLabel'), reset: $('#learnReset'),
      status: $('#learnStatus'), w: $('#learnW'), b: $('#learnB'), note: $('#learnFormulaNote'),
      bar: $('#learnTrainBar'), progress: $('#learnProgressText')
    };

    const BASE_POINTS = [
      [0.8, 26.4], [1.5, 34.2], [2.1, 38.3], [2.9, 47.7], [3.4, 43.1], [4.2, 55.6], [4.8, 56.7],
      [5.5, 63.4], [6.1, 62.5], [6.9, 74.9], [7.4, 72.3], [8.2, 82.8], [8.8, 79.8], [9.3, 89.2]
    ].map(function (p) { return { x: p[0], y: p[1] }; });

    const W = 600, H = 380;
    const M = { l: 54, r: 22, t: 22, b: 44 };
    const PLOT_W = W - M.l - M.r;
    const PLOT_H = H - M.t - M.b;
    const X_MAX = 10, Y_MAX = 100;
    const EPOCHS = 80;
    const LR = 0.006;
    const EPOCH_MS = 28;

    let points = BASE_POINTS.map(function (p) { return { x: p.x, y: p.y }; });
    let w = 1, b = 20;
    let epoch = 0;
    let training = false;
    let trainedOnce = false;
    let stale = true; // true until the current line has been fit to the current data
    let runToken = 0;

    function px(hours) { return M.l + (hours / X_MAX) * PLOT_W; }
    function py(score) { return M.t + (1 - score / Y_MAX) * PLOT_H; }

    function computeLoss() {
      if (!points.length) return 0;
      let sum = 0;
      for (let i = 0; i < points.length; i += 1) {
        const err = w * points[i].x + b - points[i].y;
        sum += err * err;
        }
      return sum / points.length;
    }

    function currentHours() { return Number(els.hours.value); }
    function predict(hours) { return w * hours + b; }

    function updatePrediction() {
      const h = currentHours();
      els.hoursOut.textContent = h.toFixed(1) + ' hrs';
      els.pred.textContent = String(Math.round(predict(h)));
    }

    function updateSide() {
      els.w.textContent = w.toFixed(2);
      els.b.textContent = b.toFixed(1);
      els.epoch.textContent = epoch + ' / ' + EPOCHS;
      els.loss.textContent = epoch > 0 ? computeLoss().toFixed(1) : '—';
      els.count.textContent = String(points.length);
      const pct = (epoch / EPOCHS) * 100;
      els.bar.style.width = pct + '%';
      els.progress.textContent = epoch === 0 ? 'Not started' : (epoch === EPOCHS ? 'Complete · ' + EPOCHS + ' rounds' : epoch + ' of ' + EPOCHS + ' rounds');
      if (epoch === 0) {
        els.note.textContent = 'A random starting point: the AI begins with slope ' + w.toFixed(2) + ' and intercept ' + b.toFixed(1) + ', then adjusts both to shrink its error.';
      } else if (training) {
        els.note.textContent = 'Round ' + epoch + ' of ' + EPOCHS + ': the model compared its guesses with real students and nudged the slope and intercept to reduce the error (loss).';
      } else if (!stale) {
        els.note.textContent = 'The model has learned from all ' + points.length + ' students: each extra hour of study is associated with about ' + w.toFixed(2) + ' more marks, starting from a base of ' + b.toFixed(1) + '.';
      } else {
        els.note.textContent = 'The data has changed since the last training run. Press Retrain model so the AI can adjust the line to the new students.';
      }
      updatePrediction();
    }

    function renderChart() {
      const parts = [];
      parts.push('<defs>');
      parts.push('<linearGradient id="lcLineGrad" x1="0" y1="0" x2="1" y2="0"><stop offset="0%" stop-color="#a78bfa"/><stop offset="100%" stop-color="#22d3ee"/></linearGradient>');
      parts.push('<clipPath id="lcClip"><rect x="' + M.l + '" y="' + M.t + '" width="' + PLOT_W + '" height="' + PLOT_H + '"/></clipPath>');
      parts.push('</defs>');

      // Grid + ticks
      for (let gx = 0; gx <= 10; gx += 2) {
        const x = px(gx);
        parts.push('<line class="lc-grid" x1="' + x + '" y1="' + M.t + '" x2="' + x + '" y2="' + (H - M.b) + '"/>');
        parts.push('<text class="lc-tick" x="' + x + '" y="' + (H - M.b + 19) + '" text-anchor="middle">' + gx + 'h</text>');
      }
      for (let gy = 0; gy <= 100; gy += 20) {
        const y = py(gy);
        parts.push('<line class="lc-grid" x1="' + M.l + '" y1="' + y + '" x2="' + (W - M.r) + '" y2="' + y + '"/>');
        parts.push('<text class="lc-tick" x="' + (M.l - 10) + '" y="' + (y + 4) + '" text-anchor="end">' + gy + '</text>');
      }
      parts.push('<line class="lc-axis" x1="' + M.l + '" y1="' + (H - M.b) + '" x2="' + (W - M.r) + '" y2="' + (H - M.b) + '"/>');
      parts.push('<line class="lc-axis" x1="' + M.l + '" y1="' + M.t + '" x2="' + M.l + '" y2="' + (H - M.b) + '"/>');
      parts.push('<text class="lc-axis-label" x="' + (M.l + PLOT_W / 2) + '" y="' + (H - 8) + '" text-anchor="middle">Study hours per week</text>');
      parts.push('<text class="lc-axis-label" x="' + 16 + '" y="' + (M.t + PLOT_H / 2) + '" text-anchor="middle" transform="rotate(-90 16 ' + (M.t + PLOT_H / 2) + ')">Exam score</text>');

      // The model line (clipped to the plot area)
      const y0 = py(w * 0 + b);
      const y1 = py(w * X_MAX + b);
      const lineClass = epoch === 0 ? 'lc-line-raw' : 'lc-line';
      parts.push('<g clip-path="url(#lcClip)"><line class="' + lineClass + '" x1="' + px(0) + '" y1="' + y0 + '" x2="' + px(X_MAX) + '" y2="' + y1 + '"/></g>');

      // Data points
      for (let i = 0; i < points.length; i += 1) {
        const p = points[i];
        const isNew = i >= BASE_POINTS.length;
        parts.push('<circle class="lc-point" cx="' + px(p.x).toFixed(1) + '" cy="' + py(p.y).toFixed(1) + '" r="' + (isNew ? 5.4 : 4.6) + '"' + (isNew ? ' style="fill:#c4b5fd"' : '') + '><title>' + p.x.toFixed(1) + ' hrs → score ' + Math.round(p.y) + '</title></circle>');
      }

      // Prediction marker for the slider value
      const h = currentHours();
      const predRaw = predict(h);
      const predClamped = Math.max(0, Math.min(Y_MAX, predRaw));
      const mx = px(h), my = py(predClamped);
      parts.push('<line class="lc-marker-guide" x1="' + mx + '" y1="' + (H - M.b) + '" x2="' + mx + '" y2="' + my + '"/>');
      parts.push('<circle class="lc-pred-dot" cx="' + mx + '" cy="' + my + '" r="6"/>');
      const label = Math.round(predRaw) + (predRaw < 0 ? '' : '');
      const labelW = 34;
      const lx = Math.max(M.l + 4, Math.min(W - M.r - labelW - 2, mx - labelW / 2));
      const ly = Math.max(M.t + 2, my - 31);
      parts.push('<g><rect class="lc-pred-label-bg" x="' + lx + '" y="' + ly + '" width="' + labelW + '" height="19" rx="7"/><text class="lc-pred-label" x="' + (lx + labelW / 2) + '" y="' + (ly + 13.4) + '" text-anchor="middle">' + label + '</text></g>');

      svg.innerHTML = parts.join('');
    }

    function refresh() { updateSide(); renderChart(); }

    function addPoint(event) {
      if (training) {
        els.status.textContent = 'Hold on — the model is still training. Add a student once it finishes.';
        return;
      }
      const ctm = svg.getScreenCTM();
      if (!ctm) return;
      const pt = svg.createSVGPoint();
      pt.x = event.clientX;
      pt.y = event.clientY;
      const local = pt.matrixTransform(ctm.inverse());
      if (local.x < M.l || local.x > W - M.r || local.y < M.t || local.y > H - M.b) return;
      const hours = Math.round(Math.max(0, Math.min(X_MAX, ((local.x - M.l) / PLOT_W) * X_MAX)) * 10) / 10;
      const score = Math.round(Math.max(0, Math.min(Y_MAX, (1 - (local.y - M.t) / PLOT_H) * Y_MAX)));
      points.push({ x: hours, y: score });
      stale = true;
      if (trainedOnce) els.trainLabel.textContent = 'Retrain model';
      els.status.textContent = 'Added a student (' + hours.toFixed(1) + ' hrs → ' + score + '). ' + (trainedOnce ? 'The line is out of date — press Retrain model.' : 'Press Train model to let the AI learn from all ' + points.length + ' students.');
      refresh();
    }

    async function train() {
      if (training) return;
      runToken += 1;
      const token = runToken;
      training = true;
      epoch = 0;
      w = 1;
      b = 20;
      stale = true;
      const startLoss = computeLoss();
      els.train.disabled = true;
      els.reset.disabled = true;
      els.trainLabel.textContent = 'Training…';
      els.status.textContent = 'Training… the model is comparing its guesses with real students and shrinking the error.';
      refresh();

      while (epoch < EPOCHS) {
        await Lab.wait(EPOCH_MS);
        if (token !== runToken) return;

        // One full-batch gradient descent step on mean squared error.
        let dw = 0, db = 0;
        const n = points.length || 1;
        for (let i = 0; i < points.length; i += 1) {
          const err = w * points[i].x + b - points[i].y;
          dw += err * points[i].x;
          db += err;
        }
        w -= LR * (2 * dw / n);
        b -= LR * (2 * db / n);
        epoch += 1;
        updateSide();
        renderChart();
      }

      training = false;
      trainedOnce = true;
      stale = false;
      els.train.disabled = false;
      els.reset.disabled = false;
      els.trainLabel.textContent = 'Retrain model';
      els.status.textContent = 'Training complete — the line fits the ' + points.length + ' students. Loss fell from ' + Math.round(startLoss) + ' to ' + computeLoss().toFixed(1) + '; at ' + currentHours().toFixed(1) + ' hrs the model predicts ' + Math.round(predict(currentHours())) + ' / 100.';
      refresh();
    }

    function reset() {
      if (training) return;
      runToken += 1;
      points = BASE_POINTS.map(function (p) { return { x: p.x, y: p.y }; });
      w = 1; b = 20;
      epoch = 0;
      trainedOnce = false;
      stale = true;
      els.trainLabel.textContent = 'Train model';
      els.status.textContent = 'Data reset to 14 students. The line is a random guess again — press Train model.';
      refresh();
    }

    els.train.addEventListener('click', train);
    els.reset.addEventListener('click', reset);
    svg.addEventListener('click', addPoint);
    Lab.bindRange(els.hours, function () { updatePrediction(); renderChart(); });

    refresh();
    return function leave() { /* let a short training run finish harmlessly in the background */ };
  });
})();
