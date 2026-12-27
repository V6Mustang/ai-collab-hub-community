'use strict';
const fs = require('node:fs');

// Both stores commit synchronously, before a caller may start the next job.
// Windows can briefly deny a rename. Bound the wait to 106 ms in total and
// let each store verify ownership and content again before another attempt.
// Only the rename itself is retryable. A failed check must abort immediately.
const delays = [4,12,30,60];
const pause = new Int32Array(new SharedArrayBuffer(4));
function renameLocal(from,to,recheck) {
  for (let attempt=0;;attempt++) {
    try { fs.renameSync(from,to); return }
    catch (err) {
      if (attempt >= delays.length || !['EPERM','EBUSY','EACCES'].includes(err.code)) throw err;
      Atomics.wait(pause,0,0,delays[attempt]);
      recheck();
    }
  }
}

module.exports = {renameLocal};
