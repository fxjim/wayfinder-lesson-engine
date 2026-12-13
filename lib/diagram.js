(function makeDiagrams(engine) {
  'use strict';

  const NS = 'http://www.w3.org/2000/svg';

  function svg(tag, attributes, text) {
    const node = document.createElementNS(NS, tag);
    for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, String(value));
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function figure(title, viewBox) {
    const chart = svg('svg', { viewBox, role: 'img', 'aria-labelledby': 'diagram-title', 'aria-describedby': 'diagram-description' });
    chart.append(svg('title', { id: 'diagram-title' }, title));
    return chart;
  }

  function reserve(v, active) {
    const chart = figure('Starting supply and equal cups', '0 0 440 184');
    const reserveWidth = 384 * Number(v.reserve) / Number(v.total);
    chart.append(
      svg('text', { x: 28, y: 25, class: 'plot-label' }, 'Starting supply · ' + v.total + ' L'),
      svg('rect', { x: 28, y: 39, width: 384, height: 27, rx: 7, class: 'plot-water' }),
      svg('clipPath', { id: 'water-bar' })
    );
    chart.querySelector('clipPath').append(svg('rect', { x: 28, y: 39, width: 384, height: 27, rx: 7 }));
    chart.append(
      svg('rect', { x: 28, y: 39, width: reserveWidth, height: 27, class: 'plot-reserve', 'clip-path': 'url(#water-bar)' }),
      svg('line', { x1: 28 + reserveWidth, x2: 28 + reserveWidth, y1: 39, y2: 66, class: 'plot-boundary' }),
      svg('text', { x: 28, y: 98, class: 'plot-label' }, v.groups + ' equal cups')
    );

    const cell = 384 / v.groups;
    for (let index = 0; index < v.groups; index++) {
      const center = 28 + cell * (index + 0.5), width = Math.min(45, cell - 8);
      chart.append(svg('path', {
        d: 'M ' + (center - width / 2) + ' 112 L ' + (center + width / 2) + ' 112 L ' +
          (center + width * 0.36) + ' 155 L ' + (center - width * 0.36) + ' 155 Z',
        class: active ? 'plot-cup plot-cup-active' : 'plot-cup'
      }), svg('text', { x: center, y: 174, 'text-anchor': 'middle', class: 'plot-small' }, String(index + 1)));
    }
    return {
      chart,
      toggle: 'Highlight the equal groups',
      description: v.total + ' L in the starting supply. ' + v.reserve + ' L stays in reserve. The remaining supply goes into ' +
        v.groups + ' cups, with the same amount in each.',
      observation: active ? 'The cups highlight the equal groups. The reserved strip stays separate.' : '',
      legend: [['reserve', v.reserve + ' L reserve'], ['water', 'Supply for the cups']]
    };
  }

  function rates(v, active) {
    const chart = figure('Two packs with different item counts and prices', '0 0 440 170');
    const groups = [
      { title: 'Pack A', size: v.firstSize, cost: v.firstCost },
      { title: 'Pack B', size: v.secondSize, cost: v.secondCost }
    ];
    groups.forEach(({ title, size, cost }, index) => {
      const y = 17 + 75 * index;
      chart.append(
        svg('text', { x: 24, y: y + 14, class: 'plot-label' }, title + ' · ' + size + ' items'),
        svg('text', { x: 416, y: y + 14, 'text-anchor': 'end', class: 'plot-label' }, '$' + cost + ' total')
      );
      for (let item = 0; item < size; item++) {
        const x = 24 + 39 * item, classes = item === 0 && active ? 'plot-seed plot-seed-active' : 'plot-seed';
        chart.append(
          svg('rect', { x, y: y + 26, width: 30, height: 30, rx: 4, class: classes }),
          svg('path', { d: 'M ' + (x + 10) + ' ' + (y + 44) +
            ' q 0 -9 10 -10 q 1 10 -10 10 z', class: 'plot-seed-mark' })
        );
      }
    });
    return {
      chart,
      toggle: 'Highlight one item per pack',
      description: 'Pack A contains ' + v.firstSize + ' items and costs $' + v.firstCost +
        '. Pack B contains ' + v.secondSize + ' items and costs $' + v.secondCost + '.',
      observation: active ? 'Each highlighted square is one item. Compare what that single item would cost from each pack.' : '',
      legend: [['water', 'One item']]
    };
  }

  function area(v, active) {
    const cell = 21, gridWidth = v.width * cell, gridHeight = v.height * cell;
    const x = 16, y = 28;
    const chart = figure('Tile grid with an open corner', '0 0 ' + (gridWidth + 63) + ' ' + (gridHeight + 53));
    chart.classList.add('tile-svg');
    chart.append(
      svg('text', { x: x + gridWidth / 2, y: 16, 'text-anchor': 'middle', class: 'plot-grid-label' }, v.width + ' tiles wide'),
      svg('text', { x: x + gridWidth + 8, y: y + gridHeight / 2 + 4, class: 'plot-grid-label' }, v.height + ' tall')
    );
    for (let row = 0; row < v.height; row++) {
      for (let col = 0; col < v.width; col++) {
        const open = row < v.missingHeight && col >= v.width - v.missingWidth;
        const classes = open ? 'plot-tile-open' : active && row >= v.missingHeight ? 'plot-tile-lower' : 'plot-tile';
        chart.append(svg('rect', { x: x + col * cell, y: y + row * cell, width: cell, height: cell, class: classes }));
        if (open) {
          chart.append(svg('path', {
            d: 'M ' + (x + col * cell + 8) + ' ' + (y + row * cell + 8) + ' l 5 5 m 0 -5 l -5 5',
            class: 'plot-cut-mark'
          }));
        }
      }
    }
    if (active) {
      chart.append(svg('line', { x1: x, x2: x + gridWidth, y1: y + v.missingHeight * cell, y2: y + v.missingHeight * cell, class: 'plot-boundary' }));
    }
    return {
      chart,
      toggle: 'Split into two rectangles',
      description: 'The full grid is ' + engine.tileCount(v.width) + ' wide and ' + engine.tileCount(v.height) +
        ' tall. The top right corner, ' + engine.tileCount(v.missingWidth) + ' wide and ' + engine.tileCount(v.missingHeight) +
        ' tall, stays open. Each grid square is one tile.',
      observation: active ? 'The horizontal line splits the area into an upper rectangle and a lower rectangle.' : '',
      legend: [['water', 'Tile to place'], ['open', 'Open corner']]
    };
  }

  const renderers = { 'reserve-share': reserve, 'compare-rates': rates, 'cutout-area': area };
  globalThis.LessonDiagrams = Object.freeze({
    draw(lesson, phase, active) {
      if (!engine.strategies.includes(lesson.strategy)) throw new RangeError('Unknown diagram.');
      return renderers[lesson.strategy](lesson[phase], active);
    }
  });
})(globalThis.LessonEngine);
