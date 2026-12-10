import DriveSyncEngine from '../../../src/libs/driveSyncEngine';
import { createCommit, materialize, recordKey, validateCommit } from '../../../src/libs/driveSyncModel';
import driveSyncStorage from '../../../src/services/driveSyncStorage';

const clone = value => JSON.parse(JSON.stringify(value));
const main = recordKey('main', 'workspace', 'main');
const note = recordKey('main', 'file', 'note');
const text = value => ({ name: 'Note', parentId: null, text: value, properties: '\n', discussions: {}, comments: {} });

function fixture() {
  const remote = new Map();
  let offline = false;
  let sequence = 0;
  const drive = {
    async list() {
      if (offline) throw new Error('Offline');
      return [...remote.keys()].map(id => ({ id, revision: id }));
    },
    async read(id) { return clone(remote.get(id)); },
    async write(commit) {
      if (offline) throw new Error('Offline');
      remote.set(commit.id, clone(commit));
    },
  };
  const device = (name, initial = { [main]: { name: 'Main workspace' } }) => {
    let records = clone(initial);
    let journal;
    const storage = {
      async load() { return journal ? clone(journal) : undefined; },
      async save(value) { journal = clone(value); },
    };
    const workspace = {
      async snapshot() { return clone(records); },
      async apply(before, after) {
        expect(records).toEqual(before);
        records = clone(after);
      },
    };
    const restart = () => new DriveSyncEngine({ drive, storage, workspace, uid: () => `${name}-${++sequence}` });
    return {
      engine: restart(), restart,
      get records() { return records; },
      get journal() { return journal; },
    };
  };
  return { device, drive, remote, offline: value => { offline = value; } };
}

