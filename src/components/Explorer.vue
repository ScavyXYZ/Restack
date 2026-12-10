<template>
  <div class="explorer flex flex--column">
    <workspace-switcher v-if="!light"></workspace-switcher>
    <div class="side-title flex flex--row flex--space-between">
      <div class="flex flex--row">
        <button class="side-title__button side-title__button--new-file button" @click="newItem()" v-title="'New file'">
          <icon-file-plus></icon-file-plus>
        </button>
        <button class="side-title__button side-title__button--new-folder button" @click="newItem(true)" v-title="'New folder'">
          <icon-folder-plus></icon-folder-plus>
        </button>
        <button class="side-title__button side-title__button--delete button" @click="deleteItem()" v-title="deleteLabel" :disabled="!selectedNodes.length">
          <icon-delete></icon-delete>
        </button>
        <button class="side-title__button side-title__button--rename button" @click="editItem()" v-title="'Rename'" :disabled="selectedNodes.length !== 1 || selectedNode.isTrash || selectedNode.isTemp">
          <icon-pen></icon-pen>
        </button>
      </div>
      <div class="flex flex--row">
        <button class="side-title__button side-title__button--backup button" aria-label="Export workspace backup" @click="exportWorkspace()" v-title="'Export workspace backup'">
          <icon-content-save></icon-content-save>
        </button>
        <button class="side-title__button side-title__button--close button" @click="toggleExplorer(false)" v-title="'Close explorer'">
          <icon-close></icon-close>
        </button>
      </div>
    </div>
    <div v-if="selectedNodes.length > 1" class="explorer__selection" role="status">{{selectedNodes.length}} selected <button type="button" @click="clearSelection()">Clear</button></div>
    <div class="explorer__tree" :class="{'explorer__tree--new-item': !newChildNode.isNil}" v-if="!light" tabindex="0" role="tree" aria-label="Files" aria-multiselectable="true" :aria-activedescendant="selectedNode.isNil ? undefined : 'explorer-row-' + selectedNode.item.id" @click="clearSelection($event)" @keydown.delete.prevent="deleteItem()" @keydown="onTreeKeydown">
      <explorer-node :node="rootNode" :depth="0"></explorer-node>
    </div>
  </div>
</template>

<script>
import { mapState, mapGetters, mapActions } from 'vuex';
import ExplorerNode from './ExplorerNode';
import WorkspaceSwitcher from './WorkspaceSwitcher';
import explorerSvc from '../services/explorerSvc';
import backupSvc from '../services/backupSvc';
import store from '../store';

export default {
  components: {
    ExplorerNode,
    WorkspaceSwitcher,
  },
  computed: {
    ...mapState([
      'light',
    ]),
    ...mapState('explorer', [
      'newChildNode',
    ]),
    ...mapGetters('explorer', [
      'rootNode',
      'selectedNode',
      'selectedNodes',
      'visibleNodes',
    ]),
    deleteLabel() {
      if (this.selectedNodes.length && this.selectedNodes.every(node => node.isInTrash)) {
        return this.selectedNode.isTrash ? 'Empty Trash' : 'Delete permanently';
      }
      return 'Delete';
    },
  },
  methods: {
    ...mapActions('data', [
      'toggleExplorer',
    ]),
    newItem: isFolder => explorerSvc.newItem(isFolder),
    deleteItem: () => explorerSvc.deleteItem(),
    exportWorkspace: () => backupSvc.exportWorkspace(),
    clearSelection(event) {
      if (event && (event.ctrlKey || event.metaKey || event.shiftKey)) return;
      store.commit('explorer/setSelectedId', null);
    },
    onTreeKeydown(event) {
      if (event.key === 'Escape') {
        event.stopPropagation();
        this.clearSelection();
        return;
      }
      const nodes = this.visibleNodes;
      const index = nodes.findIndex(node => node.item.id === store.state.explorer.selectedId);
      const current = nodes[index];
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'a') {
        event.preventDefault();
        event.stopPropagation();
        store.dispatch('explorer/selectAll');
        return;
      }
      if (event.key === 'ArrowRight' && current?.isFolder && !store.state.explorer.openNodes[current.item.id]) {
        event.preventDefault();
        store.commit('explorer/toggleOpenNode', current.item.id);
        return;
      }
      if (event.key === 'ArrowLeft' && current?.isFolder && store.state.explorer.openNodes[current.item.id]) {
        event.preventDefault();
        store.commit('explorer/toggleOpenNode', current.item.id);
        return;
      }
      let next;
      if (event.key === 'Home') next = nodes[0];
      else if (event.key === 'End') next = nodes.at(-1);
      else if (event.key === 'ArrowDown' || event.key === 'ArrowRight') next = nodes[Math.min(index + 1, nodes.length - 1)];
      else if (event.key === 'ArrowUp') next = nodes[Math.max(index - 1, 0)];
      else if (event.key === 'ArrowLeft' && current?.parentNode && !current.parentNode.isRoot) next = current.parentNode;
      else if (event.key === ' ') next = current;
      if (!next) return;
      event.preventDefault();
      store.dispatch('explorer/selectNode', { id: next.item.id, range: event.shiftKey, toggle: event.key === ' ' });
      if (!event.shiftKey && event.key !== ' ' && !next.isFolder) store.commit('file/setCurrentId', next.item.id);
      this.$nextTick(() => document.getElementById(`explorer-row-${next.item.id}`)?.scrollIntoView({ block: 'nearest' }));
    },
    editItem() {
      const node = this.selectedNode;
      if (this.selectedNodes.length === 1 && !node.isTrash && !node.isTemp) {
        store.commit('explorer/setEditingId', node.item.id);
      }
    },
  },
  created() {
    this.$watch(
      () => store.getters['file/current'].id,
      (currentFileId) => {
        if (!store.state.explorer.selectedIds.includes(currentFileId)) {
          store.commit('explorer/setSelectedId', currentFileId);
        }
        store.dispatch('explorer/openNode', currentFileId);
      }, {
        immediate: true,
      },
    );
  },
};
</script>

<style lang="scss">
.explorer,
.explorer__tree {
  height: 100%;
}

.explorer__tree {
  overflow: auto;
  user-select: none;

  /* fake element */
  & > .explorer-node > .explorer-node__children > .explorer-node:last-child > .explorer-node__item {
    height: 20px;
    cursor: auto;
  }
}

.explorer__selection { display: flex; justify-content: space-between; align-items: center; flex: none; padding: 6px 16px; font-size: 12px; color: var(--glass-muted); }
.explorer__selection button { min-height: 30px; border: 0; background: transparent; color: var(--glass-text); font: inherit; cursor: pointer; }
</style>
