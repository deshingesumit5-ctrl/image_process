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
    if (item.localId !== undefined && item.localId !== null) {
      idSet.add(String(item.localId));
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

    // Only track timestamp when the item has no image URLs so deleting one image
    // from a batch does not hide sibling images sharing the same processed_at.
    if (!candidateUrls.length && item.processed_at) {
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
  if (
    row.localId !== undefined &&
    row.localId !== null &&
    idSet.has(String(row.localId))
  ) {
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

  if (!rowUrls.length && row.processed_at && timeSet.has(String(row.processed_at))) {
    return true;
  }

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
    const newUrls = new Set(
      valid.flatMap((v) => [v.url, ...(v.images || [])]).filter(Boolean)
    );
    const newNames = new Set(
      [...newUrls].map(urlBasename).filter((n) => n && n.length > 5)
    );

    const isUrlMatch = (u) => {
      if (!u) return false;
      if (newUrls.has(u)) return true;
      const b = urlBasename(u);
      return Boolean(b && newNames.has(b));
    };

    const filteredExisting = [];
    for (const entry of existing) {
      if (entry?.id && newIds.has(String(entry.id))) continue;
      const entryUrls = [
        entry?.url,
        ...(Array.isArray(entry?.images) ? entry.images : []),
      ]
        .map((u) => resolveMediaUrl(u))
        .filter(Boolean);
      const uniqueEntryUrls = [...new Set(entryUrls)];
      if (uniqueEntryUrls.length > 1) {
        const remaining = uniqueEntryUrls.filter((u) => !isUrlMatch(u));
        if (!remaining.length) continue;
        if (remaining.length < uniqueEntryUrls.length) {
          filteredExisting.push({
            ...entry,
            url: remaining[0],
            images: remaining,
            image_count: remaining.length,
          });
          continue;
        }
      } else if (uniqueEntryUrls.some(isUrlMatch)) {
        continue;
      }
      filteredExisting.push(entry);
    }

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
    const itemLocalId =
      item.localId !== undefined && item.localId !== null
        ? String(item.localId)
        : null;
    const itemTime = item.processed_at
      ? new Date(item.processed_at).getTime()
      : NaN;

    const matchesItemUrl = (u) => {
      if (!u) return false;
      if (itemUrls.has(u)) return true;
      const b = urlBasename(u);
      return Boolean(b && itemNames.has(b));
    };

    let removedDirect = false;
    let next = [];
    for (const entry of existing) {
      const entryId =
        entry?.id !== undefined && entry?.id !== null ? String(entry.id) : null;
      const entryUrls = [
        ...new Set(
          [
            entry?.url,
            entry?.uri,
            ...(Array.isArray(entry?.images) ? entry.images : []),
          ]
            .map((u) => resolveMediaUrl(u))
            .filter(Boolean)
        ),
      ];
      if (entryUrls.length > 1) {
        if (itemUrls.size > 0) {
          const remaining = entryUrls.filter((u) => !matchesItemUrl(u));
          if (remaining.length < entryUrls.length) {
            removedDirect = true;
            if (remaining.length) {
              next.push({
                ...entry,
                url: remaining[0],
                images: remaining,
                image_count: remaining.length,
              });
            }
            continue;
          }
        } else if (
          entryId &&
          ((itemId && entryId === itemId) || (itemLocalId && entryId === itemLocalId))
        ) {
          removedDirect = true;
          continue;
        }
      } else {
        if (
          entryId &&
          ((itemId && entryId === itemId) || (itemLocalId && entryId === itemLocalId))
        ) {
          removedDirect = true;
          continue;
        }
        if (entryUrls.some(matchesItemUrl)) {
          removedDirect = true;
          continue;
        }
      }
      if (
        itemUrls.size === 0 &&
        !itemId &&
        !itemLocalId &&
        item.processed_at &&
        entry?.processed_at === item.processed_at
      ) {
        removedDirect = true;
        continue;
      }
      next.push(entry);
    }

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
    const targetLocalId =
      target.localId !== undefined && target.localId !== null
        ? String(target.localId)
        : null;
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

      const idMatch = Boolean(
        entryId &&
          ((targetId && targetId === entryId) ||
            (targetLocalId && targetLocalId === entryId))
      );
      const urlMatch = entryUrls.some((u) => targetUrls.has(u));
      const nameMatch = entryUrls.some((u) => targetNames.has(urlBasename(u)));
      const timeMatch =
        targetUrls.size === 0 &&
        !targetId &&
        !targetLocalId &&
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
  const deletedIdSet = new Set((deleted?.ids || []).map(String));
  const cleanBackendRows = (backendRows || []).filter(
    (r) => !(r?.id !== undefined && r?.id !== null && deletedIdSet.has(String(r.id)))
  );

  // Expand any legacy multi-image local rows into individual 1-image rows before deletion filtering
  const expandedLocalRows = [];
  (localRows || []).forEach((entry, entryIdx) => {
    if (!entry) return;
    const imgs = [
      ...new Set(
        (
          Array.isArray(entry.images) && entry.images.length
            ? entry.images
            : [entry.url || entry.uri]
        )
          .map((u) => resolveMediaUrl(u))
          .filter(Boolean)
      ),
    ];
    if (!imgs.length) return;
    if (imgs.length === 1) {
      expandedLocalRows.push({
        ...entry,
        localId: entry.id || `local-${entryIdx}`,
        url: imgs[0],
        images: imgs,
        image_count: 1,
      });
    } else {
      imgs.forEach((imgUrl, subIdx) => {
        const stableKey = urlBasename(imgUrl) || String(subIdx);
        expandedLocalRows.push({
          ...entry,
          id: entry.id ? `${entry.id}-img-${stableKey}` : `local-${entryIdx}-img-${stableKey}`,
          localId: null,
          url: imgUrl,
          images: [imgUrl],
          image_count: 1,
        });
      });
    }
  });
  const cleanLocalRows = expandedLocalRows.filter((r) => !isRowDeleted(r, deleted));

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
  const usedBackendIndices = new Set();

  if (cleanLocalRows.length) {
    // Local history stores the exact processed image URLs, product, and timestamp
    // for each individual processed image without duplicating onto old backend logs.
    const seenKeys = new Set();
    const resultRows = [];
    cleanLocalRows.forEach((entry, idx) => {
      const thumb = resolveMediaUrl(entry.url || entry.images?.[0]);
      if (!thumb) return;
      const base = urlBasename(thumb) || thumb || `idx-${idx}`;
      if (seenKeys.has(base)) return;
      seenKeys.add(base);

      // Attach matching single-image backend row ID if processed within 3 minutes so backend delete works
      const locTime = entry.processed_at
        ? new Date(entry.processed_at).getTime()
        : NaN;
      let matchedBackendId = null;
      for (let bIdx = 0; bIdx < cleanBackendRows.length; bIdx += 1) {
        if (usedBackendIndices.has(bIdx)) continue;
        const bRow = cleanBackendRows[bIdx];
        if (Number(bRow?.image_count || 1) > 1) continue;
        const bTime = bRow?.processed_at
          ? new Date(bRow.processed_at).getTime()
          : NaN;
        if (
          !Number.isNaN(locTime) &&
          !Number.isNaN(bTime) &&
          Math.abs(locTime - bTime) < 180000
        ) {
          usedBackendIndices.add(bIdx);
          matchedBackendId = bRow.id;
          break;
        }
      }

      resultRows.push({
        id: matchedBackendId || entry.id || `local-${idx}`,
        localId: entry.localId || entry.id || `local-${idx}`,
        image_count: 1,
        processed_at: entry.processed_at,
        thumbnail_url: thumb,
        images: [thumb],
        product: entry.product || null,
      });
    });

    return resultRows.filter((r) => !isRowDeleted(r, deleted));
  }

  let poolCursor = 0;
  const expandedBackendRows = [];
  cleanBackendRows.forEach((row) => {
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

    const resolvedUrl = directCandidates.length
      ? resolveMediaUrl(directCandidates[0])
      : null;
    const resolvedImages =
      Array.isArray(row.images) && row.images.length
        ? row.images.map((im) => resolveMediaUrl(im?.url || im)).filter(Boolean)
        : [];
    const product = row.product || null;

    const imagesList = resolvedImages.length
      ? [...new Set(resolvedImages)]
      : resolvedUrl
        ? [resolvedUrl]
        : [];

    if (imagesList.length) {
      imagesList.forEach((imgUrl, subIdx) => {
        const stableKey = urlBasename(imgUrl) || String(subIdx);
        expandedBackendRows.push({
          ...row,
          id: imagesList.length > 1 ? `${row.id}-img-${stableKey}` : row.id,
          backendId: row.id,
          image_count: 1,
          thumbnail_url: imgUrl,
          images: [imgUrl],
          product,
        });
      });
      return;
    }

    const desiredCount = Math.max(1, Number(row.image_count) || 1);
    for (let k = 0; k < desiredCount && poolCursor < fallbackPool.length; k += 1) {
      const pick = fallbackPool[poolCursor];
      poolCursor += 1;
      const stableKey = urlBasename(pick.url) || String(k);
      expandedBackendRows.push({
        ...row,
        id: desiredCount > 1 ? `${row.id}-img-${stableKey}` : row.id,
        backendId: row.id,
        image_count: 1,
        thumbnail_url: pick.url,
        images: [pick.url],
        product: product || pick.product || null,
      });
    }
  });

  return expandedBackendRows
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
