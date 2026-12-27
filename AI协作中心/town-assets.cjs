'use strict';
// Fixed public files only. Neither receipt data nor arbitrary paths are assets.
const modules=[
  'town/notebook.mjs','town/chronicle.mjs','town/seal.mjs','town/desk.mjs',
  'town/square.mjs','town/board.mjs','town/bulletin.mjs','town/feedback.mjs','town/labels.mjs','town/controls.mjs',
  'town/entry.js','town/entry.css','town/progress.mjs','town/watch.mjs','town/watch.css','town/math.mjs',
  'town/mesh.mjs','town/batches.mjs','town/grid.mjs','town/story.mjs','town/camera.mjs','town/terrain.mjs',
  'town/models.mjs','town/residents.mjs','town/craft.mjs','town/village.mjs','town/interiors.mjs','town/render.mjs',
];
const illustrations=[
  'town/paper/idle0.webp','town/paper/idle1.webp','town/paper/idle2.webp','town/paper/idle3.webp',
  'town/paper/working0.webp','town/paper/working1.webp','town/paper/working2.webp','town/paper/working3.webp',
  'town/paper/working4.webp','town/paper/working5.webp','town/paper/done0.webp','town/paper/done1.webp',
  'town/paper/shut0.webp','town/paper/focus0.webp','town/paper/front0.webp','town/paper/front1.webp',
  'town/paper/front2.webp','town/paper/front3.webp','town/paper/front4.webp','town/paper/front5.webp',
  'town/paper/front6.webp','town/paper/front7.webp','town/paper/rear0.webp','town/paper/rear1.webp',
  'town/paper/rear2.webp','town/paper/rear3.webp','town/paper/rear4.webp','town/paper/rear5.webp',
  'town/paper/rear6.webp','town/paper/rear7.webp',
];
module.exports={modules,illustrations};
