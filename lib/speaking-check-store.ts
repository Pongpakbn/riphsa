// ที่เก็บเสียงบันทึกของการวัดผล — IndexedDB ของเครื่องนี้เท่านั้น ไม่ส่งขึ้นเซิร์ฟเวอร์ (หนึ่งรายการต่อวัน)

import type { SpeakingCheck } from '@/lib/speaking-check'

const DB = 'riphsa-speaking-check'
const STORE = 'checks'

function run<T>(mode: IDBTransactionMode, op: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open(DB, 1)
    open.onupgradeneeded = () => open.result.createObjectStore(STORE, { keyPath: 'date' })
    open.onerror = () => reject(open.error)
    open.onsuccess = () => {
      const db = open.result
      const tx = db.transaction(STORE, mode)
      const req = op(tx.objectStore(STORE))
      tx.oncomplete = () => { db.close(); resolve(req.result) }
      tx.onerror = () => { db.close(); reject(tx.error) }
    }
  })
}

export const listChecks = () => run<SpeakingCheck[]>('readonly', (s) => s.getAll())
export const saveCheck = (check: SpeakingCheck) => run('readwrite', (s) => s.put(check))
export const deleteCheck = (date: string) => run('readwrite', (s) => s.delete(date))
export const clearChecks = () => run('readwrite', (s) => s.clear())
