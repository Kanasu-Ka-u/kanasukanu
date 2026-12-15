/* Lab 08 — Problem Solving and Reasoning: 8-puzzle with A* search */
(function () {
  const Lab = window.Lab;
  const { $, wait } = Lab;

  const GOAL = '123456780';
  const GOAL_POS = {};
  for (let i = 0; i < 8; i += 1) GOAL_POS[String(i + 1)] = i;
  const NEIGHBORS = {
    0: [1, 3], 1: [0, 2, 4], 2: [1, 5],
    3: [0, 4, 6], 4: [1, 3, 5, 7], 5: [2, 4, 8],
    6: [3, 7], 7: [4, 6, 8], 8: [5, 7]
  };
  const MOVE_MS = 210;

  function manhattan(stateStr) {
    let total = 0;
    for (let i = 0; i < 9; i += 1) {
      const ch = stateStr[i];
      if (ch === '0') continue;
      const goal = GOAL_POS[ch];
      const x = i % 3, y = (i / 3) | 0;
      const gx = goal % 3, gy = (goal / 3) | 0;
      total += Math.abs(x - gx) + Math.abs(y - gy);
    }
    return total;
  }

  function isAdjacent(a, b) {
    if (Math.abs(a - b) === 3) return true;
    return Math.abs(a - b) === 1 && Math.floor(a / 3) === Math.floor(b / 3);
  }

  function moveDir(from, to) {
    if (to === from - 3) return 'up';
    if (to === from + 3) return 'down';
    if (to === from - 1) return 'left';
    if (to === from + 1) return 'right';
    return '';
  }

  function makeScramble() {
    const tiles = GOAL.split('');
    let blank = 8, previous = -1;
    for (let step = 0; step < 70; step += 1) {
      const options = NEIGHBORS[blank].filter(function (n) { return n !== previous; });
      const next = options[Math.floor(Math.random() * options.length)];
      tiles[blank] = tiles[next];
      tiles[next] = '0';
      previous = blank;
      blank = next;
    }
    const result = tiles.join('');
    if (result === GOAL) return makeScramble();
    return result;
  }

  /* A* with a binary min-heap. f = g + h; ties are broken by smaller h. */
  function solveAStar(start) {
    function less(a, b) { return a.f < b.f || (a.f === b.f && a.h < b.h); }
    const heap = [];
    function push(node) {
      heap.push(node);
      let i = heap.length - 1;
      while (i > 0) {
        const p = (i - 1) >> 1;
        if (less(heap[i], heap[p])) {
          const t = heap[i]; heap[i] = heap[p]; heap[p] = t; i = p;
        } else break;
      }
    }
    function pop() {
      const top = heap[0];
      const last = heap.pop();
      if (heap.length) {
        heap[0] = last;
        let i = 0;
        for (;;) {
          const l = 2 * i + 1, r = l + 1;
          let m = i;
          if (l < heap.length && less(heap[l], heap[m])) m = l;
          if (r < heap.length && less(heap[r], heap[m])) m = r;
          if (m === i) break;
          const t = heap[i]; heap[i] = heap[m]; heap[m] = t; i = m;
        }
      }
      return top;
    }

    const closed = new Set();
    const gScore = new Map();
    const cameFrom = new Map();
    gScore.set(start, 0);
    const startH = manhattan(start);
    push({ state: start, g: 0, h: startH, f: startH });
    let expanded = 0;
    let found = false;

    while (heap.length) {
      const cur = pop();
      if (closed.has(cur.state)) continue;
      closed.add(cur.state);
      expanded += 1;
      if (cur.state === GOAL) { found = true; break; }

      const blank = cur.state.indexOf('0');
      const neighbors = NEIGHBORS[blank];
      for (let n = 0; n < neighbors.length; n += 1) {
        const nb = neighbors[n];
        const chars = cur.state.split('');
        chars[blank] = chars[nb];
        chars[nb] = '0';
        const nextState = chars.join('');
        if (closed.has(nextState)) continue;
        const tentativeG = cur.g + 1;
        const knownG = gScore.get(nextState);
        if (knownG !== undefined && tentativeG >= knownG) continue;
        gScore.set(nextState, tentativeG);
        cameFrom.set(nextState, cur.state);
        const h = manhattan(nextState);
        push({ state: nextState, g: tentativeG, h: h, f: tentativeG + h });
      }
    }

    if (!found) return null;
    const path = [];
    let s = GOAL;
    while (s) {
      path.push(s);
      if (s === start) break;
      s = cameFrom.get(s);
    }
    path.reverse();
    return { path: path, nodes: expanded };
  }

  Lab.register('puzzle', function initPuzzle() {
    const board = $('#puzzleBoard');
    if (!board) return;
    const els = {
      board: board, status: $('#puzzleStatus'), solve: $('#puzzleSolve'), solveLabel: $('#puzzleSolveLabel'),
      shuffle: $('#puzzleShuffle'), h: $('#puzzleH'), nodes: $('#puzzleNodes'), moves: $('#puzzleMoves'),
      movesSub: $('#puzzleMovesSub'), optimal: $('#puzzleOptimal'), optimalSub: $('#puzzleOptimalSub'),
      badge: $('#puzzleBadge'), log: $('#puzzleLog')
    };

    const tileEls = {};
    [1, 2, 3, 4, 5, 6, 7, 8].forEach(function (val) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'tile';
      btn.setAttribute('data-tile', String(val));
      btn.setAttribute('aria-label', 'Tile ' + val);
      const span = document.createElement('span');
      span.textContent = String(val);
      btn.appendChild(span);
      board.appendChild(btn);
      tileEls[String(val)] = btn;
    });

    let state = GOAL;
    let animating = false;
    let token = 0;
    let activePath = null;
    let activeMeta = null;

    function positionTiles() {
      for (let i = 0; i < 9; i += 1) {
        const ch = state[i];
        if (ch === '0') continue;
        const el = tileEls[ch];
        if (!el) continue;
        const col = i % 3, row = Math.floor(i / 3);
        el.style.setProperty('--c', String(col));
        el.style.setProperty('--r', String(row));
        el.setAttribute('aria-label', 'Tile ' + ch + ', row ' + (row + 1) + ', column ' + (col + 1));
      }
    }

    function positionWithoutAnimation() {
      board.classList.add('no-anim');
      positionTiles();
      void board.offsetWidth;
      requestAnimationFrame(function () { board.classList.remove('no-anim'); });
    }

    function clearLog() { els.log.innerHTML = ''; }

    function addTrace(text, cls) {
      const line = document.createElement('div');
      line.className = 'trace-line' + (cls ? ' ' + cls : '');
      line.textContent = text;
      els.log.appendChild(line);
      els.log.scrollTop = els.log.scrollHeight;
    }

    function resetSolverStats() {
      els.nodes.textContent = '—';
      els.moves.textContent = '—';
      els.movesSub.textContent = 'Moves';
      els.optimal.textContent = '—';
      els.optimalSub.textContent = 'A* guarantee';
    }

    function unlockControls() {
      board.classList.remove('is-locked');
      els.solve.disabled = false;
      els.shuffle.disabled = false;
      els.solveLabel.textContent = 'Solve with AI';
    }

    function scrambleTiles() {
      token += 1;
      animating = false;
      activePath = null;
      activeMeta = null;
      unlockControls();
      state = makeScramble();
      positionWithoutAnimation();
      const h = manhattan(state);
      els.h.textContent = String(h);
      resetSolverStats();
      els.badge.textContent = 'Ready';
      els.status.textContent = 'Scrambled! h = ' + h + ' — the AI’s estimate of the distance to the goal. Slide a tile, or press Solve with AI.';
      clearLog();
      addTrace('Board scrambled · h = ' + h + ' (Manhattan estimate)', 'is-strong');
    }

    function finalizeSolved(meta, instant) {
      animating = false;
      activePath = null;
      activeMeta = null;
      state = GOAL;
      unlockControls();
      if (instant) positionWithoutAnimation();
      else positionTiles();
      els.h.textContent = '0';
      els.nodes.textContent = String(meta.nodes);
      els.moves.textContent = String(meta.moves);
      els.movesSub.textContent = 'Moves · proven shortest';
      els.optimal.textContent = 'Yes';
      els.optimalSub.textContent = 'Shortest possible path';
      els.badge.textContent = 'Solved';
      els.status.textContent = 'Solved! A* reached the goal in ' + meta.moves + ' moves after exploring ' + meta.nodes + ' states — and proved no shorter path exists.';
      addTrace('Goal reached · optimal solution proven in ' + meta.moves + ' moves', 'is-good is-strong');
    }

    function handleTileClick(tileVal) {
      if (animating) return;
      const tileIdx = state.indexOf(tileVal);
      const blankIdx = state.indexOf('0');
      if (tileIdx < 0 || !isAdjacent(tileIdx, blankIdx)) {
        els.status.textContent = 'Tile ' + tileVal + ' can’t move — only a tile next to the empty space can slide.';
        return;
      }
      const dir = moveDir(tileIdx, blankIdx);
      const chars = state.split('');
      chars[blankIdx] = tileVal;
      chars[tileIdx] = '0';
      state = chars.join('');
      positionTiles();
      const h = manhattan(state);
      els.h.textContent = String(h);
      resetSolverStats();
      if (state === GOAL) {
        els.badge.textContent = 'Solved';
        els.status.textContent = 'Solved by hand! You reached the goal in your own moves. Scramble the tiles to play again — or watch how A* would have solved it.';
        els.optimalSub.textContent = 'Human reasoning';
        addTrace('Goal reached by hand · h = 0', 'is-good is-strong');
      } else {
        els.badge.textContent = 'Ready';
        els.status.textContent = 'You slid tile ' + tileVal + ' ' + dir + '. h = ' + h + ' — the AI estimates about ' + h + ' moves remain. Press Solve with AI to see the shortest path.';
        addTrace('You slid tile ' + tileVal + ' ' + dir + ' → h = ' + h, '');
      }
    }

    async function solveWithAI() {
      if (animating) return;
      if (state === GOAL) {
        els.status.textContent = 'Already solved! Press Scramble tiles to give the AI a new challenge.';
        els.badge.textContent = 'Solved';
        return;
      }
      token += 1;
      const myToken = token;
      animating = true;
      activePath = null;
      activeMeta = null;
      board.classList.add('is-locked');
      els.solve.disabled = true;
      els.shuffle.disabled = true;
      els.solveLabel.textContent = 'Thinking…';
      els.badge.textContent = 'Searching';
      els.status.textContent = 'A* is searching: f = g + h, where g counts moves made and h is the Manhattan distance to the goal.';
      resetSolverStats();
      clearLog();
      addTrace('Searching from h = ' + manhattan(state) + ' with A* (f = g + h)', 'is-strong');

      await wait(250);
      if (myToken !== token) return;

      const result = solveAStar(state);
      if (!result) {
        // Every scrambled state produced from the goal is solvable, so this is only a safety net.
        animating = false;
        unlockControls();
        els.badge.textContent = 'Ready';
        els.status.textContent = 'No solution was found from this board. Press Scramble tiles to try again.';
        return;
      }

      const moves = result.path.length - 1;
      const meta = { nodes: result.nodes, moves: moves };
      activePath = result.path;
      activeMeta = meta;
      els.nodes.textContent = String(result.nodes);
      els.moves.textContent = String(moves);
      els.movesSub.textContent = 'Moves · proven shortest';
      els.optimal.textContent = 'Yes';
      els.optimalSub.textContent = 'Shortest possible path';
      els.badge.textContent = 'Playing';
      els.solveLabel.textContent = 'Replaying…';
      els.status.textContent = 'A* found the shortest path — ' + moves + ' moves after exploring ' + result.nodes + ' states. Replaying A*’s solution now.';
      addTrace('A* explored ' + result.nodes + ' states → shortest solution = ' + moves + ' moves', 'is-strong is-good');

      await wait(300);
      if (myToken !== token) return;

      const reduced = Lab.reducedMotion();
      for (let k = 1; k <= moves; k += 1) {
        const prev = result.path[k - 1];
        const cur = result.path[k];
        let diffA = -1, diffB = -1;
        for (let i = 0; i < 9; i += 1) {
          if (prev[i] !== cur[i]) { if (diffA < 0) diffA = i; else diffB = i; }
        }
        const tile = prev[diffA] === '0' ? prev[diffB] : prev[diffA];
        const tileFrom = prev.indexOf(tile);
        const tileTo = prev.indexOf('0');
        const dir = moveDir(tileFrom, tileTo);

        state = cur;
        positionTiles();
        const hNow = manhattan(cur);
        els.h.textContent = String(hNow);
        const fNow = k + hNow;
        els.status.textContent = 'Replaying A*’s shortest path — move ' + k + ' of ' + moves + ': slide tile ' + tile + ' ' + dir + ' (g = ' + k + ', h = ' + hNow + ', f = ' + fNow + ').';
        addTrace('Move ' + k + ' of ' + moves + ' · tile ' + tile + ' ' + dir + ' → g = ' + k + ', h = ' + hNow + ', f = ' + fNow, k === moves ? 'is-good' : '');

        if (!reduced) await wait(MOVE_MS);
        else await wait(24);
        if (myToken !== token) return;
      }

      finalizeSolved(meta, false);
    }

    /* ---- Events ---- */
    board.addEventListener('click', function (event) {
      const tile = event.target.closest ? event.target.closest('.tile') : null;
      if (!tile) return;
      handleTileClick(tile.getAttribute('data-tile'));
    });
    els.solve.addEventListener('click', solveWithAI);
    els.shuffle.addEventListener('click', function () {
      if (animating) return;
      scrambleTiles();
    });

    /* ---- Initial state ---- */
    scrambleTiles();

    return function leave() {
      if (!animating) return;
      token += 1;
      if (activePath && activeMeta) {
        // Complete the in-flight solution instantly so the board is never left mid-animation.
        finalizeSolved(activeMeta, true);
      } else {
        animating = false;
        unlockControls();
        els.badge.textContent = 'Ready';
        els.status.textContent = 'Search paused. Slide a tile, or press Solve with AI to search again.';
      }
    };
  });
})();
