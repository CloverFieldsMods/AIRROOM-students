export interface StorageLike {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
  removeItem?: (key: string) => void;
}

export function readMigratedStorageItem(
  storage: StorageLike | null | undefined,
  primaryKey: string,
  legacyKeys: readonly string[] = [],
): string | null {
  if (!storage) return null;
  try {
    const primary = storage.getItem(primaryKey);
    if (primary !== null) return primary;

    for (const legacyKey of legacyKeys) {
      if (!legacyKey || legacyKey === primaryKey) continue;
      const legacyValue = storage.getItem(legacyKey);
      if (legacyValue !== null) {
        try {
          storage.setItem(primaryKey, legacyValue);
        } catch {
          // Ignore storage quota issues during migration write-back
        }
        return legacyValue;
      }
    }
    return null;
  } catch {
    return null;
  }
}

export function readMigratedBrowserStorage(
  primaryKey: string,
  legacyKeys: readonly string[] = [],
): string | null {
  if (typeof window === "undefined") return null;
  try {
    return readMigratedStorageItem(window.localStorage, primaryKey, legacyKeys);
  } catch {
    return null;
  }
}
