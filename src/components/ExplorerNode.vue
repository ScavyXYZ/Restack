<template>
  <div class="explorer-node" :class="{'explorer-node--selected': isSelected, 'explorer-node--folder': node.isFolder, 'explorer-node--open': isOpen, 'explorer-node--trash': node.isTrash, 'explorer-node--temp': node.isTemp, 'explorer-node--drag-target': isDragTargetFolder}" @dragover.prevent @dragenter.stop="node.noDrop || setDragTarget(node)" @dragleave.stop="isDragTarget && setDragTarget()" @drop.prevent.stop="onDrop" @contextmenu="onContextMenu">
    <div class="explorer-node__item-editor" v-if="isEditing" :style="{paddingLeft: leftPadding}" draggable="true" @click.stop @dragstart.stop.prevent>
      <input type="text" class="text-input" v-focus @blur="submitEdit()" @keydown.stop @keydown.enter="submitEdit()" @keydown.esc.stop="submitEdit(true)" v-model="editingNodeName">
    </div>
    <div class="explorer-node__root-drop-zone" v-else-if="node.item.id === 'fake'" aria-hidden="true"></div>
    <div class="explorer-node__item" v-else-if="!node.isRoot" :style="{paddingLeft: leftPadding}" :id="'explorer-row-' + node.item.id" role="treeitem" :aria-selected="isSelected" :aria-expanded="node.isFolder ? Boolean(isOpen) : undefined" :aria-level="depth" @mousedown="onItemMouseDown" @click="onItemClick" draggable="true" @dragstart.stop="setDragSourceId" @dragend.stop="setDragTarget()">
      {{node.item.name}}
    </div>
    <transition :css="false" @enter="expandFolder" @leave="collapseFolder" @enter-cancelled="cancelFolderAnimation" @leave-cancelled="cancelFolderAnimation">
    <div class="explorer-node__children" v-if="node.isFolder && isOpen" :role="node.isRoot ? undefined : 'group'">
      <explorer-node v-for="node in node.folders" :key="node.item.id" :node="node" :depth="depth + 1"></explorer-node>
      <div v-if="newChild" class="explorer-node__new-child" :class="{'explorer-node__new-child--folder': newChild.isFolder}" :style="{paddingLeft: childLeftPadding}" @click.stop>
        <input type="text" class="text-input" v-focus @blur="submitNewChild()" @keydown.stop @keydown.enter="submitNewChild()" @keydown.esc.stop="submitNewChild(true)" v-model.trim="newChildName">
      </div>
      <explorer-node v-for="node in node.files" :key="node.item.id" :node="node" :depth="depth + 1"></explorer-node>
    </div>
    </transition>
  </div>
</template>

<script>
import { mapMutations, mapActions } from 'vuex';
import workspaceSvc from '../services/workspaceSvc';
import explorerSvc from '../services/explorerSvc';
import store from '../store';

const folderAnimations = new WeakMap();

