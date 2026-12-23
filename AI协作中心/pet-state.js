'use strict';
// The panel supplies snapshots and time. No timers, DOM queries or network access.
(() => {
  const ids = ['codex', 'claude', 'gemini'];
  const feedbackMs = 6000;

  function create() {
    let projectId, previous = new Map(), lastTime = -Infinity;

    return function update(state, connected, nowMs = Date.now()) {
      const project = state?.project;
      if (!connected || project?.id !== projectId || nowMs < lastTime) previous.clear();
      projectId = project?.id;
      lastTime = nowMs;

      const result = {}, members = new Map();
      for (const id of ids) {
        const online = connected && project?.members?.includes(id) && state?.agents?.[id]?.online;
        result[id] = online ? 'idle' : 'offline';
        if (online) members.set(id, {active: new Set(), phase: 'idle', pulse: null});
      }
      if (!members.size || project.archived) {
        previous.clear();
        return result;
      }

      // A manual review can wait between two completed batches without any queued job.
      for (const review of state.reviews || []) {
        if (review.status !== 'paused') continue;
        for (const agent of review.agents || []) {
          const member = members.get(agent);
          if (member) member.phase = 'paused';
        }
      }

      // allTasks includes the actual review stages hidden from the task board.
      const tasks = state.allTasks ?? state.tasks ?? [];
      const archived = new Set();
      for (const task of tasks) if (task.archived) archived.add(task.id);
      for (const task of tasks) {
        if (task.archived || archived.has(task.review?.rootId)) continue;
        for (const {agent, status} of task.jobs || []) {
          const member = members.get(agent);
          if (!member) continue;
          if (status === 'running' || status === 'queued' || status === 'paused') {
            if (task.id) member.active.add(task.id);
            // Pausing a batch does not cancel jobs already running.
            if (status === 'running') member.phase = 'working';
            else if (member.phase !== 'working') {
              if (status === 'queued' && task.status !== 'paused') member.phase = 'queued';
              else if (member.phase === 'idle') member.phase = 'paused';
            }
            continue;
          }

          const prior = previous.get(agent);
          if (!prior || !task.id) continue;
          const kind = status === 'done' ? 'done' :
            status === 'error' || status === 'interrupted' ? 'error' : null;
          if (!kind) continue;
          if (prior.active.has(task.id)) {
            // Feedback belongs to the same task and member, never a historical timestamp.
            if (!member.pulse || kind === 'error') member.pulse = {id: task.id, kind, until: nowMs + feedbackMs};
          } else if (!member.pulse && prior.pulse?.id === task.id &&
                     prior.pulse.kind === kind && nowMs < prior.pulse.until) {
            member.pulse = prior.pulse;
          }
        }
      }
      for (const [agent, member] of members) {
        if (member.phase !== 'idle') member.pulse = null;
        result[agent] = member.pulse?.kind ?? member.phase;
      }
      previous = members;
      return result;
    };
  }
  const api = Object.freeze({create});
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (typeof window !== 'undefined') window.PetState = api;
})();
