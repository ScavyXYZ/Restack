# Google Drive synchronization

## Configure the site once

1. Create or select a project in [Google Cloud Console](https://console.cloud.google.com/). Enable the **Google Drive API**.
2. Configure the Google Auth Platform consent screen: app name, support email, audience, and the scope `https://www.googleapis.com/auth/drive.appdata`. For an External app in Testing, add the Google accounts that will test it. Complete Google's publishing requirements before making it available to other users.
3. Create an OAuth client of type **Web application**. Add the exact origins where Restack is hosted under **Authorized JavaScript origins**. For this repository use `https://scavyxyz.github.io`; for local testing add `http://localhost:4178` and/or `http://127.0.0.1:4178`. Origins include a port but no path; `/stackedit-serverless/app/` is not part of an origin. No client secret is used by this static application.
4. In GitHub repository **Settings → Secrets and variables → Actions → Variables**, set `GOOGLE_CLIENT_ID` to the client ID (ending in `.apps.googleusercontent.com`). The verification/deployment workflow passes this public value into the build. Use the same OAuth project/client for every deployment whose notes should synchronize.
5. Rebuild/deploy. Locally, set the `GOOGLE_CLIENT_ID` environment variable before `npm run build` or `npm start`. Open **Menu → Google Drive → Connect Google Drive**. Connect the same account on each device.

If the variable is absent, the notebook still works offline; its Drive panel explains that the site owner needs to configure Google. This is intentionally not an invitation for every notebook user to create their own OAuth application.

## What sync does

- Connecting uploads **all local workspaces** and merges the connected account's existing Restack workspaces. Only connect an account where you want those notes stored. Disconnect before choosing another account; the local notes remain, so connecting another account would copy those notes to it too.
- Restack requests only `drive.appdata`, not access to other Drive documents. Revisions live in the application's private `appDataFolder`, not a visible Markdown folder or Google Docs. This data belongs to the Google account and counts against its storage. It is not end-to-end encrypted; Google can access the data stored in Drive.
- Local changes are queued after 3 seconds of inactivity; incoming changes are checked every 30 seconds and when the window gains focus or connectivity returns. Retry delays grow up to 5 minutes on errors. The app must be open, the browser must support Web Locks, and Google authorization must be valid. Offline edits stay local until the next successful sync.
- Workspace names and IDs, folders, files, text, properties, discussions/comments, Trash moves, and permanent deletions synchronize. Cursor/selection state, layout, palettes, credentials, and local backups do not. Removing a workspace while connected also removes it from the synchronized catalogue; the confirmation explains this. A concurrent edit can recover the workspace.
- Google access tokens are short-lived. Tokens are kept in **sessionStorage for this tab** to survive workspace reloads, never in localStorage, exported backups, cloud revisions, or source control. Other devices/tabs authorize themselves. After a token expires or a tab session ends, click **Reconnect Google Drive**. Static hosting cannot silently maintain long-lived, unattended sync without a backend holding refresh credentials.
- **Disconnect this browser** cancels requests and automatic sync and clears this browser's linked-account marker. Other open tabs of this site also stop; local notes and remote data remain. It does not revoke the app's account-wide Google grant or erase Drive data. Google's account settings can revoke that access separately.
- Keep independent exported backups. Resetting/clearing browser storage removes local state. Google Drive app data can be cleared through Drive settings; disconnect all devices before clearing it, otherwise a connected device can upload its cached revisions again.

## Conflict and failure handling

Each upload creates an immutable revision with explicit parent revision IDs. Devices do not overwrite a shared mutable snapshot and do not rely on synchronized clocks. The local outbox is saved in IndexedDB before uploading. Interrupted/ambiguous uploads retry the same revision ID; duplicate Drive files for that ID do not create duplicate notes.

Independent edits to different notes merge. Concurrent differing revisions of one note keep one deterministic primary version and separate notes named `… (conflict …)`. A concurrent deletion cannot silently discard an edited version. Rename/move conflicts select a deterministic location; note contents stay available. A note edited concurrently with workspace removal can create a **Recovered workspace**. Review conflict copies and keep the desired text; later edits and deletion of conflict copies synchronize normally.

Incoming writes check the local snapshot again before applying. A keystroke or another tab's saved change during a request causes a retry, rather than replacement of newer local text. Background workspace writes compare and update inside one IndexedDB transaction. Failed or disconnected requests leave local content available.

Immutable revisions currently retain previous note contents in app data and grow over time; permanent deletion removes a note from the current synchronized view, **not from every historical revision**. There is no compaction or account-wide history-erasure UI yet. Do not treat permanent deletion as erasure of old Drive data. Export a backup before clearing app data or changing OAuth projects.

## Reference

- [Google Identity Services token model](https://developers.google.com/identity/oauth2/web/guides/use-token-model)
- [Drive application data folder](https://developers.google.com/workspace/drive/api/guides/appdata)
