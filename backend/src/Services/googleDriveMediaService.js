import axios from 'axios';
import { getValidGoogleAccessToken } from './googleOauth.js';

/**
 * Robustly extracts the Google Drive file ID from various URL formats, smart chips, or raw IDs.
 *
 * Supported formats:
 * - https://drive.google.com/file/d/<FILE_ID>/view...
 * - https://drive.google.com/open?id=<FILE_ID>
 * - https://drive.google.com/uc?id=<FILE_ID>&export=download
 * - https://lh3.googleusercontent.com/d=<FILE_ID>
 * - Raw 25+ character alphanumeric token
 *
 * @param {string} fileUrlOrId
 * @returns {string|null}
 */
export function extractDriveFileId(fileUrlOrId) {
  if (!fileUrlOrId || typeof fileUrlOrId !== 'string') return null;
  let clean = fileUrlOrId.trim();
  try {
    clean = decodeURIComponent(clean);
  } catch {}

  // Pattern 1: /file/d/<FILE_ID>
  const fileDMatch = clean.match(/\/file\/d\/([a-zA-Z0-9_-]+)/i);
  if (fileDMatch && fileDMatch[1]) return fileDMatch[1];

  // Pattern 2: id=<FILE_ID> query parameter
  const idParamMatch = clean.match(/[?&]id=([a-zA-Z0-9_-]+)/i);
  if (idParamMatch && idParamMatch[1]) return idParamMatch[1];

  // Pattern 3: lh3.googleusercontent.com/d=<FILE_ID> or /d/<FILE_ID>
  const lh3Match = clean.match(/googleusercontent\.com\/d[=/]([a-zA-Z0-9_-]+)/i);
  if (lh3Match && lh3Match[1]) return lh3Match[1];

  // Pattern 4: /open?id=<FILE_ID>
  const openMatch = clean.match(/\/open\?[^#]*\bid=([a-zA-Z0-9_-]+)/i);
  if (openMatch && openMatch[1]) return openMatch[1];

  // Pattern 5: Generic Drive file ID pattern (25+ characters)
  if (clean.includes('drive.google.com') || clean.includes('docs.google.com') || clean.includes('googleusercontent.com')) {
    const genericMatch = clean.match(/([a-zA-Z0-9_-]{25,})/);
    if (genericMatch && genericMatch[1]) return genericMatch[1];
  }

  // Fallback: If clean string itself matches 25+ token
  if (/^[a-zA-Z0-9_-]{25,}$/.test(clean)) {
    return clean;
  }

  return null;
}

/**
 * Downloads a Google Drive file as a raw binary Buffer using:
 * 1. User's connected Google Drive OAuth token (with auto-refresh on expiry / 401).
 * 2. Google Drive v3 API metadata + alt=media streaming.
 * 3. Public fallback if no OAuth or public file.
 *
 * @param {string} fileUrlOrId - Drive URL, Smart Chip link, or File ID
 * @param {string} userId - Workspace or user identifier for OAuth token resolution
 * @returns {Promise<{ success: boolean, fileId: string, buffer: Buffer, mimeType: string, fileName: string, size: number, thumbnailLink?: string }>}
 */
export async function downloadDriveFileBuffer(fileUrlOrId, userId = 'default') {
  const fileId = extractDriveFileId(fileUrlOrId);
  if (!fileId) {
    throw new Error(`Invalid Google Drive URL or File ID: "${fileUrlOrId}"`);
  }

  let googleAccessToken = null;
  try {
    googleAccessToken = await getValidGoogleAccessToken(userId);
  } catch (authErr) {
    console.warn(`[downloadDriveFileBuffer] Failed to get valid Google token for user ${userId}:`, authErr.message);
  }

  // 1. Try Google Drive v3 API using OAuth Access Token
  if (googleAccessToken) {
    try {
      // Step 1: Fetch File Metadata (name, mimeType, size, thumbnailLink)
      const metaRes = await axios.get(
        `https://www.googleapis.com/drive/v3/files/${fileId}?fields=id,name,mimeType,size,thumbnailLink&supportsAllDrives=true`,
        {
          headers: {
            Authorization: `Bearer ${googleAccessToken}`,
          },
          timeout: 15000,
          validateStatus: (status) => status < 500,
        }
      );

      if (metaRes.status === 200 && metaRes.data?.id) {
        const meta = metaRes.data;
        const mimeType = meta.mimeType || 'application/octet-stream';
        const fileName = meta.name || `drive_${fileId}`;

        // Step 2: Download raw binary media buffer
        const mediaRes = await axios.get(
          `https://www.googleapis.com/drive/v3/files/${fileId}?alt=media&supportsAllDrives=true`,
          {
            headers: {
              Authorization: `Bearer ${googleAccessToken}`,
            },
            responseType: 'arraybuffer',
            timeout: 90000, // 90s for large video assets
          }
        );

        if (mediaRes.status === 200 && mediaRes.data) {
          const buffer = Buffer.from(mediaRes.data);
          return {
            success: true,
            fileId,
            buffer,
            mimeType,
            fileName,
            size: Number(meta.size || buffer.length),
            thumbnailLink: meta.thumbnailLink || '',
          };
        }
      } else if (metaRes.status === 401) {
        // Token might have expired mid-flight; attempt fresh token fetch once
        console.warn(`[downloadDriveFileBuffer] 401 received for file ${fileId}, trying refreshed token...`);
        const freshToken = await getValidGoogleAccessToken(userId);
        if (freshToken && freshToken !== googleAccessToken) {
          const retryRes = await axios.get(
            `https://www.googleapis.com/drive/v3/files/${fileId}?alt=media&supportsAllDrives=true`,
            {
              headers: { Authorization: `Bearer ${freshToken}` },
              responseType: 'arraybuffer',
              timeout: 90000,
            }
          );
          if (retryRes.status === 200 && retryRes.data) {
            const buffer = Buffer.from(retryRes.data);
            return {
              success: true,
              fileId,
              buffer,
              mimeType: retryRes.headers['content-type'] || 'application/octet-stream',
              fileName: `drive_${fileId}`,
              size: buffer.length,
              thumbnailLink: '',
            };
          }
        }
      }
    } catch (apiErr) {
      console.warn(`[downloadDriveFileBuffer] OAuth fetch failed for file ${fileId}:`, apiErr.message);
    }
  }

  // 2. Public Fallback (when no OAuth token or link is publicly shared)
  try {
    const publicDownloadUrl = `https://drive.google.com/uc?export=download&id=${fileId}&confirm=t`;
    const pubRes = await axios.get(publicDownloadUrl, {
      responseType: 'arraybuffer',
      timeout: 60000,
      headers: {
        'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
      },
      maxRedirects: 5,
    });

    const contentType = pubRes.headers['content-type'] || '';
    if (pubRes.status === 200 && !contentType.includes('text/html')) {
      const buffer = Buffer.from(pubRes.data);
      return {
        success: true,
        fileId,
        buffer,
        mimeType: contentType || 'application/octet-stream',
        fileName: `public_${fileId}`,
        size: buffer.length,
        thumbnailLink: '',
      };
    }
  } catch (pubErr) {
    console.warn(`[downloadDriveFileBuffer] Public fallback failed for file ${fileId}:`, pubErr.message);
  }

  throw new Error(
    `Google Drive download failed for file "${fileId}". The file is either private (requires Google Drive OAuth connection) or Google Drive scan blocked download. Please ensure Google Drive is connected in Newton AI or share the file as "Anyone with the link".`
  );
}
