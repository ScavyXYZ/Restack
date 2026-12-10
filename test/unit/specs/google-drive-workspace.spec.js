import localDbSvc from '../../../src/services/localDbSvc';
import { notebookRecords } from '../../../src/services/driveWorkspaceAdapter';
import { recordKey } from '../../../src/libs/driveSyncModel';
import utils from '../../../src/services/utils';

describe('synchronized workspace persistence', () => {
  it('applies complete background notes atomically and rejects a stale snapshot from another tab', async () => {
    const id = `drive-${utils.uid()}`;
    const key = recordKey(id, 'file', 'note');
    const initial = { [key]: { name: 'Note', parentId: null, text: 'Original', properties: '\n', comments: {}, discussions: {} } };
    await localDbSvc.createWorkspaceDatabase(id);
    await localDbSvc.applyDriveWorkspace(id, {}, initial, notebookRecords);
    const read = async () => {
      const items = [];
      await localDbSvc.readWorkspaceItems(id, item => items.push(item)).promise;
      return notebookRecords(id, items);
    };
    expect(await read()).toEqual(initial);
    const newer = { [key]: { ...initial[key], text: 'Newer local text' } };
    await localDbSvc.applyDriveWorkspace(id, initial, newer, notebookRecords);
    await expect(localDbSvc.applyDriveWorkspace(id, initial, {}, notebookRecords)).rejects.toThrow('changed in another tab');
    expect(await read()).toEqual(newer);
    await localDbSvc.applyDriveWorkspace(id, newer, {}, notebookRecords);
    expect(await read()).toEqual({});
  });

  it('does not turn an unreadable local note into an empty cloud note or include credentials/layout state', () => {
    expect(() => notebookRecords('main', [{ id: 'note', type: 'file', name: 'Note', hash: 1 }])).toThrow('content is unavailable');
    expect(notebookRecords('main', [
      { id: 'tokens', type: 'data', hash: 1, data: { secret: 'not uploaded' } },
      { id: 'layoutSettings', type: 'data', hash: 1 },
      { id: 'note/contentState', type: 'contentState', hash: 1 },
    ])).toEqual({});
  });
});
