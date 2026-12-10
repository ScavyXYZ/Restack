const fixture = vi.hoisted(() => ({
  authorize: vi.fn(), account: vi.fn(), sync: vi.fn(), loadIdentity: vi.fn(),
}));
vi.mock('../../../src/services/googleDriveApi', () => ({
  default: () => ({ account: fixture.account }),
  authorizeGoogle: fixture.authorize,
  loadGoogleIdentity: fixture.loadIdentity,
}));
vi.mock('../../../src/libs/driveSyncEngine', () => ({
  default: class { sync() { return fixture.sync(); } },
}));

const sessionKey = 'restack.drive.session.test-client';
const accountKey = 'restack.drive.account.test-client';
let service;
let state;

beforeEach(async () => {
  vi.useFakeTimers();
  localStorage.clear(); sessionStorage.clear();
  vi.stubGlobal('GOOGLE_CLIENT_ID', 'test-client');
  vi.stubGlobal('navigator', { onLine: true, locks: { request: async (name, options, callback) => callback() } });
  fixture.authorize.mockReset().mockResolvedValue({ token: 'session-only-secret', expiresAt: Date.now() + 3600000 });
  fixture.account.mockReset().mockResolvedValue({ permissionId: 'account', emailAddress: 'person@example.test' });
  fixture.sync.mockReset().mockResolvedValue({ conflicts: 0 });
  fixture.loadIdentity.mockReset().mockResolvedValue();
  const module = await import('../../../src/services/googleDriveSyncSvc');
  service = module.default; state = module.driveSyncState;
  state.ready = false;
});

afterEach(() => {
  service?.disconnect();
  vi.clearAllTimers(); vi.useRealTimers(); vi.unstubAllGlobals();
});

describe('Google Drive session lifecycle', () => {
  it('syncs after explicit consent, keeps tokens out of localStorage, and stops after disconnect', async () => {
    await service.prepare(); await service.connect();
    expect(state.status).toBe('synced');
    expect(JSON.parse(sessionStorage.getItem(sessionKey)).token).toBe('session-only-secret');
    expect(localStorage.getItem(accountKey)).not.toContain('session-only-secret');
    expect(state.account).toBe('person@example.test');
    service.disconnect();
    await service.sync();
    expect(fixture.sync).toHaveBeenCalledTimes(1);
    expect(sessionStorage.getItem(sessionKey)).toBeNull();
    expect(localStorage.getItem(accountKey)).toBeNull();
  });

  it('asks for reconnection when access expires without opening an unsolicited authorization popup', async () => {
    await service.prepare(); await service.connect();
    await vi.advanceTimersByTimeAsync(3600000);
    await service.sync();
    expect(state.status).toBe('reconnect');
    expect(fixture.authorize).toHaveBeenCalledTimes(1);
    expect(sessionStorage.getItem(sessionKey)).toBeNull();
  });

  it('preserves offline changes and resumes after connectivity returns', async () => {
    await service.prepare(); await service.connect();
    navigator.onLine = false;
    await service.sync();
    expect(state.status).toBe('offline');
    expect(fixture.sync).toHaveBeenCalledTimes(1);
    navigator.onLine = true;
    await service.sync();
    expect(state.status).toBe('synced');
    expect(fixture.sync).toHaveBeenCalledTimes(2);
  });

  it('handles revoked tokens and denied consent without uploading', async () => {
    await service.prepare();
    fixture.authorize.mockRejectedValueOnce(new Error('Denied'));
    await service.connect();
    expect(state.status).toBe('disconnected');
    expect(fixture.sync).not.toHaveBeenCalled();
    await service.connect();
    fixture.sync.mockRejectedValueOnce(Object.assign(new Error('Expired'), { status: 401 }));
    await service.sync();
    expect(state.status).toBe('reconnect');
    expect(sessionStorage.getItem(sessionKey)).toBeNull();
  });

  it('does not resume a saved session after disconnecting during identity validation', async () => {
    localStorage.setItem(accountKey, JSON.stringify({ id: 'account', name: 'Person' }));
    sessionStorage.setItem(sessionKey, JSON.stringify({ token: 'token', expiresAt: Date.now() + 3600000, account: { permissionId: 'account' } }));
    let finish;
    fixture.account.mockReturnValueOnce(new Promise(resolve => { finish = resolve; }));
    const initializing = service.init();
    service.disconnect();
    finish({ permissionId: 'account' });
    await initializing;
    expect(state.status).toBe('disconnected');
    expect(fixture.sync).not.toHaveBeenCalled();
  });
});
