import { vi } from 'vitest'

Object.defineProperty(globalThis, 'IS_REACT_ACT_ENVIRONMENT', {
  configurable: true,
  value: true,
  writable: true,
})

/** Node 22+ exposes a localStorage getter that stays undefined without --localstorage-file. */
function memoryStorage(): Storage {
  const rows = new Map<string, string>()
  return {
    get length() {
      return rows.size
    },
    clear() {
      rows.clear()
    },
    getItem(key) {
      return rows.has(key) ? rows.get(key)! : null
    },
    key(index) {
      return [...rows.keys()][index] ?? null
    },
    removeItem(key) {
      rows.delete(key)
    },
    setItem(key, value) {
      rows.set(String(key), String(value))
    },
  }
}

function localStorageReady(value: unknown): value is Storage {
  return Boolean(value && typeof (value as Storage).clear === 'function')
}

if (
  !localStorageReady(globalThis.localStorage) ||
  (typeof window !== 'undefined' && !localStorageReady(window.localStorage))
) {
  const storage = memoryStorage()
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: storage })
  if (typeof window !== 'undefined') {
    Object.defineProperty(window, 'localStorage', { configurable: true, value: storage })
  }
}

if (!HTMLElement.prototype.scrollIntoView) {
  HTMLElement.prototype.scrollIntoView = vi.fn()
}
