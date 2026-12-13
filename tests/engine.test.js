'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const engine = require('../lib/engine.js');
const { lessons, drafts } = require('../lib/lessons.js');
const [original, collision, rates, tiles] = lessons;

for (const value of ['1.1', '+1.1', '1.10', '11/10', '22/20', ' 11 / 10 ', '1 1/10', '+1 1 / 10', '2.2/2']) {
  test('original reserve accepts ' + JSON.stringify(value), () => {
    assert.deepEqual(engine.checkNumber(original, 'practice', value), { valid: true, outcome: 'correct' });
  });
}

const originalMistakes = {
  '1.44': 'shared-all', '36/25': 'shared-all',
  '1.7': 'copied-reserve', '17/10': 'copied-reserve',
  '5.5': 'entered-subtotal', '5 1/2': 'entered-subtotal',
  '-1.1': 'incorrect', '-11/10': 'incorrect', '-1 1/10': 'incorrect', '-0 1/10': 'incorrect',
  '0': 'incorrect', '1.1000000000000001': 'incorrect',
  '1.2': 'incorrect', '6/5': 'incorrect', '1': 'incorrect'
};
for (const [value, outcome] of Object.entries(originalMistakes)) {
  test('original reserve responds to ' + JSON.stringify(value), () => {
    const session = engine.apply(engine.createSession(original), original, { type: 'number', value });
    assert.equal(session.practice.numbers[0].outcome, outcome);
    assert.equal(session.practice.numbers.length, 1);
    assert.equal(session.practice.stage, 'number');
  });
}

const limit = engine.answerLengthLimit;
const invalid = [
  ['', 'blank'], ['   ', 'blank'], ['one', 'malformed'], ['1.1 L', 'malformed'],
  ['1..1', 'malformed'], ['11/10/1', 'malformed'], ['1e0', 'malformed'],
  ['+ 1.1', 'malformed'], ['1/0', 'zero-denominator'], ['1 1/0', 'zero-denominator'],
  ['1.1'.padEnd(limit, '0') + '1', 'too-long'], ['1.1'.padEnd(limit + 1, '0'), 'too-long']
];

for (const [value, outcome] of invalid) {
  test('original reserve separates invalid ' + JSON.stringify(value), () => {
    let session = engine.apply(engine.createSession(original), original, { type: 'number', value: '1.44' });
    assert.equal(engine.parseAnswer(value).kind, outcome);
    session = engine.apply(session, original, { type: 'number', value });
    assert.equal(session.practice.numbers.length, 1);
    assert.equal(session.practice.numbers[0].value, '1.44');
    assert.equal(session.practice.invalidCount, 1);
  });
}

test('accepts an exact quantity at the input limit', () => {
  assert.equal(engine.checkNumber(original, 'practice', '1.1'.padEnd(limit, '0')).outcome, 'correct');
});

test('keeps only the two valid mistakes when a correction includes a format error', () => {
  const values = ['1.44', '11/', '1.7', '11/10'];
  const session = values.reduce((run, value) => engine.apply(run, original, { type: 'number', value }),
    engine.createSession(original));
  assert.deepEqual(session.practice.numbers.map(item => item.outcome), ['shared-all', 'copied-reserve', 'correct']);
  assert.equal(session.practice.invalidCount, 1);
  assert.equal(session.practice.stage, 'reason');
});

test('collision value passes before diagnosis in every equivalent notation and still needs a separate method', () => {
  const values = ['1.2', '+1.20', '6/5', '12/10', '3.6/3', '1 1/5'];
  for (const value of values) {
    let session = engine.apply(engine.createSession(collision), collision, { type: 'number', value });
    assert.equal(session.practice.numbers[0].outcome, 'correct');
    assert.equal(session.practice.stage, 'reason');
    session = engine.apply(session, collision, { type: 'reason', key: 'reserve' });
    assert.equal(session.practice.reasons[0].correct, false);
    assert.equal(session.practice.stage, 'reason');
  }
});

test('a numeric collision among multiple wrong methods receives a general clue', () => {
  const example = engine.validateLesson({ ...original, practice: { total: '8', reserve: '2', groups: 4 } });
  assert.equal(engine.checkNumber(example, 'practice', '2').outcome, 'incorrect');
});

