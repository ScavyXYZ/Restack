const scope = 'https://www.googleapis.com/auth/drive.appdata';
const apiRoot = 'https://www.googleapis.com/drive/v3';
let identityPromise;

export function loadGoogleIdentity() {
  if (window.google?.accounts?.oauth2) return Promise.resolve();
  if (!identityPromise) identityPromise = new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    const timeout = setTimeout(() => script.onerror(), 20000);
    script.onload = () => { clearTimeout(timeout); resolve(); };
    script.onerror = () => {
      clearTimeout(timeout);
      identityPromise = null;
      script.remove();
      reject(new Error('Could not load Google sign-in. Check your connection and try again.'));
    };
    document.head.appendChild(script);
  });
  return identityPromise;
}

// Call synchronously from the Connect button after loadGoogleIdentity resolves.
export function authorizeGoogle(clientId) {
  return new Promise((resolve, reject) => {
    window.google.accounts.oauth2.initTokenClient({
      client_id: clientId,
      scope,
      include_granted_scopes: false,
      callback: response => {
        if (response.error || !response.access_token
          || !response.scope?.split(' ').includes(scope)) {
          reject(new Error('Google Drive access was not granted. Your local notes are unchanged.'));
        } else resolve({ token: response.access_token, expiresAt: Date.now() + Number(response.expires_in) * 1000 });
      },
      error_callback: () => reject(new Error('Google sign-in was closed or blocked. Try connecting again.')),
    }).requestAccessToken({ prompt: 'select_account' });
  });
}

export class DriveApiError extends Error {
  constructor(status) {
    const message = status === 401 ? 'Google access expired. Reconnect to resume automatic sync.'
      : status === 403 ? 'Google Drive refused access. Check Drive API access and your storage quota.'
        : 'Google Drive is unavailable. Changes remain on this device and will retry automatically.';
    super(message);
    this.status = status;
  }
}

export default function googleDriveApi(token, signal) {
  const request = async (url, options = {}) => {
    const response = await fetch(url, {
      ...options,
      headers: { ...options.headers, Authorization: `Bearer ${token}` },
      signal,
      credentials: 'omit',
      cache: 'no-store',
    });
    if (!response.ok) throw new DriveApiError(response.status);
    return response.json();
  };
  return {
    account: async () => {
      const { user } = await request(`${apiRoot}/about?fields=user(permissionId,displayName,emailAddress)`);
      if (!user?.permissionId) throw new Error('Could not identify the connected Google Drive account.');
      return user;
    },
    async list() {
      const files = [];
      let pageToken;
      do {
        const params = new URLSearchParams({
          spaces: 'appDataFolder',
          q: "trashed = false and appProperties has { key='restackSync' and value='v1' }",
          fields: 'nextPageToken,files(id,appProperties)',
          pageSize: '1000',
          ...(pageToken ? { pageToken } : {}),
        });
        const page = await request(`${apiRoot}/files?${params}`);
        files.push(...(page.files || []).map(file => ({ id: file.id, revision: file.appProperties?.revision })));
        pageToken = page.nextPageToken;
      } while (pageToken);
      return files;
    },
    read: id => request(`${apiRoot}/files/${encodeURIComponent(id)}?alt=media`),
    write: commit => {
      const boundary = `restack_${commit.id}`;
      const metadata = {
        name: `restack-${commit.id}.json`,
        parents: ['appDataFolder'],
        mimeType: 'application/json',
        appProperties: { restackSync: 'v1', revision: commit.id },
      };
      const body = `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(metadata)}\r\n`
        + `--${boundary}\r\nContent-Type: application/json\r\n\r\n${JSON.stringify(commit)}\r\n--${boundary}--`;
      return request('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id', {
        method: 'POST', headers: { 'Content-Type': `multipart/related; boundary=${boundary}` }, body,
      });
    },
  };
}
