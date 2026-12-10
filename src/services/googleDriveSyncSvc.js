import Vue from 'vue';
import store from '../store';
import utils from './utils';
import googleDriveApi, { authorizeGoogle, loadGoogleIdentity } from './googleDriveApi';
import driveSyncStorage from './driveSyncStorage';
import workspace from './driveWorkspaceAdapter';
import DriveSyncEngine from '../libs/driveSyncEngine';

const clientId = typeof GOOGLE_CLIENT_ID === 'undefined' ? '' : GOOGLE_CLIENT_ID;
const sessionKey = `restack.drive.session.${clientId}`;
const accountKey = `restack.drive.account.${clientId}`;
export const driveSyncState = Vue.observable({
  configured: Boolean(clientId), ready: false, status: 'disconnected',
  account: '', error: '', lastSynced: null, conflicts: 0,
});

let generation = 0;
let controller;
let session;
let timer;
let busy = false;
let initialized = false;
let failures = 0;
let retryAt = 0;
const setState = patch => Object.assign(driveSyncState, patch);
const clearSession = () => { session = null; sessionStorage.removeItem(sessionKey); };

const service = {
  async prepare() {
    if (!clientId || driveSyncState.ready) return;
    try {
      await loadGoogleIdentity();
      setState({ ready: true, error: '' });
    } catch (error) { setState({ error: error.message }); }
  },
  async connect() {
    if (!driveSyncState.ready || busy) return;
    if (!navigator.locks) {
      setState({ error: 'Automatic sync needs a browser with Web Locks support. Update your browser and try again.' });
      return;
    }
    const current = ++generation;
    controller?.abort();
    controller = new AbortController();
    setState({ status: 'connecting', error: '' });
    try {
      const credentials = await authorizeGoogle(clientId);
      if (generation !== current) return;
      const account = await googleDriveApi(credentials.token, controller.signal).account();
      if (generation !== current) return;
      session = { ...credentials, account };
      // Session-only credentials survive workspace reloads, never backups or
      // localStorage. Identity is revalidated against Drive before reconnecting.
      sessionStorage.setItem(sessionKey, JSON.stringify(session));
      localStorage.setItem(accountKey, JSON.stringify({ id: account.permissionId, name: account.emailAddress || account.displayName }));
      setState({ account: account.emailAddress || account.displayName, status: 'connected' });
      retryAt = 0;
      await this.sync();
    } catch (error) {
      if (generation !== current) return;
      clearSession();
      setState({ status: 'disconnected', error: error.message });
    }
  },
  disconnect(unlink = true) {
    generation += 1;
    controller?.abort();
    clearTimeout(timer);
    clearSession();
    if (unlink) localStorage.removeItem(accountKey);
    setState({ status: 'disconnected', account: '', error: '', lastSynced: null, conflicts: 0 });
  },
  schedule() {
    if (!session) return;
    clearTimeout(timer);
    timer = setTimeout(() => this.sync(), Math.max(3000, retryAt - Date.now()));
  },
  async sync(force = false) {
    if (!session || busy) return;
    if (force) retryAt = 0;
    if (navigator.onLine === false) { setState({ status: 'offline' }); return; }
    if (session.expiresAt <= Date.now() + 30000) {
      clearSession();
      setState({ status: 'reconnect', error: 'Google access expired. Reconnect to resume automatic sync.' });
      return;
    }
    if (Date.now() < retryAt) { this.schedule(); return; }
    busy = true;
    const current = generation;
    const active = () => generation === current && !controller.signal.aborted;
    setState({ status: 'syncing', error: '' });
    try {
      if (!navigator.locks) throw new Error('This browser cannot coordinate automatic sync between tabs.');
      const result = await navigator.locks.request('restack-google-drive-sync', { signal: controller.signal }, async () => {
        if (!active()) throw new DOMException('Synchronization stopped.', 'AbortError');
        const drive = googleDriveApi(session.token, controller.signal);
        const engine = new DriveSyncEngine({
          drive, workspace: {
            snapshot: () => workspace.snapshot(),
            apply: (before, after) => {
              if (!active()) throw new DOMException('Synchronization stopped.', 'AbortError');
              return workspace.apply(before, after, active);
            },
          },
          storage: driveSyncStorage(`${clientId}:${session.account.permissionId}`),
          uid: () => utils.uid(), active,
        });
        return engine.sync();
      });
      if (!active()) return;
      failures = 0;
      retryAt = 0;
      setState({ status: 'synced', lastSynced: Date.now(), conflicts: result.conflicts });
      if (workspace.removedCurrentWorkspace) {
        window.location.hash = 'workspaceId=main';
        window.location.reload();
      }
    } catch (error) {
      if (generation !== current || error.name === 'AbortError') return;
      if (error.status === 401) {
        clearSession();
        setState({ status: 'reconnect', error: error.message });
      } else {
        failures += 1;
        retryAt = Date.now() + Math.min(300000, 3000 * (2 ** Math.min(failures, 7)));
        setState({ status: navigator.onLine === false ? 'offline' : 'error', error: error.message });
        this.schedule();
      }
    } finally { busy = false; }
  },
  async init() {
    if (initialized || !clientId || store.state.light) return;
    initialized = true;
    store.subscribe(mutation => {
      if (/^(file|folder|content)\/(setItem|patchItem|deleteItem)$/.test(mutation.type)
        || mutation.type === 'data/setItem' && mutation.payload.id === 'workspaces') this.schedule();
    });
    window.addEventListener('online', () => { retryAt = 0; this.sync(); });
    window.addEventListener('offline', () => { if (session) setState({ status: 'offline' }); });
    window.addEventListener('focus', () => this.sync());
    window.addEventListener('storage', event => {
      if (event.key === accountKey) {
        let linked;
        try { linked = JSON.parse(event.newValue); } catch { /* Invalid metadata is disconnected. */ }
        if (!linked || session && linked.id !== session.account.permissionId) this.disconnect(false);
      }
    });
    setInterval(() => this.sync(), 30000);
    const current = generation;
    try {
      const linked = JSON.parse(localStorage.getItem(accountKey) || 'null');
      const saved = JSON.parse(sessionStorage.getItem(sessionKey) || 'null');
      if (!linked) { clearSession(); return; }
      setState({ account: linked.name, status: 'reconnect' });
      if (!saved?.token || saved.expiresAt <= Date.now() + 30000) { clearSession(); return; }
      controller = new AbortController();
      const account = await googleDriveApi(saved.token, controller.signal).account();
      if (generation !== current) return;
      if (account.permissionId !== linked.id || account.permissionId !== saved.account?.permissionId) {
        clearSession();
        return;
      }
      session = { ...saved, account };
      await this.sync();
    } catch (error) {
      if (generation !== current) return;
      clearSession();
      setState({ status: 'reconnect', error: 'Reconnect to Google Drive to resume synchronization.' });
    }
  },
};

export default service;
