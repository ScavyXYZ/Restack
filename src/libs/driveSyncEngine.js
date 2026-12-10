import { createCommit, equal, materialize, recordKey, validateCommit } from './driveSyncModel';

export const emptyJournal = () => ({ commits: {}, uploaded: {}, baseline: {}, heads: {} });

export default class DriveSyncEngine {
  constructor({ drive, storage, workspace, uid, active = () => true }) {
    Object.assign(this, { drive, storage, workspace, uid, active });
  }

  checkActive() {
    if (!this.active()) throw new DOMException('Synchronization stopped.', 'AbortError');
  }

  async sync() {
    const journal = await this.storage.load() || emptyJournal();
    const capture = async () => {
      const local = await this.workspace.snapshot();
      this.checkActive();
      const commit = createCommit(this.uid(), local, journal.baseline, journal.heads);
      if (commit) {
        journal.commits[commit.id] = commit;
        // Persist the outbox before any network request; failed uploads retry the
        // very same immutable revision, including after a browser restart.
        journal.baseline = local;
        commit.changes.forEach(change => {
          journal.heads[recordKey(change.workspaceId, change.kind, change.id)] = [commit.id];
        });
        await this.storage.save(journal);
      }
      return local;
    };
    await capture();
    this.checkActive();
    const files = await this.drive.list();
    for (const file of files) {
      this.checkActive();
      // The revision ID is also stored as a private Drive file property.
      if (journal.uploaded[file.revision]) continue;
      const commit = validateCommit(await this.drive.read(file.id));
      if (commit.id !== file.revision) throw new Error('Google Drive revision does not match its metadata.');
      const known = journal.commits[commit.id];
      if (known && !equal(known, commit)) throw new Error('Conflicting Google Drive revision IDs.');
      journal.commits[commit.id] = commit;
      journal.uploaded[commit.id] = true;
    }
    this.checkActive();
    await this.storage.save(journal);
    // Keep edits made during downloads causal to the last locally applied state,
    // rather than treating newly downloaded revisions as edits the user saw.
    const beforeApply = await capture();
    const merged = materialize(journal.commits);
    await this.workspace.apply(beforeApply, merged.records);
    this.checkActive();
    journal.baseline = merged.records;
    journal.heads = merged.heads;
    await this.storage.save(journal);
    for (const commit of Object.values(journal.commits)) {
      this.checkActive();
      if (journal.uploaded[commit.id]) continue;
      await this.drive.write(commit);
      this.checkActive();
      journal.uploaded[commit.id] = true;
      await this.storage.save(journal);
    }
    return { conflicts: merged.conflicts };
  }
}
