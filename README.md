# Wayfinder Lesson Engine

An offline arithmetic lesson runner with exact checking, adaptive clues, a different worked example, and a separate reasoning check. The included lessons and caregiver sample are fictional.

## Open and explore

Open `index.html` in a current browser. Everything runs in the tab. Node.js 22 or later can run the tests with `node --test`. No installation or build step is required.

1. Open **Water for five**. Check `1.44` to see the feedback for sharing the starting amount. Request a clue or a different example. Check `11/10`, complete the reasoning question, and try the fresh check.
2. Open **When numbers match**. The reserve and correct share both happen to be `1.2`. Check `6/5` and then select the reasoning option that copies the reserve. The value passes and the reasoning needs another try.
3. Compare seed prices per item and split a tile grid into rectangles. Each diagram has a keyboard-operable control and a written reading with the same given measurements.
4. Open **Caregiver**. Compare the first and latest valid numbers and reasoning selections. Open the sample record if your current lesson has no checks yet.
5. Open **Author**. Make a portable prompt, load example JSON, preview it, and play it as a temporary lesson. You can also open [the gallery mosaic example](examples/gallery-mosaic.json) from the editor. See [the lesson format](docs/LESSON-FORMAT.md).

## Use the engine in code

The library is dependency-free CommonJS in Node and is exposed as `LessonEngine` in the browser. Lesson definitions are data and the same checker drives both environments.

```js
const engine = require('./lib/engine.js');
const { lessons } = require('./lib/lessons.js');

const lesson = lessons.find(item => item.id === 'when-numbers-match');
let run = engine.createSession(lesson);

run = engine.apply(run, lesson, { type: 'number', value: '6/5' });
run = engine.apply(run, lesson, { type: 'reason', key: 'reserve' });

console.log(engine.evidence(run, 'practice').numbers.first.outcome); // correct
console.log(engine.evidence(run, 'practice').reasons.first.correct); // false
```

Use `parseLesson(jsonText)` or `validateLesson(plainObject)` at an import boundary. `checkNumber(lesson, phase, value)` gives the numeric outcome without changing a session. `reasoningFor(lesson, phase)` supplies the options for a host's own presentation. `apply` returns the next session for `number`, `reason`, `help`, `diagram`, `start-fresh`, or `reset`. `evidence` provides first/latest records, counts and the order of opened guidance. Answers and help stay separate by phase. See [the format and action notes](docs/LESSON-FORMAT.md).

## Design and limits

- Decimal strings, simple fractions and mixed numbers are compared by exact rational arithmetic. The number field expects a quantity in the stated unit. Format corrections stay separate from valid attempts.
- A likely wrong-number match selects a clue. Ambiguous matches get general feedback. The software checks the number before drawing any conclusion about the selected method.
- The neutral diagram and optional interactive diagram control are distinct from opened guidance. A new item is a fresh check within this session. The record describes interactions in the tab and leaves outside help and lasting understanding unknown.
- There are no accounts, network calls, cookies, browser storage, databases, or telemetry. Refreshing closes the session. Reset clears the selected lesson's entries and progress. The optional prompt download is a user-initiated local text file.
- Drafts can supply fictional prose and numeric parameters for the three supported strategies. The engine derives keys and uses its own trusted controls. Local lesson definitions and scoring rules are inspectable. Authors should review the context and all three problems before sharing their own draft.

[MIT license](LICENSE)
