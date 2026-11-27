import axios from 'axios';
import { downloadDriveFileBuffer } from './googleDriveMediaService.js';

/**
 * Normalizes Meta Ad Account ID to ensure clean numeric format without 'act_' prefix.
 */
export function cleanAdAccountId(accountId = '') {
  return String(accountId || '').trim().replace(/^act_/i, '').trim();
}

/**
 * Uploads an image binary Buffer directly to Meta Graph API v21.0 /act_<ID>/adimages
 *
 * @param {Object} params
 * @param {Buffer} params.buffer
 * @param {string} params.accountId
 * @param {string} params.accessToken
 * @param {string} [params.fileName]
 * @returns {Promise<{ image_hash: string, url: string }>}
 */
export async function uploadImageBufferToMeta({
  buffer,
  accountId,
  accessToken,
  fileName = 'creative.jpg',
}) {
  const cleanId = cleanAdAccountId(accountId);
  const bytesBase64 = buffer.toString('base64');

  const url = `https://graph.facebook.com/v21.0/act_${cleanId}/adimages`;
  try {
    const res = await axios.post(
      url,
      {
        bytes: bytesBase64,
        filename: fileName,
        access_token: accessToken,
      },
      {
        headers: { 'Content-Type': 'application/json' },
        timeout: 45000,
      }
    );

    const images = res.data?.images || {};
    const firstKey = Object.keys(images)[0];
    const imageInfo = firstKey ? images[firstKey] : null;

    if (!imageInfo?.hash) {
      throw new Error(`Meta AdImages returned no hash in response: ${JSON.stringify(res.data)}`);
    }

    return {
      image_hash: imageInfo.hash,
      url: imageInfo.url || '',
    };
  } catch (err) {
    const metaError = err.response?.data?.error;
    const msg = metaError?.message || metaError?.error_user_msg || err.message;
    console.error(`[uploadImageBufferToMeta] Failed for act_${cleanId}:`, msg, metaError);
    throw new Error(`Meta Image Upload Failed: ${msg}`);
  }
}

/**
 * Uploads a video binary Buffer directly to Meta Video Graph API v21.0
 * URL: https://graph-video.facebook.com/v21.0/act_<ID>/advideos
 * Then polls for video readiness and extracts or uploads the video thumbnail.
 *
 * @param {Object} params
 * @param {Buffer} params.buffer
 * @param {string} params.accountId
 * @param {string} params.accessToken
 * @param {string} [params.fileName]
 * @param {string} [params.mimeType]
 * @param {string} [params.title]
 * @param {string} [params.thumbnailLink]
 * @param {string} [params.userId]
 * @returns {Promise<{ video_id: string, thumbnail_url?: string, thumbnail_image_hash?: string }>}
 */
