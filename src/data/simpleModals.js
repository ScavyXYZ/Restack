const simpleModal = (contentHtml, rejectText, resolveText, danger = false) => ({
  contentHtml: typeof contentHtml === 'function' ? contentHtml : () => contentHtml,
  danger,
  rejectText,
  resolveText,
});

const escapeHtml = value => String(value).replace(/[&<>"']/g, character => ({
  '"': '&quot;',
  '&': '&amp;',
  "'": '&#39;',
  '<': '&lt;',
  '>': '&gt;',
}[character]));

/* eslint sort-keys: "error" */
export default {
  folderDeletion: simpleModal(
    config => `<p>You are about to delete the folder <b>${escapeHtml(config.item.name)}</b>. Its files will be moved to Trash. Are you sure?</p>`,
    'No',
    'Yes, delete',
    true,
  ),
  itemsDeletion: simpleModal(
    (config) => {
      const parts = [];
      if (config.moveCount) parts.push(`<p>Move <b>${config.moveCount} file${config.moveCount === 1 ? '' : 's'}</b> to Trash?</p>`);
      if (config.permanentCount) parts.push(`<p>Permanently delete <b>${config.permanentCount} file${config.permanentCount === 1 ? '' : 's'}</b> from Trash or temporary notes? This cannot be undone.</p>`);
      if (config.folderCount) parts.push(`<p>Remove <b>${config.folderCount} folder${config.folderCount === 1 ? '' : 's'}</b> after processing their files.</p>`);
      return parts.join('');
    },
    'Cancel',
    'Delete selected',
    true,
  ),
  permanentDeletion: simpleModal(
    config => `<p>Permanently delete <b>${escapeHtml(config.item.name)}</b>? This cannot be undone.</p>`,
    'Cancel',
    'Delete permanently',
    true,
  ),
  removeWorkspace: simpleModal(
    config => config.driveConnected
      ? '<p>Remove this workspace from this browser and your connected devices when Google Drive sync resumes? Notes edited concurrently on another device will be recovered.</p>'
      : '<p>You are about to remove a workspace locally. Are you sure?</p>',
    'No',
    'Yes, remove',
    true,
  ),
  reset: simpleModal(
    '<p>This will clean all your workspaces locally. Are you sure?</p>',
    'No',
    'Yes, clean',
    true,
  ),
  stripName: simpleModal(
    config => `<p><b>${escapeHtml(config.item.name)}</b> contains illegal characters. Do you want to strip them?</p>`,
    'No',
    'Yes, strip',
  ),
  tempFileDeletion: simpleModal(
    config => `<p>You are about to permanently delete the temporary file <b>${escapeHtml(config.item.name)}</b>. Are you sure?</p>`,
    'No',
    'Yes, delete',
    true,
  ),
  tempFolderDeletion: simpleModal(
    '<p>You are about to permanently delete all the temporary files. Are you sure?</p>',
    'No',
    'Yes, delete all',
    true,
  ),
  trashDeletion: simpleModal(
    '<p>Permanently delete everything in Trash? This cannot be undone.</p>',
    'Cancel',
    'Empty Trash',
    true,
  ),
  unauthorizedName: simpleModal(
    config => `<p><b>${escapeHtml(config.item.name)}</b> is an unauthorized name.</p>`,
    'Ok',
  ),
};