test('checks actual unit prices and area results for every shipped practice and fresh item', () => {
  for (const [item, expected] of [[original, ['1.1', '1.8']], [collision, ['1.2', '1.4']],
    [rates, ['7/10', '4/5']], [tiles, ['18', '29']]]) {
    for (const [index, phase] of ['practice', 'fresh'].entries()) {
      assert.equal(engine.checkNumber(item, phase, expected[index]).outcome, 'correct');
      assert.notEqual(engine.checkNumber(item, phase, expected[1 - index]).outcome, 'correct');
    }
  }
  assert.equal(engine.checkNumber(rates, 'practice', '.75').outcome, 'higher-rate');
  assert.equal(engine.checkNumber(rates, 'practice', '3').outcome, 'pack-total');
  assert.equal(engine.checkNumber(tiles, 'practice', '24').outcome, 'full-area');
  assert.equal(engine.checkNumber(tiles, 'practice', '6').outcome, 'cutout-only');
});

test('repeating amounts require exact fractions and a small remainder remains a valid problem', () => {
  const thirds = engine.validateLesson({ ...original, practice: { total: '4', reserve: '3', groups: 3 } });
  assert.equal(engine.checkNumber(thirds, 'practice', '1/3').outcome, 'correct');
  assert.equal(engine.checkNumber(thirds, 'practice', '.33333333333333333').outcome, 'incorrect');
  assert.equal(engine.formatRational(engine.deriveProblem(thirds.strategy, thirds.practice).correct), '1/3');
  assert.equal(engine.formatRational({ n: -3n, d: 4n }), '-0.75');
});

test('independent check, diagram use, guidance and correction stay separately sequenced', () => {
  const actions = [
    { type: 'start-fresh' }, { type: 'reason', key: 'remainder' },
    { type: 'diagram' }, { type: 'number', value: '1.44' },
    { type: 'help' }, { type: 'help' }, { type: 'help' }, { type: 'help' },
    { type: 'number', value: '11/10' }, { type: 'reason', key: 'reserve' },
    { type: 'help' }, { type: 'reason', key: 'remainder' }, { type: 'start-fresh' }
  ];
  let session = actions.reduce((run, action) => engine.apply(run, original, action), engine.createSession(original));
  const earlier = engine.evidence(session, 'practice');
  assert.deepEqual(earlier.numbers, {
    first: { value: '1.44', outcome: 'shared-all', sequence: 2 },
    latest: { value: '11/10', outcome: 'correct', sequence: 6 }, count: 2
  });
  assert.equal(earlier.diagramBeforeFirstNumber, true);
  assert.equal(earlier.helpBeforeFirstNumber, false);
  assert.equal(earlier.helpBeforeFirstReason, true);
  assert.equal(earlier.reasonHelpBeforeFirstReason, false);
  assert.deepEqual(earlier.help.map(item => item.kind), ['clue', 'example', 'next-step', 'clue']);
  assert.equal(earlier.reasons.first.correct, false);
  assert.equal(earlier.reasons.latest.correct, true);
  assert.equal(session.phase, 'fresh');
  assert.equal(engine.evidence(session, 'fresh').numbers.first, null);
  session = engine.apply(session, original, { type: 'help' });
  session = engine.apply(session, original, { type: 'number', value: '1.8' });
  session = engine.apply(session, original, { type: 'reason', key: 'left' });
  assert.equal(engine.evidence(session, 'fresh').helpBeforeFirstNumber, true);
  assert.deepEqual(engine.evidence(session, 'practice'), earlier);
  assert.deepEqual(engine.apply(session, original, { type: 'reset' }), engine.createSession(original));
});

test('fresh reasoning is specific to the new item', () => {
  for (const item of lessons) {
    const first = engine.reasoningFor(item, 'practice');
    const fresh = engine.reasoningFor(item, 'fresh');
    assert.notEqual(fresh.question, first.question);
    assert(fresh.options.some(option => option.key === fresh.answer));
    assert.notDeepEqual(fresh.options, first.options);
  }
});

test('published example is a valid standalone draft and export is portable text', () => {
  const text = readFileSync(join(__dirname, '../examples/gallery-mosaic.json'), 'utf8');
  const draft = engine.parseLesson(text);
  assert.deepEqual(draft, drafts['cutout-area']);
  assert(Object.isFrozen(draft.practice));
  assert.equal(engine.checkNumber(draft, 'fresh', '21').outcome, 'correct');
  const prompt = engine.authorPrompt(draft);
  assert(prompt.includes('entirely fictional'));
  assert(prompt.includes('The engine calculates answers'));
  assert.deepEqual(engine.parseLesson(prompt.split('Structure and input example:\n\n')[1]), draft);
});