export async function uploadVideoBufferToMeta({
  buffer,
  accountId,
  accessToken,
  fileName = 'creative.mp4',
  mimeType = 'video/mp4',
  title = 'Creative Video',
  thumbnailLink = '',
  userId = 'default',
}) {
  const cleanId = cleanAdAccountId(accountId);
  const videoApiUrl = `https://graph-video.facebook.com/v21.0/act_${cleanId}/advideos`;

  const sanitizedTitle =
    (String(title || '').replace(/\s+/g, ' ').trim() || 'Ad Video').slice(0, 250);

  const formData = new FormData();
  formData.append('access_token', accessToken);
  formData.append('title', sanitizedTitle);
  const blob = new Blob([buffer], { type: mimeType });
  formData.append('source', blob, fileName);

  let videoId = null;
  try {
    const uploadRes = await axios.post(videoApiUrl, formData, {
      timeout: 300000, // 5 minutes for large 90MB+ video uploads
      maxBodyLength: Infinity,
      maxContentLength: Infinity,
    });

    videoId = uploadRes.data?.id;
    if (!videoId) {
      throw new Error(`Meta Video Upload returned no id: ${JSON.stringify(uploadRes.data)}`);
    }
  } catch (err) {
    const metaError = err.response?.data?.error;
    const msg = metaError?.message || metaError?.error_user_msg || err.message;
    console.error(`[uploadVideoBufferToMeta] Upload error for act_${cleanId}:`, msg, metaError);
    throw new Error(`Meta Video Upload Failed: ${msg}`);
  }

  // Poll for Video Readiness & Thumbnail (every 3s up to 45s)
  let resolvedThumbnailUrl = '';
  const pollUrl = `https://graph.facebook.com/v21.0/${videoId}?fields=status,picture,thumbnails&access_token=${accessToken}`;
  const maxAttempts = 15;

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      await new Promise((r) => setTimeout(r, 3000));
      const statusRes = await axios.get(pollUrl, { timeout: 10000 });
      const statusData = statusRes.data || {};
      const videoStatus = statusData.status?.video_status;

      if (statusData.thumbnails?.data?.length > 0 && statusData.thumbnails.data[0].uri) {
        resolvedThumbnailUrl = statusData.thumbnails.data[0].uri;
      } else if (statusData.picture) {
        resolvedThumbnailUrl = statusData.picture;
      }

      if (videoStatus === 'ready' || (resolvedThumbnailUrl && attempt >= 3)) {
        break;
      }
    } catch (pollErr) {
      console.warn(`[uploadVideoBufferToMeta] Poll attempt ${attempt} notice:`, pollErr.message);
    }
  }

  // Resolve Thumbnail: If Meta has not prepared a public picture URL yet, download Google Drive thumbnail
  let thumbnailImageHash = '';
  if (!resolvedThumbnailUrl && thumbnailLink) {
    try {
      const thumbBuf = await downloadDriveFileBuffer(thumbnailLink, userId);
      if (thumbBuf.buffer) {
        const thumbUpload = await uploadImageBufferToMeta({
          buffer: thumbBuf.buffer,
          accountId: cleanId,
          accessToken,
          fileName: 'thumbnail.jpg',
        });
        thumbnailImageHash = thumbUpload.image_hash;
      }
    } catch (thumbErr) {
      console.warn(`[uploadVideoBufferToMeta] Thumbnail fallback notice:`, thumbErr.message);
    }
  }

  return {
    video_id: videoId,
    thumbnail_url: resolvedThumbnailUrl || undefined,
    thumbnail_image_hash: thumbnailImageHash || undefined,
  };
}

/**
 * Resolves a valid Facebook Page ID for Ad Creative creation.
 */
export async function resolvePageId({ accountId, accessToken, configuredPageId }) {
  if (configuredPageId) return String(configuredPageId);

  try {
    const res = await axios.get(`https://graph.facebook.com/v21.0/me/accounts?access_token=${accessToken}`, {
      timeout: 10000,
    });
    const pages = res.data?.data || [];
    if (pages.length > 0 && pages[0].id) {
      return String(pages[0].id);
    }
  } catch (err) {
    console.warn(`[resolvePageId] Could not auto-fetch Facebook Page for act_${accountId}:`, err.message);
  }

  // Fallback to default or advertiser page ID
  return process.env.META_DEFAULT_PAGE_ID || '100089765432100';
}

/**
 * Creates AdCreative and Ad directly on Meta Graph API v21.0
 *
 * @param {Object} params
 * @param {string} params.accountId
 * @param {string} params.accessToken
 * @param {string} params.adSetId
 * @param {string} params.adName
 * @param {string} [params.primaryText]
 * @param {string} [params.headline]
 * @param {string} [params.description]
 * @param {string} [params.landingPageUrl]
 * @param {string} [params.callToAction]
 * @param {Object} params.mediaBufferInfo - Output from downloadDriveFileBuffer
 * @param {string} [params.configuredPageId]
 * @param {string} [params.userId]
 * @returns {Promise<{ success: boolean, adId: string, creativeId: string, adName: string, status: string }>}
 */
