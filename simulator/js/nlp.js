/* Lab 02 — Natural Language Processing: transparent rule-based text understanding */
(function () {
  const Lab = window.Lab;
  const { $, $$, escapeHTML, clamp, wait } = Lab;

  const SAMPLES = {
    refund: 'I love the new phone, but the battery drains so fast. Can I get a refund?',
    booking: 'Book me a cab to the airport at 6 pm tomorrow.',
    weather: "What's the weather in Bengaluru tomorrow?",
    praise: 'The delivery was quick and the product is amazing. Great job!'
  };

  const LEXICON = {
    love: 2.4, loved: 2.4, loves: 2.2, great: 2.2, amazing: 2.4, awesome: 2.3, excellent: 2.5, good: 1.7,
    nice: 1.5, happy: 1.8, quick: 1.2, fantastic: 2.3, wonderful: 2.2, perfect: 2.2, helpful: 1.7,
    satisfied: 1.7, delighted: 2.2, brilliant: 2.1, best: 2.2, smooth: 1.4, easy: 1.3, beautiful: 1.8,
    thanks: 1.4, thank: 1.4, pleased: 1.8, impressed: 1.8, recommend: 1.5, works: 1.0, working: 1.0,
    bad: -2.0, terrible: -2.5, awful: -2.5, horrible: -2.6, hate: -2.6, hated: -2.6, slow: -1.6, poor: -1.9,
    broken: -2.0, crash: -2.2, crashes: -2.2, crashed: -2.2, failing: -2.1, fail: -2.0, failed: -2.0,
    problem: -1.5, problems: -1.5, issue: -1.2, issues: -1.2, wrong: -1.6, worst: -2.6, angry: -2.0,
    frustrated: -2.0, frustrating: -2.0, disappointed: -2.1, disappointing: -2.1, drain: -1.8, drains: -1.8,
    draining: -1.8, damaged: -2.0, defective: -2.2, missing: -1.4, late: -1.2, delay: -1.3, delayed: -1.3,
    stuck: -1.5, annoying: -1.7, annoyed: -1.7, useless: -2.2, error: -1.4, errors: -1.4, overcharged: -2.0,
    expensive: -1.0, complain: -1.2, complaint: -1.2, unhappy: -2.0, sad: -1.8
  };

  const NEGATORS = new Set(['not', 'no', 'never', 'dont', "don't", 'didnt', "didn't", 'isnt', "isn't", 'wasnt', "wasn't", 'cant', "can't", 'cannot', 'wont', "won't", 'hardly', 'barely', 'without', 'nothing', 'neither', 'nor']);
  const INTENSIFIERS = new Set(['very', 'really', 'so', 'extremely', 'super', 'too', 'quite', 'incredibly', 'absolutely', 'totally', 'completely', 'especially']);
  const CONTRAST = new Set(['but', 'however', 'although', 'though', 'yet']);

  const STOPWORDS = new Set([
    'a', 'an', 'the', 'and', 'or', 'but', 'if', 'then', 'so', 'because', 'as', 'of', 'to', 'in', 'on', 'at', 'by',
    'for', 'with', 'from', 'into', 'about', 'after', 'before', 'between', 'over', 'under', 'again', 'further',
    'is', 'am', 'are', 'was', 'were', 'be', 'been', 'being', 'have', 'has', 'had', 'having', 'do', 'does', 'did',
    'doing', 'will', 'would', 'shall', 'should', 'can', 'could', 'may', 'might', 'must', 'i', 'me', 'my', 'mine',
    'myself', 'you', 'your', 'yours', 'yourself', 'he', 'him', 'his', 'she', 'her', 'hers', 'it', 'its', 'we', 'us',
    'our', 'they', 'them', 'their', 'this', 'that', 'these', 'those', 'what', 'which', 'who', 'whom', 'whose',
    'when', 'where', 'why', 'how', 'all', 'any', 'both', 'each', 'few', 'more', 'most', 'other', 'some', 'such',
    'only', 'own', 'same', 'than', 'too', 'very', 'just', 'now', 'also', 'there', 'here', 'not', 'no', 'nor',
    'dont', "don't", 'didnt', "didn't", 'isnt', "isn't", 'wasnt', "wasn't", 'cant', "can't", 'wont', "won't",
    'hello', 'hi', 'hey', 'please', 'thanks', 'thank', 'new', 'get', 'got', 'one', 'still', 'well', 'really',
    's', 't', 'd', 'm', 'll', 're', 've',
    "what's", 'whats', "how's", 'hows', "it's", 'its', "that's", 'thats', "who's", 'whos', "where's", 'wheres',
    "when's", 'whens', "why's", 'whys', "let's", 'lets', "i'm", 'im', "i've", 'ive', "i'd", 'id', "i'll", 'ill',
    "you're", 'youre', "you've", 'youve', "you'll", 'youll', "we're", 'were', "we've", 'weve', "they're", 'theyre',
    "they've", 'theyve', "aren't", 'arent', "weren't", 'werent', "doesn't", 'doesnt', "couldn't", 'couldnt',
    "wouldn't", 'wouldnt', "shouldn't", 'shouldnt', "haven't", 'havent', "hasn't", 'hasnt', "hadn't", 'hadnt',
    "mustn't", 'mustnt', "needn't", 'neednt', "shan't", 'shant', "mightn't", 'mightnt'
  ]);

  const INTENT_DEFS = [
    {
      id: 'refund', label: 'Refund request', tone: 'Empathetic · helpful',
      keywords: { refund: 4.0, refunds: 3.6, overcharged: 3.0, reimburse: 3.0, compensation: 2.0, compensate: 2.0, charged: 1.0, billing: 1.6, return: 1.5, money: 0.8 },
      phrases: { 'charged twice': 3.0, 'double charged': 3.0, 'money back': 3.4, 'extra charge': 2.4, 'charged again': 2.4 }
    },
    {
      id: 'reminder', label: 'Reminder request', tone: 'Confirming · organized',
      keywords: { remind: 3.8, reminder: 3.8, alert: 1.2, notify: 1.2, wake: 1.2 },
      phrases: { 'remind me': 4.2, 'set a reminder': 4.2, 'dont forget': 3.0, 'alert me': 3.0, 'wake me': 3.0 }
    },
    {
      id: 'booking', label: 'Booking request', tone: 'Confident · efficient',
      keywords: { book: 2.4, booking: 2.6, reserve: 2.6, reservation: 2.8, cab: 2.2, taxi: 2.2, flight: 2.2, hotel: 1.8, appointment: 2.2, table: 1.0, ticket: 1.2 },
      phrases: { 'book me': 3.2, 'schedule a': 2.0, 'reserve a': 2.0, 'need a cab': 2.4 }
    },
    {
      id: 'weather', label: 'Weather question', tone: 'Helpful · concise',
      keywords: { weather: 4.0, forecast: 2.2, temperature: 3.0, rain: 2.2, raining: 2.2, rainy: 2.2, sunny: 2.2, humidity: 2.2, humid: 2.0, climate: 2.2, degrees: 1.6 },
      phrases: { 'how hot': 2.2, 'how cold': 2.2, 'will it rain': 3.2 }
    },
    {
      id: 'order', label: 'Order tracking request', tone: 'Reassuring · clear',
      keywords: { order: 2.4, tracking: 3.0, track: 2.6, package: 2.2, parcel: 2.2, shipment: 2.4, shipped: 2.4, courier: 2.2, delivery: 0.9, delivered: 0.9 },
      phrases: { 'where is my order': 3.2, 'track my order': 3.2, 'where is my package': 3.0 }
    },
    {
      id: 'translate', label: 'Translation request', tone: 'Precise · fluent',
      keywords: { translate: 4.0, translation: 4.0, french: 1.2, spanish: 1.2, hindi: 1.2, german: 1.2, japanese: 1.2, tamil: 1.2 },
      phrases: { 'how do you say': 3.5, 'in french': 2.4, 'in spanish': 2.4, 'in hindi': 2.4, 'in german': 2.4, 'in japanese': 1.8, 'in tamil': 1.8 }
    },
    {
      id: 'feedback', label: 'Positive feedback', tone: 'Warm · appreciative',
      keywords: { feedback: 2.8, review: 2.0, compliment: 2.4, thanks: 1.8, thank: 1.8, happy: 1.2, satisfied: 1.6, recommend: 1.2 },
      phrases: { 'great job': 2.0, 'well done': 2.0, 'love it': 1.2, 'thank you': 1.2 },
      positiveBoost: 0.4
    },
    {
      id: 'greeting', label: 'Greeting', tone: 'Friendly · welcoming',
      keywords: { hello: 2.0, hi: 1.4, hey: 1.6, namaste: 2.0, greetings: 2.0 },
      phrases: { 'good morning': 2.4, 'good afternoon': 2.4, 'good evening': 2.4, 'how are you': 1.8 }
    }
  ];

  const DAYS = ['today', 'tomorrow', 'tonight', 'yesterday', 'day after tomorrow', 'next week', 'next month', 'this weekend',
    'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday', 'mon', 'tue', 'tues', 'wed', 'thu', 'thurs', 'fri', 'sat', 'sun'];
  const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];

  const CITIES = ['Bengaluru', 'Bangalore', 'New Delhi', 'Delhi', 'Mumbai', 'Hyderabad', 'Chennai', 'Kolkata', 'Pune',
    'Ahmedabad', 'Jaipur', 'Kochi', 'Goa', 'London', 'Paris', 'New York', 'Tokyo', 'Singapore', 'Dubai', 'Sydney', 'Toronto', 'Berlin'];

  const PLACE_SKIP = new Set(['call', 'text', 'email', 'send', 'buy', 'get', 'book', 'set', 'turn', 'open', 'play', 'remind',
    'pick', 'meet', 'take', 'bring', 'make', 'do', 'go', 'check', 'find', 'tell', 'ask', 'pay', 'order', 'cancel', 'change',
    'update', 'schedule', 'hello', 'hi', 'thanks', 'please', 'good', 'great', 'best', 'my', 'your', 'our', 'this', 'that']);

  function cleanWord(raw) {
    return String(raw).toLowerCase().replace(/[’]/g, "'").replace(/[^a-z0-9']/g, '').replace(/^'+|'+$/g, '');
  }

  function tokenize(text) {
    const chunks = text.split(/(\s+)/);
    const tokens = [];
    chunks.forEach(function (chunk) {
      if (!chunk) return;
      if (/^\s+$/.test(chunk)) { tokens.push({ raw: chunk, isWord: false }); return; }
      const clean = cleanWord(chunk);
      if (!clean) { tokens.push({ raw: chunk, isWord: false }); return; }
      tokens.push({ raw: chunk, clean: clean, isWord: true, classes: new Set() });
    });
    return tokens;
  }

  function titleCase(value) {
    return value.replace(/\b[a-z]/g, function (ch) { return ch.toUpperCase(); });
  }

  function extractEntities(text, tokens) {
    const entities = [];
    const seen = new Set();
    function add(type, value) {
      const v = String(value).trim();
      if (!v) return;
      const key = type + ':' + v.toLowerCase();
      if (seen.has(key)) return;
      seen.add(key);
      entities.push({ type: type, value: v });
    }

    // Email
    (text.match(/\b[\w.+-]+@[\w-]+\.[\w.]+\b/gi) || []).forEach(function (m) { add('Email', m); });

    // Order / ticket IDs
    let m;
    const orderRe = /\b(?:order|ticket|booking|ref(?:erence)?|invoice)\s*(?:number|no\.?|id)?\s*#?\s*([A-Z0-9][A-Z0-9-]{2,})\b/gi;
    while ((m = orderRe.exec(text))) {
      if (/\d/.test(m[1])) add('Order ID', '#' + m[1].toUpperCase());
    }
    const hashRe = /(?:#|№)\s?(\d{3,})\b/g;
    while ((m = hashRe.exec(text))) add('Order ID', '#' + m[1]);

    // Money
    (text.match(/(?:₹|rs\.?|inr|\$|€|£)\s?\d[\d,]*(?:\.\d+)?/gi) || []).forEach(function (v) { add('Money', v.replace(/\s+/g, ' ').toUpperCase().replace(/^RS\.?/i, 'Rs.')); });
    (text.match(/\b\d[\d,]*(?:\.\d+)?\s?(?:rupees|dollars|euros|pounds)\b/gi) || []).forEach(function (v) { add('Money', v.toLowerCase()); });

    // Software version
    const verRe = /\b(?:version|ver\.?|v)\s?(\d+(?:\.\d+)+)\b/gi;
    while ((m = verRe.exec(text))) add('Version', 'v' + m[1]);

    // Duration
    (text.match(/\b\d+\s?(?:minutes?|mins?|hours?|hrs?|seconds?|secs?|days?|weeks?)\b/gi) || []).forEach(function (v) { add('Duration', v.replace(/\s+/g, ' ')); });

    // Time
    (text.match(/\b(?:[01]?\d|2[0-3])(?::[0-5]\d)?\s?(?:am|pm)\b/gi) || []).forEach(function (v) { add('Time', v.replace(/\s+/g, ' ').toLowerCase()); });
    (text.match(/\b(?:[01]?\d|2[0-3]):[0-5]\d\b/g) || []).forEach(function (v) { add('Time', v); });

    // Dates / days
    const dayRe = new RegExp('\\b(?:' + DAYS.slice().sort(function (a, b) { return b.length - a.length; }).map(function (d) { return d.replace(/ /g, '\\s+'); }).join('|') + ')\\b', 'gi');
    while ((m = dayRe.exec(text))) add('Date', titleCase(m[0].replace(/\s+/g, ' ')));
    const monthRe = /\b(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\s+\d{1,2}(?:st|nd|rd|th)?\b/gi;
    while ((m = monthRe.exec(text))) add('Date', titleCase(m[0]));

    // Temperature
    (text.match(/\b-?\d{1,2}\s?°\s?[cf]\b/gi) || []).forEach(function (v) { add('Temperature', v.replace(/\s+/g, '').toUpperCase()); });
    (text.match(/\b\d{1,2}\s?degrees?\b/gi) || []).forEach(function (v) { add('Temperature', v.toLowerCase()); });

    // Known cities
    const cityRe = new RegExp('\\b(?:' + CITIES.slice().sort(function (a, b) { return b.length - a.length; }).map(function (c) { return c.replace(/ /g, '\\s+'); }).join('|') + ')\\b', 'gi');
    while ((m = cityRe.exec(text))) {
      const canonical = CITIES.find(function (c) { return c.toLowerCase() === m[0].replace(/\s+/g, ' ').toLowerCase(); });
      add('Location', canonical || titleCase(m[0]));
    }

    // Common destinations ("to the airport")
    const destRe = /\b(?:to|at|in|near|from)\s+(?:the\s+)?(airport|railway station|train station|bus stop|bus station|metro station|office|home|hotel|restaurant|mall|hospital|school|college|temple|gym)\b/gi;
    while ((m = destRe.exec(text))) add('Location', m[1].toLowerCase());

    // Generic capitalised place after a preposition ("to Jaipur")
    const capRe = /\b(?:in|to|at|near|from)\s+(?:the\s+)?([A-Z][a-z]{2,})\b/g;
    while ((m = capRe.exec(text))) {
      const lower = m[1].toLowerCase();
      if (DAYS.indexOf(lower) >= 0 || MONTHS.indexOf(lower) >= 0 || PLACE_SKIP.has(lower) || CITIES.some(function (c) { return c.toLowerCase() === lower; })) continue;
      add('Location', m[1]);
    }

    return entities;
  }

  function scoreSentiment(tokens) {
    const words = tokens.filter(function (t) { return t.isWord; });
    let contrastIdx = -1;
    for (let i = 0; i < words.length; i += 1) {
      if (CONTRAST.has(words[i].clean)) { contrastIdx = i; break; }
    }
    let total = 0;
    let posHits = 0, negHits = 0;
    const hits = [];
    for (let i = 0; i < words.length; i += 1) {
      const word = words[i];
      const base = LEXICON[word.clean];
      if (base === undefined) continue;
      let value = base;
      let negated = false;
      let intensified = false;
      for (let back = 1; back <= 2; back += 1) {
        const prev = words[i - back];
        if (!prev) break;
        if (NEGATORS.has(prev.clean) || /n't$/.test(prev.clean)) negated = true;
        if (INTENSIFIERS.has(prev.clean)) intensified = true;
      }
      if (intensified) value *= 1.45;
      if (negated) value *= -0.85;
      const contrastFactor = contrastIdx >= 0 ? (i < contrastIdx ? 0.62 : 1.35) : 1;
      value *= contrastFactor;
      total += value;
      if (value > 0) posHits += 1; else negHits += 1;
      word.classes.add(value >= 0 ? 'tok-pos' : 'tok-neg');
      hits.push({ word: word.clean, value: value, negated: negated, contrasted: contrastIdx >= 0 });
    }
    const score = Math.tanh(total / 2.2);
    return { score: score, total: total, posHits: posHits, negHits: negHits, hits: hits };
  }

  function detectIntent(tokens, sentiment, rawText) {
    const words = tokens.filter(function (t) { return t.isWord; });
    const wordSet = new Set(words.map(function (w) { return w.clean; }));
    const phraseText = ' ' + words.map(function (w) { return w.clean.replace(/'/g, ''); }).join(' ') + ' ';

    const scored = INTENT_DEFS.map(function (def) {
      let score = 0;
      Object.keys(def.keywords).forEach(function (key) {
        if (wordSet.has(key)) score += def.keywords[key];
      });
      Object.keys(def.phrases || {}).forEach(function (phrase) {
        if (phraseText.indexOf(' ' + phrase + ' ') >= 0) score += def.phrases[phrase];
      });
      if (def.positiveBoost) score += Math.max(0, sentiment.total) * def.positiveBoost;
      return { id: def.id, label: def.label, tone: def.tone, score: score };
    });

    scored.sort(function (a, b) { return b.score - a.score; });
    const top = scored[0];
    const second = scored[1] || { score: 0 };
    const confidence = top.score > 0 ? Math.round(clamp(58 + 42 * (top.score - second.score) / top.score, 55, 97)) : 0;

    if (top.score >= 0.9) {
      return { id: top.id, label: top.label, tone: top.tone, confidence: confidence, runnerUp: second.id, candidate: true, secondScore: second.score };
    }

    const trimmed = rawText.trim();
    const startsQuestion = /^(what|why|how|when|who|where|which|can|could|do|does|did|is|are|will|would|should|may|have|has)\b/i.test(trimmed);
    if (/\?\s*$/.test(trimmed) || startsQuestion) {
      return { id: 'question', label: 'General question', tone: 'Helpful · clarifying', confidence: 68, runnerUp: second.id, candidate: false, secondScore: 550 };
    }
    return { id: 'statement', label: 'General statement', tone: 'Attentive · neutral', confidence: 62, runnerUp: second.id, candidate: false, secondScore: 650 };
  }

  function findEntity(entities, type) {
    const found = entities.find(function (e) { return e.type === type; });
    return found ? found.value : '';
  }

  function formatDateWord(date) {
    if (!date) return '';
    return /^(today|tomorrow|tonight|yesterday|day after tomorrow|next week|next month|this weekend)$/i.test(date)
      ? date.charAt(0).toLowerCase() + date.slice(1)
      : date;
  }

  function formatWhen(time, date) {
    const d = formatDateWord(date);
    if (!time) return d;
    if (!date) return time;
    const proper = !/^(today|tomorrow|tonight|yesterday|day after tomorrow|next week|next month|this weekend)$/i.test(date);
    return time + (proper ? ' on ' : ' ') + d;
  }

  function buildReply(intentId, rawText, entities, sentiment) {
    const place = findEntity(entities, 'Location');
    const time = findEntity(entities, 'Time');
    const date = findEntity(entities, 'Date');
    const money = findEntity(entities, 'Money');
    const order = findEntity(entities, 'Order ID');

    if (intentId === 'refund') {
      const amount = money ? ' of ' + money : '';
      const lowerText = rawText.toLowerCase();
      if (/\b(charged twice|double[- ]charged|duplicate|overcharged|extra charge|charged again|twice)\b/.test(lowerText)) {
        return "I'm sorry for the trouble — being charged twice is frustrating. I've flagged the duplicate charge" + amount +
          " and started a refund to your original payment method. You should see it within 5–7 business days, and a confirmation email is on its way.";
      }
      return "I'm sorry the product didn't work out — that's frustrating. I've started a refund" + amount +
        " to your original payment method. You should see it within 5–7 business days, and a confirmation email is on its way.";
    }
    if (intentId === 'booking') {
      const placeLower = place.toLowerCase();
      const placeWithArticle = place && /^(airport|railway station|train station|bus stop|bus station|metro station|office|hotel|restaurant|mall|hospital|school|college|temple|gym)$/.test(placeLower) ? 'the ' + placeLower : place;
      const destination = place ? ' to ' + placeWithArticle : '';
      const whenText = formatWhen(time, date);
      const when = whenText ? ' for ' + whenText : '';
      return "I've booked a cab" + destination + when + ". Your booking reference is CAB-4821 and a driver will be assigned shortly. Is there anything else you'd like me to add?";
    }
    if (intentId === 'weather') {
      const where = place || 'your area';
      const when = formatDateWord(date) || 'tomorrow';
      return "Here's the outlook for " + where + ": " + when + " looks partly cloudy with a high of 31°C, a light breeze and a small chance of evening showers. An umbrella might be handy just in case!";
    }
    if (intentId === 'reminder') {
      let task = '';
      const taskMatch = rawText.match(/remind(?:er)?\s+(?:me\s+)?(?:to\s+)?(.+?)(?:\s+(?:at|by|on)\s+|$)/i);
      if (taskMatch) task = taskMatch[1].trim();
      const whenText = formatWhen(time, date);
      const when = whenText ? ' at ' + whenText : '';
      return "Done — I'll remind you to " + (task || 'follow up on this') + when + ". I'll send a notification straight to your phone so you don't forget.";
    }
    if (intentId === 'order') {
      return "I've checked on order " + (order || 'your order') + " — it left the warehouse and is with the courier. It's running slightly behind schedule and should arrive by tomorrow evening. I've added a priority note to your delivery.";
    }
    if (intentId === 'translate') {
      const lower = rawText.toLowerCase();
      const phraseMap = [
        { keys: ['good morning'], hi: 'सुप्रभात', fr: 'Bonjour', es: 'Buenos días' },
        { keys: ['thank you', 'thanks'], hi: 'धन्यवाद', fr: 'Merci', es: 'Gracias' },
        { keys: ['hello', 'hi'], hi: 'नमस्ते', fr: 'Bonjour', es: 'Hola' },
        { keys: ['good night'], hi: 'शुभ रात्रि', fr: 'Bonne nuit', es: 'Buenas noches' }
      ];
      let target = '';
      if (/hindi|tamil/.test(lower)) target = 'hi';
      else if (/french/.test(lower)) target = 'fr';
      else if (/spanish/.test(lower)) target = 'es';
      if (target) {
        for (let i = 0; i < phraseMap.length; i += 1) {
          if (phraseMap[i].keys.some(function (k) { return lower.indexOf(k) >= 0; })) {
            const language = target === 'hi' ? (/tamil/.test(lower) ? 'Tamil' : 'Hindi') : (target === 'fr' ? 'French' : 'Spanish');
            return "Here's the translation into " + language + ": “" + phraseMap[i][target] + "” — natural, polite and ready to use.";
          }
        }
      }
      return "I can translate that for you. Tell me the exact phrase and the target language — for example, “How do you say thank you in French?” — and I'll keep the meaning and tone natural.";
    }
    if (intentId === 'feedback') {
      return "Thank you so much for the kind words — we're thrilled you had a quick, smooth experience! I've shared your feedback with the team; it truly makes our day. We look forward to serving you again soon.";
    }
    if (intentId === 'greeting') {
      return "Hello! I'm here to help. You can ask me about orders, refunds, bookings, the weather or reminders — what would you like to do today?";
    }
    if (intentId === 'question') {
      return "That's a good question. I can help with refunds, bookings, weather, reminders, order tracking and simple translations — could you share a little more detail so I can give you a specific answer?";
    }
    return "Thanks for sharing that — I've noted your message. Tell me what you'd like me to do next, for example book a cab, set a reminder, track an order or request a refund, and I'll take care of it.";
  }

  function extractKeywords(words, entities) {
    const entityWords = new Set();
    entities.forEach(function (e) {
      e.value.toLowerCase().split(/\s+/).forEach(function (part) { const c = cleanWord(part); if (c) entityWords.add(c); });
    });
    const picked = [];
    const seen = new Set();
    for (let i = 0; i < words.length; i += 1) {
      const w = words[i];
      const c = w.clean;
      if (c.length <= 2 || seen.has(c)) continue;
      if (STOPWORDS.has(c) || LEXICON[c] !== undefined || NEGATORS.has(c) || INTENSIFIERS.has(c) || CONTRAST.has(c)) continue;
      if (entityWords.has(c) || /^\d+$/.test(c)) continue;
      if (/n't$/.test(c) || ['have', 'from', 'will', 'would', 'could', 'should', 'about'].indexOf(c) >= 0) continue;
      seen.add(c);
      picked.push(w.raw.replace(/^[^A-Za-z0-9]+|[^A-Za-z0-9]+$/g, ''));
      if (picked.length >= 6) break;
    }
    return picked;
  }

  Lab.register('nlp', function initNlp() {
    const input = $('#nlpInput');
    if (!input) return;

    const els = {
      analyze: $('#nlpAnalyze'), hint: $('#nlpInputHint'), annotated: $('#nlpAnnotated'),
      keywords: $('#nlpKeywords'), entities: $('#nlpEntities'), sentLabel: $('#nlpSentLabel'),
      sentFill: $('#nlpSentFill'), sentConf: $('#nlpSentConf'), sentScore: $('#nlpSentScore'),
      intent: $('#nlpIntent'), intentConf: $('#nlpIntentConf'), intentBar: $('#nlpIntentBar'),
      replyTone: $('#nlpReplyTone'), replyText: $('#nlpReplyText'), tokenBadge: $('#nlpTokenBadge'),
      stepTokens: $('#nlpStepTokens'), stepSent: $('#nlpStepSent'), stepIntent: $('#nlpStepIntent'),
      stepReply: $('#nlpStepReply'), steps: $('#nlpSteps')
    };

    let typingToken = 0;
    let typing = false;
    let pendingFullReply = '';

    function setStep(name, text, done) {
      if (!els.steps) return;
      const li = els.steps.querySelector('.step[data-step="' + name + '"]');
      if (li) li.classList.toggle('is-done', !!done);
    }

    function markAllSteps() {
      ['tokens', 'sentiment', 'intent', 'reply'].forEach(function (n) {
        const el = els.steps && els.steps.querySelector('.step[data-step="' + n + '"]');
        if (el) el.classList.remove('is-done');
      });
    }

    async function typeOut(text, token) {
      typing = true;
      const delay = Math.max(5, Math.min(13, 1500 / Math.max(1, text.length)));
      for (let i = 1; i <= text.length; i += 1) {
        await wait(delay);
        if (token !== typingToken) return;
        els.replyText.textContent = text.slice(0, i);
      }
      if (token === typingToken) {
        typing = false;
        els.replyText.textContent = text;
        setStep('reply', 'Drafted a ' + text.length + '-character reply', true);
      }
    }

    function analyze(instant) {
      const text = input.value.trim();
      if (!text) {
        els.hint.textContent = 'Type a message first — or pick a sample above.';
        input.focus();
        return;
      }
      const started = (window.performance && performance.now) ? performance.now() : Date.now();
      const tokens = tokenize(text);
      const words = tokens.filter(function (t) { return t.isWord; });
      const entities = extractEntities(text, tokens);
      const sentiment = scoreSentiment(tokens);
      const intent = detectIntent(tokens, sentiment, text);
      const keywords = extractKeywords(words, entities);
      const reply = buildReply(intent.id, text, entities, sentiment);

      // Highlighting
      const entityWords = new Set();
      entities.forEach(function (e) {
        e.value.toLowerCase().split(/\s+/).forEach(function (part) { const c = cleanWord(part); if (c) entityWords.add(c); });
      });
      const keywordSet = new Set(keywords.map(function (k) { return cleanWord(k); }));
      const annotatedHTML = tokens.map(function (tok) {
        if (!tok.isWord) return escapeHTML(tok.raw);
        if (entityWords.has(tok.clean)) tok.classes.add('tok-ent');
        if (!tok.classes.has('tok-pos') && !tok.classes.has('tok-neg') && keywordSet.has(tok.clean)) tok.classes.add('tok-key');
        if (!tok.classes.size) return escapeHTML(tok.raw);
        return '<span class="' + Array.from(tok.classes).join(' ') + '">' + escapeHTML(tok.raw) + '</span>';
      }).join('');
      els.annotated.innerHTML = annotatedHTML;

      // Keywords & entities
      if (keywords.length) {
        els.keywords.innerHTML = keywords.map(function (k) { return '<span class="chip">' + escapeHTML(k) + '</span>'; }).join('');
      } else {
        els.keywords.innerHTML = '<span class="chip" style="opacity:.65">No standout keywords</span>';
      }
      if (entities.length) {
        els.entities.innerHTML = entities.map(function (e) {
          return '<span class="chip"><b style="font-weight:600;opacity:.7">' + escapeHTML(e.type) + '</b> · ' + escapeHTML(e.value) + '</span>';
        }).join('');
      } else {
        els.entities.innerHTML = '<span class="chip" style="opacity:.65">No specific details found</span>';
      }

      // Sentiment readout
      const score = sentiment.score;
      let sentText, sentColor, fillClass;
      if (sentiment.posHits && sentiment.negHits) {
        if (score > 0.12) sentText = 'Mixed · leans positive';
        else if (score < -0.12) sentText = 'Mixed · leans negative';
        else sentText = 'Mixed';
        sentColor = '#fbbf24';
      } else if (score > 0.12) { sentText = 'Positive'; sentColor = '#86efac'; }
      else if (score < -0.12) { sentText = 'Negative'; sentColor = '#fda4af'; }
      else { sentText = 'Neutral'; sentColor = '#cbd5e1'; }
      fillClass = score > 0.12 ? 'is-pos' : (score < -0.12 ? 'is-neg' : 'is-neu');
      els.sentLabel.textContent = sentText;
      els.sentLabel.style.color = sentColor;
      els.sentFill.className = 'sent-fill ' + fillClass;
      const pct = Math.abs(score) * 50;
      if (fillClass === 'is-pos') { els.sentFill.style.left = '50%'; els.sentFill.style.width = pct.toFixed(1) + '%'; }
      else if (fillClass === 'is-neg') { els.sentFill.style.left = (50 - pct).toFixed(1) + '%'; els.sentFill.style.width = pct.toFixed(1) + '%'; }
      else { els.sentFill.style.left = '50%'; els.sentFill.style.width = '0%'; }
      const sentConf = (sentiment.posHits + sentiment.negHits) ? Math.round(clamp(64 + Math.abs(score) * 30, 64, 96)) : 90;
      els.sentConf.textContent = 'Confidence ' + sentConf + '%';
      els.sentScore.textContent = 'Score ' + (score >= 0 ? '+' : '') + score.toFixed(2);

      // Intent readout
      els.intent.textContent = intent.label;
      els.intentConf.textContent = intent.confidence + '% confidence' + (intent.candidate && intent.runnerUp && intent.secondScore > 0 ? ' · next best: ' + INTENT_DEFS.find(function (d) { return d.id === intent.runnerUp; }).label.toLowerCase() : '');
      els.intentBar.style.width = intent.confidence + '%';
      els.replyTone.textContent = intent.tone;

      // Token badge & pipeline
      els.tokenBadge.textContent = words.length + ' tokens';
      markAllSteps();
      els.stepTokens.textContent = 'Split into ' + words.length + ' word tokens';
      els.stepSent.textContent = 'Score ' + (score >= 0 ? '+' : '') + score.toFixed(2) + ' · ' + sentText;
      els.stepIntent.textContent = intent.label + ' · ' + intent.confidence + '% confident';
      els.stepReply.textContent = 'Drafting a reply in a ' + intent.tone.toLowerCase() + ' tone…';
      setStep('tokens', '', true);
      setStep('sentiment', '', true);
      setStep('intent', '', true);

      // Reply typing
      typingToken += 1;
      const token = typingToken;
      pendingFullReply = reply;
      typing = true;
      if (instant || Lab.reducedMotion()) {
        typing = false;
        els.replyText.textContent = reply;
        setStep('reply', 'Drafted a ' + reply.length + '-character reply', true);
      } else {
        els.replyText.textContent = '';
        typeOut(reply, token);
      }

      const elapsed = Math.max(0.1, ((window.performance && performance.now ? performance.now() : Date.now()) - started));
      els.hint.textContent = 'Analyzed locally in ' + elapsed.toFixed(1) + ' ms — nothing left your browser.';
    }

    input.addEventListener('input', function () {
      els.hint.textContent = 'Press Ctrl + Enter to analyze quickly.';
    });
    input.addEventListener('keydown', function (event) {
      if ((event.ctrlKey || event.metaKey) && event.key === 'Enter') {
        event.preventDefault();
        analyze(false);
      }
    });
    els.analyze.addEventListener('click', function () { analyze(false); });
    $$('[data-nlp-sample]').forEach(function (btn) {
      btn.addEventListener('click', function () {
        const key = btn.getAttribute('data-nlp-sample');
        if (!SAMPLES[key]) return;
        input.value = SAMPLES[key];
        analyze(false);
      });
    });

    // Prefill the refund sample and show a completed analysis on load.
    input.value = SAMPLES.refund;
    analyze(true);

    return function leave() {
      // Finish any in-progress typing instantly so the reply is complete when the user returns.
      if (typing) {
        typingToken += 1;
        typing = false;
        els.replyText.textContent = pendingFullReply;
        setStep('reply', 'Drafted a ' + pendingFullReply.length + '-character reply', true);
      }
    };
  });
})();