export default {
  name: 'explorer-node', // Required for recursivity
  props: ['node', 'depth'],
  data: () => ({
    editingValue: '',
  }),
  computed: {
    leftPadding() {
      return `${this.depth * 15}px`;
    },
    childLeftPadding() {
      return `${(this.depth + 1) * 15}px`;
    },
    isSelected() {
      return !this.node.isRoot && store.state.explorer.selectedIds.includes(this.node.item.id);
    },
    isEditing() {
      return !this.node.isRoot && store.state.explorer.editingId === this.node.item.id;
    },
    isDragTarget() {
      return store.state.explorer.dragTargetId === this.node.item.id;
    },
    isDragTargetFolder() {
      const { dragTargetId } = store.state.explorer;
      if (dragTargetId === 'fake') {
        return this.node.isRoot;
      }
      const dragTargetNode = store.getters['explorer/nodeMap'][dragTargetId];
      const folderNode = dragTargetNode && (dragTargetNode.isFolder
        ? dragTargetNode
        : dragTargetNode.parentNode);
      return folderNode === this.node;
    },
    isOpen() {
      return store.state.explorer.openNodes[this.node.item.id] || this.node.isRoot;
    },
    newChild() {
      const { newChildNode } = store.state.explorer;
      if (newChildNode.isNil) {
        return false;
      }
      const parentNode = newChildNode.item.parentId
        && store.getters['explorer/nodeMap'][newChildNode.item.parentId];
      return (parentNode
        ? parentNode.item.id === this.node.item.id
        : this.node.isRoot) && newChildNode;
    },
    newChildName: {
      get() {
        return store.state.explorer.newChildNode.item.name;
      },
      set(value) {
        store.commit('explorer/setNewItemName', value);
      },
    },
    editingNodeName: {
      get() {
        return store.getters['explorer/editingNode'].item.name;
      },
      set(value) {
        this.editingValue = value.trim();
      },
    },
  },
  methods: {
    animateFolder(element, opening, done) {
      const height = element.getBoundingClientRect().height;
      this.cancelFolderAnimation(element);
      if (this.node.isRoot || !element.animate || window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        done();
        return;
      }
      const animation = element.animate([
        { height: opening ? '0px' : `${height}px`, opacity: opening ? 0 : 1, overflow: 'hidden' },
        { height: opening ? `${element.scrollHeight}px` : '0px', opacity: opening ? 1 : 0, overflow: 'hidden' },
      ], { duration: 300, easing: 'cubic-bezier(.4, 0, .2, 1)' });
      folderAnimations.set(element, animation);
      animation.finished.then(() => {
        folderAnimations.delete(element);
        done();
      }).catch(() => {});
    },
    expandFolder(element, done) {
      this.animateFolder(element, true, done);
    },
    collapseFolder(element, done) {
      this.animateFolder(element, false, done);
    },
    cancelFolderAnimation(element) {
      const animation = folderAnimations.get(element);
      if (animation) animation.cancel();
      folderAnimations.delete(element);
    },
    ...mapMutations('explorer', [
      'setEditingId',
    ]),
    ...mapActions('explorer', [
      'setDragTarget',
    ]),
    onItemClick(event) {
      if ((event.shiftKey || event.ctrlKey || event.metaKey) && store.getters['explorer/nodeMap'][this.node.item.id]) {
        event.stopPropagation();
        store.dispatch('explorer/selectNode', {
          id: this.node.item.id, range: event.shiftKey, toggle: event.ctrlKey || event.metaKey,
        });
        this.$el.closest('.explorer__tree')?.focus({ preventScroll: true });
        return;
      }
      // Blank rows bubble to the tree and clear its selection.
      if (this.select()) {
        event.stopPropagation();
      }
    },
    onItemMouseDown(event) {
      if (event.shiftKey || event.ctrlKey || event.metaKey) event.preventDefault();
    },
    select(id = this.node.item.id, doOpen = true) {
      const node = store.getters['explorer/nodeMap'][id];
      if (!node) {
        return false;
      }
      store.commit('explorer/setSelectedId', id);
      if (doOpen) {
        // Prevent from freezing the UI while loading the file
        setTimeout(() => {
          if (node.isFolder) {
            store.commit('explorer/toggleOpenNode', id);
          } else if (store.state.file.currentId !== id) {
            store.commit('file/setCurrentId', id);
          }
        }, 10);
      }
      return true;
    },
    async submitNewChild(cancel) {
      const { newChildNode } = store.state.explorer;
      if (!cancel && !newChildNode.isNil && newChildNode.item.name) {
        try {
          if (newChildNode.isFolder) {
            const item = await workspaceSvc.storeItem(newChildNode.item);
            this.select(item.id);
          } else {
            const item = await workspaceSvc.createFile(newChildNode.item);
            this.select(item.id);
          }
        } catch (e) {
          // Cancel
        }
      }
      store.commit('explorer/setNewItem', null);
    },
    async submitEdit(cancel) {
      const { item } = store.getters['explorer/editingNode'];
      const value = this.editingValue;
      this.setEditingId(null);
      if (!cancel && item.id && value && item.name !== value) {
        try {
          await workspaceSvc.storeItem({
            ...item,
            name: value,
          });
        } catch (e) {
          // Cancel
        }
      }
    },
    setDragSourceId(evt) {
      if (this.node.noDrag) {
        evt.preventDefault();
        return;
      }
      store.commit('explorer/setDragSourceId', this.node.item.id);
      // Fix for Firefox
      // See https://stackoverflow.com/a/3977637/1333165
      evt.dataTransfer.setData('Text', '');
    },
    onDrop() {
      const sourceNode = store.getters['explorer/dragSourceNode'];
      const targetNode = store.getters['explorer/dragTargetNodeFolder'];
      this.setDragTarget();
      if (!sourceNode.isNil
        && !targetNode.isNil
        && sourceNode.item.id !== targetNode.item.id
      ) {
        workspaceSvc.storeItem({
          ...sourceNode.item,
          parentId: targetNode.item.id,
        });
      }
    },
    async onContextMenu(evt) {
      if (this.isSelected || this.select(undefined, false)) {
        evt.preventDefault();
        evt.stopPropagation();
        const item = await store.dispatch('contextMenu/open', {
          coordinates: {
            left: evt.clientX,
            top: evt.clientY,
          },
          items: [{
            name: 'New file',
            disabled: !this.node.isFolder || this.node.isTrash || store.getters['explorer/selectedNodes'].length > 1,
            perform: () => explorerSvc.newItem(false),
          }, {
            name: 'New folder',
            disabled: !this.node.isFolder || this.node.isTrash || this.node.isTemp || store.getters['explorer/selectedNodes'].length > 1,
            perform: () => explorerSvc.newItem(true),
          }, {
            type: 'separator',
          }, {
            name: 'Rename',
            disabled: this.node.isTrash || this.node.isTemp || store.getters['explorer/selectedNodes'].length > 1,
            perform: () => this.setEditingId(this.node.item.id),
          }, {
            name: this.node.isTrash ? 'Empty Trash' : this.node.isInTrash ? 'Delete permanently' : 'Delete',
            perform: () => explorerSvc.deleteItem(),
          }],
        });
        if (item) {
          item.perform();
        }
      }
    },
  },
};
</script>

