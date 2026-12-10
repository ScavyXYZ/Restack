// Immutable revisions avoid overwriting another device's upload. Parents express
// causality without trusting device clocks; concurrent note versions are kept.
export const recordKey = (workspaceId, kind, id) => JSON.stringify([workspaceId, kind, id]);
const canonical = value => JSON.stringify(value, (key, item) => {
  if (!item || Array.isArray(item) || typeof item !== 'object') return item;
  return Object.fromEntries(Object.keys(item).sort().map(name => [name, item[name]]));
});
export const equal = (left, right) => canonical(left) === canonical(right);
const safeId = value => typeof value === 'string' && /^[a-zA-Z0-9_-]{1,160}$/.test(value)
  && !['__proto__', 'constructor', 'prototype'].includes(value);

export function validateCommit(commit) {
  if (commit?.format !== 'restack-drive-v1' || !safeId(commit.id)
    || !Array.isArray(commit.changes) || commit.changes.length > 20000) {
    throw new Error('Unsupported or damaged Restack data in Google Drive.');
  }
  const seen = new Set();
  commit.changes.forEach((change) => {
    if (!safeId(change.workspaceId) || !safeId(change.id)
      || !['workspace', 'folder', 'file'].includes(change.kind)
      || !Array.isArray(change.parents) || change.parents.some(parent => !safeId(parent))
      || (change.value !== null && (typeof change.value !== 'object'
        || typeof change.value.name !== 'string' || change.value.name.length > 1000))
      || (change.kind === 'file' && change.value !== null
        && (typeof change.value.text !== 'string' || change.value.text.length > 250000))
      || (change.value?.parentId != null && change.value.parentId !== 'trash'
        && !safeId(change.value.parentId))) {
      throw new Error('Invalid notebook revision in Google Drive.');
    }
    const key = recordKey(change.workspaceId, change.kind, change.id);
    if (seen.has(key)) throw new Error('Duplicate record in a notebook revision.');
    seen.add(key);
  });
  return commit;
}

export function materialize(commits) {
  const versions = new Map();
  Object.values(commits).forEach((commit) => {
    validateCommit(commit);
    commit.changes.forEach((change) => {
      const key = recordKey(change.workspaceId, change.kind, change.id);
      if (!versions.has(key)) versions.set(key, new Map());
      versions.get(key).set(commit.id, change);
    });
  });
  const records = {};
  const heads = {};
  let conflicts = 0;
  versions.forEach((entries, key) => {
    const superseded = new Set([...entries.values()].flatMap(change => change.parents));
    const current = [...entries].filter(([id]) => !superseded.has(id)).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
    heads[key] = current.map(([id]) => id);
    const live = current.filter(([, change]) => change.value !== null);
    const distinct = live.filter(([, change], index) => !live.slice(0, index).some(([, other]) => equal(other.value, change.value)));
    if (!distinct.length) return;
    const [, winner] = distinct[0];
    records[key] = winner.value;
    if (winner.kind !== 'file') return;
    if (current.length > 1 && current.some(([, change]) => change.value === null)) conflicts += 1;
    distinct.slice(1).forEach(([revision, change]) => {
      conflicts += 1;
      const id = `conflict-${change.id}-${revision}`;
      const conflictKey = recordKey(change.workspaceId, 'file', id);
      // An edited or deleted conflict copy has its own explicit revision.
      if (!versions.has(conflictKey)) records[conflictKey] = {
        ...change.value,
        name: `${change.value.name} (conflict ${revision.slice(0, 8)})`,
      };
    });
  });
  // A note edited concurrently with workspace removal remains accessible.
  Object.keys(records).forEach((key) => {
    const [workspaceId, kind] = JSON.parse(key);
    const workspaceKey = recordKey(workspaceId, 'workspace', workspaceId);
    if (kind !== 'workspace' && !records[workspaceKey]) {
      records[workspaceKey] = { name: 'Recovered workspace' };
    }
  });
  // Repair orphaned or cyclic folder paths deterministically before exposing
  // them to the Explorer. Concurrent folder moves must not trap tree traversal.
  const originalPaths = { ...records };
  Object.entries(originalPaths).forEach(([key, value]) => {
    const [workspaceId, kind, id] = JSON.parse(key);
    if (kind === 'workspace' || !value.parentId || value.parentId === 'trash') return;
    const seen = new Set(kind === 'folder' ? [id] : []);
    let parentId = value.parentId;
    while (parentId && parentId !== 'trash') {
      const folder = originalPaths[recordKey(workspaceId, 'folder', parentId)];
      if (!folder || seen.has(parentId)) {
        records[key] = { ...value, parentId: null };
        break;
      }
      seen.add(parentId);
      parentId = folder.parentId;
    }
  });
  return { records, heads, conflicts };
}

export function createCommit(id, local, baseline = {}, heads = {}) {
  const changes = [];
  new Set([...Object.keys(local), ...Object.keys(baseline)]).forEach((key) => {
    if (equal(local[key], baseline[key])) return;
    const [workspaceId, kind, recordId] = JSON.parse(key);
    changes.push({ workspaceId, kind, id: recordId, parents: heads[key] || [], value: local[key] || null });
  });
  return changes.length ? validateCommit({ format: 'restack-drive-v1', id, changes }) : null;
}
