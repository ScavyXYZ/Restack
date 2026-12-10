import { webcrypto } from 'node:crypto';
import welcomeFileUpgrade from '../../../src/libs/welcomeFileUpgrade';
import welcomeFile from '../../../src/data/welcomeFile.md';
import previousWelcome from '../fixtures/legacyWelcome.md';

const file = () => ({ id: 'welcome', name: 'Welcome file', parentId: null });
const content = () => ({ text: previousWelcome, properties: '\n', comments: {}, discussions: {} });

beforeEach(() => vi.stubGlobal('crypto', webcrypto));
afterEach(() => vi.unstubAllGlobals());

describe('Restack welcome guide updates', () => {
  it('replaces the exact previous default, including Windows line endings', async () => {
    expect(await welcomeFileUpgrade(file(), content())).toBe(welcomeFile);
    expect(await welcomeFileUpgrade(file(), { ...content(), text: previousWelcome.replace(/\r?\n/g, '\r\n') })).toBe(welcomeFile);
  });

  it('preserves personal text and the current guide', async () => {
    expect(await welcomeFileUpgrade(file(), { ...content(), text: `${previousWelcome}\nMy own notes` })).toBeNull();
    expect(await welcomeFileUpgrade(file(), { ...content(), text: welcomeFile })).toBeNull();
  });

  it('preserves renamed, deleted, temporary and annotated welcome notes', async () => {
    expect(await welcomeFileUpgrade({ ...file(), name: 'My notebook' }, content())).toBeNull();
    for (const parentId of ['trash', 'temp']) {
      expect(await welcomeFileUpgrade({ ...file(), parentId }, content())).toBeNull();
    }
    expect(await welcomeFileUpgrade(file(), { ...content(), properties: 'title: My guide' })).toBeNull();
    expect(await welcomeFileUpgrade(file(), { ...content(), comments: { annotation: 'Keep this paragraph' } })).toBeNull();
    expect(await welcomeFileUpgrade(file(), { ...content(), discussions: { thread: {} } })).toBeNull();
  });

  it('does not replace text edited while its fingerprint is being checked', async () => {
    const originalDigest = webcrypto.subtle.digest.bind(webcrypto.subtle);
    let finish;
    vi.spyOn(webcrypto.subtle, 'digest').mockImplementationOnce((...args) => new Promise(resolve => {
      finish = async () => resolve(await originalDigest(...args));
    }));
    const note = content();
    const pending = welcomeFileUpgrade(file(), note);
    note.text += '\nEdited while opening';
    await finish();
    expect(await pending).toBeNull();
  });

  it('keeps opening notes when secure hashing is unavailable', async () => {
    vi.stubGlobal('crypto', {});
    expect(await welcomeFileUpgrade(file(), content())).toBeNull();
  });
});
