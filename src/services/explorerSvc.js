import store from '../store';
import workspaceSvc from './workspaceSvc';

let deletionPending = false;

export default {
  newItem(isFolder = false) {
    const selectedFolder = store.getters['explorer/selectedNodeFolder'];
    let parentId = selectedFolder.item.id;
    if (selectedFolder.isInTrash // Not allowed to create new items in the trash
      || (isFolder && parentId === 'temp') // Not allowed to create new folders in the temp folder
    ) {
      parentId = null;
    }
    store.dispatch('explorer/openNode', parentId);
    store.commit('explorer/setNewItem', {
      type: isFolder ? 'folder' : 'file',
      parentId,
    });
  },
  async deleteItem() {
    if (deletionPending) return;
    deletionPending = true;
    try {
      const selection = store.getters['explorer/selectedNodes'];
      if (!selection.length) return;
      const selectedIds = new Set(selection.map(node => node.item.id));
      // A selected folder already includes its descendants.
      const roots = selection.filter((node) => {
        for (let parent = node.parentNode; parent; parent = parent.parentNode) {
          if (selectedIds.has(parent.item.id)) return false;
        }
        return true;
      });
      const files = new Map();
      const folders = [];
      const collect = (node, permanent = false) => {
        const removePermanently = permanent || node.isInTrash || node.isTemp || node.item.parentId === 'temp';
        if (node.isFolder) {
          node.folders.forEach(child => collect(child, removePermanently));
          node.files.forEach(child => collect(child, removePermanently));
          if (!node.isTrash && !node.isTemp && !node.isRoot) {
            folders.push({ id: node.item.id, parentId: node.item.parentId });
          }
        } else if (node.item.id !== 'fake') {
          files.set(node.item.id, {
            id: node.item.id, parentId: node.item.parentId, permanent: removePermanently, wasInTrash: node.isInTrash,
          });
        }
      };
      roots.forEach(node => collect(node));
      if (!files.size && !folders.length) return;
      const permanentCount = [...files.values()].filter(file => file.permanent).length;
      const first = roots[0];
      let dialog;
      if (roots.length === 1 && first.isTrash) dialog = { type: 'trashDeletion', count: files.size };
      else if (selection.length > 1) dialog = {
        type: 'itemsDeletion', moveCount: files.size - permanentCount,
        permanentCount, folderCount: folders.length,
      };
      else if (first.isInTrash) dialog = { type: 'permanentDeletion', item: first.item };
      else if (first.isTemp) dialog = { type: 'tempFolderDeletion' };
      else if (first.item.parentId === 'temp') dialog = { type: 'tempFileDeletion', item: first.item };
      else if (first.isFolder) dialog = { type: 'folderDeletion', item: first.item };
      if (dialog) {
        try { await store.dispatch('modal/open', dialog); } catch (error) { return; }
      }
      const processed = new Set();
      files.forEach((file) => {
        const current = store.state.file.itemsById[file.id];
        // Do not delete a file that another tab moved or restored during confirmation.
        if (!current || current.parentId !== file.parentId) return;
        if (file.wasInTrash && !store.getters['explorer/nodeMap'][file.id]?.isInTrash) return;
        if (file.permanent) workspaceSvc.deleteFile(file.id);
        else workspaceSvc.setOrPatchItem({ id: file.id, parentId: 'trash' });
        processed.add(file.id);
      });
      // Children come before parents. Keep a folder if a concurrent change left files inside it.
      folders.forEach(({ id, parentId }) => {
        const folder = store.state.folder.itemsById[id];
        if (!folder || folder.parentId !== parentId) return;
        if (store.getters['file/items'].some(file => file.parentId === id)
          || store.getters['folder/items'].some(child => child.parentId === id)) return;
        store.commit('folder/deleteItem', id);
        processed.add(id);
      });
      const currentId = store.state.file.currentId;
      store.commit('explorer/setSelectedId', null);
      if (processed.has(currentId)) {
        const available = id => store.state.file.itemsById[id]
          && !store.getters['explorer/nodeMap'][id]?.isInTrash;
        const next = store.getters['data/lastOpenedIds'].find(available)
          || store.getters['file/items'].find(file => available(file.id))?.id || null;
        store.commit('file/setCurrentId', next);
      }
    } finally {
      deletionPending = false;
    }
  },
};
