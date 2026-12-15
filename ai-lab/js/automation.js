/* Lab 07 — Automation: customer message triage workflow */
(function () {
  const Lab = window.Lab;
  const { $, $$, escapeHTML, clamp, wait } = Lab;

  const SAMPLES = {
    refund: 'Hi, I was charged twice for order #4821. Please refund the extra ₹1,499 to my card.',
    tech: "The mobile app crashes every time I open the payments tab. I'm on version 4.2.",
    delivery: 'Where is my order #5530? It was supposed to arrive yesterday.',
    account: 'Please update the email on my account to priya@example.com.'
  };

  const AUTO_SECONDS = 2.8;

  const CATEGORIES = {
    billing: {
      key: 'billing', label: 'Billing & refunds', team: 'Billing team', priority: 'High', prefix: 'BIL', manual: 380,
      keywords: { refund: 3.5, refunds: 3.2, charged: 2.2, charge: 1.4, overcharged: 2.8, invoice: 2.4, billing: 2.8, payment: 1.6, duplicate: 1.8, reimburse: 2.4, extra: 0.7, deducted: 2.0, card: 0.7, upi: 0.6 },
      phrases: { 'charged twice': 3.2, 'double charged': 3.2, 'money back': 2.8, 'extra charge': 2.0, 'billing issue': 2.4 },
      actions: ['Ticket {id} created & assigned to Billing team', 'Refund review queued in billing system', 'Customer confirmation email scheduled']
    },
    tech: {
      key: 'tech', label: 'Technical issue', team: 'Tech support', priority: 'High', prefix: 'TEC', manual: 490,
      keywords: { app: 2.2, crash: 3.0, crashes: 3.0, crashing: 3.0, crashed: 3.0, bug: 2.8, error: 1.8, version: 2.0, mobile: 1.2, tab: 1.0, frozen: 2.0, freeze: 2.0, broken: 1.8, login: 1.8, slow: 1.4, update: 0.6 },
      phrases: { 'every time': 1.6, 'not working': 2.6, 'stopped working': 2.6, 'payments tab': 1.2, 'fix the bug': 2.2, 'open the app': 1.4 },
      actions: ['Ticket {id} created & assigned to Tech support', 'Crash details added to bug report', 'Priority alert sent to on-call engineer']
    },
    delivery: {
      key: 'delivery', label: 'Delivery & tracking', team: 'Logistics team', priority: 'Medium', prefix: 'DEL', manual: 270,
      keywords: { order: 1.0, delivery: 3.0, delivered: 3.0, arrive: 2.2, arrived: 2.2, arriving: 2.2, late: 2.2, delay: 2.0, delayed: 2.0, package: 2.6, parcel: 2.6, shipment: 2.4, shipped: 2.4, courier: 2.4, tracking: 2.4, track: 2.2, missing: 1.6, yesterday: 0.5 },
      phrases: { 'where is my order': 3.2, 'where is my package': 3.0, 'not arrived': 2.8, 'not delivered': 2.8, 'still waiting': 2.2, 'supposed to arrive': 1.8 },
      actions: ['Ticket {id} created & assigned to Logistics team', 'Courier status request sent', 'Tracking update queued for customer']
    },
    account: {
      key: 'account', label: 'Account & profile', team: 'Accounts team', priority: 'Low', prefix: 'ACC', manual: 315,
      keywords: { email: 3.0, account: 2.8, password: 2.8, profile: 2.2, username: 2.4, update: 1.0, change: 0.8, address: 1.6, reset: 1.4, 'sign in': 1.2, 'log in': 1.2 },
      phrases: { 'change my email': 2.2, 'update my email': 2.2, 'reset my password': 2.4, 'change my password': 2.2, 'forgot my password': 2.6, 'phone number': 1.8 },
      actions: ['Ticket {id} created & assigned to Accounts team', 'Secure profile-update job queued', 'Verification email drafted']
    },
    general: {
      key: 'general', label: 'General enquiry', team: 'Customer care', priority: 'Low', prefix: 'GEN', manual: 300,
      actions: ['Ticket {id} created & assigned to Customer care', 'Message summary added to support queue', 'Reply saved for agent review']
    }
  };
  const CATEGORY_ORDER = ['billing', 'tech', 'delivery', 'account'];

  function titleCase(value) {
    return String(value).replace(/\b[a-z]/g, function (ch) { return ch.toUpperCase(); });
  }

  function cleanText(text) {
    return String(text).toLowerCase().replace(/[’]/g, "'").replace(/[^a-z0-9']+/g, ' ').trim();
  }

  function classifyMessage(text) {
    const clean = cleanText(text);
    const phraseText = ' ' + clean + ' ';
    const wordSet = new Set(clean.split(/\s+/).filter(Boolean));
    const scored = CATEGORY_ORDER.map(function (key) {
      const def = CATEGORIES[key];
      const matches = [];
      let score = 0;
      Object.keys(def.keywords).forEach(function (word) {
        if (wordSet.has(word)) { score += def.keywords[word]; matches.push({ term: word, weight: def.keywords[word] }); }
      });
      Object.keys(def.phrases).forEach(function (phrase) {
        if (phraseText.indexOf(' ' + phrase + ' ') >= 0) { score += def.phrases[phrase]; matches.push({ term: phrase, weight: def.phrases[phrase] }); }
      });
      matches.sort(function (a, b) { return b.weight - a.weight; });
      return { key: key, score: score, matches: matches };
    });
    scored.sort(function (a, b) { return b.score - a.score; });
    const top = scored[0];
    const second = scored[1];

    if (top.score < 1.2) {
      return {
        key: 'general', def: CATEGORIES.general, confidence: 62, matched: [],
        signals: ['no strong category keywords']
      };
    }
    const confidence = Math.round(clamp(58 + 42 * (top.score - second.score) / top.score, 55, 97));
    const matched = top.matches.map(function (m) { return m.term; });
    return {
      key: top.key, def: CATEGORIES[top.key], confidence: confidence, matched: matched,
      signals: matched.slice(0, 3)
    };
  }

  function extractDetails(text, categoryKey) {
    const lower = text.toLowerCase().replace(/[’]/g, "'");
    const fields = [];
    const info = {
      fields: fields, orderId: '', amount: '', email: '', version: '', issueLabel: '', platform: '', expected: '', requestLabel: '', frequency: ''
    };
    function add(key, value, highlight) {
      fields.push({ key: key, value: value, highlight: !!highlight });
    }

    // Shared extractors
    let m;
    const orderRe = /\b(?:order|ticket|booking|invoice)\s*(?:number|no\.?|id)?\s*#?\s*([A-Z0-9][A-Z0-9-]{2,})\b/gi;
    while ((m = orderRe.exec(text))) {
      if (/\d/.test(m[1])) { info.orderId = '#' + m[1].toUpperCase(); break; }
    }
    if (!info.orderId) {
      const hashM = text.match(/(?:#|№)\s?(\d{3,})\b/);
      if (hashM) info.orderId = '#' + hashM[1];
    }
    const moneyM = text.match(/(?:₹|rs\.?|inr|\$|€|£)\s?\d[\d,]*(?:\.\d+)?/i);
    if (moneyM) info.amount = moneyM[0].replace(/\s+/g, ' ').trim();
    const emailM = text.match(/\b[\w.+-]+@[\w-]+\.[\w.]+\b/i);
    if (emailM) info.email = emailM[0];
    const verM = text.match(/\b(?:version|ver\.?|v)\s?(\d+(?:\.\d+)+)\b/i);
    if (verM) info.version = 'v' + verM[1];

    if (categoryKey === 'billing') {
      if (info.orderId) add('Order', info.orderId, true);
      if (info.amount) add('Amount', info.amount, true);
      if (/\b(twice|double|duplicate|charged again|two times)\b/.test(lower)) info.issueLabel = 'Duplicate charge';
      else if (/\b(refund|money back)\b/.test(lower)) info.issueLabel = 'Refund request';
      else info.issueLabel = 'Billing dispute';
      add('Issue', info.issueLabel, false);
      if (/\brefund|money back\b/.test(lower)) {
        if (/\bupi\b/.test(lower)) info.requestLabel = 'Refund to UPI';
        else if (/\b(card|account|wallet)\b/.test(lower)) info.requestLabel = /card/.test(lower) ? 'Refund to card' : 'Refund to account';
        else info.requestLabel = 'Refund requested';
        add('Requested', info.requestLabel, false);
      }
    } else if (categoryKey === 'tech') {
      const tabM = lower.match(/\b(?:open|opening|tap|tapping|go to|going to|click|clicking|use|using)\s+(?:the\s+)?([a-z]+)\s+tab\b/);
      if (/\bcrash(?:es|ed|ing)?\b/.test(lower)) info.issueLabel = tabM ? 'Crash when opening ' + titleCase(tabM[1]) + ' tab' : 'App crash';
      else if (/\b(not working|doesn'?t work|won'?t work|stopped working|broken)\b/.test(lower)) info.issueLabel = 'Feature not working';
      else if (/\b(error|bug|glitch)\b/.test(lower)) info.issueLabel = 'Error / bug reported';
      else if (/\b(login|log in|sign in|signin|password)\b/.test(lower)) info.issueLabel = 'Sign-in problem';
      else if (/\b(slow|lag|freez|frozen)\b/.test(lower)) info.issueLabel = 'App performance issue';
      else info.issueLabel = 'Technical problem';
      add('Issue', info.issueLabel, false);
      if (info.version) add('Version', info.version, true);
      if (/\b(iphone|ios|ipad)\b/.test(lower)) info.platform = 'iPhone / iOS';
      else if (/\bandroid\b/.test(lower)) info.platform = 'Android phone';
      else if (/\b(mobile|phone|app)\b/.test(lower)) info.platform = 'Mobile app';
      else if (/\b(website|web|browser|desktop|laptop)\b/.test(lower)) info.platform = 'Website';
      if (info.platform) add('Platform', info.platform, false);
      if (/\b(every time|always|constantly|each time)\b/.test(lower)) { info.frequency = 'Every time'; add('Frequency', 'Every time', false); }
    } else if (categoryKey === 'delivery') {
      if (info.orderId) add('Order', info.orderId, true);
      if (/\b(not arrived|not delivered|never arrived|never received|hasn'?t arrived|haven'?t received|missing|still waiting)\b/.test(lower) || /\bwhere is my (order|package|parcel|delivery)\b/.test(lower)) info.issueLabel = 'Not delivered yet';
      else if (/\b(late|delay|delayed|behind schedule)\b/.test(lower)) info.issueLabel = 'Late delivery';
      else if (/\b(damaged|wrong item|broken)\b/.test(lower)) info.issueLabel = 'Delivery problem';
      else info.issueLabel = 'Delivery status enquiry';
      add('Issue', info.issueLabel, false);
      if (/\byesterday\b/.test(lower)) info.expected = 'Yesterday';
      else if (/\btoday\b/.test(lower)) info.expected = 'Today';
      else if (/\btomorrow\b/.test(lower)) info.expected = 'Tomorrow';
      if (info.expected) add('Expected', info.expected, false);
    } else if (categoryKey === 'account') {
      if (info.email) add('Email', info.email, true);
      if (/\bemail|e-mail\b/.test(lower)) info.requestLabel = 'Update email';
      else if (/\bpassword\b/.test(lower)) info.requestLabel = /\breset|forgot\b/.test(lower) ? 'Reset password' : 'Change password';
      else if (/\baddress\b/.test(lower)) info.requestLabel = 'Update address';
      else if (/\b(phone|mobile number)\b/.test(lower)) info.requestLabel = 'Update phone number';
      else if (/\busername\b/.test(lower)) info.requestLabel = 'Change username';
      else if (/\bname\b/.test(lower)) info.requestLabel = 'Update name';
      else info.requestLabel = 'Account update';
      add('Request', info.requestLabel, false);
      add('Checks', 'Identity verification required', false);
    } else {
      if (info.orderId) add('Order', info.orderId, true);
      if (info.email) add('Email', info.email, true);
    }

    return info;
  }

  function lowerFirst(value) {
    return value ? value.charAt(0).toLowerCase() + value.slice(1) : value;
  }

  function buildReply(categoryKey, details, ticketId) {
    const order = details.orderId;
    const amount = details.amount;
    if (categoryKey === 'billing') {
      const duplicate = details.issueLabel === 'Duplicate charge';
      return 'Hi! Thanks for flagging this. ' +
        (duplicate
          ? 'I can see order ' + (order || 'your order') + ' was charged twice' + (amount ? ', including an extra ' + amount : '') + '. I’ve raised ticket ' + ticketId + ' with our Billing team and queued a refund of the duplicate charge' + (/card/.test(details.requestLabel) ? ' to your card' : '') + '. You’ll get a confirmation email shortly, and the refund should appear within 5–7 business days.'
          : 'I’ve logged ticket ' + ticketId + ' with our Billing team to review the charge' + (amount ? ' of ' + amount : '') + (order ? ' on order ' + order : '') + '. They’ll get back to you within 1 business day.');
    }
    if (categoryKey === 'tech') {
      const extras = [details.version ? 'app ' + details.version : '', details.platform].filter(Boolean).join(' on ');
      return 'Hi! Sorry about the trouble — ' + lowerFirst(details.issueLabel) + ' sounds frustrating. I’ve created ticket ' + ticketId + ' for our Tech support team' +
        (extras ? ' and shared your details (' + extras + ')' : '') + ' so they can reproduce and fix it. A specialist will reply within 4 hours with the next steps; if the app keeps crashing, please back up your data before reinstalling.';
    }
    if (categoryKey === 'delivery') {
      return 'Hi! Apologies for the wait — I’ve checked order ' + (order || 'your order') + ' and it’s currently with our courier. I’ve created ticket ' + ticketId + ' for our Logistics team to trace it and prioritise delivery' +
        (details.expected ? '; it was expected ' + details.expected.toLowerCase() : '') + '. You’ll receive a tracking update shortly, and we’re sorry for the delay.';
    }
    if (categoryKey === 'account') {
      return 'Hi! Thanks for reaching out. I’ve raised ticket ' + ticketId + ' for our Accounts team to ' + lowerFirst(details.requestLabel) +
        (details.email ? ' to ' + details.email : '') + '. For your security, we’ve sent a verification link — once you confirm it, the change will be applied within a few minutes. We’ll never ask for your password by email.';
    }
    return 'Hi! Thanks for getting in touch. I’ve created ticket ' + ticketId + ' for our Customer care team and shared your message with them. A support specialist will reply within 1 business day. If your request is about a refund, an app problem, a delivery or an account change, adding those details will help us route it even faster.';
  }

  function ticketFor(prefix, text) {
    let hash = 7;
    for (let i = 0; i < text.length; i += 1) hash = (hash * 31 + text.charCodeAt(i)) >>> 0;
    return prefix + '-' + (1000 + (hash % 9000));
  }

  function nowClock() {
    const d = new Date();
    return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
  }

  function formatSaved(totalSec) {
    if (totalSec >= 60) {
      const mins = Math.floor(totalSec / 60);
      const secs = Math.round(totalSec % 60);
      return mins + 'm ' + secs + 's';
    }
    return totalSec.toFixed(1) + 's';
  }

  Lab.register('automation', function initAutomation() {
    const input = $('#autoInput');
    if (!input) return;

    const els = {
      input: input, run: $('#autoRun'), runLabel: $('#autoRunLabel'), status: $('#autoStatus'), badge: $('#autoBadge'),
      result: $('#autoResult'), categoryWrap: $('#autoCategoryWrap'), fields: $('#autoFields'), routing: $('#autoRouting'),
      reply: $('#autoReply'), saved: $('#autoSaved'), count: $('#autoCount'), log: $('#autoLog')
    };
    const nodes = {}, subs = {};
    for (let n = 1; n <= 5; n += 1) {
      nodes[n] = $('#autoNode' + n);
      subs[n] = $('#autoSub' + n);
    }

    let running = false;
    let runToken = 0;
    let totalSaved = 0;
    let messageCount = 0;

    function sub(n, text) { if (subs[n]) subs[n].textContent = text; }

    function setNode(n, state) {
      const el = nodes[n];
      if (!el) return;
      el.classList.toggle('is-active', state === 'active');
      el.classList.toggle('is-done', state === 'done');
    }

    function resetPipeline() {
      for (let n = 1; n <= 5; n += 1) {
        setNode(n, 'idle');
        sub(n, n === 1 ? 'New message' : 'Waiting');
      }
    }

    function setResultPlaceholders() {
      els.result.className = 'auto-result is-empty';
      els.categoryWrap.innerHTML = '<p class="result-main is-muted">Waiting for automation…</p>';
      els.fields.innerHTML = '<span class="placeholder-dash">—</span>';
      els.routing.innerHTML = '<p class="result-main is-muted">—</p>';
      els.reply.textContent = 'The drafted reply and completed actions will appear here.';
    }

    function resetLog(emptyText) {
      els.log.innerHTML = '<p class="log-empty">' + escapeHTML(emptyText || 'Waiting for a message…') + '</p>';
    }

    function addLog(text, cls) {
      const empty = els.log.querySelector('.log-empty');
      if (empty) empty.remove();
      const line = document.createElement('div');
      line.className = 'log-line' + (cls ? ' ' + cls : '');
      line.innerHTML = '<span class="log-time">' + nowClock() + '</span><span>' + escapeHTML(text) + '</span>';
      els.log.appendChild(line);
      els.log.scrollTop = els.log.scrollHeight;
    }

    function updateImpact() {
      els.saved.textContent = formatSaved(totalSaved);
      els.count.textContent = String(messageCount);
      els.saved.setAttribute('title', totalSaved.toFixed(1) + ' seconds of simulated manual work saved across ' + messageCount + ' message' + (messageCount === 1 ? '' : 's'));
    }

    function cancelRun() {
      runToken += 1;
      running = false;
      els.run.disabled = false;
      els.runLabel.textContent = 'Run automation';
    }

    function resetToIdle(statusText) {
      cancelRun();
      els.badge.textContent = 'Idle';
      els.status.textContent = statusText || 'Ready. One click does the work of five manual steps.';
      resetPipeline();
      setResultPlaceholders();
      resetLog('Waiting for a message…');
    }

    function renderCategory(analysis) {
      const pillClass = 'priority-' + analysis.priority.toLowerCase();
      const signals = analysis.signals && analysis.signals.length
        ? analysis.signals.map(function (s) { return '“' + escapeHTML(s) + '”'; }).join(', ')
        : 'no strong category keywords';
      const line = '<div class="cat-line"><strong>' + escapeHTML(analysis.def.label) + '</strong>' +
        '<span class="priority-pill ' + pillClass + '">' + analysis.priority + ' priority</span></div>' +
        '<p class="cat-conf">' + analysis.confidence + '% confident · signals: ' + signals + '</p>';
      els.categoryWrap.innerHTML = line;
    }

    function renderFields(details) {
      if (!details.fields.length) {
        els.fields.innerHTML = '<span class="placeholder-dash">No key details found</span>';
        return;
      }
      els.fields.innerHTML = details.fields.map(function (f) {
        return '<span class="auto-field-chip' + (f.highlight ? ' is-key' : '') + '"><b>' + escapeHTML(f.key) + '</b> ' + escapeHTML(f.value) + '</span>';
      }).join('');
    }

    function renderRouting(analysis, ticketId) {
      els.routing.innerHTML = '<div class="route-team">' + escapeHTML(analysis.def.team) + '</div>' +
        '<div class="route-detail">Ticket ' + escapeHTML(ticketId) + ' · ' + escapeHTML(analysis.sla) + ' · Priority ' + escapeHTML(analysis.priority) + '</div>';
    }

    async function runAutomation() {
      if (running) return;
      const text = els.input.value.trim();
      if (!text) {
        els.status.textContent = 'Type a customer message first — or pick a sample above.';
        els.badge.textContent = 'Idle';
        els.input.focus();
        return;
      }

      runToken += 1;
      const token = runToken;
      running = true;
      const analysis = classifyMessage(text);
      const def = analysis.def;
      const details = extractDetails(text, analysis.key);
      const ticketId = ticketFor(def.prefix, text);
      const wordCount = text.split(/\s+/).filter(Boolean).length;

      // Priority: base category priority, raised for urgent language.
      let priority = def.priority;
      if (/\b(urgent|asap|immediately|fraud|unauthorised|unauthorized|stolen|escalate|third time|still waiting)\b/i.test(text)) priority = 'High';
      analysis.priority = priority;
      analysis.sla = priority === 'High' ? '4-hour SLA' : (priority === 'Medium' ? '1-day SLA' : '2-day SLA');

      const reply = buildReply(analysis.key, details, ticketId);
      const actions = def.actions.map(function (a) { return a.replace('{id}', ticketId); });
      const manualSaved = Math.max(1, def.manual - AUTO_SECONDS);

      resetPipeline();
      setResultPlaceholders();
      resetLog('');
      els.badge.textContent = 'Running';
      els.run.disabled = true;
      els.runLabel.textContent = 'Running…';
      els.status.textContent = 'Automation started — the AI is reading the message and taking each step.';

      function aborted() { return token !== runToken; }

      /* Step 1 — Receive */
      setNode(1, 'active');
      sub(1, 'Message · ' + wordCount + ' words');
      addLog('Message received (' + wordCount + ' words)', '');
      await wait(380); if (aborted()) return;
      setNode(1, 'done');

      /* Step 2 — Classify */
      setNode(2, 'active');
      sub(2, 'Reading intent…');
      els.status.textContent = 'Step 2 of 5 · Classifying the message…';
      await wait(420); if (aborted()) return;
      sub(2, def.label + ' · ' + analysis.confidence + '%');
      setNode(2, 'done');
      els.result.classList.remove('is-empty');
      renderCategory(analysis);
      addLog('Classified as ' + def.label + ' (' + analysis.confidence + '% confidence)', '');

      /* Step 3 — Extract */
      setNode(3, 'active');
      sub(3, 'Pulling out details…');
      els.status.textContent = 'Step 3 of 5 · Extracting key details…';
      await wait(420); if (aborted()) return;
      sub(3, details.fields.length ? details.fields.length + ' key details extracted' : 'No structured details');
      setNode(3, 'done');
      renderFields(details);
      addLog(details.fields.length
        ? 'Extracted ' + details.fields.map(function (f) { return f.key + ' ' + f.value; }).slice(0, 3).join(' · ')
        : 'No structured fields found in the message', '');

      /* Step 4 — Route */
      setNode(4, 'active');
      sub(4, 'Choosing the right team…');
      els.status.textContent = 'Step 4 of 5 · Routing to the right team…';
      await wait(420); if (aborted()) return;
      sub(4, def.team + ' · ' + ticketId);
      setNode(4, 'done');
      renderRouting(analysis, ticketId);
      addLog('Routed to ' + def.team + ' · ticket ' + ticketId + ' (' + analysis.sla + ')', '');

      /* Step 5 — Act */
      setNode(5, 'active');
      sub(5, 'Drafting reply & actions…');
      els.status.textContent = 'Step 5 of 5 · Drafting the reply and completing actions…';
      await wait(450); if (aborted()) return;
      sub(5, 'Reply drafted + ' + actions.length + ' actions');
      setNode(5, 'done');
      els.reply.textContent = reply;
      els.result.classList.remove('is-empty');
      els.result.classList.add('is-ready');

      actions.forEach(function (action) { addLog(action, 'is-good'); });
      addLog('Draft reply ready · ' + manualSaved.toFixed(1) + 's of simulated manual work saved', 'is-final');

      /* Complete */
      messageCount += 1;
      totalSaved += manualSaved;
      updateImpact();
      running = false;
      els.run.disabled = false;
      els.runLabel.textContent = 'Run again';
      els.badge.textContent = 'Done';
      els.status.textContent = 'Done — ' + def.label.toLowerCase() + ' handled in 5 automated steps. Ticket ' + ticketId + ' created and a reply is ready.';
      els.run.setAttribute('aria-label', 'Run automation again on this message');
    }

    /* ---- Events ---- */
    els.run.addEventListener('click', runAutomation);

    els.input.addEventListener('input', function () {
      resetToIdle('Message edited — press Run automation to process the new version.');
    });
    $$('[data-auto-sample]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        const key = btn.getAttribute('data-auto-sample');
        if (!SAMPLES[key]) return;
        els.input.value = SAMPLES[key];
        resetToIdle('Sample loaded — press Run automation to process it.');
      });
    });

    /* ---- Initial state (HTML already shows the first sample and idle placeholders) ---- */
    resetPipeline();
    els.badge.textContent = 'Idle';
    els.run.disabled = false;
    els.runLabel.textContent = 'Run automation';
  });
})();
