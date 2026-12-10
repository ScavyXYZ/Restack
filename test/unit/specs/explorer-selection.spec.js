import store from '../../../src/store';
import workspaceSvc from '../../../src/services/workspaceSvc';
import explorerSvc from '../../../src/services/explorerSvc';
import localDbSvc from '../../../src/services/localDbSvc';
import ExplorerNode from '../../../src/components/ExplorerNode.vue';
import specUtils from './specUtils';

const file = name => workspaceSvc.createFile({ name, text: `Content of ${name}` }, true);
const selected = () => store.state.explorer.selectedIds;
const pick = (id, options = {}) => store.dispatch('explorer/selectNode', { id, ...options });
const confirmDeletion = async (expectedType, accept = true) => {
  const config = store.getters['modal/config'];
  expect(config.type).toBe(expectedType);
  if (accept) config.resolve();
  else config.reject();
};

describe('explorer selection and Trash', () => {
  it('adds and removes individual files with Control or Command clicks without opening them', async () => {
    const a = await file('Alpha.md');
    const b = await file('Beta.md');
    store.commit('explorer/setSelectedId', a.id);
    const currentId = store.state.file.currentId;
    const wrapper = specUtils.shallowMount(ExplorerNode, {
      props: { node: store.getters['explorer/nodeMap'][b.id], depth: 1 },
    });
    await wrapper.get('.explorer-node__item').trigger('click', { ctrlKey: true });
    expect(selected()).toEqual([a.id, b.id]);
    expect(store.state.file.currentId).toBe(currentId);
    await wrapper.get('.explorer-node__item').trigger('click', { metaKey: true });
    expect(selected()).toEqual([a.id]);
    expect(store.state.explorer.selectedId).toBe(a.id);
  });

  it('selects and shrinks a Shift range using the original anchor and visible sorted order', async () => {
    const a = await file('Alpha.md');
    const b = await file('Beta.md');
    const c = await file('Gamma.md');
    await pick(a.id);
    await pick(c.id, { range: true });
    expect(selected()).toEqual([a.id, b.id, c.id]);
    await pick(b.id, { range: true });
    expect(selected()).toEqual([a.id, b.id]);
    expect(store.state.explorer.selectionAnchorId).toBe(a.id);
  });

  it('does not select hidden children, special folders, or the root drop spacer', async () => {
    const folder = await workspaceSvc.storeItem({ type: 'folder', name: 'Archive' });
    const hidden = await workspaceSvc.createFile({ name: 'Hidden.md', parentId: folder.id }, true);
    const a = await file('Alpha.md');
    await store.dispatch('explorer/selectAll');
    expect(selected()).toEqual([folder.id, a.id]);
    expect(selected()).not.toContain(hidden.id);
    await store.dispatch('explorer/openNode', folder.id);
    await store.dispatch('explorer/selectAll');
    expect(selected()).toEqual([folder.id, hidden.id, a.id]);
  });

  it('combines a Control-Shift range with an existing selection', async () => {
    const a = await file('Alpha.md');
    const b = await file('Beta.md');
    const c = await file('Gamma.md');
    await pick(c.id);
    await pick(a.id, { toggle: true });
    await pick(b.id, { range: true, toggle: true });
    expect(new Set(selected())).toEqual(new Set([a.id, b.id, c.id]));
  });

  it('moves a selected group to Trash only after confirmation', async () => {
    const a = await file('Alpha.md');
    const b = await file('Beta.md');
    await pick(a.id);
    await pick(b.id, { toggle: true });
    const deletion = explorerSvc.deleteItem();
    expect(store.getters['modal/config'].moveCount).toBe(2);
    expect(store.state.file.itemsById[a.id].parentId).toBeNull();
    await confirmDeletion('itemsDeletion');
    await deletion;
    expect(store.state.file.itemsById[a.id].parentId).toBe('trash');
    expect(store.state.file.itemsById[b.id].parentId).toBe('trash');
    expect(selected()).toEqual([]);
  });

  it('deduplicates a folder and its selected descendant before deletion', async () => {
    const folder = await workspaceSvc.storeItem({ type: 'folder', name: 'Project' });
    const child = await workspaceSvc.createFile({ name: 'Child.md', parentId: folder.id }, true);
    await pick(folder.id);
    await pick(child.id, { toggle: true });
    const deletion = explorerSvc.deleteItem();
    expect(store.getters['modal/config'].moveCount).toBe(1);
    expect(store.getters['modal/config'].folderCount).toBe(1);
    await confirmDeletion('itemsDeletion');
    await deletion;
    expect(store.state.folder.itemsById[folder.id]).toBeUndefined();
    expect(store.state.file.itemsById[child.id].parentId).toBe('trash');
  });

  it('preserves a trashed document and its content when permanent deletion is cancelled', async () => {
    const a = await workspaceSvc.createFile({ name: 'Keep.md', parentId: 'trash', text: 'Keep this text' }, true);
    await pick(a.id);
    const deletion = explorerSvc.deleteItem();
    await confirmDeletion('permanentDeletion', false);
    await deletion;
    expect(store.state.file.itemsById[a.id]).toBeDefined();
    expect(store.state.content.itemsById[`${a.id}/content`].text).toContain('Keep this text');
  });

  it('clears Trash and associated records while preserving active documents', async () => {
    const a = await workspaceSvc.createFile({ name: 'Trash.md', parentId: 'trash', text: 'Deleted content' }, true);
    const keep = await file('Keep.md');
    store.commit('syncedContent/setItem', { id: `${a.id}/syncedContent`, text: 'Old copy' });
    store.commit('syncLocation/setItem', { id: 'old-sync', fileId: a.id });
    store.commit('publishLocation/setItem', { id: 'old-publish', fileId: a.id });
    await pick('trash');
    const deletion = explorerSvc.deleteItem();
    await confirmDeletion('trashDeletion');
    await deletion;
    expect(store.state.file.itemsById[a.id]).toBeUndefined();
    expect(store.state.content.itemsById[`${a.id}/content`]).toBeUndefined();
    expect(store.state.contentState.itemsById[`${a.id}/contentState`]).toBeUndefined();
    expect(store.state.syncedContent.itemsById[`${a.id}/syncedContent`]).toBeUndefined();
    expect(store.state.syncLocation.itemsById['old-sync']).toBeUndefined();
    expect(store.state.publishLocation.itemsById['old-publish']).toBeUndefined();
    expect(store.state.file.itemsById[keep.id]).toBeDefined();
    expect(store.getters['explorer/nodeMap'].trash.isTrash).toBe(true);
  });

  it('does not permanently delete a folder restored by another tab during confirmation', async () => {
    const folder = await workspaceSvc.storeItem({ type: 'folder', name: 'Restored', parentId: 'trash' });
    const child = await workspaceSvc.createFile({ name: 'Child.md', parentId: folder.id }, true);
    await pick(folder.id);
    const deletion = explorerSvc.deleteItem();
    workspaceSvc.setOrPatchItem({ id: folder.id, parentId: null });
    await confirmDeletion('permanentDeletion');
    await deletion;
    expect(store.state.file.itemsById[child.id]).toBeDefined();
    expect(store.state.folder.itemsById[folder.id]).toBeDefined();
  });

  it('shows only one confirmation while a deletion is pending', async () => {
    const a = await workspaceSvc.createFile({ name: 'Trash.md', parentId: 'trash' }, true);
    await pick(a.id);
    const first = explorerSvc.deleteItem();
    const second = explorerSvc.deleteItem();
    expect(store.state.modal.stack).toHaveLength(1);
    await confirmDeletion('permanentDeletion', false);
    await Promise.all([first, second]);
    expect(store.state.file.itemsById[a.id]).toBeDefined();
  });

  it('does not reload deleted content when an earlier database read completes', async () => {
    const a = await file('Late read.md');
    const id = `${a.id}/content`;
    store.commit('content/deleteItem', id);
    const previousConnection = localDbSvc.connection;
    const request = {};
    localDbSvc.connection = { createTx: callback => callback({ objectStore: () => ({ get: () => request }) }) };
    try {
      const loading = localDbSvc.loadItem(id);
      workspaceSvc.deleteFile(a.id);
      request.result = { id, type: 'content', hash: 1, text: 'An old copy that must stay deleted' };
      request.onsuccess();
      await expect(loading).rejects.toThrow('Data not available');
      expect(store.state.content.itemsById[id]).toBeUndefined();
    } finally {
      localDbSvc.connection = previousConnection;
    }
  });

  it('permanently deletes only the selected group of trashed files', async () => {
    const a = await workspaceSvc.createFile({ name: 'Alpha.md', parentId: 'trash' }, true);
    const b = await workspaceSvc.createFile({ name: 'Beta.md', parentId: 'trash' }, true);
    const keep = await workspaceSvc.createFile({ name: 'Keep.md', parentId: 'trash' }, true);
    await pick(a.id);
    await pick(b.id, { toggle: true });
    const deletion = explorerSvc.deleteItem();
    expect(store.getters['modal/config'].permanentCount).toBe(2);
    expect(store.getters['modal/config'].moveCount).toBe(0);
    await confirmDeletion('itemsDeletion');
    await deletion;
    expect(store.state.file.itemsById[a.id]).toBeUndefined();
    expect(store.state.file.itemsById[b.id]).toBeUndefined();
    expect(store.state.file.itemsById[keep.id]).toBeDefined();
  });

  it('clears the current file when its last remaining document is permanently deleted', async () => {
    const a = await workspaceSvc.createFile({ name: 'Last.md', parentId: 'trash' }, true);
    store.commit('file/setCurrentId', a.id);
    await pick(a.id);
    const deletion = explorerSvc.deleteItem();
    await confirmDeletion('permanentDeletion');
    await deletion;
    expect(store.state.file.currentId).toBeNull();
    expect(store.getters['file/current'].id).toBeNull();
  });

  it('creates new files outside a selected nested folder in Trash', async () => {
    const folder = await workspaceSvc.storeItem({ type: 'folder', name: 'Old folder', parentId: 'trash' });
    await pick(folder.id);
    explorerSvc.newItem();
    expect(store.state.explorer.newChildNode.item.parentId).toBeNull();
  });
});
