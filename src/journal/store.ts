import type { JournalWorld, Postcard, WorldEvent } from './model'

/**
 * The journal's storage: IndexedDB in this browser — device-local, never
 * synchronised (the world saves go to Firestore when signed in; the journal
 * doesn't). Four stores:
 *
 *   events     memories: one per world event (model.ts), keyed `${world}|${key}`, indexed by world
 *   postcards  postcard metadata, indexed by world
 *   images     the pictures, apart from the metadata: per postcard its photo (JPEG) and a
 *              thumbnail; the finished card is composed again from the photo when needed
 *   worlds     the worlds with journal records, by key, with their last known name
 *
 * Images never go in localStorage, a world save or a Firestore document.
 * Every call can fail (a private window, a full disk): the errors carry a
 * sentence for the player.
 */

const DB = 'wildform-journal'
const VERSION = 1

export class JournalError extends Error {}

function wrap<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => reject(friendly(req.error))
  })
}

function friendly(e: DOMException | null): JournalError {
  if (e?.name === 'QuotaExceededError') return new JournalError('There’s no room left in this browser’s storage for the journal. Delete some postcards, or download them, and try again.')
  return new JournalError(`The journal couldn’t be saved in this browser${e?.message ? ` (${e.message})` : ''}.`)
}

let opening: Promise<IDBDatabase> | null = null
function db(): Promise<IDBDatabase> {
  if (opening) return opening
  opening = new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') return reject(new JournalError('This browser has no storage for the journal.'))
    const req = indexedDB.open(DB, VERSION)
    req.onupgradeneeded = () => {
      const d = req.result
      if (!d.objectStoreNames.contains('events')) d.createObjectStore('events', { keyPath: 'id' }).createIndex('world', 'world')
      if (!d.objectStoreNames.contains('postcards')) d.createObjectStore('postcards', { keyPath: 'id' }).createIndex('world', 'world')
      if (!d.objectStoreNames.contains('images')) d.createObjectStore('images')
      if (!d.objectStoreNames.contains('worlds')) d.createObjectStore('worlds', { keyPath: 'key' })
    }
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => {
      opening = null
      reject(friendly(req.error))
    }
  })
  return opening
}

async function tx<T>(stores: string[], mode: IDBTransactionMode, run: (t: IDBTransaction) => Promise<T>): Promise<T> {
  const d = await db()
  const t = d.transaction(stores, mode)
  const done = new Promise<void>((resolve, reject) => {
    t.oncomplete = () => resolve()
    t.onabort = t.onerror = () => reject(friendly(t.error))
  })
  const out = await run(t)
  await done
  return out
}

// --- worlds ---

export async function touchWorld(w: JournalWorld): Promise<void> {
  await tx(['worlds'], 'readwrite', async (t) => void (await wrap(t.objectStore('worlds').put(w))))
}

export async function listWorlds(): Promise<JournalWorld[]> {
  const all = await tx(['worlds'], 'readonly', (t) => wrap(t.objectStore('worlds').getAll() as IDBRequest<JournalWorld[]>))
  return all.sort((a, b) => b.at - a.at)
}

// --- events (memories) ---

export async function eventsOf(world: string): Promise<WorldEvent[]> {
  const all = await tx(['events'], 'readonly', (t) => wrap(t.objectStore('events').index('world').getAll(world) as IDBRequest<WorldEvent[]>))
  return all.sort((a, b) => a.step - b.step || a.at - b.at)
}

/** Records events, keeping any postcards an existing record already has (an event is recorded once). */
export async function putEvents(events: WorldEvent[]): Promise<void> {
  if (!events.length) return
  await tx(['events'], 'readwrite', async (t) => {
    const s = t.objectStore('events')
    for (const e of events) {
      const old = (await wrap(s.get(e.id))) as WorldEvent | undefined
      await wrap(s.put(old ? { ...e, postcards: [...new Set([...old.postcards, ...e.postcards])] } : e))
    }
  })
}

// --- postcards and their images ---

export type Images = { photo: Blob; thumb: Blob }

export async function postcardsOf(world: string): Promise<Postcard[]> {
  const all = await tx(['postcards'], 'readonly', (t) => wrap(t.objectStore('postcards').index('world').getAll(world) as IDBRequest<Postcard[]>))
  return all.sort((a, b) => a.at - b.at)
}

/** Saves a postcard and its images together, and links it from the events it points at. */
export async function savePostcard(p: Postcard, images: Images): Promise<void> {
  await tx(['postcards', 'images', 'events'], 'readwrite', async (t) => {
    await wrap(t.objectStore('postcards').put(p))
    await wrap(t.objectStore('images').put(images, p.id))
    const ev = t.objectStore('events')
    for (const id of p.events) {
      const e = (await wrap(ev.get(id))) as WorldEvent | undefined
      if (e && !e.postcards.includes(p.id)) await wrap(ev.put({ ...e, postcards: [...e.postcards, p.id] }))
    }
  })
}

export async function updatePostcard(p: Postcard): Promise<void> {
  await tx(['postcards'], 'readwrite', async (t) => void (await wrap(t.objectStore('postcards').put(p))))
}

/** Deletes a postcard and its images; the memories it pointed at stay (only the link goes). */
export async function deletePostcard(p: Postcard): Promise<void> {
  await tx(['postcards', 'images', 'events'], 'readwrite', async (t) => {
    await wrap(t.objectStore('postcards').delete(p.id))
    await wrap(t.objectStore('images').delete(p.id))
    const ev = t.objectStore('events')
    for (const id of p.events) {
      const e = (await wrap(ev.get(id))) as WorldEvent | undefined
      if (e) await wrap(ev.put({ ...e, postcards: e.postcards.filter((x) => x !== p.id) }))
    }
  })
}

export async function imagesOf(id: string): Promise<Images | null> {
  const v = await tx(['images'], 'readonly', (t) => wrap(t.objectStore('images').get(id) as IDBRequest<Images | undefined>))
  return v ?? null
}

/**
 * A world that was unsaved got its first save: its records move from the key it had to the
 * world's own, so the journal follows it. Events, postcards and the world entry.
 */
export async function rekeyWorld(from: string, to: string, name: string): Promise<void> {
  if (from === to) return
  await tx(['events', 'postcards', 'worlds'], 'readwrite', async (t) => {
    const ev = t.objectStore('events')
    for (const e of (await wrap(ev.index('world').getAll(from))) as WorldEvent[]) {
      await wrap(ev.delete(e.id))
      await wrap(ev.put({ ...e, id: `${to}|${e.key}`, world: to, postcards: e.postcards }))
    }
    const pc = t.objectStore('postcards')
    for (const p of (await wrap(pc.index('world').getAll(from))) as Postcard[]) {
      await wrap(pc.put({ ...p, world: to, events: p.events.map((id) => id.replace(`${from}|`, `${to}|`)) }))
    }
    const w = t.objectStore('worlds')
    await wrap(w.delete(from))
    await wrap(w.put({ key: to, name, at: Date.now(), saved: true }))
  })
}

/** How much of the browser's storage is used, if it says. */
export async function usage(): Promise<{ used: number; quota: number } | null> {
  try {
    const e = await navigator.storage?.estimate?.()
    return e && e.usage !== undefined && e.quota ? { used: e.usage, quota: e.quota } : null
  } catch {
    return null
  }
}
