# Restack

A static, browser-based Markdown notebook based on [StackEdit](https://github.com/benweet/stackedit).

https://scavyxyz.github.io/Restack/

## What it does

Write and organize Markdown files in local browser workspaces. Changes save to this browser automatically, and the installed or cached application can be used offline. Workspace search finds names and Markdown content across nested folders and unopened notes.

Import Markdown and HTML, export individual notes as Markdown or styled HTML with its styles and rendering assets included, print from the browser, and download a workspace backup. Mermaid diagrams, mathematical notation, syntax highlighting, and rich Markdown remain supported.

Use **Appearance** (the gear button beside the main menu) to choose Light or Dark mode and a color palette. The same controls are available in **Menu → Settings → Appearance**. Choose **OK** to save; Cancel restores your previous appearance.

Google Drive sync is optional. Connect the same Google account through **Menu → Google Drive** on each device to synchronize workspaces, folders, Markdown, file properties, comments, and Trash automatically. Concurrent note edits produce separate conflict copies. Without connecting, notes stay in this browser. Keep a workspace backup somewhere safe.

Site owners must configure a Google OAuth Client ID before the Connect button is available. See [Google Drive setup and synchronization behavior](docs/google-drive-sync.md).

## Run the static site

This repository has no backend service. GitHub Actions publishes this fork to GitHub Pages on pushes to `main`. To serve a production build locally:

```bash
npm ci
npm run build
python3 -m http.server 8010 --directory dist
```

Then open `http://localhost:8010` in a browser. Links and image URLs authored in notes remain external and may still require an internet connection in the notebook or exported HTML.

## Build and test

Use Node.js 24 LTS and npm 10 or newer:

```bash
npm ci
npm run build
npm run lint
npm run unit
npm run browser-smoke
```

To run the Explorer regression checks in both browsers:

```bash
npx playwright install chromium firefox
npm run browser-smoke -- --explorer-only
```

The GitHub Actions verification job gates deployment on the build and functional tests. The dependency audit runs in a separate job and reports failures in the workflow.
The browser harness serves the real build under a nested path. `npm version patch|minor|major` updates the version locally; it does not push or publish. GitHub Actions builds the static site.

## Credits

- [StackEdit Serverless](https://github.com/privapps/stackedit-serverless)
- [StackEdit](https://github.com/benweet/stackedit)
