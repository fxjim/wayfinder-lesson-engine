(function runLessonEngine(engine, library, diagrams) {
  'use strict';

  const main = document.querySelector('#main');
  const rail = document.querySelector('#lesson-rail');
  const nav = document.querySelector('#view-nav');
  const lessons = new Map(library.lessons.map(lesson => [lesson.id, lesson]));
  const sessions = new Map(), drafts = new Map(), reasonDrafts = new Map(), visual = new Map(), helpOpen = new Map();
  let selected = library.lessons[0].id;
  let view = 'learn';
  let sample = false;
  let draftCounter = 0;
  let author = { strategy: 'cutout-area', text: '', preview: null, error: '', prompt: '', revision: 0, reading: false };

  function element(tag, attributes = {}, ...children) {
    const node = document.createElement(tag);
    for (const [key, value] of Object.entries(attributes)) {
      if (value === false || value === null || value === undefined) continue;
      if (key === 'class') node.className = value;
      else if (key === 'value') node.value = value;
      else if (key.startsWith('on')) node.addEventListener(key.slice(2), value);
      else node.setAttribute(key, value === true ? '' : value);
    }
    for (const child of children.flat(Infinity)) {
      if (child instanceof Node || typeof child === 'string') node.append(child);
    }
    return node;
  }

  const paragraph = (text, className = '') => element('p', { class: className }, text);
  const button = (text, run, more = {}) => element('button', { type: 'button', class: 'button secondary', onclick: run, ...more }, text);
  const lesson = () => lessons.get(selected);
  const info = () => engine.teaching[lesson().strategy];
  const state = () => sessions.get(selected) ?? engine.createSession(lesson());
  const draftKey = () => selected + ':' + state().phase;
  const stageKey = () => draftKey() + ':' + state()[state().phase].stage;

  function change(action) {
    const next = engine.apply(state(), lesson(), action);
    sessions.set(selected, next);
    return next;
  }

  function focus(id) {
    const node = document.getElementById(id);
    if (node) node.focus({ preventScroll: false });
  }

  function navigate(destination) {
    view = destination;
    sample = false;
    render('page-heading');
  }

  function title(heading, description, label = '') {
    return element('section', { class: 'page-title' },
      label ? paragraph(label, 'category') : null,
      element('h1', { id: 'page-heading', tabindex: '-1' }, heading),
      paragraph(description, 'lede'));
  }

  function renderNavigation() {
    nav.replaceChildren();
    for (const [key, label] of [['learn', 'Practice'], ['caregiver', 'Caregiver'], ['author', 'Author']]) {
      nav.append(button(label, () => navigate(key), {
        id: 'nav-' + key, class: 'nav-button', 'aria-current': view === key ? 'page' : null
      }));
    }

    rail.replaceChildren(element('h2', { class: 'rail-title' }, 'Lessons'));
    const items = element('div', { class: 'rail-items' });
    for (const [key, item] of lessons) {
      const tool = key.startsWith('draft-') ? 'Draft preview' : engine.teaching[item.strategy].label;
      const entry = button('', () => {
        selected = key;
        view = 'learn';
        render('page-heading');
      }, { id: 'lesson-' + key, class: 'lesson-link', 'aria-current': key === selected && view !== 'author' ? 'page' : null });
      entry.replaceChildren(element('span', { class: 'lesson-mark', 'aria-hidden': 'true' }, item.strategy === 'cutout-area' ? '▦' : item.strategy === 'compare-rates' ? '∶' : '÷'),
        element('span', {}, element('strong', {}, item.title), element('small', {}, tool)));
      items.append(entry);
    }
    rail.append(items);
    rail.append(element('p', { class: 'sandbox-note' },
      element('span', { class: 'sandbox-dot', 'aria-hidden': 'true' }),
      'Fictional lessons. This tab keeps the session.'));
  }

  function render(requestedFocus) {
    renderNavigation();
    if (view === 'learn') renderLesson();
    else if (view === 'caregiver') renderCaregiver();
    else renderAuthor();
    if (requestedFocus) focus(requestedFocus);
  }

  function diagramCard() {
    const phase = state().phase;
    const key = draftKey();
    const active = visual.get(key) ?? false;
    const plot = diagrams.draw(lesson(), phase, active);
    return element('section', { class: 'panel diagram-panel', 'aria-labelledby': 'diagram-heading' },
      element('div', { class: 'panel-heading' },
        element('h2', { id: 'diagram-heading', tabindex: '-1' }, 'Diagram'),
        button(plot.toggle, () => {
          visual.set(key, !active);
          if (!active) change({ type: 'diagram' });
          render('diagram-toggle');
        }, { id: 'diagram-toggle', class: 'button thin', 'aria-pressed': active ? 'true' : 'false' })),
      element('div', { class: 'plot' }, plot.chart),
      element('div', { class: 'legend', 'aria-hidden': 'true' },
        plot.legend.map(([swatch, label]) => element('span', {}, element('i', { class: 'swatch ' + swatch }), label))),
      element('p', { class: 'diagram-description', id: 'diagram-description' }, plot.description),
      plot.observation ? paragraph(plot.observation, 'diagram-observation') : null);
  }

  function contextualHelp(round) {
    if (round.stage === 'complete') return null;
    const key = stageKey();
    const opened = helpOpen.get(key) ?? false;
    const events = round.help.filter(event => event.stage === round.stage);
    const labels = ['Give me a clue', 'Show a different example', 'What should I do next?'];
    const descriptions = {
      clue: round.stage === 'reason'
        ? 'Describe an operation that would still work with different numbers. A correct value alone does not explain the operation.'
        : info().clue,
      'next-step': round.stage === 'reason'
        ? 'Consider one option. What does it count or compare? Rule it out if that quantity differs from the one in the question.'
        : info().step
    };

    const area = element('section', { class: 'help', 'aria-labelledby': 'help-button' },
      button(opened ? 'Hide Help' : 'Open Help', () => {
        helpOpen.set(key, !opened);
        render('help-button');
      }, { id: 'help-button', class: 'button text-button', 'aria-expanded': opened ? 'true' : 'false', 'aria-controls': 'help-body' }));
    const body = element('div', { id: 'help-body', hidden: !opened });
    for (const event of events) {
      const index = ['clue', 'example', 'next-step'].indexOf(event.kind);
      const content = event.kind === 'example'
        ? element('ol', { class: 'worked-steps' }, engine.workedExample(lesson()).map(line => element('li', {}, line)))
        : paragraph(descriptions[event.kind]);
      body.append(element('div', { class: 'help-step', id: 'help-' + index, tabindex: '-1' },
        element('h3', {}, ['A first clue', 'A different worked example', 'Your next move'][index]), content));
    }
    if (events.length < labels.length) {
      body.append(button(labels[events.length], () => {
        change({ type: 'help' });
        render('help-' + events.length);
      }, { id: 'next-help', class: 'button secondary next-help' }));
    }
    area.append(body);
    return area;
  }

  function steps(round, phase) {
    const stages = [
      ['Number', round.stage === 'number' ? 'current' : 'done'],
      ['Reasoning', round.stage === 'reason' ? 'current' : round.stage === 'complete' ? 'done' : 'upcoming'],
      ['Fresh check', phase === 'fresh' ? (round.stage === 'complete' ? 'done' : 'current') : 'upcoming']
    ];
    return element('ol', { class: 'stage-list', 'aria-label': 'Lesson progress' }, stages.map(([label, status]) =>
      element('li', { class: status, 'aria-current': status === 'current' && (phase === 'practice' || label === 'Fresh check') ? 'step' : null },
        status === 'done' ? element('span', { 'aria-hidden': 'true' }, '✓') : null, label,
        element('span', { class: 'sr-only' }, status === 'done' ? ' complete' : status === 'upcoming' ? ' upcoming' : ' in progress'))));
  }

  function feedback(round) {
    if (!round.feedback) return null;
    return element('p', { id: 'feedback', tabindex: '-1', class: 'feedback ' + (round.feedback.good ? 'good' : 'retry'), role: 'status' },
      round.feedback.text);
  }

  function numberForm(round, phase) {
    const key = draftKey();
    const input = element('input', {
      id: 'numeric-answer', name: 'quantity', type: 'text', autocomplete: 'off', spellcheck: 'false',
      autocapitalize: 'off', 'aria-describedby': 'entry-note' + (round.feedback ? ' feedback' : ''),
      value: drafts.get(key) ?? '', oninput: event => drafts.set(key, event.target.value)
    });
    return element('form', { class: 'answer-form', onsubmit: event => {
      event.preventDefault();
      const next = change({ type: 'number', value: input.value });
      if (next[phase].stage === 'reason') render('reason-title');
      else render('numeric-answer');
    } },
    element('label', { for: 'numeric-answer' }, 'Your answer'),
    element('div', { class: 'answer-row' },
      element('div', { class: 'input-wrap' }, input, element('span', { class: 'units', 'aria-hidden': 'true' }, info().unit)),
      element('button', { type: 'submit', class: 'button primary' }, 'Check')),
    element('p', { id: 'entry-note', class: 'field-note' },
      'Enter a decimal, fraction, or mixed number. Use ' + (info().unit === 'L' ? 'liters' : info().unit) + ' and leave the units out.'));
  }

  function reasonForm(round, phase) {
    const reasoning = engine.reasoningFor(lesson(), phase);
    const key = draftKey();
    const selectedReason = reasonDrafts.get(key) ?? round.reasons.at(-1)?.key;
    const fieldset = element('fieldset', {},
      element('legend', { id: 'reason-title', tabindex: '-1' }, reasoning.question));
    for (const option of reasoning.options) {
      fieldset.append(element('label', { class: 'reason-option' },
        element('input', { type: 'radio', name: 'reason', value: option.key, required: true, checked: selectedReason === option.key,
          onchange: () => reasonDrafts.set(key, option.key) }),
        element('span', {}, option.text)));
    }
    return element('form', { class: 'answer-form reason-form', onsubmit: event => {
      event.preventDefault();
      const key = new FormData(event.currentTarget).get('reason');
      const next = change({ type: 'reason', key });
      render(next[phase].stage === 'complete' ? 'completion-title' : 'feedback');
    } }, fieldset, element('button', { type: 'submit', class: 'button primary' }, 'Check reasoning'));
  }

  function completePanel(phase) {
    return element('section', { class: 'complete-block' },
      element('h3', { id: 'completion-title', tabindex: '-1' }, phase === 'practice' ? 'Number and reasoning checked' : 'Fresh check complete'),
      paragraph(phase === 'practice' ? 'Try the same skill with a new set of values.' : 'The caregiver view keeps the two rounds separate.'),
      phase === 'practice' ? button('Start the fresh check', () => {
        change({ type: 'start-fresh' });
        render('page-heading');
      }, { class: 'button primary' }) : null,
      button('Open caregiver view', () => navigate('caregiver'), { class: 'button secondary' }));
  }

  function reset() {
    change({ type: 'reset' });
    for (const map of [drafts, reasonDrafts, visual, helpOpen]) {
      for (const key of map.keys()) if (key.startsWith(selected + ':')) map.delete(key);
    }
    render('page-heading');
  }

  function renderLesson() {
    const current = state(), phase = current.phase, round = current[phase];
    let front;
    if (round.stage === 'number') front = numberForm(round, phase);
    else if (round.stage === 'reason') front = reasonForm(round, phase);
    else front = completePanel(phase);

    main.replaceChildren(
      title(lesson().title, lesson().story, phase === 'practice' ? info().label : 'Fresh check'),
      steps(round, phase),
      element('div', { class: 'lesson-grid' },
        element('section', { class: 'panel question-panel', 'aria-labelledby': 'question-heading' },
          element('div', { class: 'panel-heading' },
            element('h2', { id: 'question-heading' }, phase === 'fresh' ? 'Try new values' : 'Your task'),
            button('See diagram', () => focus('diagram-heading'), { class: 'button text-button mobile-diagram' })),
          paragraph(engine.problemText(lesson(), phase), 'problem'),
          ...(round.stage === 'number' ? [front, feedback(round)] : [feedback(round), front]),
          contextualHelp(round)),
        diagramCard()),
      element('div', { class: 'lesson-footer' }, paragraph(info().objective),
        button('Reset this lesson', reset, { class: 'button text-button', id: 'reset-lesson' })));
  }

  function sampleRun() {
    const example = library.lessons[0];
    const records = [
      { type: 'number', value: '1.44' }, { type: 'help' }, { type: 'help' },
      { type: 'number', value: '11/10' }, { type: 'reason', key: 'reserve' }, { type: 'reason', key: 'remainder' }
    ];
    return { item: example, session: records.reduce((run, action) => engine.apply(run, example, action), engine.createSession(example)) };
  }

  const helpLabels = { clue: 'Clue opened', example: 'Different worked example opened', 'next-step': 'Next move opened' };

  function attemptTile(label, value, emptyText, detail) {
    return element('div', { class: 'attempt' },
      element('h4', {}, label),
      value ? paragraph(value, 'attempt-value') : null,
      paragraph(value ? detail : emptyText, 'attempt-detail'));
  }

  function evidenceRound(item, run, phase) {
    const data = engine.evidence(run, phase), isFresh = phase === 'fresh';
    if (isFresh && run.phase !== 'fresh') {
      return element('section', { class: 'panel evidence-card empty-card' },
        element('h2', {}, 'Fresh check'),
        paragraph('No fresh check has opened for this run.'));
    }
    const options = engine.reasoningFor(item, phase).options;
    const reasonText = attempt => options.find(option => option.key === attempt?.key)?.text;
    const numberStatus = attempt => attempt?.outcome === 'correct' ? 'Exact value' : 'Different value';
    const reasonStatus = attempt => attempt?.correct ? 'Matches the intended method' : 'Different method selected';
    let timing = 'No valid number checked yet.';
    if (data.numbers.first) {
      timing = (data.helpBeforeFirstNumber ? 'Guidance opened before the first number check.' : 'No clue or worked guidance opened before the first number check.') + ' ' +
        (data.diagramBeforeFirstNumber ? 'The diagram control was used before it.' : 'The diagram control was not used before it.');
      const guidanceBetween = data.help.some(event => event.stage === 'number' &&
        data.numbers.first.sequence < event.sequence && event.sequence < data.numbers.latest.sequence);
      if (guidanceBetween) timing += ' Number guidance opened between the first and latest checks.';
    }
    const followup = data.reasons.first
      ? (data.reasonHelpBeforeFirstReason ? 'Reasoning Help opened before the first reasoning check.' : 'No reasoning guidance opened before the first reasoning check.')
      : 'No reasoning option checked yet.';
    const helpItems = data.help.map(event => {
      const first = event.stage === 'number' ? data.numbers.first : data.reasons.first;
      return element('li', {}, helpLabels[event.kind] + ' · ' + (event.stage === 'number' ? 'Number' : 'Reasoning') +
        (first ? event.sequence < first.sequence ? ', before first check' : ', after first check' : ', before any check'));
    });
    return element('section', { class: 'panel evidence-card' },
      element('div', { class: 'panel-heading evidence-title' },
        element('h2', {}, isFresh ? 'Fresh check' : 'Practice'),
        element('span', { class: 'status-tag' }, data.completed ? 'Both checks complete' : 'In progress')),
      element('h3', {}, 'Number'),
      element('div', { class: 'evidence-pair' },
        attemptTile('First valid check', data.numbers.first?.value, 'No valid number checked.', numberStatus(data.numbers.first)),
        attemptTile('Latest valid check', data.numbers.latest?.value, 'No valid number checked.', numberStatus(data.numbers.latest))),
      paragraph(data.numbers.count + (data.numbers.count === 1 ? ' number check' : ' number checks') + ' · ' +
        data.invalidCount + (data.invalidCount === 1 ? ' format correction' : ' format corrections'), 'field-note'),
      paragraph(timing, 'timing'),
      element('h3', {}, 'Reasoning'),
      element('div', { class: 'evidence-pair' },
        attemptTile('First reasoning check', reasonText(data.reasons.first), 'No reasoning option checked.', reasonStatus(data.reasons.first)),
        attemptTile('Latest reasoning check', reasonText(data.reasons.latest), 'No reasoning option checked.', reasonStatus(data.reasons.latest))),
      paragraph(followup, 'timing'),
      helpItems.length ? element('details', { class: 'evidence-details' },
        element('summary', {}, 'Help opened (' + helpItems.length + ')'), element('ol', {}, helpItems)) : null);
  }

  function renderCaregiver() {
    const { item, session } = sample ? sampleRun() : { item: lesson(), session: state() };
    main.replaceChildren(
      title('Caregiver view', sample ? 'Sample evidence · Water for five' : 'This tab’s practice · ' + item.title),
      element('div', { class: 'evidence-toolbar' },
        button(sample ? 'Show this tab’s practice' : 'See a sample record', () => {
          sample = !sample;
          render('page-heading');
        }, { class: 'button secondary' }),
        button('Return to practice', () => navigate('learn'), { class: 'button text-button' })),
      element('div', { class: 'evidence-layout' },
        evidenceRound(item, session, 'practice'),
        element('div', { class: 'evidence-side' },
          evidenceRound(item, session, 'fresh'),
          element('section', { class: 'panel next-conversation' }, element('h2', {}, 'What to ask next'),
            paragraph(engine.teaching[item.strategy].followup),
            paragraph('The record shows checks and in-app Help in this tab. A selected option cannot establish understanding or support received elsewhere.', 'field-note')))));
  }

  function exportText(text) {
    const url = URL.createObjectURL(new Blob([text], { type: 'text/plain;charset=utf-8' }));
    const link = element('a', { href: url, download: 'wayfinder-author-prompt.txt' });
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function setAuthorText(text) {
    author = { ...author, text, preview: null, error: '', reading: false, revision: author.revision + 1 };
  }

  function clearPreview(message) {
    if (!author.preview) return;
    author = { ...author, preview: null };
    document.getElementById('draft-preview')?.remove();
    const status = document.getElementById('draft-status');
    if (status) status.textContent = message;
  }

  function renderAuthor() {
    const strategy = element('select', { id: 'author-strategy', onchange: event => {
      author = { ...author, strategy: event.target.value, prompt: '' };
      render('author-strategy');
    } }, engine.strategies.map(key => element('option', {
      value: key, selected: author.strategy === key
    }, engine.teaching[key].label)));
    const editor = element('textarea', {
      id: 'draft-json', rows: '13', spellcheck: 'false', autocomplete: 'off', 'aria-describedby': 'draft-guidance',
      oninput: event => {
        const pending = author.reading || author.error;
        clearPreview('Draft edited. Preview the new text before playing.');
        setAuthorText(event.target.value);
        if (pending) {
          const status = document.getElementById('draft-status');
          status.className = 'field-note';
          status.textContent = 'Draft edited. Preview the new text before playing.';
          document.getElementById('preview-button').disabled = false;
        }
      }
    });
    editor.value = author.text;
    const file = element('input', { type: 'file', id: 'draft-file', accept: '.json,application/json', onchange: async event => {
      const selectedFile = event.target.files[0];
      if (!selectedFile) return;
      event.target.value = '';
      clearPreview('Opening a new file. Preview it before playing.');
      const revision = ++author.revision;
      author.reading = true;
      author.error = '';
      document.getElementById('preview-button').disabled = true;
      const status = document.getElementById('draft-status');
      status.className = 'field-note';
      status.textContent = 'Opening the JSON file…';
      try {
        if (selectedFile.size > engine.draftSizeLimit * 4) throw new Error('This file is too large for a lesson draft.');
        const text = await selectedFile.text();
        if (revision !== author.revision) return;
        if (text.length > engine.draftSizeLimit) throw new Error('This file exceeds the lesson draft limit.');
        setAuthorText(text);
        if (view === 'author') render('draft-json');
      } catch (error) {
        if (revision !== author.revision) return;
        author = { ...author, reading: false, error: error instanceof TypeError ? 'The file could not be opened.' : error.message };
        if (view === 'author') render('draft-status');
      }
    } });

    const form = element('form', { onsubmit: event => {
      event.preventDefault();
      if (author.reading) return;
      try {
        author = { ...author, preview: engine.parseLesson(author.text), error: '' };
        render('preview-heading');
      } catch (error) {
        author = { ...author, preview: null, error: error.message };
        render('draft-status');
      }
    } },
    element('label', { for: 'draft-json' }, 'Lesson JSON'),
    element('p', { id: 'draft-guidance', class: 'field-note' }, 'Use fictional text and values. The engine calculates the answers from your data.'),
    editor,
    element('div', { class: 'author-actions' },
      element('button', { id: 'preview-button', type: 'submit', class: 'button primary', disabled: author.reading }, 'Preview draft'),
      element('label', { for: 'draft-file', class: 'file-label' }, 'Or open a JSON file'), file),
    element('p', { id: 'draft-status', tabindex: '-1', class: author.error ? 'feedback retry' : 'field-note', role: 'status' }, author.reading ? 'Opening the JSON file…' : author.error));

    const actions = element('section', { class: 'panel author-tools' },
      element('h2', {}, 'Drafting tools'),
      element('label', { for: 'author-strategy' }, 'Lesson strategy'), strategy,
      button('Make an authoring prompt', () => {
        author = { ...author, prompt: engine.authorPrompt(library.drafts[author.strategy]) };
        render('prompt-heading');
      }),
      button('Load example JSON', () => {
        setAuthorText(JSON.stringify(library.drafts[author.strategy], null, 2));
        render('draft-json');
      }),
      paragraph('Export a prompt to use with an AI tool of your choice. This app works locally and sends no requests.', 'field-note'));

    const prompt = author.prompt ? element('section', { class: 'panel author-prompt' },
      element('h2', { id: 'prompt-heading', tabindex: '-1' }, 'Portable prompt'),
      element('label', { for: 'prompt-text' }, 'Copy or download the prompt'),
      element('textarea', { id: 'prompt-text', rows: '9', readonly: true, value: author.prompt }),
      button('Download prompt', () => exportText(author.prompt), { class: 'button secondary' })) : null;

    const draft = author.preview;
    const preview = draft ? element('section', { id: 'draft-preview', class: 'panel draft-preview' },
      element('h2', { id: 'preview-heading', tabindex: '-1' }, draft.title),
      paragraph(draft.story),
      element('h3', {}, 'Practice'),
      paragraph(engine.problemText(draft, 'practice')),
      element('h3', {}, 'Fresh check'),
      paragraph(engine.problemText(draft, 'fresh')),
      element('details', { class: 'evidence-details' },
        element('summary', {}, 'Read the worked example'),
        element('ol', { class: 'worked-steps' }, engine.workedExample(draft).map(line => element('li', {}, line)))),
      button('Play this draft', () => {
        // Revalidate the exact current editor content. Each played draft is a
        // separate, temporary session and cannot replace a library lesson.
        const checked = engine.parseLesson(author.text);
        selected = 'draft-' + ++draftCounter;
        lessons.set(selected, checked);
        navigate('learn');
      }, { class: 'button primary' })) : null;

    const panels = [
      title('Author a lesson', 'Build a fictional lesson from structured values, preview it, and try it in this tab.'),
      element('div', { class: 'author-layout' }, element('section', { class: 'panel author-editor' }, element('h2', {}, 'Draft editor'), form),
        element('div', { class: 'author-side' }, actions, prompt))
    ];
    if (preview) panels.push(preview);
    main.replaceChildren(...panels);
  }

  render();
})(globalThis.LessonEngine, globalThis.LessonLibrary, globalThis.LessonDiagrams);
