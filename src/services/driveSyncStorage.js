// Notebook revisions and baselines are cached separately from exported backups.
// OAuth credentials are never written to this database.
export default function driveSyncStorage(key) {
  const transact = (mode, operation) => new Promise((resolve, reject) => {
    const request = indexedDB.open('restack-google-drive-v1', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('accounts');
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const db = request.result;
      const tx = db.transaction('accounts', mode);
      let result;
      tx.oncomplete = () => { db.close(); resolve(result); };
      tx.onabort = () => { db.close(); reject(tx.error || new Error('Could not save synchronization state.')); };
      const itemRequest = operation(tx.objectStore('accounts'));
      itemRequest.onsuccess = () => { result = itemRequest.result; };
    };
  });
  return {
    load: () => transact('readonly', table => table.get(key)),
    save: value => transact('readwrite', table => table.put(value, key)),
  };
}
