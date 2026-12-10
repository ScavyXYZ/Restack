<template>
  <div class="workspace-quick" @keydown="onKeydown" @focusout="onFocusout">
    <h2 class="workspace-quick__name" :title="currentWorkspace.name">{{currentWorkspace.name}}</h2>
    <button ref="trigger" class="workspace-quick__trigger" type="button" aria-label="Switch workspace" title="Switch workspace" aria-haspopup="dialog" :aria-expanded="opened" :aria-controls="opened ? 'workspace-quick-popup' : undefined" :disabled="busy" @click="toggle">
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 7h16m-4-4 4 4-4 4M20 17H4m4-4-4 4 4 4" /></svg>
    </button>
    <transition name="workspace-popup">
    <div v-if="opened" id="workspace-quick-popup" ref="popup" class="workspace-quick__popup" role="dialog" aria-label="Workspaces" :aria-busy="busy" :inert="!opened ? '' : null">
      <template v-if="!creating">
        <button v-for="workspace in workspacesById" :key="workspace.id" class="workspace-quick__choice" :class="{'workspace-quick__choice--current': workspace.id === currentWorkspace.id}" :aria-label="workspace.name" :aria-current="workspace.id === currentWorkspace.id ? 'page' : undefined" :disabled="busy" @click="switchTo(workspace.id)">
          <span>{{workspace.name}}</span><svg v-if="workspace.id === currentWorkspace.id" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="m5 12 4 4 10-10" /></svg>
        </button>
        <button class="workspace-quick__new" type="button" :disabled="busy" @click="startCreating"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>New workspace</button>
      </template>
      <form v-else class="workspace-quick__form" @submit.prevent="create">
        <label for="quick-workspace-name">Workspace name</label>
        <input id="quick-workspace-name" ref="nameInput" class="text-input" v-model="newName" maxlength="80" placeholder="e.g. Work or Personal" :disabled="busy" :aria-invalid="Boolean(error)" :aria-describedby="error ? 'quick-workspace-error' : undefined">
        <button class="button button--resolve" type="submit" :disabled="busy || !newName.trim()">{{busy ? 'Opening…' : 'Create workspace'}}</button>
        <button class="workspace-quick__cancel" type="button" :disabled="busy" @click="backToList">Back</button>
      </form>
      <p v-if="error" id="quick-workspace-error" class="workspace-quick__error" role="alert">{{error}}</p>
    </div>
    </transition>
  </div>
</template>

<script>
import { mapGetters } from 'vuex';
import localWorkspaceSvc from '../services/localWorkspaceSvc';

