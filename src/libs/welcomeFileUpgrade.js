import legacyHashes from '../data/legacyWelcomeHashes.json';
import welcomeFile from '../data/welcomeFile.md';

const knownTemplates = new Set(legacyHashes);

export const canUpgradeWelcome = (file, content) => file?.name === 'Welcome file'
  && !['trash', 'temp'].includes(file.parentId)
  && typeof content?.text === 'string'
  && !content.properties?.trim()
  && !Object.keys(content.comments || {}).length
  && !Object.keys(content.discussions || {}).length;

// Compare full SHA-256 fingerprints of shipped templates, never a title alone
// or a short content hash. Personal edits must never be replaced by a new guide.
export default async function welcomeFileUpgrade(file, content) {
  if (!canUpgradeWelcome(file, content) || typeof crypto === 'undefined' || !crypto.subtle) return null;
  const originalText = content.text;
  try {
    const bytes = new TextEncoder().encode(originalText.replace(/\r\n?/g, '\n'));
    const digest = await crypto.subtle.digest('SHA-256', bytes);
    const fingerprint = [...new Uint8Array(digest)].map(value => value.toString(16).padStart(2, '0')).join('');
    return content.text === originalText && canUpgradeWelcome(file, content)
      && knownTemplates.has(fingerprint) ? welcomeFile : null;
  } catch {
    // An unavailable digest must not prevent opening a local note.
    return null;
  }
}
