(function initialize(publish) {
  'use strict';

  const answerLengthLimit = 24;
  const draftSizeLimit = 16000;
  const strategies = Object.freeze(['reserve-share', 'compare-rates', 'cutout-area']);
  const phases = ['practice', 'fresh'];

  function decimalParts(raw) {
    if (!/^(?:\d+(?:\.\d+)?|\.\d+)$/.test(raw)) return null;
    const [whole, fraction = ''] = raw.split('.');
    return { n: BigInt((whole || '0') + fraction), d: 10n ** BigInt(fraction.length) };
  }

  function parseAnswer(raw) {
    if (typeof raw !== 'string') return { kind: 'malformed' };
    if (raw.length > answerLengthLimit) return { kind: 'too-long' };
    const value = raw.trim();
    if (!value) return { kind: 'blank' };
    const sign = value.startsWith('-') ? -1n : 1n;
    const unsigned = value.replace(/^[+-]/, '');
    if (/^\s/.test(unsigned)) return { kind: 'malformed' };

    const mixed = /^(\d+)[ \t]+(\d+)[ \t]*\/[ \t]*(\d+)$/.exec(unsigned);
    if (mixed) {
      const [whole, numerator, denominator] = mixed.slice(1).map(BigInt);
      if (denominator === 0n) return { kind: 'zero-denominator' };
      return { kind: 'valid', n: sign * (whole * denominator + numerator), d: denominator };
    }

    const pieces = unsigned.split('/').map(piece => piece.trim());
    if (pieces.length > 2) return { kind: 'malformed' };
    const first = decimalParts(pieces[0]);
    const second = pieces.length === 2 ? decimalParts(pieces[1]) : { n: 1n, d: 1n };
    if (!first || !second) return { kind: 'malformed' };
    if (second.n === 0n) return { kind: 'zero-denominator' };
    return { kind: 'valid', n: sign * first.n * second.d, d: first.d * second.n };
  }

  function equals(a, b) {
    return a.n * b.d === a.d * b.n;
  }

  function subtract(a, b) {
    return { n: a.n * b.d - b.n * a.d, d: a.d * b.d };
  }

  function dividesBy(value, divisor) {
    return { n: value.n, d: value.d * BigInt(divisor) };
  }

  function whole(value) {
    return { n: BigInt(value), d: 1n };
  }

  function gcd(a, b) {
    a = a < 0n ? -a : a;
    while (b) [a, b] = [b, a % b];
    return a;
  }

  function formatRational(value) {
    const factor = gcd(value.n, value.d);
    const n = value.n / factor;
    const d = value.d / factor;
    if (d === 1n) return String(n);

    // Prefer a short terminating decimal. Leave repeating values as exact fractions.
    const magnitude = n < 0n ? -n : n;
    let remainder = magnitude % d;
    let digits = '';
    for (let place = 0; place < 6 && remainder; place++) {
      remainder *= 10n;
      digits += remainder / d;
      remainder %= d;
    }
    return remainder ? n + '/' + d : (n < 0n ? '-' : '') + magnitude / d + '.' + digits;
  }

  function reject(path, message) {
    throw new TypeError(path + ' — ' + message);
  }

  function record(value, keys, path) {
    if (value === null || typeof value !== 'object' || Object.getPrototypeOf(value) !== Object.prototype) {
      reject(path, 'use a JSON object.');
    }
    const actual = Reflect.ownKeys(value);
    if (actual.length !== keys.length || actual.some(key => !keys.includes(key))) {
      reject(path, 'use exactly these fields: ' + keys.join(', ') + '.');
    }
    for (const key of keys) {
      const descriptor = Object.getOwnPropertyDescriptor(value, key);
      if (!descriptor.enumerable || !Object.hasOwn(descriptor, 'value')) reject(path, 'use plain JSON values.');
    }
  }

  function prose(value, path, max) {
    if (typeof value !== 'string' || value !== value.trim() || !value || value.length > max) {
      reject(path, 'use plain text of 1–' + max + ' characters, without padding.');
    }
    const normalized = value.normalize('NFKC').replace(/[。｡]/gu, '.');
    const unsafe = /[<>@`\p{C}\p{Zl}\p{Zp}\p{Default_Ignorable_Code_Point}]/u;
    const hostLike = /(?:\b[a-z][a-z\d+.-]*:\S|\bwww\.|(?:[\p{L}\p{N}-]+\.)+[\p{L}]{2,}(?=$|[^\p{L}\p{N}-]))/iu;
    if (unsafe.test(value) || unsafe.test(normalized) || hostLike.test(normalized) || /\p{N}/u.test(value) || /\p{N}/u.test(normalized)) {
      reject(path, 'use fictional prose without digits, markup, links, contact details or hidden controls.');
    }
  }

  function positiveAmount(value, path) {
    if (typeof value !== 'string' || !/^(?:0|[1-9]\d{0,2})(?:\.\d{1,2})?$/.test(value) || Number(value) <= 0) {
      reject(path, 'use a positive decimal string up to 999.99 with at most two decimal places.');
    }
  }

  function count(value, lower, upper, path) {
    if (!Number.isInteger(value) || value < lower || value > upper) {
      reject(path, 'use a whole number from ' + lower + ' through ' + upper + '.');
    }
  }

  function validateProblem(strategy, values, path) {
    if (strategy === 'reserve-share') {
      record(values, ['total', 'reserve', 'groups'], path);
      positiveAmount(values.total, path + '.total');
      positiveAmount(values.reserve, path + '.reserve');
      count(values.groups, 2, 10, path + '.groups');
      if (Number(values.reserve) >= Number(values.total)) reject(path + '.reserve', 'keep less than the starting amount.');
    } else if (strategy === 'compare-rates') {
      record(values, ['firstCost', 'secondCost', 'firstSize', 'secondSize'], path);
      positiveAmount(values.firstCost, path + '.firstCost');
      positiveAmount(values.secondCost, path + '.secondCost');
      count(values.firstSize, 2, 10, path + '.firstSize');
      count(values.secondSize, 2, 10, path + '.secondSize');
      if (values.firstSize === values.secondSize) reject(path, 'give the packs different sizes so a unit comparison matters.');
      const firstRate = dividesBy(decimalParts(values.firstCost), values.firstSize);
      const secondRate = dividesBy(decimalParts(values.secondCost), values.secondSize);
      if (equals(firstRate, secondRate)) reject(path, 'give the packs different costs per item.');
    } else {
      record(values, ['width', 'height', 'missingWidth', 'missingHeight'], path);
      count(values.width, 2, 10, path + '.width');
      count(values.height, 2, 10, path + '.height');
      count(values.missingWidth, 1, values.width - 1, path + '.missingWidth');
      count(values.missingHeight, 1, values.height - 1, path + '.missingHeight');
    }
  }

  function deriveProblem(strategy, values) {
    if (strategy === 'reserve-share') {
      const total = decimalParts(values.total);
      const reserve = decimalParts(values.reserve);
      const remainder = subtract(total, reserve);
      return {
        correct: dividesBy(remainder, values.groups),
        diagnostics: [
          { key: 'shared-all', value: dividesBy(total, values.groups) },
          { key: 'copied-reserve', value: reserve },
          { key: 'entered-subtotal', value: remainder }
        ]
      };
    }
    if (strategy === 'compare-rates') {
      const firstRate = dividesBy(decimalParts(values.firstCost), values.firstSize);
      const secondRate = dividesBy(decimalParts(values.secondCost), values.secondSize);
      const firstIsCheaper = firstRate.n * secondRate.d < secondRate.n * firstRate.d;
      return {
        correct: firstIsCheaper ? firstRate : secondRate,
        firstIsCheaper,
        firstRate,
        secondRate,
        diagnostics: [
          { key: 'higher-rate', value: firstIsCheaper ? secondRate : firstRate },
          { key: 'pack-total', value: decimalParts(values.firstCost) },
          { key: 'pack-total', value: decimalParts(values.secondCost) }
        ]
      };
    }
    const rectangle = values.width * values.height;
    const cutout = values.missingWidth * values.missingHeight;
    return {
      correct: whole(rectangle - cutout),
      diagnostics: [
        { key: 'full-area', value: whole(rectangle) },
        { key: 'cutout-only', value: whole(cutout) },
        { key: 'edge-length', value: whole(2 * (values.width + values.height)) }
      ]
    };
  }

  function validateLesson(value) {
    record(value, ['version', 'fictional', 'id', 'title', 'story', 'strategy', 'practice', 'worked', 'fresh'], 'Lesson');
    if (value.version !== 1 || value.fictional !== true) reject('Lesson', 'set version to 1 and fictional to true.');
    if (typeof value.id !== 'string' || !/^[a-z][a-z-]{2,34}$/.test(value.id)) reject('id', 'use 3–35 lowercase letters and hyphens.');
    if (!strategies.includes(value.strategy)) reject('strategy', 'choose one of ' + strategies.join(', ') + '.');
    prose(value.title, 'title', 54);
    prose(value.story, 'story', 230);
    const keys = ['practice', 'worked', 'fresh'];
    for (const key of keys) validateProblem(value.strategy, value[key], key);
    const problems = keys.map(key => deriveProblem(value.strategy, value[key]).correct);
    if (problems.some((value, index) => problems.slice(0, index).some(earlier => equals(value, earlier)))) {
      reject('worked / fresh', 'choose values that give three different answers.');
    }
    return Object.freeze({
      ...value,
      ...Object.fromEntries(keys.map(key => [key, Object.freeze({ ...value[key] })]))
    });
  }

  function parseLesson(text) {
    if (typeof text !== 'string' || text.length > draftSizeLimit) reject('Draft', 'paste a JSON document of at most ' + draftSizeLimit + ' characters.');
    let value;
    try {
      value = JSON.parse(text);
    } catch {
      reject('Draft', 'use valid JSON with double quotes and without a surrounding code fence.');
    }
    return validateLesson(value);
  }

  const numberFeedback = Object.freeze({
    blank: 'Enter a number before checking.',
    'too-long': 'Use at most 24 characters. A shorter equivalent fraction is fine.',
    malformed: 'Enter a decimal, fraction, or mixed number, such as 0.4, 2/5, or 1 2/5. Leave units out of the field.',
    'zero-denominator': 'A denominator cannot be zero. Fix the fraction and check again.',
    correct: 'That value is exact. Check the reasoning next.',
    incorrect: 'That value is different. Check what the question is asking you to measure.',
    'shared-all': 'This matches sharing the starting amount. What needs to stay out of the cups?',
    'copied-reserve': 'This matches what stays in reserve. The question asks for one share of the remainder.',
    'entered-subtotal': 'This matches the amount left for all the groups together. Find one equal share.',
    'higher-rate': 'That is one pack’s cost per item. Compare it with the other pack’s rate.',
    'pack-total': 'That is a whole pack’s price. Compare what one item costs in each pack.',
    'full-area': 'That covers the full rectangle. Look at the corner that is missing.',
    'cutout-only': 'That is the missing corner. Count or calculate the area that stays.',
    'edge-length': 'That can come from counting around the edge. This question asks about square tiles inside.'
  });

  function checkNumber(lesson, phase, raw) {
    if (!phases.includes(phase)) throw new RangeError('Choose practice or fresh.');
    const answer = parseAnswer(raw);
    if (answer.kind !== 'valid') return { outcome: answer.kind, valid: false };
    const { correct, diagnostics } = deriveProblem(lesson.strategy, lesson[phase]);
    if (equals(answer, correct)) return { outcome: 'correct', valid: true };

    // A numerical match is a coaching clue. When different mistakes produce
    // the same wrong value, use general feedback instead of guessing a method.
    const matches = new Set(diagnostics.filter(item => equals(answer, item.value)).map(item => item.key));
    const outcome = matches.size === 1 ? [...matches][0] : 'incorrect';
    return { outcome, valid: true };
  }

  const teaching = Object.freeze({
    'reserve-share': {
      label: 'Reserve and share',
      objective: 'Find one equal share after setting something aside.',
      unit: 'L',
      reasoning: {
        question: 'Which method explains how to find the amount in one cup?',
        options: [
          { key: 'whole', text: 'Divide the starting liters by the number of cups.' },
          { key: 'reserve', text: 'Use the liters kept in reserve as the amount in one cup.' },
          { key: 'remainder', text: 'Subtract the reserve, then divide what is left among the cups.' }
        ],
        answer: 'remainder',
        retry: 'Think about whether the reserve goes into any cup. Which method accounts for that?',
        confirm: 'The reserve stays separate. Only the remainder is shared.'
      },
      clue: 'Point to the part that stays behind. Which amount is available for all the cups together?',
      step: 'Write the amount available as starting liters minus reserve liters. Then ask what one of the equal groups gets.',
      followup: 'Ask what amount would be shared if the reserve changed, and why.'
    },
    'compare-rates': {
      label: 'Compare unit rates',
      objective: 'Compare prices for the same amount.',
      unit: 'dollars per item',
      reasoning: {
        question: 'Which comparison works even when the packs have different sizes?',
        options: [
          { key: 'one', text: 'Divide each price by its own item count and compare the two prices per item.' },
          { key: 'sticker', text: 'Compare the sticker prices and choose the smaller total.' },
          { key: 'items', text: 'Compare the item counts and choose the pack with more items.' }
        ],
        answer: 'one',
        retry: 'The packs hold different amounts. Look for a comparison that uses the same number of items.',
        confirm: 'A price per item compares the cost of the same quantity.'
      },
      clue: 'Choose one pack. What division would tell you the cost of just one item from that pack?',
      step: 'Write a price ÷ item count for Pack A and another for Pack B. Compare the results.',
      followup: 'Ask how the learner could compare both packs using the same basket size.'
    },
    'cutout-area': {
      label: 'Compose an area',
      objective: 'Find the area of a shape with a missing corner.',
      unit: 'square tiles',
      reasoning: {
        question: 'Which calculation counts exactly the tiles that remain?',
        options: [
          { key: 'walk', text: 'Add the side lengths to get the distance around the shape.' },
          { key: 'remove', text: 'Multiply the full rectangle’s dimensions and subtract the missing rectangle’s area.' },
          { key: 'corner', text: 'Multiply the two dimensions of the missing corner.' }
        ],
        answer: 'remove',
        retry: 'A whole square is a unit of area. Which choice counts the tiles inside the outline that still need covering?',
        confirm: 'The missing corner is part of the outer rectangle, so subtract its area once.'
      },
      clue: 'Trace the full rectangle first. Which small rectangle should you leave out?',
      step: 'Calculate two areas with rows × columns. Use one for the full rectangle and one for the missing corner.',
      followup: 'Ask for a different way to split the same shape into rectangles.'
    }
  });
  for (const info of Object.values(teaching)) {
    info.reasoning.options.forEach(Object.freeze);
    Object.freeze(info.reasoning.options);
    Object.freeze(info.reasoning);
    Object.freeze(info);
  }

  function reasoningFor(lesson, phase) {
    if (phase === 'practice') return teaching[lesson.strategy].reasoning;
    const v = lesson.fresh;
    if (lesson.strategy === 'reserve-share') {
      return {
        question: 'Which setup uses the amount that actually goes into the cups?',
        options: [
          { key: 'left', text: '(' + v.total + ' − ' + v.reserve + ') ÷ ' + v.groups },
          { key: 'whole', text: v.total + ' ÷ ' + v.groups },
          { key: 'saved', text: v.reserve + ' ÷ ' + v.groups }
        ],
        answer: 'left',
        retry: 'Which setup sets aside the reserve before sharing?',
        confirm: 'The subtraction finds the amount available for all the cups. The division finds one cup.'
      };
    }
    if (lesson.strategy === 'compare-rates') {
      return {
        question: 'Which pair of expressions compares the two costs per item?',
        options: [
          { key: 'reverse', text: v.firstSize + ' ÷ ' + v.firstCost + ' and ' + v.secondSize + ' ÷ ' + v.secondCost },
          { key: 'totals', text: v.firstCost + ' and ' + v.secondCost },
          { key: 'unit', text: v.firstCost + ' ÷ ' + v.firstSize + ' and ' + v.secondCost + ' ÷ ' + v.secondSize }
        ],
        answer: 'unit',
        retry: 'For dollars per item, dollars go in the numerator and items in the denominator.',
        confirm: 'Both divisions compare the same quantity: the cost for one item.'
      };
    }
    return {
      question: 'Which expression finds the tiled area by taking out the open corner?',
      options: [
        { key: 'both', text: '(' + v.width + ' × ' + v.height + ') + (' + v.missingWidth + ' × ' + v.missingHeight + ')' },
        { key: 'take', text: '(' + v.width + ' × ' + v.height + ') − (' + v.missingWidth + ' × ' + v.missingHeight + ')' },
        { key: 'cut', text: v.missingWidth + ' × ' + v.missingHeight }
      ],
      answer: 'take',
      retry: 'The missing corner is inside the full rectangle. How should its area change the result?',
      confirm: 'Subtracting the missing corner leaves the squares that need tiles.'
    };
  }

  const tileCount = count => count + (count === 1 ? ' tile' : ' tiles');
  const squareCount = count => count + (count === 1 ? ' square' : ' squares');

  function problemText(lesson, phase) {
    const values = lesson[phase];
    switch (lesson.strategy) {
      case 'reserve-share':
        return 'Start with ' + values.total + ' L and keep ' + values.reserve + ' L in reserve. Share the rest equally among ' +
          values.groups + ' cups. How many liters go in one cup?';
      case 'compare-rates':
        return 'Pack A holds ' + values.firstSize + ' items and costs $' + values.firstCost + '. Pack B holds ' +
          values.secondSize + ' items and costs $' + values.secondCost + '. What is the cost per item in the cheaper pack?';
      case 'cutout-area':
        return 'The whole layout is ' + tileCount(values.width) + ' wide and ' + tileCount(values.height) +
          ' tall. The open corner measures ' + tileCount(values.missingWidth) + ' by ' + tileCount(values.missingHeight) +
          '. How many square tiles cover the remaining space?';
      default:
        throw new RangeError('Unknown strategy.');
    }
  }

  function workedExample(lesson) {
    const v = lesson.worked;
    const example = deriveProblem(lesson.strategy, v);
    if (lesson.strategy === 'reserve-share') {
      const remainder = formatRational(subtract(decimalParts(v.total), decimalParts(v.reserve)));
      return ['Start with ' + v.total + ' L. Set ' + v.reserve + ' L aside.',
        v.total + ' − ' + v.reserve + ' = ' + remainder + ' L to share.',
        remainder + ' ÷ ' + v.groups + ' = ' + formatRational(example.correct) + ' L per cup.'];
    }
    if (lesson.strategy === 'compare-rates') {
      return ['Pack A costs $' + v.firstCost + ' for ' + v.firstSize + ' items. $' + v.firstCost + ' ÷ ' + v.firstSize +
        ' = $' + formatRational(example.firstRate) + ' per item.',
      'Pack B costs $' + v.secondCost + ' for ' + v.secondSize + ' items. $' + v.secondCost + ' ÷ ' + v.secondSize +
        ' = $' + formatRational(example.secondRate) + ' per item.',
      'Pack ' + (example.firstIsCheaper ? 'A' : 'B') + ' is cheaper per item. Its rate is $' + formatRational(example.correct) + '.'];
    }
    return ['The full ' + v.width + ' by ' + v.height + ' rectangle covers ' + squareCount(v.width * v.height) + '.',
      'The missing ' + v.missingWidth + ' by ' + v.missingHeight + ' corner covers ' + squareCount(v.missingWidth * v.missingHeight) + '.',
      v.width * v.height + ' − ' + v.missingWidth * v.missingHeight + ' = ' + formatRational(example.correct) + ' squares remain.'];
  }

  function newRound() {
    return { stage: 'number', numbers: [], reasons: [], help: [], diagram: [], invalidCount: 0, feedback: null };
  }

  function createSession(lesson) {
    return { lessonId: lesson.id, phase: 'practice', eventCount: 0, practice: newRound(), fresh: newRound() };
  }

  function apply(session, lesson, action) {
    if (session.lessonId !== lesson.id) throw new RangeError('The session belongs to a different lesson.');
    if (action.type === 'reset') return createSession(lesson);
    if (action.type === 'start-fresh') {
      return session.phase === 'practice' && session.practice.stage === 'complete'
        ? { ...session, phase: 'fresh' } : session;
    }
    const current = session[session.phase];
    if (current.stage === 'complete') return session;
    const sequence = session.eventCount + 1;
    let updated;
    if (action.type === 'number' && current.stage === 'number') {
      const result = checkNumber(lesson, session.phase, action.value);
      updated = { ...current, feedback: { good: result.outcome === 'correct', text: numberFeedback[result.outcome] } };
      if (result.valid) {
        updated.numbers = [...current.numbers, { value: action.value.trim(), outcome: result.outcome, sequence }];
        if (result.outcome === 'correct') updated.stage = 'reason';
      } else {
        updated.invalidCount++;
      }
    } else if (action.type === 'reason' && current.stage === 'reason') {
      const reasoning = reasoningFor(lesson, session.phase);
      if (!reasoning.options.some(option => option.key === action.key)) return session;
      const correct = action.key === reasoning.answer;
      updated = { ...current, stage: correct ? 'complete' : 'reason',
        reasons: [...current.reasons, { key: action.key, correct, sequence }],
        feedback: { good: correct, text: correct ? reasoning.confirm : reasoning.retry } };
    } else if (action.type === 'help') {
      const earlier = current.help.filter(event => event.stage === current.stage).length;
      if (earlier >= 3) return session;
      const kind = ['clue', 'example', 'next-step'][earlier];
      updated = { ...current, help: [...current.help, { kind, stage: current.stage, sequence }] };
    } else if (action.type === 'diagram' && current.diagram.length === 0) {
      updated = { ...current, diagram: [...current.diagram, { sequence }] };
    } else {
      return session;
    }
    return { ...session, eventCount: sequence, [session.phase]: updated };
  }

  function evidence(session, phase) {
    if (!phases.includes(phase)) throw new RangeError('Choose practice or fresh.');
    const r = session[phase];
    const summarize = checks => ({
      first: checks[0] ? { ...checks[0] } : null,
      latest: checks.length ? { ...checks.at(-1) } : null,
      count: checks.length
    });
    const numbers = summarize(r.numbers), reasons = summarize(r.reasons);
    return {
      numbers, reasons, invalidCount: r.invalidCount, completed: r.stage === 'complete',
      help: r.help.map(event => ({ ...event })),
      diagram: r.diagram.map(event => ({ ...event })),
      helpBeforeFirstNumber: numbers.first ? r.help.some(event => event.sequence < numbers.first.sequence) : null,
      diagramBeforeFirstNumber: numbers.first ? r.diagram.some(event => event.sequence < numbers.first.sequence) : null,
      helpBeforeFirstReason: reasons.first ? r.help.some(event => event.sequence < reasons.first.sequence) : null,
      reasonHelpBeforeFirstReason: reasons.first ? r.help.some(event => event.stage === 'reason' && event.sequence < reasons.first.sequence) : null
    };
  }

  function authorPrompt(example) {
    const lesson = validateLesson(example);
    return [
      'Author one entirely fictional arithmetic lesson as plain JSON for Wayfinder Lesson Engine.',
      'Return one JSON object only. Keep version 1, fictional true, and strategy ' + lesson.strategy + '.',
      'Use a lowercase id with letters and hyphens. Replace the title and story with short fictional prose without numbers, markup, personal details or links.',
      'Use exactly the input fields and types shown below. Decimal strings use up to two places. Whole numbers are JSON integers.',
      'The worked example, practice item and fresh check must give three different exact answers. Use different numbers so a learner has to solve each problem.',
      ...(lesson.strategy === 'reserve-share' ? ['Reserve must be positive and less than the total. Use 2–10 equal groups. The calculation is (total − reserve) ÷ groups.'] : []),
      ...(lesson.strategy === 'compare-rates' ? ['Use different pack sizes from 2–10 and positive prices. Compare cost ÷ size. Each pack must have a different unit cost. Prefer rates with simple decimals or small fractions.'] : []),
      ...(lesson.strategy === 'cutout-area' ? ['Outer sides are 2–10 tiles. Each missing side must be shorter than its corresponding outer side. The calculation is width × height − missingWidth × missingHeight.'] : []),
      'The engine calculates answers and supplies its own reasoning check. Include no answer fields, grading rules, code, URLs, or additional keys.',
      'Structure and input example:',
      JSON.stringify(lesson, null, 2)
    ].join('\n\n');
  }

  publish(Object.freeze({
    answerLengthLimit, draftSizeLimit, strategies, teaching, parseAnswer, formatRational,
    checkNumber, validateLesson, parseLesson, deriveProblem, problemText, reasoningFor, workedExample, tileCount,
    createSession, apply, evidence, authorPrompt
  }));
})(api => {
  if (typeof module === 'object' && module.exports) module.exports = api;
  else globalThis.LessonEngine = api;
});
