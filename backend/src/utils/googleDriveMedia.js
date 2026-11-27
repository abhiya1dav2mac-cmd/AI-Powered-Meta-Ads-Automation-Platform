import axios from 'axios';
import {
  getValidGoogleAccessToken,
  generateSignedMediaProxyUrl,
} from '../Services/googleOauth.js';

/**
 * Extracts Google Drive file ID from various Drive URL formats.
 *
 * Supports:
 * - https://drive.google.com/file/d/([a-zA-Z0-9_-]+)/view...
 * - https://drive.google.com/open?id=([a-zA-Z0-9_-]+)
 * - https://drive.google.com/uc?id=([a-zA-Z0-9_-]+)...
 * - https://drive.google.com/uc?export=download&id=([a-zA-Z0-9_-]+)
 * - https://lh3.googleusercontent.com/d/([a-zA-Z0-9_-]+)
 * - https://lh3.googleusercontent.com/d=([a-zA-Z0-9_-]+)
 *
 * @param {string} url
 * @returns {string|null}
 */
export function extractDriveFileId(url) {
  if (!url || typeof url !== 'string') return null;
  let clean = url.trim();
  try {
    clean = decodeURIComponent(clean);
  } catch {}

  // Pattern 1: /file/d/FILE_ID
  const fileDMatch = clean.match(/\/file\/d\/([a-zA-Z0-9_-]+)/i);
  if (fileDMatch && fileDMatch[1]) return fileDMatch[1];

  // Pattern 2: id=FILE_ID parameter
  const idParamMatch = clean.match(/[?&]id=([a-zA-Z0-9_-]+)/i);
  if (idParamMatch && idParamMatch[1]) return idParamMatch[1];

  // Pattern 3: lh3.googleusercontent.com/d/FILE_ID or /d=FILE_ID
  const lh3Match = clean.match(/googleusercontent\.com\/d[=/]([a-zA-Z0-9_-]+)/i);
  if (lh3Match && lh3Match[1]) return lh3Match[1];

  // Pattern 4: /open?id=FILE_ID
  const openMatch = clean.match(/\/open\?[^#]*\bid=([a-zA-Z0-9_-]+)/i);
  if (openMatch && openMatch[1]) return openMatch[1];

  // Fallback for long alphanumeric token on drive.google.com or docs.google.com
  if (clean.includes('drive.google.com') || clean.includes('docs.google.com')) {
    const genericMatch = clean.match(/([a-zA-Z0-9_-]{25,})/);
    if (genericMatch && genericMatch[1]) return genericMatch[1];
  }

  return null;
}

/**
 * Converts a raw Google Drive URL or ID into direct raw media links
 * suitable for Meta Ads MCP (https://mcp.facebook.com/ads) and ad asset ingestion.
 *
 * @param {string} url
 * @param {string} userId
 * @returns {{ isDriveUrl: boolean, fileId?: string, originalUrl: string, directDownloadUrl: string, directImageUrl: string, signedProxyUrl?: string, directVideoUrl?: string }}
 */
export function convertDriveUrlForMetaAds(url, userId = 'default') {
  if (!url || typeof url !== 'string') {
    return {
      isDriveUrl: false,
      originalUrl: url || '',
      directDownloadUrl: url || '',
      directImageUrl: url || '',
      signedProxyUrl: '',
      directVideoUrl: url || '',
    };
  }

  const fileId = extractDriveFileId(url);
  if (fileId) {
    let signedProxyUrl = '';
    try {
      signedProxyUrl = generateSignedMediaProxyUrl(fileId, userId);
    } catch {
      // Non-fatal if server URL cannot be resolved
    }

    return {
      isDriveUrl: true,
      fileId,
      originalUrl: url,
      // Direct binary download stream URL for Meta Ads API / video & image fetch:
      directDownloadUrl: `https://drive.google.com/uc?export=download&id=${fileId}`,
      // Direct CDN image URL for instant preview & Meta image ingestion:
      directImageUrl: `https://lh3.googleusercontent.com/d=${fileId}`,
      signedProxyUrl,
      // Direct streaming video proxy to bypass Google Drive viewer/login wall for Meta Ads ingestion:
      directVideoUrl: signedProxyUrl || `https://drive.google.com/uc?export=download&id=${fileId}`,
    };
  }

  return {
    isDriveUrl: false,
    originalUrl: url,
    directDownloadUrl: url,
    directImageUrl: url,
    signedProxyUrl: '',
    directVideoUrl: url,
  };
}

/**
 * Verifies public accessibility of a Google Drive link using a lightweight byte-range HTTP request.
 * Does NOT download the full file: strictly queries bytes 0-1024.
 *
 * @param {string} url
 * @returns {Promise<{ isPublic: boolean, status: number, reason: string, contentType?: string, directDownloadUrl?: string, directImageUrl?: string }>}
 */
export async function verifyDriveLinkPublicStatus(url) {
  const converted = convertDriveUrlForMetaAds(url);
  const testUrl = converted.directDownloadUrl || url;

  try {
    const resp = await axios.get(testUrl, {
      headers: {
        Range: 'bytes=0-1024',
        'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
      },
      maxRedirects: 5,
      timeout: 6000,
      validateStatus: () => true, // Don't throw on 4xx/3xx
      responseType: 'arraybuffer',
    });

    const finalUrl = resp.request?.res?.responseUrl || '';
    const contentType = resp.headers['content-type'] || '';
    const bodyStr = resp.data ? Buffer.from(resp.data).toString('utf-8', 0, 500) : '';

    // Check for Google Login redirect / authorization wall
    const isLoginRedirect =
      finalUrl.includes('accounts.google.com') ||
      finalUrl.includes('ServiceLogin') ||
      bodyStr.includes('ServiceLogin') ||
      bodyStr.includes('accounts.google.com');

    if (isLoginRedirect || resp.status === 401 || resp.status === 403) {
      return {
        isPublic: false,
        status: resp.status === 200 ? 403 : resp.status,
        reason: 'Private or requires Google Login (Not shared as "Anyone with the link")',
        directDownloadUrl: converted.directDownloadUrl,
        directImageUrl: converted.directImageUrl,
      };
    }

    if (resp.status === 404) {
      return {
        isPublic: false,
        status: 404,
        reason: 'File not found on Google Drive (Broken link or deleted)',
        directDownloadUrl: converted.directDownloadUrl,
        directImageUrl: converted.directImageUrl,
      };
    }

    // 200 OK or 206 Partial Content indicates public accessibility
    if (resp.status === 200 || resp.status === 206) {
      return {
        isPublic: true,
        status: resp.status,
        reason: 'Publicly accessible',
        contentType,
        directDownloadUrl: converted.directDownloadUrl,
        directImageUrl: converted.directImageUrl,
      };
    }

    return {
      isPublic: false,
      status: resp.status,
      reason: `HTTP ${resp.status} status returned`,
      directDownloadUrl: converted.directDownloadUrl,
      directImageUrl: converted.directImageUrl,
    };
  } catch (err) {
    return {
      isPublic: false,
      status: 500,
      reason: `Verification failed: ${err.message}`,
      directDownloadUrl: converted.directDownloadUrl,
      directImageUrl: converted.directImageUrl,
    };
  }
}

/**
 * Hybrid Public + OAuth Link Validator:
 * 1. Checks public accessibility first.
 * 2. If private, attempts verification via Google Drive v3 API using valid OAuth token.
 * 3. If OAuth succeeds, returns signed HTTPS Media Proxy URL for Meta Ads MCP!
 *
 * @param {string} url
 * @param {string} userId
 * @returns {Promise<{ isPublic: boolean, mediaAccess: 'public' | 'oauth_verified' | 'private_needs_oauth', status: number, reason: string, fileId?: string, originalUrl: string, directDownloadUrl: string|null, directImageUrl: string|null, signedProxyUrl?: string }>}
 */
export async function verifyDriveLinkWithOAuth(url, userId = 'default') {
  const converted = convertDriveUrlForMetaAds(url, userId);
  const fileId = converted.fileId;

  if (!fileId) {
    return {
      isPublic: true,
      mediaAccess: 'public',
      status: 200,
      reason: 'Non-drive media URL',
      originalUrl: url,
      directDownloadUrl: url,
      directImageUrl: url,
    };
  }

  // 1. Try lightweight public check first
  const publicCheck = await verifyDriveLinkPublicStatus(url);
  if (publicCheck.isPublic) {
    return {
      isPublic: true,
      mediaAccess: 'public',
      status: 200,
      reason: 'Publicly accessible',
      fileId,
      originalUrl: url,
      directDownloadUrl: converted.directDownloadUrl,
      directImageUrl: converted.directImageUrl,
    };
  }

  // 2. Private: Check if user has connected Google OAuth
  try {
    const accessToken = await getValidGoogleAccessToken(userId);
    if (accessToken) {
      const metaRes = await axios.get(`https://www.googleapis.com/drive/v3/files/${fileId}?fields=id,name,mimeType,size`, {
        headers: { Authorization: `Bearer ${accessToken}` },
        timeout: 10000,
        validateStatus: () => true,
      });

      if (metaRes.status === 200 && metaRes.data?.id) {
        // File accessible via Google OAuth! Generate signed proxy URL for Meta Ads MCP
        const signedProxyUrl = generateSignedMediaProxyUrl(fileId, userId);
        return {
          isPublic: false,
          mediaAccess: 'oauth_verified',
          status: 200,
          reason: 'Unlocked via Google Drive OAuth & Signed Media Proxy',
          fileId,
          fileName: metaRes.data.name,
          mimeType: metaRes.data.mimeType,
          originalUrl: url,
          directDownloadUrl: signedProxyUrl,
          directImageUrl: signedProxyUrl,
          signedProxyUrl,
        };
      }
    }
  } catch (err) {
    console.warn(`OAuth check failed for Drive file ${fileId}:`, err.message);
  }

  // 3. User does not have Google OAuth or cannot access this file
  return {
    isPublic: false,
    mediaAccess: 'private_needs_oauth',
    status: 403,
    reason: 'Private Google Drive link (Requires authorization in Google Drive OAuth tab)',
    fileId,
    originalUrl: url,
    directDownloadUrl: null,
    directImageUrl: null,
  };
}

/**
 * Concurrently validates a batch of Drive URLs using the Hybrid Public + OAuth pipeline.
 *
 * @param {Array<string>} urls
 * @param {string} userId
 * @param {number} concurrency
 * @returns {Promise<Map<string, object>>}
 */
export async function verifyDriveLinksBatch(urls = [], userId = 'default', concurrency = 5) {
  // Support legacy call signature: verifyDriveLinksBatch(urls, concurrency)
  let effectiveUserId = userId;
  let effectiveConcurrency = concurrency;
  if (typeof userId === 'number') {
    effectiveConcurrency = userId;
    effectiveUserId = 'default';
  }

  const uniqueUrls = [...new Set(urls.filter((u) => u && typeof u === 'string' && u.trim().length > 0))];
  const results = new Map();

  let index = 0;
  async function worker() {
    while (index < uniqueUrls.length) {
      const currentUrl = uniqueUrls[index++];
      try {
        const res = await verifyDriveLinkWithOAuth(currentUrl, effectiveUserId);
        results.set(currentUrl, res);
      } catch (err) {
        results.set(currentUrl, {
          isPublic: false,
          mediaAccess: 'private_needs_oauth',
          status: 500,
          reason: err.message,
          originalUrl: currentUrl,
          directDownloadUrl: null,
          directImageUrl: null,
        });
      }
    }
  }

  const workers = Array.from({ length: Math.min(effectiveConcurrency, uniqueUrls.length) }, () => worker());
  await Promise.all(workers);

  return results;
}