export default {
  data: () => ({ opened: false, creating: false, newName: '', error: '', busy: false }),
  computed: {
    ...mapGetters('workspace', ['currentWorkspace', 'workspacesById']),
  },
  mounted() {
    document.addEventListener('pointerdown', this.onOutside);
  },
  beforeUnmount() {
    document.removeEventListener('pointerdown', this.onOutside);
  },
  methods: {
    toggle() {
      if (this.opened) this.close();
      else {
        this.opened = true;
        this.creating = false;
        this.error = '';
        this.$nextTick(() => this.$el.querySelector('.workspace-quick__popup [aria-current="page"]')?.focus());
      }
    },
    close(restoreFocus = false) {
      this.opened = false;
      if (restoreFocus) this.$el.querySelector('.workspace-quick__trigger')?.focus();
    },
    onOutside(event) {
      if (!this.$el.contains(event.target)) this.close();
    },
    onFocusout(event) {
      if (event.relatedTarget && !this.$el.contains(event.relatedTarget)) this.close();
    },
    onKeydown(event) {
      if (!this.opened) return;
      if (event.key === 'Escape') {
        event.stopPropagation();
        this.close(true);
      } else if (!this.creating && ['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) {
        event.preventDefault();
        const buttons = [...this.$el.querySelectorAll('.workspace-quick__popup button')];
        let index = buttons.indexOf(document.activeElement) + (event.key === 'ArrowDown' ? 1 : -1);
        if (event.key === 'Home') index = 0;
        if (event.key === 'End') index = buttons.length - 1;
        buttons[(index + buttons.length) % buttons.length].focus();
      }
    },
    backToList() {
      this.creating = false;
      this.error = '';
      this.$nextTick(() => this.$el.querySelector('.workspace-quick__new')?.focus());
    },
    startCreating() {
      this.creating = true;
      this.error = '';
      this.$nextTick(() => this.$el.querySelector('#quick-workspace-name')?.focus());
    },
    async create() {
      if (this.busy || !this.newName.trim()) return;
      this.busy = true;
      this.error = '';
      try {
        const id = await localWorkspaceSvc.create(this.newName);
        await localWorkspaceSvc.open(id);
      } catch (error) {
        this.error = error.message || 'Could not create this workspace.';
        this.busy = false;
      }
    },
    async switchTo(id) {
      if (id === this.currentWorkspace.id) {
        this.close(true);
        return;
      }
      this.busy = true;
      this.error = '';
      try {
        await localWorkspaceSvc.open(id);
      } catch (error) {
        this.error = error.message || 'Could not open this workspace.';
        this.busy = false;
      }
    },
  },
};
</script>

<style lang="scss">
.workspace-quick { position: relative; display: flex; align-items: center; gap: 10px; flex: none; min-height: 56px; padding: 4px 14px 4px 18px; box-sizing: border-box; }
.workspace-quick__name { flex: 1; min-width: 0; margin: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--glass-text); font-size: 14px; font-weight: 600; line-height: 1.5; }
.workspace-quick__trigger { display: flex; align-items: center; justify-content: center; flex: none; width: 36px; height: 36px; padding: 8px; border: 0; border-radius: 5px; color: var(--glass-muted); background: transparent; cursor: pointer; }
.workspace-quick__trigger:hover, .workspace-quick__trigger[aria-expanded="true"] { background: var(--glass-hover); color: var(--glass-text); }
.workspace-quick svg { width: 18px; height: 18px; flex: none; }
.workspace-quick__popup { position: absolute; z-index: 10; top: calc(100% - 2px); left: 12px; right: 12px; max-height: min(520px, 70vh); overflow-y: auto; padding: 6px; border: 1px solid var(--glass-line); border-radius: 8px; background: var(--glass-floating); box-shadow: var(--glass-shadow); }
.workspace-quick__choice, .workspace-quick__new { display: flex; align-items: center; justify-content: space-between; gap: 10px; width: 100%; min-height: 44px; padding: 10px; border: 0; border-radius: 4px; color: var(--glass-text); background: transparent; font: inherit; font-size: 13px; text-align: left; cursor: pointer; }
.workspace-quick__choice span { min-width: 0; overflow-wrap: anywhere; }
.workspace-quick__choice:hover, .workspace-quick__new:hover { background: var(--glass-hover); }
.workspace-quick__choice--current { background: var(--glass-selected); }
.workspace-quick__new { justify-content: flex-start; margin-top: 6px; border-top: 1px solid var(--glass-line); border-radius: 0; }
.workspace-quick__form { display: grid; gap: 10px; padding: 8px; }
.workspace-quick__form label { font-size: 13px; }
.workspace-quick__form .text-input { box-sizing: border-box; width: 100%; min-height: 44px; padding: 8px; }
.workspace-quick__form .button { min-height: 44px; white-space: normal; font-size: 13px; }
.workspace-quick__cancel { min-height: 36px; border: 0; background: transparent; color: var(--glass-muted); font: inherit; font-size: 13px; cursor: pointer; }
.workspace-quick__error { margin: 8px; color: var(--glass-text); font-size: 13px; line-height: 1.5; }
.workspace-popup-enter-active, .workspace-popup-leave-active { transition: opacity 160ms ease, transform 160ms ease; }
.workspace-popup-enter-from, .workspace-popup-leave-to { opacity: 0; transform: translateY(-6px); }
@media (max-width: 650px) { .workspace-quick__trigger { width: 44px; height: 44px; } }
</style>