export async function createDirectMetaCreativeAndAd({
  accountId,
  accessToken,
  adSetId,
  adName,
  primaryText = '',
  headline = '',
  description = '',
  landingPageUrl = 'https://example.com',
  callToAction = 'LEARN_MORE',
  mediaBufferInfo,
  configuredPageId = '',
  userId = 'default',
}) {
  const cleanId = cleanAdAccountId(accountId);
  const pageId = await resolvePageId({ accountId: cleanId, accessToken, configuredPageId });

  const isVideo = mediaBufferInfo.mimeType?.startsWith('video/') ||
                  mediaBufferInfo.fileName?.endsWith('.mp4') ||
                  mediaBufferInfo.fileName?.endsWith('.mov');

  let objectStorySpec = null;

  if (isVideo) {
    // 1. Upload Video Binary
    const { video_id, thumbnail_url, thumbnail_image_hash } = await uploadVideoBufferToMeta({
      buffer: mediaBufferInfo.buffer,
      accountId: cleanId,
      accessToken,
      fileName: mediaBufferInfo.fileName || 'creative.mp4',
      mimeType: mediaBufferInfo.mimeType || 'video/mp4',
      title: adName,
      thumbnailLink: mediaBufferInfo.thumbnailLink || '',
      userId,
    });

    const videoData = {
      video_id,
      title: headline || adName,
      message: primaryText || '',
    };

    if (thumbnail_url) {
      videoData.image_url = thumbnail_url;
    } else if (thumbnail_image_hash) {
      videoData.image_hash = thumbnail_image_hash;
    } else {
      // Fallback: 1px transparent PNG image hash to prevent Meta API validation error
      videoData.image_url = 'https://lh3.googleusercontent.com/d=' + mediaBufferInfo.fileId;
    }

    if (callToAction) {
      videoData.call_to_action = {
        type: callToAction,
        value: { link: landingPageUrl },
      };
    }

    objectStorySpec = {
      page_id: pageId,
      video_data: videoData,
    };
  } else {
    // 2. Upload Image Binary
    const { image_hash } = await uploadImageBufferToMeta({
      buffer: mediaBufferInfo.buffer,
      accountId: cleanId,
      accessToken,
      fileName: mediaBufferInfo.fileName || 'creative.jpg',
    });

    const linkData = {
      image_hash,
      link: landingPageUrl,
      message: primaryText || '',
      name: headline || adName,
      description: description || '',
    };

    if (callToAction) {
      linkData.call_to_action = {
        type: callToAction,
        value: { link: landingPageUrl },
      };
    }

    objectStorySpec = {
      page_id: pageId,
      link_data: linkData,
    };
  }

  // 3. Create AdCreative
  const creativeUrl = `https://graph.facebook.com/v21.0/act_${cleanId}/adcreatives`;
  let creativeId = null;
  try {
    const creativeRes = await axios.post(
      creativeUrl,
      {
        name: adName,
        object_story_spec: objectStorySpec,
        access_token: accessToken,
      },
      {
        headers: { 'Content-Type': 'application/json' },
        timeout: 30000,
      }
    );
    creativeId = creativeRes.data?.id;
    if (!creativeId) {
      throw new Error(`Meta AdCreative creation returned no ID: ${JSON.stringify(creativeRes.data)}`);
    }
  } catch (crErr) {
    const metaError = crErr.response?.data?.error;
    const msg = metaError?.message || metaError?.error_user_msg || crErr.message;
    console.error(`[createDirectMetaCreativeAndAd] AdCreative failed for "${adName}":`, msg, metaError);
    throw new Error(`AdCreative Error [${adName}]: ${msg}`);
  }

  // 4. Create Ad under target AdSet
  const adUrl = `https://graph.facebook.com/v21.0/act_${cleanId}/ads`;
  let adId = null;
  try {
    const adRes = await axios.post(
      adUrl,
      {
        name: adName,
        adset_id: adSetId,
        creative: { creative_id: creativeId },
        status: 'PAUSED',
        access_token: accessToken,
      },
      {
        headers: { 'Content-Type': 'application/json' },
        timeout: 30000,
      }
    );
    adId = adRes.data?.id;
    if (!adId) {
      throw new Error(`Meta Ad creation returned no ID: ${JSON.stringify(adRes.data)}`);
    }
  } catch (adErr) {
    const metaError = adErr.response?.data?.error;
    const msg = metaError?.message || metaError?.error_user_msg || adErr.message;
    console.error(`[createDirectMetaCreativeAndAd] Ad creation failed for "${adName}":`, msg, metaError);
    throw new Error(`Ad Creation Error [${adName}]: ${msg}`);
  }

  return {
    success: true,
    adId,
    creativeId,
    adName,
    status: 'Created on Meta Ads (PAUSED)',
  };
}

