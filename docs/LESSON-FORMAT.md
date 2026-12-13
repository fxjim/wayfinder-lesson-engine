# Lesson format, version 1

Choose a strategy in **Author** and use **Load example JSON** for a complete starting point. **Make an authoring prompt** builds a portable instruction and JSON example. Copy its text or download it. A separate AI tool is optional. Paste a draft as one JSON document or open a local JSON file. Preview it before choosing **Play this draft**.

## Common fields

| Field | Form |
| --- | --- |
| `version` | JSON number `1` |
| `fictional` | JSON boolean `true`. The author confirms the context is fictional. |
| `id` | Three to 35 lowercase letters and hyphens, starting with a letter. Draft playback allocates a temporary separate entry even if an id matches a built-in lesson. |
| `title` | Plain fictional text up to 54 characters |
| `story` | Plain fictional text up to 230 characters. The engine prints the measured values and question separately. |
| `strategy` | One strategy from the table below |
| `practice` | Inputs for the initial task |
| `worked` | Different inputs used in Help |
| `fresh` | Inputs for the optional follow-up after both initial checks pass |

The three number answers must be different. A draft has only these fields, no custom keys or executable content. Text fields reject markup, URLs, contact-like strings, control characters and digits. These checks are heuristics. The author is responsible for keeping stories fictional and excluding personal information. Accepted text is displayed as text only. The editor accepts up to 16,000 characters.

## Strategy fields

| Strategy | Required parameters | What the engine checks |
| --- | --- | --- |
| `reserve-share` | `total` and `reserve` are positive decimal strings with up to two decimal places. `reserve` is less than `total`. `groups` is an integer from 2 to 10. | Subtract the reserve and divide the remainder among equal cups. Answer in liters per cup. |
| `compare-rates` | `firstCost` and `secondCost` are positive decimal strings with up to two decimal places. `firstSize` and `secondSize` are different integers from 2 to 10. The rates differ. | Divide each price by its item count and choose the smaller price per item. Answer in dollars per item. |
| `cutout-area` | `width` and `height` are integers from 2 to 10. `missingWidth` and `missingHeight` are positive integers less than their corresponding outer dimensions. | Subtract the missing rectangular area from the full rectangular area. Answer in square tiles. |

A decimal input value such as `"7.20"` stays a string in the definition. The checker can accept `1.2`, `1.20`, `6/5`, `12/10`, or `1 1/5` for the same quantity. Non-terminating results accept an exact fraction. Learner inputs are limited to 24 characters. Exponents, expressions and unit suffixes are format errors.

## Session actions

| Action | Extra fields | Effect |
| --- | --- | --- |
| `number` | `value` string | Checks the quantity during the number stage. A valid exact match opens reasoning. |
| `reason` | `key` from `reasoningFor` | Checks the selected method after a correct number. |
| `help` | — | Reveals the next available guidance for the current stage and records its sequence. |
| `diagram` | — | Records first use of the diagram control for the round. |
| `start-fresh` | — | Opens the new task after both initial checks pass. |
| `reset` | — | Returns an empty session for the same lesson. |

The engine preserves the answer checked first, the latest answer, and Help recorded before and after them. Opening the Help menu alone reveals no clue. Invalid numbers increase a separate format-correction count without retaining the typed text. The author UI validates before preview and again before play. The played draft and built-in lessons have separate session records. A tab refresh discards both.
