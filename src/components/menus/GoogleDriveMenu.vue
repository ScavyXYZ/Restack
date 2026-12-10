<template>
  <div class="side-bar__panel side-bar__panel--menu drive-menu">
    <svg class="drive-menu__mark" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="m8 3 8 0 7 12-4 7H5l-4-7 7-12Z"/><path d="m8 3 7 12H1m22 0H9l-4 7m4-7 7-12"/></svg>
    <h2>Your notebook, everywhere.</h2>
    <p>Connect the same Google account on each device. All your local workspaces, folders, notes, and Trash sync automatically while Restack is open.</p>
    <template v-if="!sync.configured">
      <p class="drive-menu__notice" role="status">Google Drive is not configured on this site yet.</p>
      <a href="https://github.com/ScavyXYZ/stackedit-serverless/blob/design/liquid-glass/docs/google-drive-sync.md" target="_blank" rel="noopener noreferrer">Setup instructions for the site owner</a>
    </template>
    <template v-else>
      <p v-if="sync.account" class="drive-menu__account">{{sync.account}}</p>
      <p class="drive-menu__status" role="status" aria-live="polite">{{statusLabel}}</p>
      <p v-if="sync.error" class="drive-menu__error" role="alert">{{sync.error}}</p>
      <button v-if="needsConnection" class="button button--resolve drive-menu__action" :disabled="!sync.ready || sync.status === 'connecting'" @click="connect">{{sync.status === 'connecting' ? 'Connecting…' : sync.status === 'reconnect' ? 'Reconnect Google Drive' : 'Connect Google Drive'}}</button>
      <template v-else>
        <button class="button button--resolve drive-menu__action" :disabled="sync.status === 'syncing' || sync.status === 'offline'" @click="syncNow">{{sync.status === 'syncing' ? 'Syncing…' : 'Sync now'}}</button>
        <button class="button drive-menu__action" @click="disconnect">Disconnect this browser</button>
      </template>
      <button v-if="!sync.ready && sync.error && needsConnection" class="button drive-menu__action" @click="prepare">Retry Google sign-in</button>
      <p v-if="sync.lastSynced" class="drive-menu__small">Last synced {{lastSyncedLabel}}.</p>
      <p v-if="sync.conflicts" class="drive-menu__notice">Concurrent edits were kept. Look for notes with “conflict” in their names.</p>
    </template>
    <p class="drive-menu__small">Your notebook stays available offline. Changes upload when you reconnect. Conflicting note versions are kept as separate copies.</p>
    <p class="drive-menu__small">Only Restack’s private app data is accessible. Other Drive files stay private. Google may ask you to reconnect when access expires. Disconnecting keeps your local notes and the Drive copy.</p>
    <p class="drive-menu__small">Sync history can retain earlier versions of deleted notes. Keep an independent backup.</p>
  </div>
</template>

<script>
import googleDriveSyncSvc, { driveSyncState } from '../../services/googleDriveSyncSvc';

export default {
  data: () => ({ sync: driveSyncState }),
  computed: {
    needsConnection() { return ['disconnected', 'reconnect', 'connecting'].includes(this.sync.status); },
    lastSyncedLabel() { return new Date(this.sync.lastSynced).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }); },
    statusLabel() {
      return {
        disconnected: 'Not connected', connecting: 'Connecting to Google…', connected: 'Connected',
        syncing: 'Syncing your workspaces…', synced: 'All changes synced',
        offline: 'Offline — changes are saved on this device', reconnect: 'Reconnect to resume sync',
        error: 'Saved locally — sync will retry',
      }[this.sync.status];
    },
  },
  mounted() { googleDriveSyncSvc.prepare(); },
  methods: {
    connect() { googleDriveSyncSvc.connect(); },
    disconnect() { googleDriveSyncSvc.disconnect(); },
    syncNow() { googleDriveSyncSvc.sync(true); },
    prepare() { googleDriveSyncSvc.prepare(); },
  },
};
</script>

<style lang="scss">
.drive-menu { padding: 24px 20px; }
.drive-menu__mark { width: 30px; height: 30px; color: var(--glass-muted); }
.drive-menu h2 { font-size: 22px; line-height: 1.3; margin: 20px 0 14px; }
.drive-menu h2::after { display: none; }
.drive-menu p { font-size: 14px; line-height: 1.65; overflow-wrap: anywhere; }
.drive-menu__action { display: block; width: 100%; min-height: 44px; margin: 10px 0; white-space: normal; }
.drive-menu .drive-menu__small { font-size: 12px; color: var(--glass-muted); margin-top: 22px; }
.drive-menu__account { font-weight: 600; }
.drive-menu__status { color: var(--glass-muted); }
.drive-menu__error { color: var(--glass-danger); }
.drive-menu__notice { border-left: 2px solid var(--glass-line); padding-left: 12px; }
.drive-menu a { color: var(--glass-text); font-size: 13px; line-height: 1.6; }
</style>
