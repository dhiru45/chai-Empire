/**
 * Key-value storage adapters behind a common async interface, so the
 * SaveManager can dual-write (localStorage for speed, IndexedDB for
 * durability) in the browser and use an in-memory store in tests — the same
 * strategy that kept prototype saves alive across storage-eviction quirks.
 */
export interface KeyValueStore {
  readonly name: string
  get(key: string): Promise<string | null>
  set(key: string, value: string): Promise<void>
  remove(key: string): Promise<void>
}

export class MemoryStore implements KeyValueStore {
  readonly name = 'memory'
  private data = new Map<string, string>()

  get(key: string): Promise<string | null> {
    return Promise.resolve(this.data.get(key) ?? null)
  }
  set(key: string, value: string): Promise<void> {
    this.data.set(key, value)
    return Promise.resolve()
  }
  remove(key: string): Promise<void> {
    this.data.delete(key)
    return Promise.resolve()
  }
}

export class LocalStorageStore implements KeyValueStore {
  readonly name = 'localStorage'

  get(key: string): Promise<string | null> {
    try {
      return Promise.resolve(localStorage.getItem(key))
    } catch {
      return Promise.resolve(null)
    }
  }
  set(key: string, value: string): Promise<void> {
    try {
      localStorage.setItem(key, value)
    } catch {
      /* quota / privacy mode — IDB copy still lands */
    }
    return Promise.resolve()
  }
  remove(key: string): Promise<void> {
    try {
      localStorage.removeItem(key)
    } catch {
      /* ignore */
    }
    return Promise.resolve()
  }
}

const IDB_NAME = 'chai-tycoon'
const IDB_STORE = 'saves'
const IDB_VERSION = 1

function openIdb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('indexedDB unavailable'))
      return
    }
    const req = indexedDB.open(IDB_NAME, IDB_VERSION)
    req.onerror = () => reject(req.error ?? new Error('IDB open failed'))
    req.onsuccess = () => resolve(req.result)
    req.onupgradeneeded = () => {
      const db = req.result
      if (!db.objectStoreNames.contains(IDB_STORE)) db.createObjectStore(IDB_STORE)
    }
  })
}

export class IdbStore implements KeyValueStore {
  readonly name = 'indexedDB'

  private async run<T>(
    mode: IDBTransactionMode,
    op: (store: IDBObjectStore) => IDBRequest<T>,
  ): Promise<T | undefined> {
    const db = await openIdb()
    return new Promise<T | undefined>((resolve, reject) => {
      let settled = false
      const finish = (err: unknown, val?: T) => {
        if (settled) return
        settled = true
        db.close()
        if (err) reject(err instanceof Error ? err : new Error(String(err)))
        else resolve(val)
      }
      try {
        const tx = db.transaction(IDB_STORE, mode)
        tx.onerror = () => finish(tx.error)
        tx.onabort = () => finish(tx.error ?? new Error('IDB transaction aborted'))
        const req = op(tx.objectStore(IDB_STORE))
        req.onerror = () => finish(req.error)
        req.onsuccess = () => finish(undefined, req.result)
      } catch (e) {
        finish(e)
      }
    })
  }

  async get(key: string): Promise<string | null> {
    try {
      const v = await this.run<unknown>('readonly', (s) => s.get(key) as IDBRequest<unknown>)
      return typeof v === 'string' ? v : null
    } catch {
      return null
    }
  }
  async set(key: string, value: string): Promise<void> {
    try {
      await this.run('readwrite', (s) => s.put(value, key))
    } catch {
      /* localStorage copy still lands */
    }
  }
  async remove(key: string): Promise<void> {
    try {
      await this.run('readwrite', (s) => s.delete(key))
    } catch {
      /* ignore */
    }
  }
}
