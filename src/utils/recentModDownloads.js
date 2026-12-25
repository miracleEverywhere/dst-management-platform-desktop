import { PiniaPrefix, RECENT_MOD_DOWNLOAD_TTL } from '@/config'

const STORAGE_KEY_PREFIX = `${PiniaPrefix}recent-mod-downloads:`

const normalizeUsername = username => {
  return typeof username === 'string' ? username.trim() : ''
}

const getStorageKey = username => `${STORAGE_KEY_PREFIX}${encodeURIComponent(username)}`

const writeRecords = (username, records) => {
  try {
    localStorage.setItem(getStorageKey(username), JSON.stringify(records))
  } catch {
    // 浏览器禁用本地存储或空间不足时忽略，避免影响下载流程。
  }
}

const readRawRecords = username => {
  try {
    const raw = localStorage.getItem(getStorageKey(username))
    if (!raw) return []

    const records = JSON.parse(raw)

    return Array.isArray(records) ? records : []
  } catch {
    return []
  }
}

const normalizeRecord = (record, now) => {
  const id = Number(record?.id)
  const downloadedAt = Number(record?.downloadedAt)
  const expiresAt = Number(record?.expiresAt) || downloadedAt + RECENT_MOD_DOWNLOAD_TTL

  if (!Number.isFinite(id) || id <= 0 || !Number.isFinite(expiresAt) || expiresAt <= now) {
    return null
  }

  return {
    id,
    name: typeof record?.name === 'string' ? record.name : '',
    previewUrl: typeof record?.previewUrl === 'string' ? record.previewUrl : '',
    fileUrl: typeof record?.fileUrl === 'string' ? record.fileUrl : '',
    size: typeof record?.size === 'string' ? record.size : String(record?.size ?? ''),
    downloadedAt: Number.isFinite(downloadedAt) ? downloadedAt : 0,
    expiresAt,
  }
}

export const getRecentModDownloads = (username, now = Date.now()) => {
  const normalizedUsername = normalizeUsername(username)
  if (!normalizedUsername) return []

  const rawRecords = readRawRecords(normalizedUsername)

  const records = rawRecords
    .map(record => normalizeRecord(record, now))
    .filter(Boolean)
    .sort((a, b) => b.downloadedAt - a.downloadedAt)

  if (records.length !== rawRecords.length) {
    writeRecords(normalizedUsername, records)
  }

  return records
}

export const addRecentModDownload = (username, mod, now = Date.now()) => {
  const normalizedUsername = normalizeUsername(username)
  const id = Number(mod?.id)

  if (!normalizedUsername || !Number.isFinite(id) || id <= 0) return []

  const records = getRecentModDownloads(normalizedUsername, now)

  const record = {
    id,
    name: String(mod?.name ?? ''),
    previewUrl: String(mod?.['preview_url'] ?? ''),
    fileUrl: String(mod?.['file_url'] ?? ''),
    size: String(mod?.size ?? mod?.serverSize ?? ''),
    downloadedAt: now,
    expiresAt: now + RECENT_MOD_DOWNLOAD_TTL,
  }

  const nextRecords = [record, ...records.filter(item => item.id !== id)]

  writeRecords(normalizedUsername, nextRecords)

  return nextRecords
}
