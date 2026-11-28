import AsyncStorage from '@react-native-async-storage/async-storage';
import { resolveMediaUrl } from './api';

const RECENT_PROCESSED_KEY = '@rcd_recent_processed_items_v1';
const DELETED_RECENT_KEY = '@rcd_deleted_recent_processed_v1';
const PRODUCT_EXTRA_META_KEY = '@rcd_product_extra_meta_v1';
const MAX_RECENT_ITEMS = 40;

function urlBasename(u) {
  if (!u || typeof u !== 'string') return '';
  const clean = u.split('?')[0].split('#')[0];
  const parts = clean.split('/');
  return parts[parts.length - 1] || '';
}

export async function loadDeletedRecentProcessed() {
  try {
    const raw = await AsyncStorage.getItem(DELETED_RECENT_KEY);
    if (!raw) return { ids: [], urls: [], names: [], times: [] };
    const parsed = JSON.parse(raw);
    return {
      ids: Array.isArray(parsed?.ids) ? parsed.ids.map(String) : [],
      urls: Array.isArray(parsed?.urls) ? parsed.urls : [],
      names: Array.isArray(parsed?.names) ? parsed.names : [],
      times: Array.isArray(parsed?.times) ? parsed.times : [],
    };
  } catch {
    return { ids: [], urls: [], names: [], times: [] };
  }
}

export async function markRecentProcessedDeleted(item) {
  if (!item) return;
  try {
    const current = await loadDeletedRecentProcessed();
    const idSet = new Set(current.ids);
    const urlSet = new Set(current.urls);
    const nameSet = new Set(current.names);
    const timeSet = new Set(current.times);

    if (item.id !== undefined && item.id !== null) {
      idSet.add(String(item.id));
    }
    const candidateUrls = [
      item.url,
      item.uri,
      item.thumbnail_url,
      ...(Array.isArray(item.images) ? item.images : []),
    ]
      .map((u) => resolveMediaUrl(u))
      .filter(Boolean);

    candidateUrls.forEach((u) => {
      urlSet.add(u);
      const base = urlBasename(u);
      if (base && base.length > 5) {
        nameSet.add(base);
      }
    });

    if (item.processed_at) {
      timeSet.add(String(item.processed_at));
    }

    await AsyncStorage.setItem(
      DELETED_RECENT_KEY,
      JSON.stringify({
        ids: [...idSet].slice(-200),
        urls: [...urlSet].slice(-200),
        names: [...nameSet].slice(-200),
        times: [...timeSet].slice(-200),
      })
    );
  } catch {
    // Ignore storage errors
  }
}

function isRowDeleted(row, deleted) {
  if (!row || !deleted) return false;
  const idSet = new Set((deleted.ids || []).map(String));
  const urlSet = new Set(deleted.urls || []);
  const nameSet = new Set(deleted.names || []);
  const timeSet = new Set(deleted.times || []);

  if (row.id !== undefined && row.id !== null && idSet.has(String(row.id))) {
    return true;
  }
  if (row.processed_at && timeSet.has(String(row.processed_at))) {
    return true;
  }
  const rowUrls = [
    row.url,
    row.uri,
    row.thumbnail_url,
    ...(Array.isArray(row.images) ? row.images : []),
  ]
    .map((u) => resolveMediaUrl(u))
    .filter(Boolean);

  for (const u of rowUrls) {
    if (urlSet.has(u)) return true;
    const base = urlBasename(u);
    if (base && nameSet.has(base)) return true;
  }
  return false;
}

export async function loadLocalRecentProcessed() {
  try {
    const [raw, deleted] = await Promise.all([
      AsyncStorage.getItem(RECENT_PROCESSED_KEY),
      loadDeletedRecentProcessed(),
    ]);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((row) => !isRowDeleted(row, deleted));
  } catch {
    return [];
  }
}

