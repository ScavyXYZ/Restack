import store from '../store';
import localDbSvc from './localDbSvc';
import utils from './utils';
import workspaceSvc from './workspaceSvc';
import { recordKey, equal } from '../libs/driveSyncModel';

export function notebookRecords(workspaceId, items) {
  const byId = Object.fromEntries(items.filter(item => item.hash).map(item => [item.id, item]));
  const records = {};
  Object.values(byId).forEach(item => {
    if (!['file', 'folder'].includes(item.type) || item.parentId === 'temp') return;
    const value = { name: item.name, parentId: item.parentId || null };
    if (item.type === 'file') {
      const content = byId[`${item.id}/content`];
      if (!content) throw new Error(`Cannot synchronize “${item.name}”: its local content is unavailable.`);
      Object.assign(value, {
        text: content.text, properties: content.properties || '\n',
        discussions: content.discussions || {}, comments: content.comments || {},
      });
    }
    records[recordKey(workspaceId, item.type, item.id)] = value;
  });
  return records;
}

const forWorkspace = (records, id) => Object.fromEntries(Object.entries(records)
  .filter(([key]) => { const [workspace, kind] = JSON.parse(key); return workspace === id && kind !== 'workspace'; }));
const changedError = () => new Error('Local notes changed during synchronization. Retrying without replacing them.');

export default {
  async snapshot() {
    await localDbSvc.sync();
    if (localDbSvc.pendingSave) throw changedError();
    const generation = localDbSvc.changeVersion;
    const workspaces = store.getters['workspace/workspacesById'];
    const catalogue = utils.serializeObject(store.getters['data/workspaces']);
    const records = {};
    for (const workspace of Object.values(workspaces)) {
      const items = [];
      await localDbSvc.readWorkspaceItems(workspace.id, item => items.push(item)).promise;
      Object.assign(records, notebookRecords(workspace.id, items));
      records[recordKey(workspace.id, 'workspace', workspace.id)] = { name: workspace.name };
    }
    if (generation !== localDbSvc.changeVersion || catalogue !== utils.serializeObject(store.getters['data/workspaces'])) {
      throw changedError();
    }
    this.snapshotVersion = generation;
    return records;
  },

  async apply(before, after, active = () => true) {
    // A newer keystroke must become a local revision on the next pass, never be
    // overwritten by a request that began before the keystroke.
    if (!equal(await this.snapshot(), before)) throw changedError();
    if (!active()) throw new DOMException('Synchronization stopped.', 'AbortError');
    if (this.snapshotVersion !== localDbSvc.changeVersion) throw changedError();
    const workspaces = { ...store.getters['data/workspaces'] };
    const currentId = store.getters['workspace/currentWorkspace'].id;
    const catalogueBefore = utils.serializeObject(store.getters['data/workspaces']);
    let version = localDbSvc.changeVersion;
    const workspaceIds = new Set(Object.keys(after).map(key => JSON.parse(key)[0]));
    for (const workspaceId of workspaceIds) {
      if (!active()) throw new DOMException('Synchronization stopped.', 'AbortError');
      const name = after[recordKey(workspaceId, 'workspace', workspaceId)]?.name;
      if (!name) continue;
      const expected = forWorkspace(before, workspaceId);
      const desired = forWorkspace(after, workspaceId);
      if (!workspaces[workspaceId]) await localDbSvc.createWorkspaceDatabase(workspaceId);
      if (!active()) throw new DOMException('Synchronization stopped.', 'AbortError');
      if (!equal(expected, desired)) {
        if (workspaceId === currentId) {
          if (version !== localDbSvc.changeVersion) throw changedError();
          // All commits below are synchronous. Loaded editor content and its
          // file metadata change together, before persisting to IndexedDB.
          const desiredIds = new Set();
          Object.entries(desired).forEach(([key, value]) => {
            const [, type, id] = JSON.parse(key);
            desiredIds.add(id);
            if (type === 'file') store.commit('content/setItem', {
              id: `${id}/content`, text: value.text, properties: value.properties,
              comments: value.comments, discussions: value.discussions,
            });
            store.commit(`${type}/setItem`, { id, name: value.name, parentId: value.parentId });
          });
          Object.keys(expected).forEach(key => {
            const [, type, id] = JSON.parse(key);
            if (desiredIds.has(id)) return;
            if (type === 'file') workspaceSvc.deleteFile(id);
            else store.commit('folder/deleteItem', id);
          });
          workspaceSvc.sanitizeWorkspace();
          await localDbSvc.sync();
          if (localDbSvc.pendingSave) throw changedError();
          version = localDbSvc.changeVersion;
        } else {
          await localDbSvc.applyDriveWorkspace(workspaceId, expected, desired, notebookRecords);
        }
      }
      workspaces[workspaceId] = { ...workspaces[workspaceId], id: workspaceId, name };
    }
    if (catalogueBefore !== utils.serializeObject(store.getters['data/workspaces'])) throw changedError();
    if (version !== localDbSvc.changeVersion) throw changedError();
    if (!active()) throw new DOMException('Synchronization stopped.', 'AbortError');
    Object.keys(workspaces).forEach(id => {
      // Keep deleted workspace databases locally as a recovery copy. Their
      // removal from the catalogue is what synchronizes across devices.
      if (id !== 'main' && !after[recordKey(id, 'workspace', id)]) delete workspaces[id];
    });
    if (!equal(store.getters['data/workspaces'], workspaces)) store.commit('data/setItem', { id: 'workspaces', data: workspaces });
    localDbSvc.syncLocalStorage();
    this.removedCurrentWorkspace = !workspaces[currentId];
  },
};
