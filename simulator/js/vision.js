/* Lab 03 — Computer Vision: real pixel segmentation + animated object scanner */
(function () {
  const Lab = window.Lab;
  const { $, clamp } = Lab;

  const W = 760, H = 450;
  const TYPE_COLORS = { Circle: '#22d3ee', Square: '#a78bfa', Triangle: '#fbbf24' };
  // Note: segmentation is threshold-based (bright pixels) followed by connected-component
  // grouping, so the drawn scene colours are deliberately solid and high-saturation.
  const PALETTE = {
    circle: ['#22d3ee', '#38bdf8', '#2dd4bf'],
    square: ['#a78bfa', '#c084fc', '#818cf8'],
    triangle: ['#fbbf24', '#f59e0b', '#fde047']
  };
  const MAX_SHAPES = 7;

  function defaultShapes() {
    return [
      { type: 'circle', x: 150, y: 128, r: 46, color: '#22d3ee' },
      { type: 'square', x: 500, y: 125, half: 38, color: '#a78bfa' },
      { type: 'triangle', x: 350, y: 315, R: 46, rot: -0.3, color: '#fbbf24' },
      { type: 'square', x: 640, y: 310, half: 32, color: '#c084fc' }
    ];
  }

  function rand(min, max) { return min + Math.random() * (max - min); }
  function pick(arr) { return arr[Math.floor(Math.random() * arr.length)]; }

  function boundingRadius(s) {
    if (s.type === 'circle') return s.r;
    if (s.type === 'square') return s.half * 1.06;
    return s.R;
  }

  function makeRandomShape(type) {
    if (type === 'circle') {
      const r = Math.round(rand(32, 50));
      return { type: 'circle', r: r, color: pick(PALETTE.circle) };
    }
    if (type === 'square') {
      const half = Math.round(rand(26, 40));
      return { type: 'square', half: half, color: pick(PALETTE.square) };
    }
    const R = Math.round(rand(38, 52));
    return { type: 'triangle', R: R, rot: rand(-0.6, 0.6), color: pick(PALETTE.triangle) };
  }

  function drawShape(ctx, s) {
    ctx.save();
    ctx.translate(s.x, s.y);
    ctx.fillStyle = s.color;
    ctx.beginPath();
    if (s.type === 'circle') {
      ctx.arc(0, 0, s.r, 0, Math.PI * 2);
    } else if (s.type === 'square') {
      ctx.rect(-s.half, -s.half, s.half * 2, s.half * 2);
    } else {
      ctx.rotate(s.rot || 0);
      ctx.moveTo(0, -s.R);
      ctx.lineTo(s.R * 0.866, s.R * 0.5);
      ctx.lineTo(-s.R * 0.866, s.R * 0.5);
      ctx.closePath();
    }
    ctx.fill();
    ctx.restore();
  }

  function roundRect(ctx, x, y, w, h, r) {
    const radius = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.arcTo(x + w, y, x + w, y + h, radius);
    ctx.arcTo(x + w, y + h, x, y + h, radius);
    ctx.arcTo(x, y + h, x, y, radius);
    ctx.arcTo(x, y, x + w, y, radius);
    ctx.closePath();
  }

  Lab.register('vision', function initVision() {
    const scene = $('#cvScene');
    const overlay = $('#cvOverlay');
    if (!scene || !overlay) return;
    const sctx = scene.getContext('2d');
    const octx = overlay.getContext('2d');
    if (!sctx || !octx) return;

    const els = {
      scan: $('#cvScan'), scanLabel: $('#cvScanLabel'), status: $('#cvStatus'), readoutBadge: $('#cvReadoutBadge'),
      statObjects: $('#cvStatObjects'), statConf: $('#cvStatConf'), statPixels: $('#cvStatPixels'),
      tallyCircleBar: $('#cvTallyCircleBar'), tallyCircle: $('#cvTallyCircle'),
      tallySquareBar: $('#cvTallySquareBar'), tallySquare: $('#cvTallySquare'),
      tallyTriangleBar: $('#cvTallyTriangleBar'), tallyTriangle: $('#cvTallyTriangle'),
      note: $('#cvReadoutNote')
    };
    const addBtns = { circle: $('#cvAddCircle'), square: $('#cvAddSquare'), triangle: $('#cvAddTriangle') };

    let shapes = defaultShapes();
    let scanning = false;
    let scanToken = 0;
    let rafId = 0;
    let lastDetections = null;

    function drawScene() {
      const grad = sctx.createLinearGradient(0, 0, W, H);
      grad.addColorStop(0, '#0a1026');
      grad.addColorStop(0.55, '#0a1229');
      grad.addColorStop(1, '#0c1330');
      sctx.fillStyle = grad;
      sctx.fillRect(0, 0, W, H);
      // Faint grid — intentionally low-saturation so it is ignored by the segmenter.
      sctx.strokeStyle = 'rgba(148, 163, 184, 0.05)';
      sctx.lineWidth = 1;
      for (let x = 20; x < W; x += 40) { sctx.beginPath(); sctx.moveTo(x + 0.5, 0); sctx.lineTo(x + 0.5, H); sctx.stroke(); }
      for (let y = 10; y < H; y += 40) { sctx.beginPath(); sctx.moveTo(0, y + 0.5); sctx.lineTo(W, y + 0.5); sctx.stroke(); }
      shapes.forEach(function (s) { drawShape(sctx, s); });
    }

    function clearOverlay() {
      octx.clearRect(0, 0, W, H);
    }

    function syncToolbar() {
      const full = shapes.length >= MAX_SHAPES;
      Object.keys(addBtns).forEach(function (key) {
        const btn = addBtns[key];
        if (!btn) return;
        btn.disabled = full;
        btn.title = full ? 'Maximum ' + MAX_SHAPES + ' objects — reset or randomize to try others' : 'Add a ' + key;
      });
    }

    function setAwaiting(message) {
      lastDetections = null;
      els.readoutBadge.textContent = 'Awaiting scan';
      els.statObjects.textContent = '—';
      els.statConf.textContent = '—';
      els.tallyCircle.textContent = '0'; els.tallyCircleBar.style.width = '0%';
      els.tallySquare.textContent = '0'; els.tallySquareBar.style.width = '0%';
      els.tallyTriangle.textContent = '0'; els.tallyTriangleBar.style.width = '0%';
      els.note.textContent = message || 'Each object’s pixels are grouped and its shape is measured. Run a scan to see the counts.';
    }

    function cancelScan() {
      scanToken += 1;
      if (rafId) { cancelAnimationFrame(rafId); rafId = 0; }
      if (scanning) {
        scanning = false;
        els.scan.disabled = false;
        els.scanLabel.textContent = 'Scan scene';
        clearOverlay();
      }
    }

    function sceneChanged(statusMessage) {
      cancelScan();
      els.scanLabel.textContent = 'Scan scene';
      drawScene();
      clearOverlay();
      syncToolbar();
      setAwaiting('The scene changed — run a scan to analyze the new arrangement.');
      els.status.textContent = statusMessage || 'Scene changed — press Scan scene.';
    }

    function overlaps(x, y, newRadius, pad, existing) {
      for (let i = 0; i < existing.length; i += 1) {
        const s = existing[i];
        const minDist = boundingRadius(s) + newRadius + pad;
        if (Math.hypot(s.x - x, s.y - y) < minDist) return true;
      }
      return false;
    }

    function findSpot(shape, list) {
      const r = boundingRadius(shape);
      const margin = 18;
      const pads = [22, 10, 2];
      for (let pass = 0; pass < pads.length; pass += 1) {
        for (let tries = 0; tries < 220; tries += 1) {
          const x = rand(margin + r, W - margin - r);
          const y = rand(margin + r, H - margin - r);
          if (!overlaps(x, y, r, pads[pass], list)) return { x: x, y: y };
        }
      }
      return null;
    }

    function addShape(type) {
      if (shapes.length >= MAX_SHAPES) return;
      const shape = makeRandomShape(type);
      const spot = findSpot(shape, shapes);
      if (!spot) {
        els.status.textContent = 'No clear space is left for another shape — try Randomize or Reset.';
        return;
      }
      shape.x = Math.round(spot.x);
      shape.y = Math.round(spot.y);
      shapes.push(shape);
      sceneChanged('Added a ' + type + ' — ' + shapes.length + ' object' + (shapes.length === 1 ? '' : 's') + ' in the scene. Press Scan scene.');
    }

    function randomize() {
      const list = [];
      // Pick a random mix of 5 objects.
      const order = ['circle', 'square', 'triangle'].sort(function () { return Math.random() - 0.5; });
      const mix = order.concat(['circle', 'square']);
      for (let i = 0; i < 5; i += 1) {
        const shape = makeRandomShape(mix[i]);
        const spot = findSpot(shape, list);
        if (spot) { shape.x = Math.round(spot.x); shape.y = Math.round(spot.y); list.push(shape); }
      }
      shapes = list;
      sceneChanged('Randomized scene — ' + shapes.length + ' objects placed. Press Scan scene.');
    }

    function resetScene() {
      shapes = defaultShapes();
      sceneChanged('Scene reset — 4 objects placed. Press Scan scene.');
    }

    function analyzePixels() {
      const img = sctx.getImageData(0, 0, W, H);
      const data = img.data;
      const total = W * H;
      const mask = new Uint8Array(total);
      for (let p = 0, i = 0; p < total; p += 1, i += 4) {
        const r = data[i], g = data[i + 1], b = data[i + 2];
        const mx = Math.max(r, g, b);
        const mn = Math.min(r, g, b);
        if (mx > 105 && mx - mn > 65) mask[p] = 1;
      }
      const detections = [];
      // Flood-fill every connected foreground region.
      const queueLocal = new Int32Array(total);
      for (let sy = 0; sy < H; sy += 1) {
        for (let sx = 0; sx < W; sx += 1) {
          const start = sy * W + sx;
          if (!mask[start]) continue;
          let head = 0, tail = 0;
          queueLocal[tail++] = start;
          mask[start] = 0;
          let minX = sx, maxX = sx, minY = sy, maxY = sy, area = 0, sumX = 0, sumY = 0;
          while (head < tail) {
            const p = queueLocal[head++];
            const py = (p / W) | 0;
            const px = p - py * W;
            area += 1; sumX += px; sumY += py;
            if (px < minX) minX = px;
            if (px > maxX) maxX = px;
            if (py < minY) minY = py;
            if (py > maxY) maxY = py;
            if (px > 0 && mask[p - 1]) { mask[p - 1] = 0; queueLocal[tail++] = p - 1; }
            if (px < W - 1 && mask[p + 1]) { mask[p + 1] = 0; queueLocal[tail++] = p + 1; }
            if (py > 0 && mask[p - W]) { mask[p - W] = 0; queueLocal[tail++] = p - W; }
            if (py < H - 1 && mask[p + W]) { mask[p + W] = 0; queueLocal[tail++] = p + W; }
          }
          if (area < 250) continue;
          const bw = maxX - minX + 1;
          const bh = maxY - minY + 1;
          const fillRatio = area / (bw * bh);
          let type;
          if (fillRatio > 0.86) type = 'Square';
          else if (fillRatio > 0.635) type = 'Circle';
          else type = 'Triangle';
          const ideal = type === 'Square' ? 1 : (type === 'Circle' ? Math.PI / 4 : 0.5);
          const conf = Math.round(clamp(99 - Math.abs(fillRatio - ideal) * 95, 71, 99));
          detections.push({
            type: type, conf: conf, cx: sumX / area, cy: sumY / area, area: area, fillRatio: fillRatio,
            bbox: { x: minX, y: minY, w: bw, h: bh }
          });
        }
      }
      return detections;
    }

    function drawLabel(ctx, d) {
      const color = TYPE_COLORS[d.type] || '#e2e8f0';
      const text = d.type + '  ' + d.conf + '%';
      ctx.font = '600 12px "Segoe UI", system-ui, sans-serif';
      const textW = ctx.measureText(text).width;
      const pillW = textW + 27;
      const pillH = 22;
      const b = d.bbox;
      let px = clamp(b.x, 8, W - pillW - 8);
      let py = b.y - pillH - 8;
      if (py < 8) py = b.y + b.h + 8;
      if (py > H - pillH - 8) py = Math.max(8, b.y - pillH - 8);
      roundRect(ctx, px, py, pillW, pillH, 8);
      ctx.fillStyle = 'rgba(6, 11, 26, 0.9)';
      ctx.fill();
      ctx.strokeStyle = color;
      ctx.lineWidth = 1;
      ctx.globalAlpha = 0.65;
      ctx.stroke();
      ctx.globalAlpha = 1;
      ctx.beginPath();
      ctx.arc(px + 11, py + pillH / 2, 3.2, 0, Math.PI * 2);
      ctx.fillStyle = color;
      ctx.fill();
      ctx.fillStyle = '#f1f5ff';
      ctx.textBaseline = 'middle';
      ctx.textAlign = 'left';
      ctx.fillText(text, px + 19, py + pillH / 2 + 0.5);
    }

    function drawBox(ctx, d) {
      const color = TYPE_COLORS[d.type] || '#e2e8f0';
      const b = d.bbox;
      const x0 = b.x - 7, y0 = b.y - 7, x1 = b.x + b.w + 7, y1 = b.y + b.h + 7;
      const len = Math.min(14, Math.min(x1 - x0, y1 - y0) * 0.28);
      ctx.save();
      ctx.strokeStyle = color;
      ctx.lineWidth = 2.2;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.shadowColor = color;
      ctx.shadowBlur = 8;
      ctx.beginPath();
      ctx.moveTo(x0, y0 + len); ctx.lineTo(x0, y0); ctx.lineTo(x0 + len, y0);
      ctx.moveTo(x1 - len, y0); ctx.lineTo(x1, y0); ctx.lineTo(x1, y0 + len);
      ctx.moveTo(x1, y1 - len); ctx.lineTo(x1, y1); ctx.lineTo(x1 - len, y1);
      ctx.moveTo(x0 + len, y1); ctx.lineTo(x0, y1); ctx.lineTo(x0, y1 - len);
      ctx.stroke();
      ctx.restore();
      // Faint full rectangle so the box reads clearly mid-animation.
      ctx.save();
      ctx.strokeStyle = color;
      ctx.globalAlpha = 0.28;
      ctx.lineWidth = 1;
      ctx.strokeRect(x0, y0, x1 - x0, y1 - y0);
      ctx.restore();
      drawLabel(ctx, d);
    }

    function drawOverlay(lineY, showLine, detections) {
      clearOverlay();
      const sorted = detections.slice().sort(function (a, b) { return a.cy - b.cy; });
      if (showLine) {
        // Soft trailing glow above the scan line
        const trail = octx.createLinearGradient(0, lineY - 90, 0, lineY);
        trail.addColorStop(0, 'rgba(34, 211, 238, 0)');
        trail.addColorStop(1, 'rgba(34, 211, 238, 0.10)');
        octx.fillStyle = trail;
        octx.fillRect(0, Math.max(0, lineY - 90), W, Math.min(90, lineY));
        const lineGrad = octx.createLinearGradient(0, 0, W, 0);
        lineGrad.addColorStop(0, 'rgba(34, 211, 238, 0)');
        lineGrad.addColorStop(0.18, 'rgba(34, 211, 238, 0.65)');
        lineGrad.addColorStop(0.5, 'rgba(240, 253, 250, 0.98)');
        lineGrad.addColorStop(0.82, 'rgba(34, 211, 238, 0.65)');
        lineGrad.addColorStop(1, 'rgba(34, 211, 238, 0)');
        octx.save();
        octx.shadowColor = 'rgba(34, 211, 238, 0.9)';
        octx.shadowBlur = 14;
        octx.fillStyle = lineGrad;
        octx.fillRect(0, lineY - 1.5, W, 3);
        octx.restore();
      }
      sorted.forEach(function (d) {
        if (!showLine || lineY >= d.cy) drawBox(octx, d);
      });
    }

    function finishScan(detections, elapsedMs, token) {
      if (token !== scanToken) return;
      scanning = false;
      els.scan.disabled = false;
      els.scanLabel.textContent = 'Scan again';
      const counts = { Circle: 0, Square: 0, Triangle: 0 };
      detections.forEach(function (d) { counts[d.type] += 1; });
      const n = detections.length;
      const avg = n ? Math.round(detections.reduce(function (sum, d) { return sum + d.conf; }, 0) / n) : 0;
      const maxCount = Math.max(1, counts.Circle, counts.Square, counts.Triangle);

      els.readoutBadge.textContent = n + ' detected';
      els.statObjects.textContent = String(n);
      els.statConf.textContent = n ? avg + '%' : '—';
      els.statPixels.textContent = Math.round((W * H) / 1000) + 'k';
      els.tallyCircle.textContent = String(counts.Circle);
      els.tallySquare.textContent = String(counts.Square);
      els.tallyTriangle.textContent = String(counts.Triangle);
      els.tallyCircleBar.style.width = (counts.Circle / maxCount * 100) + '%';
      els.tallySquareBar.style.width = (counts.Square / maxCount * 100) + '%';
      els.tallyTriangleBar.style.width = (counts.Triangle / maxCount * 100) + '%';

      if (shapes.length === n) {
        els.note.textContent = 'Grouped ' + n + ' bright regions from ' + Math.round((W * H) / 1000) + 'k raw pixels — every shape was found. ' +
          'Average fill ratio separates squares (~100%), circles (~79%) and triangles (~50%).';
      } else {
        els.note.textContent = 'Found ' + n + ' of ' + shapes.length + ' placed objects. Overlapping or edge-clipped shapes can merge or vanish during pixel grouping.';
      }
      els.status.textContent = n + ' object' + (n === 1 ? '' : 's') + ' identified in ' + elapsedMs.toFixed(0) + ' ms · ' + (W * H).toLocaleString('en-US') + ' pixels analyzed.';
      lastDetections = detections;
    }

    function scan() {
      if (scanning) return;
      cancelScan();
      scanToken += 1;
      const token = scanToken;
      scanning = true;
      lastDetections = null;
      els.scan.disabled = true;
      els.scanLabel.textContent = 'Scanning…';
      els.readoutBadge.textContent = 'Scanning';
      els.status.textContent = 'Scanner running — separating bright pixels from the background and grouping connected regions…';
      clearOverlay();

      if (!shapes.length) {
        const none = [];
        const t0 = performance.now();
        const elapsed = performance.now() - t0;
        finishScan(none, elapsed, token);
        drawOverlay(H + 10, false, none);
        els.note.textContent = 'The scene is empty, so no regions were found. Add a shape or reset the scene.';
        return;
      }

      const start = performance.now();
      const detections = analyzePixels();
      const elapsed = performance.now() - start;
      const duration = Lab.reducedMotion() ? 0 : 900;
      const t0 = performance.now();

      function frame(now) {
        if (token !== scanToken) return;
        const p = duration === 0 ? 1 : Math.min(1, (now - t0) / duration);
        const eased = p < 0.5 ? 2 * p * p : 1 - Math.pow(-2 * p + 2, 2) / 2;
        const lineY = 8 + eased * (H - 16);
        if (p < 1) {
          drawOverlay(lineY, true, detections);
          rafId = requestAnimationFrame(frame);
        } else {
          rafId = 0;
          drawOverlay(H + 10, false, detections);
          finishScan(detections, elapsed, token);
        }
      }
      rafId = requestAnimationFrame(frame);
    }

    /* ---- events ---- */
    els.scan.addEventListener('click', scan);
    Object.keys(addBtns).forEach(function (type) {
      if (addBtns[type]) addBtns[type].addEventListener('click', function () { addShape(type); });
    });
    const randomBtn = $('#cvRandomize');
    const resetBtn = $('#cvReset');
    if (randomBtn) randomBtn.addEventListener('click', randomize);
    if (resetBtn) resetBtn.addEventListener('click', resetScene);

    /* ---- initial state ---- */
    els.statPixels.textContent = Math.round((W * H) / 1000) + 'k';
    els.readoutBadge.textContent = 'Awaiting scan';
    els.statObjects.textContent = '—';
    els.statConf.textContent = '—';
    shapes = defaultShapes();
    drawScene();
    clearOverlay();
    syncToolbar();
    setAwaiting();

    return function leave() {
      if (scanning) {
        cancelScan();
        els.scanLabel.textContent = 'Scan scene';
        setAwaiting('Scan cancelled. Press Scan scene to analyze the current shapes.');
        els.status.textContent = 'Scan cancelled — press Scan scene when you return.';
      }
    };
  });
})();