export async function saveLocalRecentProcessed(entries = []) {
  try {
    const valid = entries
      .filter(
        (item) =>
          item &&
          (item.url ||
            item.uri ||
            (Array.isArray(item.images) && item.images.length))
      )
      .map((item) => {
        const imgs = (
          Array.isArray(item.images) && item.images.length
            ? item.images
            : [item.url || item.uri]
        )
          .map((u) => resolveMediaUrl(u))
          .filter(Boolean);
        const primaryUrl = imgs[0] || resolveMediaUrl(item.url || item.uri);
        return {
          id:
            item.id ||
            `local-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          sessionId: item.sessionId || null,
          url: primaryUrl,
          images: imgs.length ? imgs : [primaryUrl].filter(Boolean),
          image_count: item.image_count || imgs.length || 1,
          processed_at: item.processed_at || new Date().toISOString(),
          product: item.product || null,
        };
      });
    if (!valid.length) return;
    const existing = await loadLocalRecentProcessed();

    const newIds = new Set(valid.map((v) => String(v.id)).filter(Boolean));
    const newSessions = new Set(
      valid.map((v) => v.sessionId).filter(Boolean)
    );
    const newUrls = new Set(
      valid.flatMap((v) => [v.url, ...(v.images || [])]).filter(Boolean)
    );
    const newNames = new Set(
      [...newUrls].map(urlBasename).filter((n) => n && n.length > 5)
    );

    const filteredExisting = existing.filter((entry) => {
      if (entry?.id && newIds.has(String(entry.id))) return false;
      if (entry?.sessionId && newSessions.has(entry.sessionId)) return false;
      const entryUrls = [
        entry?.url,
        ...(Array.isArray(entry?.images) ? entry.images : []),
      ]
        .map((u) => resolveMediaUrl(u))
        .filter(Boolean);
      for (const u of entryUrls) {
        if (newUrls.has(u)) return false;
        const b = urlBasename(u);
        if (b && newNames.has(b)) return false;
      }
      return true;
    });

    const merged = [...valid, ...filteredExisting].slice(0, MAX_RECENT_ITEMS);
    await AsyncStorage.setItem(RECENT_PROCESSED_KEY, JSON.stringify(merged));
  } catch {
    // Ignore storage quota errors
  }
}

export async function removeLocalRecentProcessed(item) {
  if (!item) return;
  try {
    await markRecentProcessedDeleted(item);
    const raw = await AsyncStorage.getItem(RECENT_PROCESSED_KEY);
    const existing = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(existing) || !existing.length) return;
    const itemUrls = new Set(
      [
        item.url,
        item.uri,
        item.thumbnail_url,
        ...(Array.isArray(item.images) ? item.images : []),
      ]
        .map((u) => resolveMediaUrl(u))
        .filter(Boolean)
    );
    const itemNames = new Set(
      [...itemUrls].map(urlBasename).filter((n) => n && n.length > 5)
    );
    const itemId =
      item.id !== undefined && item.id !== null ? String(item.id) : null;
    const itemTime = item.processed_at
      ? new Date(item.processed_at).getTime()
      : NaN;

    let removedDirect = false;
    let next = existing.filter((entry) => {
      const entryId =
        entry?.id !== undefined && entry?.id !== null ? String(entry.id) : null;
      if (itemId && entryId && entryId === itemId) {
        removedDirect = true;
        return false;
      }
      const entryUrls = [
        entry?.url,
        entry?.uri,
        ...(Array.isArray(entry?.images) ? entry.images : []),
      ]
        .map((u) => resolveMediaUrl(u))
        .filter(Boolean);
      for (const u of entryUrls) {
        if (itemUrls.has(u) || itemNames.has(urlBasename(u))) {
          removedDirect = true;
          return false;
        }
      }
      if (item.processed_at && entry?.processed_at === item.processed_at) {
        removedDirect = true;
        return false;
      }
      return true;
    });

    if (!removedDirect && itemUrls.size === 0 && !Number.isNaN(itemTime)) {
      let bestIdx = -1;
      let bestDiff = Infinity;
      existing.forEach((entry, idx) => {
        const entryTime = entry?.processed_at
          ? new Date(entry.processed_at).getTime()
          : NaN;
        if (!Number.isNaN(entryTime)) {
          const diff = Math.abs(itemTime - entryTime);
          if (diff < 180000 && diff < bestDiff) {
            bestDiff = diff;
            bestIdx = idx;
          }
        }
      });
      if (bestIdx >= 0) {
        next = existing.filter((_, idx) => idx !== bestIdx);
      }
    }

    await AsyncStorage.setItem(RECENT_PROCESSED_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage errors
  }
}

export async function updateLocalRecentProduct(target, product) {
  if (!target || !product || typeof product !== 'object') return;
  try {
    const existing = await loadLocalRecentProcessed();
    const targetUrls = new Set(
      [
        target.url,
        target.uri,
        target.remoteUrl,
        target.thumbnail_url,
        ...(Array.isArray(target.images) ? target.images : []),
        ...(Array.isArray(target.extraUrls) ? target.extraUrls : []),
      ]
        .map((u) => resolveMediaUrl(u))
        .filter(Boolean)
    );
    const targetNames = new Set(
      [...targetUrls].map(urlBasename).filter((n) => n && n.length > 6)
    );
    const targetId =
      target.id !== undefined && target.id !== null ? String(target.id) : null;
    const targetTime = target.processed_at
      ? new Date(target.processed_at).getTime()
      : NaN;

    let matched = false;
    let next = existing.map((entry) => {
      const entryId =
        entry?.id !== undefined && entry?.id !== null ? String(entry.id) : null;
      const entryUrls = [
        entry?.url,
        entry?.uri,
        ...(Array.isArray(entry?.images) ? entry.images : []),
      ]
        .map((u) => resolveMediaUrl(u))
        .filter(Boolean);
      const entryTime = entry?.processed_at
        ? new Date(entry.processed_at).getTime()
        : NaN;

      const idMatch = Boolean(targetId && entryId && targetId === entryId);
      const urlMatch = entryUrls.some((u) => targetUrls.has(u));
      const nameMatch = entryUrls.some((u) => targetNames.has(urlBasename(u)));
      const timeMatch =
        !Number.isNaN(targetTime) &&
        !Number.isNaN(entryTime) &&
        Math.abs(targetTime - entryTime) < 5000;

      if (idMatch || urlMatch || nameMatch || timeMatch) {
        matched = true;
        return { ...entry, product };
      }
      return entry;
    });

    if (!matched) {
      const fallbackImgs = [...targetUrls];
      const fallbackUrl = fallbackImgs[0] || null;
      if (fallbackUrl) {
        next = [
          {
            id: target.id || `local-${Date.now()}`,
            url: fallbackUrl,
            images: fallbackImgs,
            image_count: fallbackImgs.length || target.image_count || 1,
            processed_at: target.processed_at || new Date().toISOString(),
            product,
          },
          ...existing,
        ].slice(0, MAX_RECENT_ITEMS);
      }
    }

    await AsyncStorage.setItem(RECENT_PROCESSED_KEY, JSON.stringify(next));
  } catch {
    // Ignore storage errors
  }
}

export async function saveLocalProductMeta(productId, meta = {}) {
  if (!productId) return;
  try {
    const raw = await AsyncStorage.getItem(PRODUCT_EXTRA_META_KEY);
    const map = raw ? JSON.parse(raw) : {};
    const key = String(productId);
    map[key] = {
      ...(map[key] || {}),
      ...meta,
    };
    await AsyncStorage.setItem(PRODUCT_EXTRA_META_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage errors
  }
}

export async function loadLocalProductMetaMap() {
  try {
    const raw = await AsyncStorage.getItem(PRODUCT_EXTRA_META_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

/**
 * Enrich backend ProcessingLog rows with actual processed image URLs and product metadata
 * from backend fields, local AsyncStorage history, or processed Product Master images,
 * while permanently filtering out any deleted items.
 */
export function mergeRecentProcessingRows(
  backendRows = [],
  localRows = [],
  products = [],
  deleted = { ids: [], urls: [], names: [], times: [] }
) {
  const cleanBackendRows = (backendRows || []).filter(
    (r) => !isRowDeleted(r, deleted)
  );
  const cleanLocalRows = (localRows || []).filter(
    (r) => !isRowDeleted(r, deleted)
  );

  const processedProductImages = [];
  for (const prod of products || []) {
    const prodImgUrls = (prod?.images || [])
      .map((img) =>
        resolveMediaUrl(img?.url || img?.processed_url || img?.original_url)
      )
      .filter(Boolean);
    for (const img of prod?.images || []) {
      const candidateUrl = img?.url || img?.processed_url || img?.original_url;
      if (!candidateUrl) continue;
      if (
        img.is_processed ||
        (img.url && img.original_url && img.url !== img.original_url)
      ) {
        processedProductImages.push({
          url: resolveMediaUrl(candidateUrl),
          images: prodImgUrls,
          product: prod,
        });
      }
    }
  }
  const anyProductImages = [];
  if (!processedProductImages.length) {
    for (const prod of products || []) {
      const prodImgUrls = (prod?.images || [])
        .map((img) => resolveMediaUrl(img?.url || img?.original_url))
        .filter(Boolean);
      for (const img of prod?.images || []) {
        const candidateUrl = img?.url || img?.original_url;
        if (candidateUrl) {
          anyProductImages.push({
            url: resolveMediaUrl(candidateUrl),
            images: prodImgUrls,
            product: prod,
          });
        }
      }
    }
  }
  const fallbackPool = processedProductImages.length
    ? processedProductImages
    : anyProductImages;
  const usedLocalIndices = new Set();

  if (cleanLocalRows.length) {
    // Local history stores the exact processed image URLs, product, and timestamp
    // for each completed processing session without duplicating onto old backend logs.
    const seenKeys = new Set();
    const resultRows = [];
    cleanLocalRows.forEach((entry, idx) => {
      const imgs = (
        Array.isArray(entry.images) && entry.images.length
          ? entry.images
          : [entry.url]
      )
        .map((u) => resolveMediaUrl(u))
        .filter(Boolean);
      const thumb = imgs[0] || resolveMediaUrl(entry.url);
      const base = urlBasename(thumb) || thumb || `idx-${idx}`;
      if (seenKeys.has(base)) return;
      seenKeys.add(base);

      // Attach matching backend row ID if processed within 3 minutes so backend delete works
      const locTime = entry.processed_at
        ? new Date(entry.processed_at).getTime()
        : NaN;
      let matchedBackendId = null;
      for (let bIdx = 0; bIdx < cleanBackendRows.length; bIdx += 1) {
        if (usedLocalIndices.has(bIdx)) continue;
        const bRow = cleanBackendRows[bIdx];
        const bTime = bRow?.processed_at
          ? new Date(bRow.processed_at).getTime()
          : NaN;
        if (
          !Number.isNaN(locTime) &&
          !Number.isNaN(bTime) &&
          Math.abs(locTime - bTime) < 180000
        ) {
          usedLocalIndices.add(bIdx);
          matchedBackendId = bRow.id;
          break;
        }
      }

      resultRows.push({
        id: matchedBackendId || entry.id || `local-${idx}`,
        image_count: imgs.length || entry.image_count || 1,
        processed_at: entry.processed_at,
        thumbnail_url: thumb,
        images: imgs,
        product: entry.product || null,
      });
    });

    return resultRows.filter((r) => !isRowDeleted(r, deleted));
  }

  let poolCursor = 0;
  return cleanBackendRows
    .map((row) => {
      const directCandidates = [
        row.thumbnail_url,
        row.processed_url,
        row.image_url,
        row.url,
        row.thumbnail,
        row.processed_path,
        row.image_path,
        Array.isArray(row.images) ? row.images[0]?.url || row.images[0] : null,
      ].filter(Boolean);

      let resolvedUrl = directCandidates.length
        ? resolveMediaUrl(directCandidates[0])
        : null;
      let resolvedImages =
        Array.isArray(row.images) && row.images.length
          ? row.images.map((im) => resolveMediaUrl(im?.url || im)).filter(Boolean)
          : [];
      let product = row.product || null;

      if (!resolvedUrl && cleanLocalRows.length) {
        const rowTime = row.processed_at
          ? new Date(row.processed_at).getTime()
          : NaN;
        let bestIdx = -1;
        let bestDiff = Infinity;
        cleanLocalRows.forEach((loc, idx) => {
          if (usedLocalIndices.has(idx)) return;
          const locTime = loc.processed_at
            ? new Date(loc.processed_at).getTime()
            : NaN;
          if (!Number.isNaN(rowTime) && !Number.isNaN(locTime)) {
            const diff = Math.abs(rowTime - locTime);
            if (diff < 180000 && diff < bestDiff) {
              bestDiff = diff;
              bestIdx = idx;
            }
          }
        });
        if (bestIdx === -1) {
          bestIdx = cleanLocalRows.findIndex(
            (_, idx) => !usedLocalIndices.has(idx)
          );
        }
        if (bestIdx >= 0) {
          usedLocalIndices.add(bestIdx);
          const locEntry = cleanLocalRows[bestIdx];
          resolvedUrl = resolveMediaUrl(locEntry.url);
          if (Array.isArray(locEntry.images) && locEntry.images.length) {
            resolvedImages = locEntry.images
              .map((u) => resolveMediaUrl(u))
              .filter(Boolean);
          }
          product = product || locEntry.product || null;
        }
      }

      if (!resolvedUrl && poolCursor < fallbackPool.length) {
        const pick = fallbackPool[poolCursor];
        poolCursor += 1;
        resolvedUrl = pick.url;
        if (!resolvedImages.length && Array.isArray(pick.images)) {
          resolvedImages = pick.images;
        }
        product = product || pick.product || null;
      }

      const imagesList = resolvedImages.length
        ? resolvedImages
        : resolvedUrl
          ? [resolvedUrl]
          : [];

      return {
        ...row,
        image_count: Math.max(Number(row.image_count) || 1, imagesList.length),
        thumbnail_url: resolvedUrl || imagesList[0] || null,
        images: imagesList,
        product,
      };
    })
    .filter((r) => Boolean(r.thumbnail_url) && !isRowDeleted(r, deleted))
    .filter((r, idx, arr) => {
      const base = urlBasename(r.thumbnail_url) || r.thumbnail_url;
      return (
        arr.findIndex(
          (other) =>
            (urlBasename(other.thumbnail_url) || other.thumbnail_url) === base
        ) === idx
      );
    });
}
