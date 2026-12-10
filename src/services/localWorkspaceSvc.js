import store from '../store';
import localDbSvc from './localDbSvc';
import utils from './utils';

export default {
  async create(value) {
    const name = value.trim();
    if (!name || name.length > 80) throw new Error('Enter a workspace name, up to 80 characters.');
    const workspaces = store.getters['workspace/workspacesById'];
    if (Object.values(workspaces).some(workspace => workspace.name.toLowerCase() === name.toLowerCase())) {
      throw new Error('A workspace with this name already exists.');
    }
    await localDbSvc.sync();
    let id;
    do { id = utils.uid(); } while (workspaces[id]);
    await localDbSvc.createWorkspaceDatabase(id);
    await store.dispatch('workspace/patchWorkspacesById', { [id]: { id, name } });
    localDbSvc.syncLocalStorage();
    return id;
  },
  async open(id) {
    if (!store.getters['workspace/workspacesById'][id]) {
      throw new Error('This workspace is no longer available.');
    }
    await localDbSvc.sync();
    window.location.hash = `workspaceId=${encodeURIComponent(id)}`;
    window.location.reload();
  },
};
