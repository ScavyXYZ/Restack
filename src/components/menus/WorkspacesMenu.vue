<template>
  <div class="side-bar__panel side-bar__panel--menu workspace-picker">
    <p class="workspace-picker__intro">Separate notebooks for work, personal notes, or a project. Each workspace has its own files and folders, saved in this browser.</p>
    <form class="workspace-picker__form" @submit.prevent="createWorkspace">
      <label for="new-workspace-name">New workspace</label>
      <input id="new-workspace-name" class="text-input" v-model="newName" placeholder="e.g. Personal or Work" maxlength="80" :disabled="busy" :aria-invalid="Boolean(error)" :aria-describedby="error ? 'workspace-error' : undefined">
      <button class="button button--resolve" type="submit" :disabled="busy || !newName.trim()">{{busy ? 'Opening…' : 'Create & open workspace'}}</button>
    </form>
    <p v-if="error" id="workspace-error" class="workspace-picker__error" role="alert">{{error}}</p>
    <div class="workspace-picker__list" aria-label="Your workspaces">
      <button v-for="(workspace, id) in workspacesById" :key="id" class="workspace-picker__item" :class="{'workspace-picker__item--current': currentWorkspace.id === id}" :aria-current="currentWorkspace.id === id ? 'page' : undefined" :disabled="busy" @click="openWorkspace(id)">
        <icon-database></icon-database>
        <span class="workspace-picker__name">{{workspace.name}}</span>
        <span class="workspace-picker__current" v-if="currentWorkspace.id === id">Current</span>
        <svg v-else class="workspace-picker__open" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="m9 6 6 6-6 6" /></svg>
      </button>
    </div>
    <menu-entry @click.native="manageWorkspaces">
      <template #icon><icon-settings></icon-settings></template>
      <div>Manage workspaces</div>
      <span>Rename or remove a workspace.</span>
    </menu-entry>
  </div>
</template>

<script>
import { mapGetters } from 'vuex';
import MenuEntry from './common/MenuEntry';
import store from '../../store';
import localWorkspaceSvc from '../../services/localWorkspaceSvc';

export default {
  components: { MenuEntry },
  data: () => ({ newName: '', busy: false, error: '' }),
  computed: {
    ...mapGetters('workspace', ['workspacesById', 'currentWorkspace']),
  },
  methods: {
    async createWorkspace() {
      if (this.busy || !this.newName.trim()) return;
      this.busy = true;
      this.error = '';
      try {
        const id = await localWorkspaceSvc.create(this.newName);
        this.newName = '';
        await localWorkspaceSvc.open(id);
      } catch (error) {
        this.error = error.message || 'Could not create this workspace. Try again.';
        this.busy = false;
      }
    },
    async openWorkspace(id) {
      if (this.busy) return;
      if (id === this.currentWorkspace.id) {
        store.dispatch('data/toggleSideBar', false);
        return;
      }
      this.busy = true;
      this.error = '';
      try {
        await localWorkspaceSvc.open(id);
      } catch (error) {
        this.error = error.message || 'Could not open this workspace. Try again.';
        this.busy = false;
      }
    },
    async manageWorkspaces() {
      try {
        await store.dispatch('modal/open', 'workspaceManagement');
      } catch (e) { /* Cancel */ }
    },
  },
};
</script>

<style lang="scss">
.workspace-picker__intro { margin: 0 0 24px; color: var(--glass-muted); font-size: 14px; line-height: 1.65; }
.workspace-picker__form { display: grid; gap: 10px; margin-bottom: 22px; }
.workspace-picker__form label { font-size: 14px; font-weight: 600; }
.workspace-picker__form .text-input { width: 100%; min-height: 44px; padding: 10px 12px; box-sizing: border-box; }
.workspace-picker__form .button { min-height: 44px; white-space: normal; padding: 10px; }
.workspace-picker__error { color: var(--glass-text); font-size: 14px; line-height: 1.5; }
.workspace-picker__list { display: grid; gap: 6px; margin-bottom: 20px; }
.workspace-picker__item { display: flex; align-items: center; gap: 10px; width: 100%; min-height: 48px; padding: 12px; border: 1px solid transparent; border-radius: 6px; background: transparent; color: var(--glass-text); font: inherit; text-align: left; cursor: pointer; }
.workspace-picker__item:hover { background: var(--glass-hover); }
.workspace-picker__item--current { border-color: var(--glass-line); background: var(--glass-selected); }
.workspace-picker__item .icon { width: 18px; height: 18px; flex: none; }
.workspace-picker__name { flex: 1; min-width: 0; overflow-wrap: anywhere; font-size: 14px; }
.workspace-picker__current { font-size: 12px; color: var(--glass-muted); }
.workspace-picker__open { opacity: .6; }
</style>
