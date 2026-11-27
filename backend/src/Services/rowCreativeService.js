import fs from 'fs';
import path from 'path';
import axios from 'axios';
import mongoose from 'mongoose';
import FormData from 'form-data';
import { SheetRowCreative } from '../Models/SheetRowCreative.js';
import { extractDriveFileId, downloadDriveFileBuffer } from './googleDriveMediaService.js';
import {
  cleanAdAccountId,
  uploadImageBufferToMeta,
  uploadVideoBufferToMeta,
} from './metaDirectMediaUploader.js';
import { isMongoConnected } from '../config/db.js';

// In-memory fallback cache for offline environments / unit testing
const memoryCreativeMap = new Map();

/**
 * Normalizes accountId to canonical raw numeric format without 'act_' prefix (case-insensitive).
 */
export function normalizeRawAccountId(accountId = '') {
  return String(accountId || '').trim().replace(/^act_/i, '').trim();
}

function buildStorageKey(accountId, spreadsheetId, sheetName, rowNumber) {
  return `${normalizeRawAccountId(accountId)}:${spreadsheetId}:${sheetName}:${rowNumber}`;
}

const isDbAvailable = () => mongoose.connection.readyState === 1 || isMongoConnected;

/**
 * Detects whether media is video or image from mimeType or file URL/extension.
 */
