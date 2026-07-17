import type { Workspace } from './domain'

const VAULT_KEY = 'itr1-advisor.encrypted-vault.v1'
const DB_NAME = 'itr1-advisor-attachments'
const STORE_NAME = 'attachments'

export interface EncryptedPayload {
  version: 1
  salt: string
  iv: string
  ciphertext: string
}

export interface EncryptedAttachment {
  id: string
  name: string
  mimeType: string
  iv: string
  ciphertext: string
}

interface BackupFile {
  format: 'itr1-advisor-encrypted-backup'
  version: 1
  createdAt: string
  vault: EncryptedPayload
  attachments: EncryptedAttachment[]
}

const encoder = new TextEncoder()
const decoder = new TextDecoder()

function asArrayBuffer(value: Uint8Array) {
  return value.buffer.slice(value.byteOffset, value.byteOffset + value.byteLength) as ArrayBuffer
}

function toBase64(bytes: Uint8Array) {
  let binary = ''
  const chunkSize = 0x8000
  for (let start = 0; start < bytes.length; start += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(start, start + chunkSize))
  }
  return btoa(binary)
}

function fromBase64(value: string) {
  const binary = atob(value)
  const bytes = new Uint8Array(binary.length)
  for (let index = 0; index < binary.length; index++) bytes[index] = binary.charCodeAt(index)
  return bytes
}

async function deriveKey(passphrase: string, salt: Uint8Array) {
  const material = await crypto.subtle.importKey('raw', asArrayBuffer(encoder.encode(passphrase)), 'PBKDF2', false, ['deriveKey'])
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt: asArrayBuffer(salt), iterations: 600000, hash: 'SHA-256' },
    material,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  )
}

async function encryptBytes(value: Uint8Array, key: CryptoKey) {
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const encrypted = await crypto.subtle.encrypt({ name: 'AES-GCM', iv: asArrayBuffer(iv) }, key, asArrayBuffer(value))
  return { iv: toBase64(iv), ciphertext: toBase64(new Uint8Array(encrypted)) }
}

async function decryptBytes(value: Pick<EncryptedPayload, 'iv' | 'ciphertext'>, key: CryptoKey) {
  const decrypted = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: asArrayBuffer(fromBase64(value.iv)) }, key, asArrayBuffer(fromBase64(value.ciphertext)))
  return new Uint8Array(decrypted)
}

export function getStoredVault(): EncryptedPayload | null {
  const raw = localStorage.getItem(VAULT_KEY)
  if (!raw) return null
  try {
    const parsed = JSON.parse(raw) as EncryptedPayload
    return parsed.version === 1 && parsed.salt && parsed.iv && parsed.ciphertext ? parsed : null
  } catch {
    return null
  }
}

export async function createVault(passphrase: string, workspace: Workspace) {
  const salt = crypto.getRandomValues(new Uint8Array(16))
  const key = await deriveKey(passphrase, salt)
  const encrypted = await encryptBytes(encoder.encode(JSON.stringify(workspace)), key)
  const envelope: EncryptedPayload = { version: 1, salt: toBase64(salt), ...encrypted }
  localStorage.setItem(VAULT_KEY, JSON.stringify(envelope))
  return { key, envelope }
}

export async function unlockVault(passphrase: string, envelope = getStoredVault()) {
  if (!envelope) throw new Error('No vault exists on this device.')
  const key = await deriveKey(passphrase, fromBase64(envelope.salt))
  const bytes = await decryptBytes(envelope, key)
  const workspace = JSON.parse(decoder.decode(bytes)) as Workspace
  if (workspace.formatVersion !== 1) throw new Error('This vault version is not supported.')
  return { key, envelope, workspace }
}

export async function saveVault(workspace: Workspace, key: CryptoKey, salt: string) {
  const encrypted = await encryptBytes(encoder.encode(JSON.stringify(workspace)), key)
  const envelope: EncryptedPayload = { version: 1, salt, ...encrypted }
  localStorage.setItem(VAULT_KEY, JSON.stringify(envelope))
  return envelope
}

function openDatabase() {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1)
    request.onupgradeneeded = () => request.result.createObjectStore(STORE_NAME, { keyPath: 'id' })
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}

async function idbRequest<T>(mode: IDBTransactionMode, action: (store: IDBObjectStore) => IDBRequest<T>) {
  const db = await openDatabase()
  return new Promise<T>((resolve, reject) => {
    const transaction = db.transaction(STORE_NAME, mode)
    const request = action(transaction.objectStore(STORE_NAME))
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
    transaction.oncomplete = () => db.close()
  })
}

export async function saveEncryptedAttachment(id: string, file: File, key: CryptoKey) {
  const bytes = new Uint8Array(await file.arrayBuffer())
  const encrypted = await encryptBytes(bytes, key)
  const attachment: EncryptedAttachment = { id, name: file.name, mimeType: file.type, ...encrypted }
  await idbRequest('readwrite', (store) => store.put(attachment))
}

export async function readEncryptedAttachment(id: string, key: CryptoKey) {
  const attachment = await idbRequest<EncryptedAttachment | undefined>('readonly', (store) => store.get(id))
  if (!attachment) return null
  const bytes = await decryptBytes(attachment, key)
  return new Blob([bytes], { type: attachment.mimeType })
}

async function allAttachments() {
  return idbRequest<EncryptedAttachment[]>('readonly', (store) => store.getAll())
}

export async function downloadEncryptedBackup() {
  const vault = getStoredVault()
  if (!vault) throw new Error('Unlock a vault before creating a backup.')
  const backup: BackupFile = {
    format: 'itr1-advisor-encrypted-backup', version: 1, createdAt: new Date().toISOString(),
    vault, attachments: await allAttachments(),
  }
  downloadFile(JSON.stringify(backup), `itr1-advisor-encrypted-backup-${new Date().toISOString().slice(0, 10)}.json`, 'application/json')
}

export async function restoreEncryptedBackup(file: File) {
  const parsed = JSON.parse(await file.text()) as BackupFile
  if (parsed.format !== 'itr1-advisor-encrypted-backup' || parsed.version !== 1 || !parsed.vault) {
    throw new Error('This is not a supported ITR-1 Advisor encrypted backup.')
  }
  localStorage.setItem(VAULT_KEY, JSON.stringify(parsed.vault))
  const db = await openDatabase()
  await new Promise<void>((resolve, reject) => {
    const transaction = db.transaction(STORE_NAME, 'readwrite')
    const store = transaction.objectStore(STORE_NAME)
    store.clear()
    parsed.attachments.forEach((attachment) => store.put(attachment))
    transaction.oncomplete = () => { db.close(); resolve() }
    transaction.onerror = () => reject(transaction.error)
  })
}

export async function resetVaultOnThisDevice() {
  localStorage.removeItem(VAULT_KEY)
  await new Promise<void>((resolve) => {
    const request = indexedDB.deleteDatabase(DB_NAME)
    request.onsuccess = () => resolve()
    request.onerror = () => resolve()
    request.onblocked = () => resolve()
  })
}

export function downloadFile(content: string | Blob, filename: string, type = 'application/octet-stream') {
  const blob = content instanceof Blob ? content : new Blob([content], { type })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = filename
  anchor.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 0)
}