<style lang="scss">
$item-font-size: 14px;

.explorer-node--drag-target {
  background-color: rgb(0 128 255 / 20%);
}

.explorer-node__item {
  position: relative;
  cursor: pointer;
  font-size: $item-font-size;
  overflow: hidden;
  white-space: nowrap;
  text-overflow: ellipsis;
  padding-right: 5px;

  .explorer-node--selected > & {
    background-color: rgb(0 0 0 / 20%);

    .explorer__tree:focus & {
      background-color: #39f;
      color: #fff;
    }
  }

  .explorer__tree--new-item & {
    opacity: 0.33;
  }

  .explorer-node__location {
    float: right;
    width: 18px;
    height: 18px;
    margin: 2px 1px;
  }
}

.explorer-node--trash,
.explorer-node--temp {
  color: rgb(0 0 0 / 50%);
}

.explorer-node--folder > .explorer-node__item,
.explorer-node--folder > .explorer-node__item-editor,
.explorer-node__new-child--folder {
  &::before {
    content: '';
    position: absolute;
    top: 50%;
    width: 6px;
    height: 6px;
    margin-left: -12px;
    border-right: 1.5px solid currentColor;
    border-bottom: 1.5px solid currentColor;
    transform: translateY(-50%) rotate(-45deg);
    transition: transform 300ms cubic-bezier(.4, 0, .2, 1);
  }
}

.explorer-node--folder.explorer-node--open > .explorer-node__item,
.explorer-node--folder.explorer-node--open > .explorer-node__item-editor {
  &::before {
    transform: translateY(-65%) rotate(45deg);
  }
}

$new-child-height: 25px;

.explorer-node__root-drop-zone {
  min-height: 32px;
}

.explorer-node__item-editor,
.explorer-node__new-child {
  position: relative;
  padding: 1px 10px;

  .text-input {
    font-size: $item-font-size;
    padding: 2px;
    height: $new-child-height;
  }
}
</style>
