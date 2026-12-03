/** One packing gesture is one undo step. Snapshots are supplied by the delivery. */
export function createPackingHistory<T>(equal: (a: T, b: T) => boolean, limit = 100) {
  const past: { before: T; after: T }[] = [];
  const future: { before: T; after: T }[] = [];
  let pending: T | undefined;
  return {
    get busy() { return pending !== undefined; },
    get canUndo() { return past.length > 0 && pending === undefined; },
    get canRedo() { return future.length > 0 && pending === undefined; },
    begin(before: T) { pending ??= before; },
    cancel() { pending = undefined; },
    commit(after: T) {
      const before = pending;
      pending = undefined;
      if (before === undefined || equal(before, after)) return;
      past.push({ before, after });
      if (past.length > limit) past.shift();
      future.length = 0;
    },
    undo(current: T): T | undefined {
      if (pending !== undefined) return;
      const edit = past.pop();
      if (!edit) return;
      future.push({ before: edit.before, after: current });
      return edit.before;
    },
    redo(current: T): T | undefined {
      if (pending !== undefined) return;
      const edit = future.pop();
      if (!edit) return;
      past.push({ before: current, after: edit.after });
      return edit.after;
    },
  };
}
