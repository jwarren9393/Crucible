/**
 * Brave Shields fingerprinting can strip `navigator.userAgentData` while leaving
 * a UA that still matches `/Safari\//` and (sometimes) fails Chrom(e|ium) checks.
 * Dexie then treats the browser as Safari 14 and polls `indexedDB.databases()`
 * every 100ms until it settles (`idbReady`). If that API hangs under Shields,
 * the interval never clears → 100% CPU and multi-GB RAM on an empty Home screen.
 *
 * Fix:
 * 1. Restore a minimal `userAgentData` so Dexie skips the Safari workaround.
 * 2. Race every `databases()` call with a short timeout as a belt-and-suspenders.
 *
 * Import this module before Dexie.
 */
export {};

const TIMEOUT_MS = 100;

try {
  if (typeof navigator !== 'undefined' && !('userAgentData' in navigator)) {
    Object.defineProperty(navigator, 'userAgentData', {
      configurable: true,
      enumerable: false,
      get() {
        return {
          brands: [
            { brand: 'Chromium', version: '120' },
            { brand: 'Not=A?Brand', version: '24' },
          ],
          mobile: false,
          platform: 'Windows',
        };
      },
    });
  }
} catch {
  /* locked-down environments */
}

try {
  if (typeof indexedDB !== 'undefined' && typeof indexedDB.databases === 'function') {
    const original = indexedDB.databases.bind(indexedDB);
    indexedDB.databases = function cruciblePatchedDatabases(): Promise<IDBDatabaseInfo[]> {
      return new Promise<IDBDatabaseInfo[]>((resolve, reject) => {
        let settled = false;
        const timer = setTimeout(() => {
          if (settled) return;
          settled = true;
          resolve([]);
        }, TIMEOUT_MS);
        try {
          Promise.resolve(original())
            .then((value) => {
              if (settled) return;
              settled = true;
              clearTimeout(timer);
              resolve(value);
            })
            .catch((err: unknown) => {
              if (settled) return;
              settled = true;
              clearTimeout(timer);
              reject(err);
            });
        } catch (err) {
          if (settled) return;
          settled = true;
          clearTimeout(timer);
          reject(err);
        }
      });
    };
  }
} catch {
  /* non-browser / locked-down environments */
}
