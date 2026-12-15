/* Lab 04 — Speech Recognition: live browser mic + offline command parser simulator */
(function () {
  const Lab = window.Lab;
  const { $, $$, escapeHTML, wait } = Lab;

  const SR = window.SpeechRecognition || window.webkitSpeechRecognition || null;
  const HAS_SYNTH = 'speechSynthesis' in window && typeof window.SpeechSynthesisUtterance === 'function';

  const NUMBER_WORDS = {
    one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10,
    eleven: 11, twelve: 12, fifteen: 15, twenty: 20, thirty: 30, forty: 40, 'forty five': 45, sixty: 60
  };

  const APP_NAMES = {
    maps: 'Maps', 'google maps': 'Maps', youtube: 'YouTube', whatsapp: 'WhatsApp', gmail: 'Gmail', calendar: 'Calendar',
    camera: 'Camera', spotify: 'Spotify', mail: 'Mail', 'play store': 'Play Store', settings: 'Settings', notes: 'Notes',
    calculator: 'Calculator', clock: 'Clock', phone: 'Phone', messages: 'Messages', chrome: 'Chrome', browser: 'Browser',
    music: 'Music', gallery: 'Gallery', photos: 'Photos', drive: 'Drive', pay: 'Pay'
  };

  const DEVICE_NAMES = {
    light: 'lights', lights: 'lights', lamp: 'lamp', lamps: 'lamps', fan: 'fan', fans: 'fans', ac: 'AC', 'air conditioner': 'AC',
    tv: 'TV', television: 'TV', music: 'music', speaker: 'speaker', speakers: 'speakers', bluetooth: 'Bluetooth', wifi: 'Wi-Fi',
    heater: 'heater', geyser: 'geyser', 'washing machine': 'washing machine', 'study lamp': 'study lamp'
  };

  const FACTS = {
    'capital of india': 'The capital of India is New Delhi.',
    'capital of france': 'The capital of France is Paris.',
    'capital of japan': 'The capital of Japan is Tokyo.',
    'largest planet': 'Jupiter is the largest planet in our Solar System.',
    'boiling point of water': 'Water boils at 100°C (212°F) at sea level.',
    'speed of light': 'Light travels at about 3,00,000 kilometres per second in a vacuum.',
    'tallest mountain': 'Mount Everest is the tallest mountain above sea level, at 8,849 metres.'
  };

  function titleCase(value) {
    return String(value).replace(/\b[a-z]/g, function (ch) { return ch.toUpperCase(); });
  }

  function trimPunct(value) {
    return String(value).replace(/^[\s,.;:!?-]+|[\s,.;:!?-]+$/g, '');
  }

  function formatDuration(value, unitRaw) {
    const u = unitRaw.toLowerCase();
    let unit = 'minutes';
    if (/^s/.test(u)) unit = 'seconds';
    else if (/^h/.test(u)) unit = 'hours';
    else if (/^m/.test(u)) unit = 'minutes';
    if (Number(value) === 1) unit = unit.replace(/s$/, '');
    return String(value) + ' ' + unit;
  }

  function parseCommand(raw) {
    const original = raw.trim().replace(/\s+/g, ' ');
    const lower = original.toLowerCase().replace(/[’]/g, "'");
    const wordCount = original.split(/\s+/).filter(Boolean).length;

    /* 1. Timers */
    if (/\b(timer|alarm|countdown)\b/.test(lower)) {
      let value = null;
      let unit = '';
      const numMatch = lower.match(/\b(\d+(?:\.\d+)?)\s*(seconds?|secs?|minutes?|mins?|hours?|hrs?)\b/);
      if (numMatch) { value = numMatch[1]; unit = numMatch[2]; }
      if (value === null) {
        const wordMatch = lower.match(/\b(one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|fifteen|twenty|thirty|forty five|forty|sixty)\s*(seconds?|secs?|minutes?|mins?|hours?|hrs?)\b/);
        if (wordMatch) { value = NUMBER_WORDS[wordMatch[1]]; unit = wordMatch[2]; }
      }
      if (value !== null) {
        const display = formatDuration(value, unit);
        return {
          id: 'timer', label: 'Set a timer', confidence: 96,
          slots: [{ key: 'Duration', value: display }, { key: 'Action', value: 'Start countdown' }],
          actionLabel: 'Start a ' + display + ' timer',
          reply: 'Timer set for ' + display + ". I'll chime when it's done."
        };
      }
      return {
        id: 'timer', label: 'Set a timer', confidence: 82,
        slots: [{ key: 'Missing', value: 'duration' }],
        actionLabel: 'Ask for the timer length',
        reply: "Sure — how long should the timer run? Try “Set a timer for 10 minutes”."
      };
    }

    /* 2. Device control: "turn on the lights", "switch the fan off" */
    let devM = lower.match(/\b(?:turn|switch|power)\s+(on|off)\s+(?:the\s+)?([a-z][a-z ]*)/);
    let devState = '', devRaw = '';
    if (devM) { devState = devM[1]; devRaw = devM[2]; }
    else {
      devM = lower.match(/\b(?:turn|switch|power)\s+(?:the\s+)?([a-z][a-z ]*?)\s+(on|off)\b/);
      if (devM) { devRaw = devM[1]; devState = devM[2]; }
    }
    if (devM) {
      devRaw = devRaw.replace(/\b(?:please|now|for me)\b/g, ' ').replace(/\s+/g, ' ').trim();
      if (devRaw) {
        const device = DEVICE_NAMES[devRaw] || devRaw;
        const verb = devState === 'on' ? 'turn on' : 'turn off';
        return {
          id: 'device', label: 'Device control', confidence: 95,
          slots: [{ key: 'Device', value: device }, { key: 'Action', value: verb }],
          actionLabel: (devState === 'on' ? 'Turn on ' : 'Turn off ') + device,
          reply: 'Turning ' + devState + ' the ' + device + '.'
        };
      }
    }

    /* 3. Reminders */
    if (/\b(remind|reminder)\b/.test(lower)) {
      let rest = original.replace(/^.*?\bremind(?:er)?\b/i, '').trim();
      rest = rest.replace(/^(?:me\s+)?(?:to|for|that|about)\s+/i, '').trim();
      rest = rest.replace(/^(?:me\s+)?(?:to\s+)?/i, '').trim();
      const timeM = rest.match(/\b(?:at|by)\s+((?:[01]?\d|2[0-3])(?::[0-5]\d)?\s?(?:am|pm)|(?:[01]?\d|2[0-3]):[0-5]\d)\b/i) ||
        rest.match(/\b((?:[01]?\d|2[0-3])(?::[0-5]\d)?\s?(?:am|pm)|(?:[01]?\d|2[0-3]):[0-5]\d)\b/i);
      const time = timeM ? timeM[1].replace(/\s+/g, ' ').toLowerCase() : '';
      const dateM = rest.match(/\b(today|tomorrow|tonight|next week|monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b/i);
      const date = dateM ? dateM[1].toLowerCase() : '';
      let task = rest;
      if (timeM) task = task.replace(timeM[0], ' ');
      if (dateM) task = task.replace(dateM[0], ' ');
      task = trimPunct(task.replace(/\b(?:at|by|on)\s*$/i, '').replace(/\s+/g, ' '));
      if (task) {
        const when = [date, time ? 'at ' + time : ''].filter(Boolean).join(' ');
        const slots = [{ key: 'Task', value: task }];
        if (time) slots.push({ key: 'Time', value: time });
        if (date) slots.push({ key: 'Date', value: date });
        if (!time && !date) slots.push({ key: 'When', value: 'no time set' });
        return {
          id: 'reminder', label: 'Set a reminder', confidence: 94, slots: slots,
          actionLabel: 'Create reminder' + (time || date ? ' for ' + (time || date) : ''),
          reply: "Okay — I'll remind you to " + task + (when ? ' ' + when : '') + ". I'll send a notification to your phone."
        };
      }
      return {
        id: 'reminder', label: 'Set a reminder', confidence: 78,
        slots: [{ key: 'Missing', value: 'task' }],
        actionLabel: 'Ask what to remember',
        reply: "What would you like me to remind you about? Try “Remind me to call mom at 6 pm”."
      };
    }

    /* 4. Open / launch an app */
    const openM = original.match(/\b(?:open|launch)\s+(?:the\s+)?([A-Za-z0-9 ]+?)(?:\s+app)?[.?!]?\s*$/i);
    if (openM) {
      const rawApp = openM[1].replace(/\bplease\b/gi, '').replace(/\s+/g, ' ').trim();
      if (rawApp) {
        const key = rawApp.toLowerCase();
        const display = APP_NAMES[key] || titleCase(key);
        return {
          id: 'open', label: 'Open an app', confidence: 91,
          slots: [{ key: 'App', value: display }, { key: 'Action', value: 'launch' }],
          actionLabel: 'Open ' + display,
          reply: 'Opening ' + display + '.'
        };
      }
    }

    /* 5. Call someone */
    const callM = original.match(/\b(?:call|dial|phone)\s+([A-Za-z][A-Za-z .'-]*?)(?:\s+(?:on|at)\s+.*)?[.?!]?\s*$/i);
    if (callM) {
      const rawContact = trimPunct(callM[1].replace(/\bplease\b/gi, '').trim());
      if (rawContact && !/^(me|a|the)\b/i.test(rawContact)) {
        const contact = titleCase(rawContact);
        return {
          id: 'call', label: 'Place a call', confidence: 90,
          slots: [{ key: 'Contact', value: contact }],
          actionLabel: 'Call ' + contact,
          reply: 'Calling ' + contact + '…'
        };
      }
    }

    /* 6. Weather */
    if (/\b(weather|forecast|temperature|rain|raining|rainy|sunny|humidity|humid)\b/.test(lower) || /\bhow (?:hot|cold) is it\b/.test(lower)) {
      let loc = '';
      const locM = original.match(/\bin\s+([A-Za-z][A-Za-z .'-]*?)(?=\s+(?:today|tomorrow|tonight|now|right now|this week)\b|[?.!,;]|$)/i);
      if (locM) loc = titleCase(trimPunct(locM[1].replace(/\s+/g, ' ')));
      if (!loc) {
        const cityM = original.match(/\b(Bengaluru|Bangalore|New Delhi|Delhi|Mumbai|Hyderabad|Chennai|Kolkata|Pune|Ahmedabad|Jaipur|Kochi|Goa|London|Paris|New York|Tokyo|Singapore|Dubai|Sydney|Toronto|Berlin)\b/i);
        if (cityM) loc = titleCase(cityM[1]);
      }
      let when = 'today';
      if (/\btomorrow\b/.test(lower)) when = 'tomorrow';
      else if (/\btonight\b/.test(lower)) when = 'tonight';
      return {
        id: 'weather', label: 'Weather lookup', confidence: 94,
        slots: [{ key: 'Location', value: loc || 'current location' }, { key: 'When', value: when }],
        actionLabel: 'Fetch the forecast for ' + (loc || 'your location'),
        reply: "Here's the forecast" + (loc ? ' for ' + loc : '') + ': ' + when + ' will be partly cloudy with a high of 29°C, a light breeze and only a small chance of rain.'
      };
    }

    /* 7. Time / date */
    if (/\b(what(?:'s| is)? the time|what time is it|current time|tell me the time)\b/.test(lower)) {
      const now = new Date();
      const timeText = now.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit', hour12: true }).toLowerCase();
      return {
        id: 'time', label: 'Time check', confidence: 93, slots: [],
        actionLabel: 'Read the current time', reply: "It's " + timeText + ' right now.'
      };
    }
    if (/\b(what(?:'s| is)? (?:today(?:'s)? date|the date)|what day is (?:it|today)|today(?:'s)? date)\b/.test(lower)) {
      const now = new Date();
      const dateText = now.toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' });
      return {
        id: 'date', label: 'Date check', confidence: 93, slots: [],
        actionLabel: 'Read today’s date', reply: 'Today is ' + dateText + '.'
      };
    }

    /* 8. Search / general question */
    const askM = original.match(/^\s*(?:(?:can you|could you|please)\s+)?(?:search(?: for)?|look up|google|find|tell me about|what is|what's|whats|who is|who's|define|explain)\s+(.+?)[?.!]?\s*$/i);
    if (askM) {
      const query = trimPunct(askM[1].replace(/[?.!]+$/g, ''));
      if (query) {
        const qLower = query.toLowerCase();
        let fact = '';
        Object.keys(FACTS).forEach(function (key) {
          if (!fact && (qLower.indexOf(key) >= 0 || key.indexOf(qLower) >= 0)) fact = FACTS[key];
        });
        const reply = fact || "I'd search the web for “" + query + "” and summarise the top results. In this offline demo I can answer simple facts too — try “What is the capital of France?”";
        return {
          id: 'search', label: 'Search / question', confidence: 84,
          slots: [{ key: 'Query', value: query }],
          actionLabel: 'Search for “' + (query.length > 22 ? query.slice(0, 21) + '…' : query) + '”',
          reply: reply
        };
      }
    }

    /* 9. Greeting */
    if (/^(hi|hello|hey|namaste|good (morning|afternoon|evening)|how are you)\b/.test(lower)) {
      return {
        id: 'greeting', label: 'Greeting', confidence: 92, slots: [],
        actionLabel: 'Reply with a greeting',
        reply: "Hello! I'm ready to help. Try “Turn on the lights”, “Set a timer for 10 minutes”, “What's the weather in Mumbai?” or “Remind me to call mom at 6 pm”."
      };
    }

    /* 10. Fallback */
    return {
      id: 'fallback', label: 'Unclear request', confidence: 45, slots: [],
      actionLabel: 'Ask for clarification',
      reply: "Sorry, I didn't understand that command yet. Try “Turn on the lights”, “Set a timer for 10 minutes”, “What's the weather in Mumbai?” or “Remind me to call mom at 6 pm”."
    };
  }

  Lab.register('speech', function initSpeech() {
    const panel = $('#voicePanel');
    if (!panel) return;

    const els = {
      panel: panel, wave: $('#speechWave'), mic: $('#speechMic'), status: $('#speechStatus'), caption: $('#speechCaption'),
      lang: $('#speechLang'), speak: $('#speechSpeakReply'), type: $('#speechType'), run: $('#speechRun'),
      support: $('#speechSupport'), transcript: $('#speechTranscript'), intentWrap: $('#speechIntentWrap'),
      reply: $('#speechReply'), badge: $('#speechBadge'), steps: $('#speechSteps')
    };

    const stepEls = {};
    ['capture', 'understand', 'decide', 'respond'].forEach(function (name) {
      stepEls[name] = els.steps ? els.steps.querySelector('.step[data-step="' + name + '"]') : null;
    });
    const stepText = {
      capture: $('#speechStepCapture'), understand: $('#speechStepUnderstand'),
      decide: $('#speechStepDecide'), respond: $('#speechStepRespond')
    };

    let recognition = null;
    let listening = false;
    let intentionalStop = false;
    let suppressResult = false;
    let recognitionError = null;
    let finalTranscript = '';
    let gotResult = false;
    let runToken = 0;
    let lastReply = '';
    let speaking = false;

    /* Build the idle waveform (28 bars). */
    if (els.wave) {
      const bars = [];
      for (let i = 0; i < 28; i += 1) {
        const h = Math.round(20 + Math.abs(Math.sin(i * 0.78 + 0.4)) * 48 + ((i * 5) % 19));
        bars.push('<i style="--h:' + h + ';--i:' + i + '"></i>');
      }
      els.wave.innerHTML = bars.join('');
    }

    function setSpeakEnabled(enabled) {
      els.speak.disabled = !enabled;
      els.speak.setAttribute('aria-disabled', enabled ? 'false' : 'true');
    }

    function setSpeakButton(isSpeaking) {
      if (isSpeaking) {
        els.speak.innerHTML = Lab.icon('stop') + 'Stop speaking';
        els.speak.setAttribute('aria-label', 'Stop speaking the reply');
      } else {
        els.speak.innerHTML = Lab.icon('volume') + 'Speak AI reply';
        els.speak.setAttribute('aria-label', 'Speak the AI reply aloud');
      }
    }

    function cancelSpeechOutput() {
      if (HAS_SYNTH) {
        try { window.speechSynthesis.cancel(); } catch (err) { /* noop */ }
      }
      if (speaking) {
        speaking = false;
        setSpeakButton(false);
      }
    }

    function doneStep(name, text) {
      if (stepEls[name]) stepEls[name].classList.add('is-done');
      if (stepText[name] && text) stepText[name].textContent = text;
    }

    function resetSteps() {
      ['capture', 'understand', 'decide', 'respond'].forEach(function (name) {
        if (stepEls[name]) stepEls[name].classList.remove('is-done');
      });
    }

    function intentMarkup(parsed) {
      const chips = parsed.slots && parsed.slots.length
        ? parsed.slots.map(function (s) { return '<span class="chip"><b>' + escapeHTML(s.key) + '</b> ' + escapeHTML(s.value) + '</span>'; }).join('')
        : '<span class="chip chip-muted">No extra details</span>';
      return '<div class="intent-line"><strong id="speechIntent">' + escapeHTML(parsed.label) + '</strong>' +
        '<span class="conf-pill">' + parsed.confidence + '% confident</span></div>' +
        '<div class="chips">' + chips + '</div>';
    }

    function setListeningUI(active) {
      panel.classList.toggle('is-listening', active);
      els.mic.classList.toggle('is-listening', active);
      els.mic.setAttribute('aria-label', active ? 'Stop listening' : 'Start listening');
      if (active) {
        panel.classList.remove('has-result');
        els.status.textContent = 'Listening… speak now';
        els.caption.textContent = 'Say a command like “Turn on the lights” or “Set a timer for 10 minutes”.';
        els.badge.textContent = 'Listening';
      }
    }

    function resetVoiceReady(captionText) {
      els.status.textContent = 'Ready when you are';
      els.caption.textContent = captionText || 'Press the mic and speak a command. Your browser will ask for microphone permission.';
      els.badge.textContent = 'Waiting';
    }

    function handleCommand(rawText, mode) {
      const text = String(rawText || '').trim();
      if (!text) {
        els.status.textContent = 'Nothing to process yet';
        els.caption.textContent = 'Type a command or pick a sample below.';
        return;
      }
      if (listening) stopListening();
      cancelSpeechOutput();
      runToken += 1;
      const token = runToken;
      const parsed = parseCommand(text);

      resetSteps();
      panel.classList.remove('is-listening', 'has-result');
      els.status.textContent = mode === 'voice' ? 'Heard you — turning speech into text…' : 'Reading your command…';
      els.caption.textContent = '“' + text + '”';
      els.badge.textContent = 'Working';
      els.transcript.textContent = text;
      els.transcript.classList.remove('is-muted');
      els.intentWrap.innerHTML = '<p class="result-main is-muted">Finding the intent and key details…</p>';
      els.reply.textContent = 'Choosing the best action…';
      els.reply.classList.add('is-muted');
      lastReply = '';
      setSpeakEnabled(false);

      (async function () {
        await wait(200);
        if (token !== runToken) return;
        doneStep('capture', mode === 'voice' ? 'Captured ' + text.split(/\s+/).length + ' words from speech' : 'Read ' + text.split(/\s+/).length + ' words of typed text');
        els.status.textContent = mode === 'voice' ? 'Speech converted to text — finding meaning…' : 'Command received — finding meaning…';

        await wait(250);
        if (token !== runToken) return;
        doneStep('understand', parsed.label + ' · ' + parsed.confidence + '% confident');
        els.intentWrap.innerHTML = intentMarkup(parsed);
        els.status.textContent = 'Choosing an action…';

        await wait(220);
        if (token !== runToken) return;
        doneStep('decide', parsed.actionLabel);
        lastReply = parsed.reply;
        els.reply.textContent = parsed.reply;
        els.reply.classList.remove('is-muted');
        setSpeakEnabled(true);
        els.status.textContent = 'Responding…';

        await wait(170);
        if (token !== runToken) return;
        doneStep('respond', 'Replied and confirmed');
        panel.classList.add('has-result');
        panel.classList.remove('is-listening');
        els.badge.textContent = 'Done';
        els.status.textContent = 'Done — command understood and handled';
        els.caption.textContent = HAS_SYNTH
          ? 'Press “Speak AI reply” to hear the response aloud, or try another command.'
          : 'Try another command or pick a sample.';
      })();
    }

    function submitTyped() {
      const text = els.type.value.trim();
      if (!text) {
        els.status.textContent = 'Type a command first';
        els.caption.textContent = 'Type a command above — or pick one of the samples — then press Run command.';
        els.type.focus();
        return;
      }
      handleCommand(text, 'typed');
    }

    function stopListening() {
      if (!listening) return;
      intentionalStop = true;
      listening = false;
      setListeningUI(false);
      els.status.textContent = 'Stopped listening';
      els.caption.textContent = 'Tap the mic when you are ready, or type a command below.';
      els.badge.textContent = 'Waiting';
      if (recognition) {
        try { recognition.stop(); } catch (err) { try { recognition.abort(); } catch (e2) { /* noop */ } }
      }
    }

    function startListening() {
      if (!SR) {
        els.status.textContent = 'Live microphone not supported here';
        els.caption.textContent = 'This browser has no speech recognition engine. Type a command or pick a sample below.';
        els.badge.textContent = 'Typing mode';
        return;
      }
      if (listening) return;
      cancelSpeechOutput();
      runToken += 1; // cancel any typed pipeline still animating
      intentionalStop = false;
      suppressResult = false;
      recognitionError = null;
      finalTranscript = '';
      gotResult = false;
      listening = true;
      setListeningUI(true);

      try {
        recognition = new SR();
      } catch (err) {
        listening = false;
        setListeningUI(false);
        els.status.textContent = 'Microphone could not start';
        els.caption.textContent = 'Speech recognition is unavailable right now. Type a command or pick a sample below.';
        els.badge.textContent = 'Typing mode';
        return;
      }

      recognition.lang = els.lang.value || 'en-IN';
      recognition.interimResults = true;
      recognition.continuous = false;
      recognition.maxAlternatives = 1;

      recognition.onstart = function () {
        if (suppressResult) return;
        listening = true;
        setListeningUI(true);
      };

      recognition.onresult = function (event) {
        if (suppressResult) return;
        let interim = '', finalText = '';
        for (let i = event.resultIndex; i < event.results.length; i += 1) {
          const res = event.results[i];
          const txt = res[0] && res[0].transcript ? res[0].transcript : '';
          if (res.isFinal) finalText += txt;
          else interim += txt;
        }
        if (interim) {
          els.status.textContent = 'Listening…';
          els.caption.textContent = interim.trim();
        }
        if (finalText.trim()) {
          finalTranscript = finalText.trim();
          gotResult = true;
          els.status.textContent = 'Heard you — processing…';
          els.caption.textContent = finalTranscript;
        }
      };

      recognition.onerror = function (event) {
        const code = (event && event.error) || 'unknown';
        if (code === 'aborted') return; // user stopped or navigated away
        recognitionError = code;
        listening = false;
        setListeningUI(false);
        const messages = {
          'no-speech': "Didn't hear anything — tap the mic and try again, or type a command below.",
          'not-allowed': 'Microphone access was blocked. Allow microphone permission for this page, or type a command below.',
          'service-not-allowed': 'The browser blocked its speech service. You can still type a command below.',
          'network': "The browser's speech service couldn't be reached. Check your connection, or type a command below.",
          'audio-capture': 'No microphone was found. Plug one in, or type a command below.',
          'language-not-supported': "That language isn't available for live speech here. Pick another language, or type a command below."
        };
        els.status.textContent = code === 'no-speech' ? "Didn't catch that" : 'Microphone issue';
        els.caption.textContent = messages[code] || 'Speech recognition ran into a problem. Please type a command below instead.';
        els.badge.textContent = 'Try again';
      };

      recognition.onend = function () {
        listening = false;
        setListeningUI(false);
        if (suppressResult) {
          suppressResult = false;
          resetVoiceReady();
          return;
        }
        if (gotResult && finalTranscript) {
          handleCommand(finalTranscript, 'voice');
          return;
        }
        if (recognitionError) return; // error caption already shown
        if (intentionalStop) return; // stop-listening UI already shown
        els.status.textContent = 'Ready when you are';
        els.caption.textContent = 'Tap the mic and speak a command, or type one below.';
        els.badge.textContent = 'Waiting';
      };

      try {
        recognition.start();
      } catch (err) {
        listening = false;
        setListeningUI(false);
        const name = err && err.name ? err.name : '';
        if (name === 'InvalidStateError') {
          // Recognition was already starting — let it continue.
          listening = true;
          setListeningUI(true);
          els.status.textContent = 'Listening… speak now';
        } else {
          els.status.textContent = 'Microphone could not start';
          els.caption.textContent = 'Speech recognition is unavailable right now. Type a command or pick a sample below.';
          els.badge.textContent = 'Typing mode';
        }
      }
    }

    /* ---- Event wiring ---- */
    els.mic.addEventListener('click', function () {
      if (listening) stopListening();
      else startListening();
    });

    els.run.addEventListener('click', submitTyped);
    els.type.addEventListener('keydown', function (event) {
      if (event.key === 'Enter') {
        event.preventDefault();
        submitTyped();
      }
    });
    $$('[data-speech-sample]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        const text = btn.getAttribute('data-speech-sample') || '';
        els.type.value = text;
        handleCommand(text, 'typed');
      });
    });

    els.lang.addEventListener('change', function () {
      if (listening) stopListening();
      const label = els.lang.options[els.lang.selectedIndex] ? els.lang.options[els.lang.selectedIndex].text : els.lang.value;
      els.status.textContent = 'Ready when you are';
      els.caption.textContent = 'Language set to ' + label + '. Tap the mic and speak, or type a command below.';
      els.badge.textContent = 'Waiting';
    });

    els.speak.addEventListener('click', function () {
      if (!HAS_SYNTH) {
        els.caption.textContent = 'Speech output is not supported in this browser.';
        return;
      }
      if (speaking) {
        cancelSpeechOutput();
        els.caption.textContent = 'Stopped speaking. You can replay the reply any time.';
        return;
      }
      if (!lastReply) return;
      try {
        window.speechSynthesis.cancel();
        const utter = new window.SpeechSynthesisUtterance(lastReply);
        utter.lang = els.lang.value || 'en-IN';
        utter.rate = 1;
        utter.pitch = 1;
        utter.onstart = function () {
          speaking = true;
          setSpeakButton(true);
        };
        utter.onend = function () {
          speaking = false;
          setSpeakButton(false);
        };
        utter.onerror = function (event) {
          speaking = false;
          setSpeakButton(false);
          if (event && event.error && event.error !== 'interrupted' && event.error !== 'canceled') {
            els.caption.textContent = "Couldn't play the spoken reply — try again or check your browser's audio settings.";
          }
        };
        window.speechSynthesis.speak(utter);
      } catch (err) {
        speaking = false;
        setSpeakButton(false);
        els.caption.textContent = 'Speech output is unavailable right now.';
      }
    });

    /* ---- Initial state ---- */
    if (SR) {
      els.support.textContent = 'Microphone ready';
      els.support.title = 'Uses your browser’s built-in speech recognition (Edge or Chrome recommended).';
    } else {
      els.support.textContent = 'Type or pick a sample';
      els.mic.disabled = true;
      els.mic.setAttribute('aria-label', 'Live microphone not supported in this browser');
      els.mic.title = 'Live microphone needs a browser with the Web Speech API (Edge or Chrome).';
      els.status.textContent = 'Typing mode';
      els.caption.textContent = 'Live microphone recognition is not supported in this browser. Type a command or pick a sample below.';
    }
    setSpeakButton(false);
    setSpeakEnabled(false);

    return function leave() {
      // Leaving the lab: stop any live microphone capture and spoken audio.
      if (recognition && listening) {
        suppressResult = true;
        intentionalStop = true;
        listening = false;
        try { recognition.abort(); } catch (err) { /* noop */ }
      }
      if (speaking) cancelSpeechOutput();
    };
  });
})();