const rejected = [
  [null, /JSON object/],
  [{ ...original, version: 2 }, /version/],
  [{ ...original, fictional: false }, /fictional/],
  [{ ...original, id: 'Wrong#slug' }, /id/],
  [{ ...original, title: '<strong>Story</strong>' }, /markup/],
  [{ ...original, story: 'A hidden\u202E fragment' }, /hidden controls/],
  [{ ...original, story: 'Send an address at me@somewhere' }, /contact details/],
  [{ ...original, story: 'Read more at ' + 'https:' + '//placeholder' }, /links/],
  [{ ...original, story: 'A crew of 98 people' }, /digits/],
  [{ ...original, strategy: 'arbitrary-operation' }, /strategy/],
  [{ ...original, scorer: 'custom' }, /exactly these fields/],
  [{ ...original, practice: { ...original.practice, total: 7.2 } }, /decimal string/],
  [{ ...original, practice: { ...original.practice, total: '0.009' } }, /decimal string/],
  [{ ...original, practice: { ...original.practice, groups: 11 } }, /whole number/],
  [{ ...original, practice: { ...original.practice, reserve: '7.2' } }, /less than/],
  [{ ...original, worked: { ...original.practice } }, /different answers/],
  [{ ...rates, practice: { firstCost: '4', secondCost: '4', firstSize: 4, secondSize: 4 } }, /different sizes/],
  [{ ...rates, practice: { firstCost: '4', secondCost: '6', firstSize: 4, secondSize: 6 } }, /different costs/],
  [{ ...tiles, practice: { ...tiles.practice, missingWidth: tiles.practice.width } }, /whole number/]
];

for (const [value, error] of rejected) {
  test('draft rejects invalid value ' + error, () => assert.throws(() => engine.validateLesson(value), error));
}

test('draft rejects malformed, oversized, extra-key and inherited data without evaluating it', () => {
  assert.throws(() => engine.parseLesson('{ Nope'), /valid JSON/);
  assert.throws(() => engine.parseLesson(' '.repeat(engine.draftSizeLimit + 1)), /at most/);
  const extra = JSON.stringify(original).slice(0, -1) + ',"__proto__":{"injected":true}}';
  assert.throws(() => engine.parseLesson(extra), /exactly these fields/);
  assert.equal({}.injected, undefined);
  assert.throws(() => engine.validateLesson(Object.create(original)), /JSON object/);
  const getter = { ...original };
  Object.defineProperty(getter, 'title', { enumerable: true, get() { throw new Error('executed'); } });
  assert.throws(() => engine.validateLesson(getter), /plain JSON values/);
});

test('the lower unit price transfers from Pack A in practice to Pack B in the fresh check', () => {
  assert.equal(engine.deriveProblem(rates.strategy, rates.practice).firstIsCheaper, true);
  assert.equal(engine.deriveProblem(rates.strategy, rates.fresh).firstIsCheaper, false);
  assert.equal(engine.checkNumber(rates, 'fresh', '4/5').outcome, 'correct');
  assert.equal(engine.checkNumber(rates, 'fresh', '81/100').outcome, 'higher-rate');
});

test('prose guards common disguised links and invisible controls and permits ordinary punctuation', () => {
  for (const story of ['An invisible\u200B separator', 'A nonprinting\u034F joiner',
    'See placeholder' + '.invalid for details.', 'See placeholder' + '\uFF0Eexample for details.',
    'A quantity shown as Ⅳ']) {
    assert.throws(() => engine.validateLesson({ ...original, story }), /fictional prose/);
  }
  const harmless = 'A print shop’s display opens. The crew moves its tools.';
  assert.equal(engine.validateLesson({ ...original, story: harmless }).story, harmless);
});

test('different tile examples use singular units for a one-tile corner', () => {
  const mosaic = drafts['cutout-area'];
  assert.match(engine.problemText(mosaic, 'fresh'), /1 tile by 3 tiles/);
  const example = engine.validateLesson({ ...mosaic, worked: { width: 4, height: 3, missingWidth: 1, missingHeight: 1 } });
  assert.match(engine.workedExample(example)[1], /covers 1 square\./);
});