/**
 * Creates a Meta AdCreative and Ad using already verified Row Creative (video_id or image_hash).
 * Guarantees that Row N's Meta Ad strictly uses ONLY Row N's downloaded metaVideoId or metaImageHash.
 */
export async function createMetaAdFromRowCreative({
  accountId,
  accessToken,
  adSetId,
  adName,
  primaryText = '',
  headline = '',
  description = '',
  landingPageUrl = 'https://example.com',
  callToAction = 'BOOK_NOW',
  rowCreative, // { mediaType, metaVideoId, metaImageHash }
  configuredPageId = '',
}) {
  const cleanId = cleanAdAccountId(accountId);
  const pageId = await resolvePageId({ accountId: cleanId, accessToken, configuredPageId });

  const ctaType = callToAction || 'BOOK_NOW';
  let objectStorySpec = null;

  if (rowCreative?.mediaType === 'video' && rowCreative?.metaVideoId) {
    const videoData = {
      video_id: rowCreative.metaVideoId,
      title: headline || adName,
      message: primaryText || '',
      call_to_action: {
        type: ctaType,
        value: { link: landingPageUrl },
      },
    };
    objectStorySpec = {
      page_id: pageId,
      video_data: videoData,
    };
  } else if (rowCreative?.metaImageHash) {
    const linkData = {
      image_hash: rowCreative.metaImageHash,
      link: landingPageUrl,
      message: primaryText || '',
      name: headline || adName,
      description: description || '',
      call_to_action: {
        type: ctaType,
        value: { link: landingPageUrl },
      },
    };
    objectStorySpec = {
      page_id: pageId,
      link_data: linkData,
    };
  } else {
    throw new Error(`[createMetaAdFromRowCreative] Neither metaVideoId nor metaImageHash provided for ad "${adName}"`);
  }

  // 1. Create AdCreative
  const creativeUrl = `https://graph.facebook.com/v21.0/act_${cleanId}/adcreatives`;
  let creativeId = null;

  try {
    const creativeRes = await axios.post(
      creativeUrl,
      {
        name: adName,
        object_story_spec: objectStorySpec,
        access_token: accessToken,
      },
      {
        headers: { 'Content-Type': 'application/json' },
        timeout: 30000,
      }
    );
    creativeId = creativeRes.data?.id;
    if (!creativeId) {
      throw new Error(`Meta AdCreative creation returned no ID: ${JSON.stringify(creativeRes.data)}`);
    }
  } catch (crErr) {
    const metaError = crErr.response?.data?.error;
    const msg = metaError?.message || metaError?.error_user_msg || crErr.message;
    console.error(`[createMetaAdFromRowCreative] AdCreative failed for "${adName}":`, msg, metaError);
    throw new Error(`AdCreative Error [${adName}]: ${msg}`);
  }

  // 2. Create Ad under target AdSet
  const adUrl = `https://graph.facebook.com/v21.0/act_${cleanId}/ads`;
  let adId = null;
  try {
    const adRes = await axios.post(
      adUrl,
      {
        name: adName,
        adset_id: adSetId,
        creative: { creative_id: creativeId },
        status: 'PAUSED',
        access_token: accessToken,
      },
      {
        headers: { 'Content-Type': 'application/json' },
        timeout: 30000,
      }
    );
    adId = adRes.data?.id;
    if (!adId) {
      throw new Error(`Meta Ad creation returned no ID: ${JSON.stringify(adRes.data)}`);
    }
  } catch (adErr) {
    const metaError = adErr.response?.data?.error;
    const msg = metaError?.message || metaError?.error_user_msg || adErr.message;
    console.error(`[createMetaAdFromRowCreative] Ad creation failed for "${adName}":`, msg, metaError);
    throw new Error(`Ad Creation Error [${adName}]: ${msg}`);
  }

  return {
    success: true,
    adId,
    creativeId,
    adName,
    status: 'Created on Meta Ads (PAUSED)',
  };
}
