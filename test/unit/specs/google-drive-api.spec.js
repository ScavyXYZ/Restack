import googleDriveApi, { authorizeGoogle } from '../../../src/services/googleDriveApi';

afterEach(() => vi.unstubAllGlobals());

describe('Google Drive API boundary', () => {
  it('uses the private app data space, paginates, reads content, and creates immutable multipart revisions', async () => {
    const fetch = vi.fn()
      .mockResolvedValueOnce({ ok: true, json: async () => ({ files: [{ id: 'one', appProperties: { revision: 'r1' } }], nextPageToken: 'next' }) })
      .mockResolvedValueOnce({ ok: true, json: async () => ({ files: [{ id: 'two', appProperties: { revision: 'r2' } }] }) })
      .mockResolvedValue({ ok: true, json: async () => ({ id: 'result' }) });
    vi.stubGlobal('fetch', fetch);
    const api = googleDriveApi('access-token', new AbortController().signal);
    expect(await api.list()).toEqual([{ id: 'one', revision: 'r1' }, { id: 'two', revision: 'r2' }]);
    expect(new URL(fetch.mock.calls[0][0]).searchParams.get('spaces')).toBe('appDataFolder');
    expect(new URL(fetch.mock.calls[1][0]).searchParams.get('pageToken')).toBe('next');
    await api.read('file-id');
    expect(fetch.mock.calls[2][0]).toContain('file-id?alt=media');
    await api.write({ id: 'revision', changes: [] });
    const [url, options] = fetch.mock.calls[3];
    expect(url).toContain('uploadType=multipart');
    expect(options.method).toBe('POST');
    expect(options.headers.Authorization).toBe('Bearer access-token');
    expect(options.credentials).toBe('omit');
    expect(options.body).toContain('"parents":["appDataFolder"]');
    expect(options.body).toContain('"revision":"revision"');
    expect(options.body).not.toContain('access-token');
  });

  it.each([401, 403, 429, 503])('surfaces Drive errors without treating them as an empty notebook (%s)', async status => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, status }));
    await expect(googleDriveApi('token').list()).rejects.toMatchObject({ status });
  });

  it('requests only app data access and handles consent denial and popup closure', async () => {
    let config;
    const requestAccessToken = vi.fn();
    vi.stubGlobal('google', { accounts: { oauth2: { initTokenClient: value => { config = value; return { requestAccessToken }; } } } });
    const denied = authorizeGoogle('client');
    expect(config.scope).toBe('https://www.googleapis.com/auth/drive.appdata');
    expect(config.include_granted_scopes).toBe(false);
    config.callback({ error: 'access_denied' });
    await expect(denied).rejects.toThrow('not granted');
    const closed = authorizeGoogle('client');
    config.error_callback({ type: 'popup_closed' });
    await expect(closed).rejects.toThrow('closed or blocked');
    const granted = authorizeGoogle('client');
    config.callback({ access_token: 'token', expires_in: 3600, scope: config.scope });
    expect(await granted).toMatchObject({ token: 'token' });
    expect(requestAccessToken).toHaveBeenCalledWith({ prompt: 'select_account' });
  });
});
