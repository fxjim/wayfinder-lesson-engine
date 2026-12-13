(function defineLessons(engine, publish) {
  'use strict';

  const lessons = [
    {
      version: 1, fictional: true, id: 'water-for-five', title: 'Water for five',
      story: 'At a park workbench, a crew sets aside water for rinsing and fills matching cups for a seedling trial.',
      strategy: 'reserve-share',
      practice: { total: '7.2', reserve: '1.7', groups: 5 },
      worked: { total: '6.5', reserve: '0.9', groups: 4 },
      fresh: { total: '8.2', reserve: '1.0', groups: 4 }
    },
    {
      version: 1, fictional: true, id: 'when-numbers-match', title: 'When numbers match',
      story: 'A greenhouse crew saves some water for tomorrow and shares the rest among cups for today.',
      strategy: 'reserve-share',
      practice: { total: '7.2', reserve: '1.2', groups: 5 },
      worked: { total: '5.6', reserve: '0.8', groups: 3 },
      fresh: { total: '6.9', reserve: '1.3', groups: 4 }
    },
    {
      version: 1, fictional: true, id: 'seed-pack-prices', title: 'Seed pack prices',
      story: 'A garden club compares sealed packs of the same seed. The packs contain different numbers of seeds.',
      strategy: 'compare-rates',
      practice: { firstCost: '6.30', secondCost: '3.00', firstSize: 9, secondSize: 4 },
      worked: { firstCost: '1.80', secondCost: '5.20', firstSize: 3, secondSize: 8 },
      fresh: { firstCost: '6.48', secondCost: '4.80', firstSize: 8, secondSize: 6 }
    },
    {
      version: 1, fictional: true, id: 'room-for-tiles', title: 'Room for tiles',
      story: 'A maker marks out a tiled work area and leaves one rectangular corner open for a rolling cart.',
      strategy: 'cutout-area',
      practice: { width: 6, height: 4, missingWidth: 2, missingHeight: 3 },
      worked: { width: 4, height: 3, missingWidth: 1, missingHeight: 2 },
      fresh: { width: 7, height: 5, missingWidth: 3, missingHeight: 2 }
    }
  ].map(engine.validateLesson);

  const drafts = {
    'reserve-share': {
      version: 1, fictional: true, id: 'paint-for-posters', title: 'Paint for posters',
      story: 'A print shop protects a small supply of paint and portions the rest into matching cups.',
      strategy: 'reserve-share',
      practice: { total: '9.0', reserve: '2.4', groups: 6 },
      worked: { total: '5.4', reserve: '0.9', groups: 3 },
      fresh: { total: '7.4', reserve: '1.8', groups: 4 }
    },
    'compare-rates': {
      version: 1, fictional: true, id: 'blank-card-packs', title: 'Blank card packs',
      story: 'A paper workshop needs blank cards. Two packs have the same card stock but contain different quantities.',
      strategy: 'compare-rates',
      practice: { firstCost: '4.20', secondCost: '5.04', firstSize: 6, secondSize: 8 },
      worked: { firstCost: '3.60', secondCost: '2.50', firstSize: 8, secondSize: 5 },
      fresh: { firstCost: '3.25', secondCost: '6.03', firstSize: 5, secondSize: 9 }
    },
    'cutout-area': {
      version: 1, fictional: true, id: 'gallery-mosaic', title: 'Gallery mosaic',
      story: 'A tile maker plans a sample mosaic and leaves a rectangular corner open for its label.',
      strategy: 'cutout-area',
      practice: { width: 5, height: 4, missingWidth: 2, missingHeight: 2 },
      worked: { width: 4, height: 3, missingWidth: 2, missingHeight: 1 },
      fresh: { width: 6, height: 4, missingWidth: 1, missingHeight: 3 }
    }
  };
  for (const [strategy, draft] of Object.entries(drafts)) drafts[strategy] = engine.validateLesson(draft);

  publish(Object.freeze({ lessons: Object.freeze(lessons), drafts: Object.freeze(drafts) }));
})(
  typeof module === 'object' && module.exports ? require('./engine.js') : globalThis.LessonEngine,
  api => {
    if (typeof module === 'object' && module.exports) module.exports = api;
    else globalThis.LessonLibrary = api;
  }
);