describe('automatic Google Drive synchronization', () => {
  it('downloads workspaces, folders, notes, properties and Trash to another device and converges without extra uploads', async () => {
    const f = fixture();
    const workspace = recordKey('work', 'workspace', 'work');
    const folder = recordKey('work', 'folder', 'folder');
    const file = recordKey('work', 'file', 'file');
    const a = f.device('a', {
      [main]: { name: 'Main workspace' }, [workspace]: { name: 'Work' },
      [folder]: { name: 'Projects', parentId: null },
      [file]: { ...text('Original'), parentId: 'folder', properties: 'title: Hello\n' },
    });
    const b = f.device('b');
    await a.engine.sync(); await b.engine.sync();
    expect(b.records).toEqual(a.records);
    b.records[file].parentId = 'trash';
    b.records[workspace].name = 'My work';
    await b.engine.sync(); await a.engine.sync();
    expect(a.records).toEqual(b.records);
    const count = f.remote.size;
    await a.engine.sync(); await b.engine.sync();
    expect(f.remote.size).toBe(count);
    delete b.records[file];
    await b.engine.sync(); await a.engine.sync();
    expect(a.records[file]).toBeUndefined();
  });

  it('keeps both concurrent offline note versions, retries the persisted outbox after restart, and converges', async () => {
    const f = fixture();
    const a = f.device('a', { [main]: { name: 'Main' }, [note]: text('Original') });
    const b = f.device('b');
    await a.engine.sync(); await b.engine.sync();
    a.records[note].text = 'Edited on A';
    b.records[note].text = 'Edited on B';
    f.offline(true);
    await expect(a.engine.sync()).rejects.toThrow('Offline');
    await expect(b.engine.sync()).rejects.toThrow('Offline');
    expect(Object.keys(a.journal.commits).length).toBeGreaterThan(1);
    f.offline(false);
    await a.restart().sync(); await b.restart().sync(); await a.restart().sync();
    expect(a.records).toEqual(b.records);
    const notes = Object.values(a.records).filter(value => value.text);
    expect(notes.map(value => value.text).sort()).toEqual(['Edited on A', 'Edited on B']);
    const copy = Object.keys(a.records).find(key => a.records[key].name.includes('(conflict'));
    delete a.records[copy];
    await a.engine.sync(); await b.engine.sync();
    expect(Object.values(b.records).filter(value => value.text)).toHaveLength(1);
  });

  it('merges independent edits and includes keystrokes made while a request is in flight', async () => {
    const f = fixture();
    const second = recordKey('main', 'file', 'second');
    const a = f.device('a', { [main]: { name: 'Main' }, [note]: text('One'), [second]: text('Two') });
    const b = f.device('b');
    await a.engine.sync(); await b.engine.sync();
    b.records[second].text = 'Remote edit';
    await b.engine.sync();
    const list = f.drive.list;
    f.drive.list = async () => { a.records[note].text = 'Typed during request'; return list(); };
    await a.engine.sync();
    expect(a.records[note].text).toBe('Typed during request');
    expect(a.records[second].text).toBe('Remote edit');
    expect(Object.keys(a.records).filter(key => key.includes('conflict'))).toHaveLength(0);
  });

  it('never drops a note edited concurrently with deletion or workspace removal', async () => {
    const workspace = recordKey('work', 'workspace', 'work');
    const file = recordKey('work', 'file', 'note');
    const baseline = { [workspace]: { name: 'Work' }, [file]: text('Original') };
    const first = createCommit('first', baseline);
    const heads = materialize({ first }).heads;
    const deletion = createCommit('delete', {}, baseline, heads);
    const editing = createCommit('edit', { ...baseline, [file]: text('Keep this') }, baseline, heads);
    const result = materialize({ first, deletion, editing });
    expect(result.records[file].text).toBe('Keep this');
    expect(result.records[workspace].name).toBe('Recovered workspace');
    expect(materialize({ first, deletion }).records).toEqual({});
  });

  it('keeps edits made during a download concurrent with the unseen remote version', async () => {
    const f = fixture();
    const a = f.device('a', { [main]: { name: 'Main' }, [note]: text('Original') });
    const b = f.device('b');
    await a.engine.sync(); await b.engine.sync();
    b.records[note].text = 'Unseen remote version';
    await b.engine.sync();
    const list = f.drive.list;
    f.drive.list = async () => { a.records[note].text = 'Typed before seeing remote'; return list(); };
    await a.engine.sync();
    expect(Object.values(a.records).filter(value => value.text).map(value => value.text).sort())
      .toEqual(['Typed before seeing remote', 'Unseen remote version']);
  });

  it('repairs cyclic folder moves consistently regardless of download order', () => {
    const first = recordKey('main', 'folder', 'first');
    const second = recordKey('main', 'folder', 'second');
    const a = createCommit('a', { [first]: { name: 'A', parentId: 'second' } });
    const b = createCommit('b', { [second]: { name: 'B', parentId: 'first' } });
    expect(materialize({ a, b }).records).toEqual(materialize({ b, a }).records);
    expect(materialize({ a, b }).records[first].parentId).toBeNull();
    expect(materialize({ a, b }).records[second].parentId).toBeNull();
  });

  it('treats duplicate downloads and an ambiguous upload retry as one revision', async () => {
    const f = fixture();
    const a = f.device('a', { [main]: { name: 'Main' }, [note]: text('Text') });
    const write = f.drive.write;
    f.drive.write = async commit => { await write(commit); throw new Error('Connection lost after upload'); };
    await expect(a.engine.sync()).rejects.toThrow('Connection lost');
    f.drive.write = write;
    await a.engine.sync();
    expect(f.remote.size).toBe(1);
    expect(Object.values(a.records).filter(value => value.text)).toHaveLength(1);
  });

  it('does not apply or upload after disconnecting during a download', async () => {
    const commit = createCommit('remote', { [main]: { name: 'Main' }, [note]: text('Private') });
    const storage = { load: async () => undefined, save: vi.fn() };
    const workspace = { snapshot: async () => ({}), apply: vi.fn() };
    let active = true;
    const drive = {
      list: async () => [{ id: 'remote', revision: 'remote' }],
      read: async () => { active = false; return commit; }, write: vi.fn(),
    };
    const engine = new DriveSyncEngine({ drive, storage, workspace, uid: () => 'local', active: () => active });
    await expect(engine.sync()).rejects.toMatchObject({ name: 'AbortError' });
    expect(workspace.apply).not.toHaveBeenCalled();
    expect(drive.write).not.toHaveBeenCalled();
  });

  it('rejects damaged revisions and prototype keys without modifying local notes', () => {
    expect(() => validateCommit({ format: 'other', id: 'test', changes: [] })).toThrow();
    const commit = createCommit('first', { [note]: text('Safe') });
    commit.changes[0].workspaceId = '__proto__';
    expect(() => validateCommit(commit)).toThrow();
  });

  it('isolates persisted sync state by Google account', async () => {
    const first = driveSyncStorage('client:account-a');
    const second = driveSyncStorage('client:account-b');
    await first.save({ baseline: { private: 'A' } });
    expect(await first.load()).toEqual({ baseline: { private: 'A' } });
    expect(await second.load()).toBeUndefined();
  });
});
