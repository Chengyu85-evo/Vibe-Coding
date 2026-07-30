import { BRAND_OPTIONS, CATEGORY_OPTIONS, STATUS_OPTIONS } from "./calendar.js";

const DATABASE_NAME = "bean-day-coffee";
const DATABASE_VERSION = 1;
const STORE_NAME = "records";
const LEGACY_KEY = "bean-day-records";

function uniqueStrings(values) {
  return [...new Set((Array.isArray(values) ? values : []).filter((value) => typeof value === "string" && value.trim()))];
}

export function normalizeRecord(record) {
  if (!record || typeof record !== "object") return null;
  if (typeof record.id !== "string" || record.id.startsWith("sample-")) return null;
  if (record.image === "/sample-cup.svg") return null;
  if (typeof record.date !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(record.date)) return null;
  if (typeof record.image !== "string" || !record.image) return null;

  const tags = uniqueStrings(record.tags);
  const legacyStatus = {
    早餐搭子: "上午提神",
    下午咖啡: "下午茶小憩",
    散步偶遇: "饭后散步"
  };
  const legacyStatusNames = new Set(Object.keys(legacyStatus));
  const type =
    (CATEGORY_OPTIONS.includes(record.type) && record.type) ||
    tags.find((tag) => CATEGORY_OPTIONS.includes(tag)) ||
    "咖啡";
  const brand =
    (BRAND_OPTIONS.includes(record.brand) && record.brand) ||
    tags.find((tag) => BRAND_OPTIONS.includes(tag)) ||
    "";
  const rawStatus =
    record.status ||
    tags.find((tag) => STATUS_OPTIONS.includes(tag)) ||
    tags.find((tag) => legacyStatus[tag]) ||
    "";
  const status = legacyStatus[rawStatus] || (STATUS_OPTIONS.includes(rawStatus) ? rawStatus : "");

  return {
    id: record.id,
    date: record.date,
    time: typeof record.time === "string" ? record.time : "",
    type,
    brand,
    status,
    tags: uniqueStrings([
      type,
      brand,
      status,
      ...tags.filter(
        (tag) =>
          !CATEGORY_OPTIONS.includes(tag) &&
          !BRAND_OPTIONS.includes(tag) &&
          !STATUS_OPTIONS.includes(tag) &&
          !legacyStatusNames.has(tag)
      )
    ]),
    image: record.image,
    outlineMask:
      typeof record.outlineMask === "string" && record.outlineMask.startsWith("data:image/")
        ? record.outlineMask
        : "",
    tone: ["orange", "lime", "purple", "blue"].includes(record.tone) ? record.tone : "orange",
    outlineStyle: ["cream-purple", "yellow-pop", "double-brown", "clean"].includes(record.outlineStyle)
      ? record.outlineStyle
      : "cream-purple",
    createdAt: Number.isFinite(record.createdAt) ? record.createdAt : Date.now()
  };
}

function readLegacyRecords() {
  try {
    const records = JSON.parse(localStorage.getItem(LEGACY_KEY) || "[]");
    return (Array.isArray(records) ? records : []).map(normalizeRecord).filter(Boolean);
  } catch {
    return [];
  }
}

function saveFallback(records) {
  localStorage.setItem(LEGACY_KEY, JSON.stringify(records));
}

function openDatabase() {
  if (!("indexedDB" in globalThis)) return Promise.resolve(null);
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DATABASE_NAME, DATABASE_VERSION);
    request.onupgradeneeded = () => {
      const database = request.result;
      if (!database.objectStoreNames.contains(STORE_NAME)) {
        database.createObjectStore(STORE_NAME, { keyPath: "id" });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function readFromDatabase(database) {
  return new Promise((resolve, reject) => {
    const request = database.transaction(STORE_NAME, "readonly").objectStore(STORE_NAME).getAll();
    request.onsuccess = () => resolve(request.result.map(normalizeRecord).filter(Boolean));
    request.onerror = () => reject(request.error);
  });
}

async function putIntoDatabase(database, record) {
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(STORE_NAME, "readwrite");
    transaction.objectStore(STORE_NAME).put(record);
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error);
  });
}

async function deleteFromDatabase(database, recordId) {
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(STORE_NAME, "readwrite");
    transaction.objectStore(STORE_NAME).delete(recordId);
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error);
  });
}

export async function loadRecords() {
  const legacyRecords = readLegacyRecords();
  try {
    const database = await openDatabase();
    if (!database) return legacyRecords;

    for (const record of legacyRecords) await putIntoDatabase(database, record);
    if (legacyRecords.length) localStorage.removeItem(LEGACY_KEY);

    const records = await readFromDatabase(database);
    database.close();
    return records.sort((left, right) => left.createdAt - right.createdAt);
  } catch {
    return legacyRecords;
  }
}

export async function persistRecord(record, currentRecords) {
  const normalized = normalizeRecord(record);
  if (!normalized) throw new Error("Invalid coffee record");

  try {
    const database = await openDatabase();
    if (!database) {
      saveFallback(currentRecords.map(normalizeRecord).filter(Boolean));
      return normalized;
    }
    await putIntoDatabase(database, normalized);
    database.close();
  } catch {
    saveFallback(currentRecords.map(normalizeRecord).filter(Boolean));
  }

  return normalized;
}

export async function deletePersistedRecord(recordId, remainingRecords) {
  if (typeof recordId !== "string" || !recordId) throw new Error("Invalid record id");
  const normalizedRecords = remainingRecords.map(normalizeRecord).filter(Boolean);

  try {
    const database = await openDatabase();
    if (!database) {
      saveFallback(normalizedRecords);
      return;
    }
    await deleteFromDatabase(database, recordId);
    database.close();
    saveFallback(normalizedRecords);
  } catch (error) {
    saveFallback(normalizedRecords);
    throw error;
  }
}