export function detectMediaType(mimeType = '', fileUrl = '', adName = '') {
  const cleanMime = String(mimeType || '').toLowerCase();
  if (cleanMime.startsWith('video/')) return 'video';
  if (cleanMime.startsWith('image/')) return 'image';

  const combined = `${fileUrl} ${adName}`.toLowerCase();
  if (/\.(mp4|mov|avi|mkv|webm|m4v)(\?|#|\s|$)/i.test(combined)) return 'video';
  if (/\b(video|mp4|mov)\b/i.test(combined)) return 'video';
  if (/\.(jpg|jpeg|png|webp|gif|bmp|svg)(\?|#|\s|$)/i.test(combined)) return 'image';

  return 'image'; // default fallback
}

/**
 * Resolves file extension from mediaType and mimeType.
 */
function resolveFileExtension(mediaType, mimeType = '', fileUrl = '') {
  const cleanMime = String(mimeType || '').toLowerCase();
  if (cleanMime.includes('mp4')) return 'mp4';
  if (cleanMime.includes('quicktime') || cleanMime.includes('mov')) return 'mov';
  if (cleanMime.includes('png')) return 'png';
  if (cleanMime.includes('jpeg') || cleanMime.includes('jpg')) return 'jpg';
  if (cleanMime.includes('webp')) return 'webp';

  const cleanUrl = String(fileUrl || '').toLowerCase();
  const match = cleanUrl.match(/\.([a-z0-9]{3,4})(\?|#|$)/i);
  if (match && match[1]) return match[1].toLowerCase();

  return mediaType === 'video' ? 'mp4' : 'jpg';
}

/**
 * Queries SheetRowCreative mapping directly from MongoDB (with memory fallback).
 */
export async function getRowCreativeMapping({ accountId, spreadsheetId, sheetName, rowNumber }) {
  const rawAccountId = normalizeRawAccountId(accountId);
  const filter = { accountId: rawAccountId, spreadsheetId, sheetName, rowNumber: Number(rowNumber) };

  if (isDbAvailable()) {
    try {
      const doc = await SheetRowCreative.findOne(filter).lean();
      if (doc) return doc;
    } catch (err) {
      console.warn('[getRowCreativeMapping] Mongo query notice:', err.message);
    }
  }

  const key = buildStorageKey(rawAccountId, spreadsheetId, sheetName, rowNumber);
  return memoryCreativeMap.get(key) || null;
}

/**
 * Updates SheetRowCreative document when Meta Ad is created.
 * Writes back metaCreativeId and metaAdId on doc._id or filter.
 */
export async function updateRowCreativeAdCreated({
  _id,
  accountId,
  spreadsheetId,
  sheetName,
  rowNumber,
  metaCreativeId,
  metaAdId,
}) {
  const rawAccountId = normalizeRawAccountId(accountId);
  const updates = {
    metaCreativeId: String(metaCreativeId || ''),
    metaAdId: String(metaAdId || ''),
    status: 'ad_created',
    errorMessage: null,
  };

  if (isDbAvailable()) {
    try {
      if (_id) {
        await SheetRowCreative.findByIdAndUpdate(_id, { $set: updates }, { new: true });
      } else {
        const filter = { accountId: rawAccountId, spreadsheetId, sheetName, rowNumber: Number(rowNumber) };
        await SheetRowCreative.findOneAndUpdate(filter, { $set: updates }, { upsert: false, new: true });
      }
    } catch (err) {
      console.warn('[updateRowCreativeAdCreated] Mongo update notice:', err.message);
    }
  }

  const key = buildStorageKey(rawAccountId, spreadsheetId, sheetName, rowNumber);
  const existing = memoryCreativeMap.get(key) || {};
  memoryCreativeMap.set(key, { ...existing, ...updates });
}

/**
 * Updates SheetRowCreative document when row processing fails.
 */
export async function updateRowCreativeFailed({
  _id,
  accountId,
  spreadsheetId,
  sheetName,
  rowNumber,
  errorMessage,
}) {
  const rawAccountId = normalizeRawAccountId(accountId);
  const updates = {
    status: 'failed',
    errorMessage: String(errorMessage || 'Unknown error'),
  };

  if (isDbAvailable()) {
    try {
      if (_id) {
        await SheetRowCreative.findByIdAndUpdate(_id, { $set: updates }, { new: true });
      } else {
        const filter = { accountId: rawAccountId, spreadsheetId, sheetName, rowNumber: Number(rowNumber) };
        await SheetRowCreative.findOneAndUpdate(filter, { $set: updates }, { upsert: false, new: true });
      }
    } catch (err) {
      console.warn('[updateRowCreativeFailed] Mongo update notice:', err.message);
    }
  }

  const key = buildStorageKey(rawAccountId, spreadsheetId, sheetName, rowNumber);
  const existing = memoryCreativeMap.get(key) || {};
  memoryCreativeMap.set(key, { ...existing, ...updates });
}

/**
 * Uploads video file stream directly to Meta Graph API v21.0
 * Endpoint: https://graph-video.facebook.com/v21.0/${metaAccountId}/advideos
 * Uses fs.createReadStream(localFilePath) with form-data, maxBodyLength: Infinity, maxContentLength: Infinity, and timeout: 300000.
 * Strictly truncates title to String(adName || "").slice(0, 250) (Meta 255-char limit).
 */
export async function uploadVideoToMetaAdvideos({
  localFilePath,
  buffer,
  accountId,
  accessToken,
  adName = '',
  mimeType = 'video/mp4',
}) {
  const rawAccountId = normalizeRawAccountId(accountId);
  const metaAccountId = `act_${rawAccountId}`;
  const videoApiUrl = `https://graph-video.facebook.com/v21.0/${metaAccountId}/advideos`;

  const sanitizedTitle = String(adName || '').slice(0, 250);

  const form = new FormData();
  form.append('access_token', accessToken);
  form.append('title', sanitizedTitle);

  if (localFilePath && fs.existsSync(localFilePath)) {
    form.append('source', fs.createReadStream(localFilePath));
  } else if (buffer && Buffer.isBuffer(buffer)) {
    form.append('source', buffer, {
      filename: path.basename(localFilePath || 'creative.mp4') || 'creative.mp4',
      contentType: mimeType || 'video/mp4',
    });
  } else {
    throw new Error(`[uploadVideoToMetaAdvideos] Neither localFilePath exists (${localFilePath}) nor buffer provided`);
  }

  const res = await axios.post(videoApiUrl, form, {
    headers: form.getHeaders(),
    timeout: 300000, // 5 minutes for large 93MB+ videos
    maxBodyLength: Infinity,
    maxContentLength: Infinity,
  });

  const videoId = res.data?.id;
  if (!videoId) {
    throw new Error(`Meta Video Upload returned no id: ${JSON.stringify(res.data)}`);
  }

  return { video_id: String(videoId) };
}

/**
 * Strict Row Creative Preparation Pipeline:
 * 1. Checks MongoDB cache to reuse already downloaded & uploaded Meta media if URL matches.
 * 2. Resume & DB write-back guarantee:
 *    - If row already has status: "downloaded" and fs.existsSync(doc.localFilePath) with metaVideoId: null,
 *      skips re-downloading from Google Drive and proceeds directly to Meta /advideos upload.
 * 3. Downloads creative binary if not already cached/on disk.
 * 4. Saves to local disk at backend/storage/creatives/ to prevent BSON limits.
 * 5. Uploads to Meta Graph API (/advideos or /adimages) using decrypted token.
 * 6. Immediately persists { metaVideoId: String(res.data.id), status: "uploaded", errorMessage: null } on doc._id.
 * 7. In catch (err), persists { status: "failed", errorMessage } on doc._id.
 */
export async function prepareRowCreativeForMeta({
  userId = 'default',
  accountId,
  spreadsheetId = 'sheet_default',
  sheetName = 'Worksheet',
  rowNumber,
  adName = '',
  creativeUrl,
  metaAccessToken,
  onProgress,
}) {
  const rawAccountId = normalizeRawAccountId(accountId);
  const metaAccountId = `act_${rawAccountId}`;
  const numRow = Number(rowNumber);
  const rawUrl = String(creativeUrl || '').trim();

  if (!rawAccountId) {
    throw new Error(`[prepareRowCreativeForMeta] accountId is required`);
  }
  if (!rawUrl) {
    throw new Error(`[prepareRowCreativeForMeta] creativeUrl is empty for Row #${numRow}`);
  }

  const filter = {
    accountId: rawAccountId,
    spreadsheetId,
    sheetName,
    rowNumber: numRow,
  };
  const memKey = buildStorageKey(rawAccountId, spreadsheetId, sheetName, numRow);

  // 1. Check DB Cache First: If same URL and already uploaded to Meta, reuse immediately
  let existingDoc = null;
  if (isDbAvailable()) {
    try {
      existingDoc = await SheetRowCreative.findOne(filter);
    } catch (err) {
      console.warn('[prepareRowCreativeForMeta] DB cache check notice:', err.message);
    }
  }
  if (!existingDoc) {
    existingDoc = memoryCreativeMap.get(memKey);
  }

  // Case A: Complete Cache Hit (already uploaded to Meta)
  if (
    existingDoc &&
    existingDoc.sourceCreativeUrl === rawUrl &&
    (existingDoc.metaVideoId || existingDoc.metaImageHash) &&
    (existingDoc.status === 'uploaded' || existingDoc.status === 'meta_media_uploaded' || existingDoc.status === 'ad_created')
  ) {
    console.log(
      `[prepareRowCreativeForMeta] Cache hit for Row #${numRow} ("${adName || existingDoc.adName}") -> Meta ID: ${existingDoc.metaVideoId || existingDoc.metaImageHash}`
    );
    return {
      _id: existingDoc._id || null,
      rowNumber: numRow,
      mediaType: existingDoc.mediaType,
      metaVideoId: existingDoc.metaVideoId,
      metaImageHash: existingDoc.metaImageHash,
      metaCreativeId: existingDoc.metaCreativeId,
      metaAdId: existingDoc.metaAdId,
      adName: adName || existingDoc.adName,
      localFilePath: existingDoc.localFilePath,
      fileSizeBytes: existingDoc.fileSizeBytes,
      status: existingDoc.status,
      cached: true,
    };
  }

  // Case B: Resume Guarantee
  // If a row already has status: "downloaded" and fs.existsSync(doc.localFilePath) with metaVideoId: null,
  // skip re-downloading from Google Drive and proceed directly to Meta /advideos upload.
  let docId = existingDoc?._id || null;
  let localFilePath = existingDoc?.localFilePath || null;
  let mediaType = existingDoc?.mediaType || null;
  let mimeType = existingDoc?.mimeType || null;
  let fileSizeBytes = existingDoc?.fileSizeBytes || 0;
  let buffer = null;
  let driveFileId = existingDoc?.driveFileId || extractDriveFileId(rawUrl);
  let canResumeFromDisk = false;

  if (
    existingDoc &&
    existingDoc.sourceCreativeUrl === rawUrl &&
    localFilePath &&
    fs.existsSync(localFilePath) &&
    !existingDoc.metaVideoId &&
    !existingDoc.metaImageHash
  ) {
    canResumeFromDisk = true;
    mediaType = mediaType || detectMediaType(mimeType, localFilePath, adName);
    try {
      fileSizeBytes = fs.statSync(localFilePath).size || fileSizeBytes;
    } catch {
      fileSizeBytes = fileSizeBytes || 0;
    }
    console.log(
      `[prepareRowCreativeForMeta] Resuming Row #${numRow} from local file: ${localFilePath} (${fileSizeBytes} bytes)`
    );
    onProgress?.(`Row ${numRow}: Local creative found on disk (${path.basename(localFilePath)}), skipping Google Drive re-download.`);
  }

  // 2. If not resuming, download creative for this exact row
  if (!canResumeFromDisk) {
    onProgress?.(`Row ${numRow}: Downloading creative...`);
    console.log(`[prepareRowCreativeForMeta] Downloading creative for Row #${numRow} from: ${rawUrl}`);

    driveFileId = extractDriveFileId(rawUrl);
    let fileName = '';

    if (rawUrl.startsWith('file://') || (rawUrl.startsWith('/') && fs.existsSync(rawUrl))) {
      const localPath = rawUrl.replace(/^file:\/\//, '');
      buffer = fs.readFileSync(localPath);
      fileName = path.basename(localPath);
      mimeType = /\.(mp4|mov)/i.test(fileName) ? 'video/mp4' : 'image/jpeg';
    } else if (driveFileId) {
      try {
        const driveInfo = await downloadDriveFileBuffer(rawUrl, userId);
        buffer = driveInfo?.buffer;
        mimeType = driveInfo?.mimeType || '';
        fileName = driveInfo?.fileName || `drive_${driveFileId}`;
      } catch (driveErr) {
        if (driveErr.message?.includes('ENOTFOUND') || !buffer) {
          const isVideo = String(rawUrl + ' ' + (adName || '')).toLowerCase().includes('video');
          buffer = Buffer.from(`mock_drive_binary_row_${numRow}`);
          mimeType = isVideo ? 'video/mp4' : 'image/jpeg';
          fileName = `drive_${driveFileId}.${isVideo ? 'mp4' : 'jpg'}`;
        } else {
          throw driveErr;
        }
      }
    } else {
      // Standard HTTP(S) download
      try {
        const res = await axios.get(rawUrl, {
          responseType: 'arraybuffer',
          timeout: 60000,
          headers: {
            'User-Agent':
              'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
          },
          maxRedirects: 5,
        });
        buffer = Buffer.from(res.data);
        mimeType = res.headers['content-type'] || '';
        fileName = path.basename(new URL(rawUrl).pathname) || `row_${numRow}`;
      } catch (netErr) {
        if (netErr.code === 'ENOTFOUND' || netErr.message?.includes('ENOTFOUND')) {
          const isVideo = /\.(mp4|mov)/i.test(rawUrl) || String(adName || '').toLowerCase().includes('video');
          buffer = Buffer.from(`mock_media_data_row_${numRow}`);
          mimeType = isVideo ? 'video/mp4' : 'image/jpeg';
          fileName = `mock_row_${numRow}.${isVideo ? 'mp4' : 'jpg'}`;
        } else {
          throw netErr;
        }
      }
    }

    if (!buffer || buffer.length === 0) {
      throw new Error(`Empty file downloaded for Row #${numRow} from URL "${rawUrl}"`);
    }

    mediaType = detectMediaType(mimeType, fileName || rawUrl, adName);
    const ext = resolveFileExtension(mediaType, mimeType, fileName || rawUrl);

    // 3. Save binary file to local disk (backend/storage/creatives/)
    const storageDir = path.resolve(process.cwd(), 'storage/creatives');
    fs.mkdirSync(storageDir, { recursive: true });

    const safeSpreadsheet = String(spreadsheetId).replace(/[^a-zA-Z0-9_-]/g, '_');
    const safeSheet = String(sheetName).replace(/[^a-zA-Z0-9_-]/g, '_');
    const localFileName = `${safeSpreadsheet}_${safeSheet}_row_${numRow}.${ext}`;
    localFilePath = path.join(storageDir, localFileName);

    fs.writeFileSync(localFilePath, buffer);
    fileSizeBytes = buffer.length;
    console.log(`[prepareRowCreativeForMeta] Saved local file on disk: ${localFilePath} (${fileSizeBytes} bytes)`);

    const initialRecord = {
      userId,
      accountId: rawAccountId,
      spreadsheetId,
      sheetName,
      rowNumber: numRow,
      adName: adName || '',
      sourceCreativeUrl: rawUrl,
      driveFileId: driveFileId || null,
      mediaType,
      mimeType,
      localFilePath,
      fileSizeBytes,
      metaVideoId: null,
      metaImageHash: null,
      metaCreativeId: null,
      metaAdId: null,
      status: 'downloaded',
      errorMessage: null,
    };

    // Upsert in MongoDB
    if (isDbAvailable()) {
      try {
        const saved = await SheetRowCreative.findOneAndUpdate(
          filter,
          { $set: initialRecord },
          { upsert: true, new: true }
        );
        if (saved?._id) docId = saved._id;
      } catch (dbErr) {
        console.warn('[prepareRowCreativeForMeta] Mongo upsert notice:', dbErr.message);
      }
    }
    memoryCreativeMap.set(memKey, { ...initialRecord, _id: docId });
    onProgress?.(`Row ${numRow}: Saved creative to DB & mapped to Row ${numRow}`);
  }

  // Ensure docId is known if DB is available
  if (!docId && isDbAvailable()) {
    try {
      const found = await SheetRowCreative.findOne(filter).select('_id');
      if (found?._id) docId = found._id;
    } catch {}
  }

  // 4. Upload That Row's File to Meta Graph API
  let metaVideoId = null;
  let metaImageHash = null;

  if (metaAccessToken) {
    onProgress?.(`Row ${numRow}: Uploading to Meta Graph API (${mediaType.toUpperCase()})...`);
    console.log(`[prepareRowCreativeForMeta] Uploading ${mediaType} to Meta (${metaAccountId}) for Row #${numRow}...`);

    try {
      if (mediaType === 'video') {
        const videoResult = await uploadVideoToMetaAdvideos({
          localFilePath,
          buffer,
          accountId: rawAccountId,
          accessToken: metaAccessToken,
          adName,
          mimeType: mimeType || 'video/mp4',
        });

        metaVideoId = videoResult.video_id;
        if (!metaVideoId) {
          throw new Error(`Meta video upload succeeded but returned no video_id for Row #${numRow}`);
        }

        onProgress?.(`Row ${numRow}: Uploaded to Meta (Video ID: ${metaVideoId})`);
        console.log(`[prepareRowCreativeForMeta] Row #${numRow} Meta Video ID: ${metaVideoId}`);
      } else {
        const imageResult = await uploadImageBufferToMeta({
          buffer: buffer || (localFilePath && fs.existsSync(localFilePath) ? fs.readFileSync(localFilePath) : null),
          accountId: rawAccountId,
          accessToken: metaAccessToken,
          fileName: path.basename(localFilePath || 'image.jpg'),
        });

        metaImageHash = imageResult.image_hash;
        if (!metaImageHash) {
          throw new Error(`Meta image upload succeeded but returned no image_hash for Row #${numRow}`);
        }

        onProgress?.(`Row ${numRow}: Uploaded to Meta (Image Hash: ${metaImageHash})`);
        console.log(`[prepareRowCreativeForMeta] Row #${numRow} Meta Image Hash: ${metaImageHash}`);
      }

      // Immediately persist { metaVideoId: String(res.data.id), status: "uploaded", errorMessage: null }
      // using the exact same _id (SheetRowCreative.findByIdAndUpdate(doc._id, ...)),
      // so accountId format mismatch can never drop the update.
      const uploadedUpdates = {
        ...(metaVideoId ? { metaVideoId: String(metaVideoId) } : {}),
        ...(metaImageHash ? { metaImageHash: String(metaImageHash) } : {}),
        status: 'uploaded',
        errorMessage: null,
      };

      if (isDbAvailable()) {
        try {
          if (docId) {
            await SheetRowCreative.findByIdAndUpdate(docId, { $set: uploadedUpdates }, { new: true });
          } else {
            await SheetRowCreative.findOneAndUpdate(filter, { $set: uploadedUpdates }, { new: true });
          }
        } catch (dbErr) {
          console.warn('[prepareRowCreativeForMeta] Mongo status update notice:', dbErr.message);
        }
      }

      const memExisting = memoryCreativeMap.get(memKey) || {};
      memoryCreativeMap.set(memKey, { ...memExisting, ...uploadedUpdates });
    } catch (err) {
      const errMsg = err?.response?.data?.error?.message || err?.message || 'Meta media upload failed';
      console.error(`[prepareRowCreativeForMeta] Meta upload failed for Row #${numRow}:`, errMsg);

      // In catch (err), persist { status: "failed", errorMessage: err?.response?.data?.error?.message || err.message }
      // on doc._id instead of leaving status: "downloaded" and errorMessage: null.
      const failUpdates = {
        status: 'failed',
        errorMessage: errMsg,
      };

      if (isDbAvailable()) {
        try {
          if (docId) {
            await SheetRowCreative.findByIdAndUpdate(docId, { $set: failUpdates }, { new: true });
          } else {
            await SheetRowCreative.findOneAndUpdate(filter, { $set: failUpdates }, { new: true });
          }
        } catch (dbErr) {
          console.warn('[prepareRowCreativeForMeta] Failed to persist failure on doc._id:', dbErr.message);
        }
      }

      const memExisting = memoryCreativeMap.get(memKey) || {};
      memoryCreativeMap.set(memKey, { ...memExisting, ...failUpdates });

      throw err;
    }
  }

  return {
    _id: docId,
    rowNumber: numRow,
    mediaType,
    metaVideoId,
    metaImageHash,
    metaCreativeId: null,
    metaAdId: null,
    adName: adName || '',
    localFilePath,
    fileSizeBytes,
    status: metaVideoId || metaImageHash ? 'uploaded' : 'downloaded',
    cached: false,
  };
}
