import localWorkspaceSvc from '../../../src/services/localWorkspaceSvc';
import localDbSvc from '../../../src/services/localDbSvc';
import store from '../../../src/store';
import utils from '../../../src/services/utils';
import Explorer from '../../../src/components/Explorer.vue';

it('opens the workspace panel from the file list without resetting it to the main menu', () => {
  const previousLayout = store.getters['data/layoutSettings'];
  try {
    Explorer.methods.openWorkspaces();
    expect(store.getters['data/layoutSettings'].showSideBar).toBe(true);
    expect(store.getters['data/layoutSettings'].sideBarPanel).toBe('workspaces');
  } finally {
    store.dispatch('data/patchLayoutSettings', previousLayout);
  }
});

describe('local workspace creation', () => {
  let previous;
  let createdIds;

  beforeEach(() => {
    previous = store.getters['data/workspaces'];
    createdIds = [];
    vi.spyOn(localDbSvc, 'sync').mockResolvedValue();
  });

  afterEach(async () => {
    vi.restoreAllMocks();
    store.commit('data/setItem', { id: 'workspaces', data: previous });
    localStorage.removeItem('data/workspaces');
    await Promise.all(createdIds.map(id => new Promise((resolve, reject) => {
      const request = indexedDB.deleteDatabase(utils.getDbName(id));
      request.onsuccess = resolve;
      request.onerror = reject;
    })));
  });

  it('creates a usable isolated database and persists a trimmed name', async () => {
    const id = await localWorkspaceSvc.create('  Research  ');
    createdIds.push(id);
    expect(id).not.toBe('main');
    expect(await localDbSvc.hasWorkspaceDatabase(id)).toBe(true);
    expect(store.getters['data/workspaces'][id].name).toBe('Research');
    expect(JSON.parse(localStorage.getItem('data/workspaces')).data[id].name).toBe('Research');
    expect(localDbSvc.sync).toHaveBeenCalled();
  });

  it('rejects empty, overly long, and duplicate names before creating a database', async () => {
    const createDatabase = vi.spyOn(localDbSvc, 'createWorkspaceDatabase');
    await expect(localWorkspaceSvc.create('   ')).rejects.toThrow('Enter a workspace name');
    await expect(localWorkspaceSvc.create('x'.repeat(81))).rejects.toThrow('80 characters');
    await expect(localWorkspaceSvc.create(` ${Object.values(previous)[0].name.toUpperCase()} `))
      .rejects.toThrow('already exists');
    expect(createDatabase).not.toHaveBeenCalled();
  });

  it('keeps the current notebook and list intact when its pending save fails', async () => {
    localDbSvc.sync.mockRejectedValue(new Error('Could not save your notes.'));
    const createDatabase = vi.spyOn(localDbSvc, 'createWorkspaceDatabase');
    await expect(localWorkspaceSvc.create('Unsaved project')).rejects.toThrow('Could not save');
    expect(createDatabase).not.toHaveBeenCalled();
    expect(store.getters['data/workspaces']).toEqual(previous);
  });

  it('does not publish a workspace if database creation fails', async () => {
    vi.spyOn(localDbSvc, 'createWorkspaceDatabase').mockRejectedValue(new Error('Storage unavailable'));
    await expect(localWorkspaceSvc.create('Unavailable project')).rejects.toThrow('Storage unavailable');
    expect(store.getters['data/workspaces']).toEqual(previous);
  });
});
