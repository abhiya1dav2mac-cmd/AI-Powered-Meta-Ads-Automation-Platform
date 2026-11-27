import crypto from 'crypto';
import axios from 'axios';
import mongoose from 'mongoose';
import { isMongoConnected } from '../config/db.js';
import { GoogleConnection } from '../Models/GoogleConnection.js';

const ALGORITHM = 'aes-256-gcm';
const DEFAULT_KEY_HEX = '82e02c3980d2363b1e1af38f1006898f4fc478cc515bc2b6a0745f821f0a4b9e';

function getEncryptionKey() {
  const keyHex = process.env.TOKEN_ENCRYPTION_KEY || DEFAULT_KEY_HEX;
  return Buffer.from(keyHex, 'hex');
}

// In-memory fallback if MongoDB is offline
const memoryGoogleConnections = new Map();

const isDbReady = () => mongoose.connection.readyState === 1 || isMongoConnected;

export function encryptToken(plainText) {
  if (!plainText) return '';
  const iv = crypto.randomBytes(12);
  const key = getEncryptionKey();
  const cipher = crypto.createCipheriv(ALGORITHM, key, iv);
  let encrypted = cipher.update(plainText, 'utf8', 'hex');
  encrypted += cipher.final('hex');
  const authTag = cipher.getAuthTag().toString('hex');
  return `${iv.toString('hex')}:${authTag}:${encrypted}`;
}

export function decryptToken(cipherPayload) {
  if (!cipherPayload) return '';
  try {
    const parts = cipherPayload.split(':');
    if (parts.length !== 3) return '';
    const [ivHex, authTagHex, encryptedHex] = parts;
    const key = getEncryptionKey();
    const decipher = crypto.createDecipheriv(ALGORITHM, key, Buffer.from(ivHex, 'hex'));
    decipher.setAuthTag(Buffer.from(authTagHex, 'hex'));
    let decrypted = decipher.update(encryptedHex, 'hex', 'utf8');
    decrypted += decipher.final('utf8');
    return decrypted;
  } catch (err) {
    console.error('Failed to decrypt Google token:', err.message);
    return '';
  }
}

export function getBackendBaseUrl() {
  const envUrl = process.env.BACKEND_PUBLIC_URL || '';
  if (envUrl && envUrl.startsWith('http')) {
    return envUrl.replace(/\/+$/, '');
  }
  return `http://localhost:${process.env.PORT || 3000}`;
}

export function getGoogleRedirectUri() {
  if (process.env.GOOGLE_REDIRECT_URI) {
    return process.env.GOOGLE_REDIRECT_URI.trim();
  }
  return `${getBackendBaseUrl()}/api/channels/google/callback`;
}

export function createGoogleOAuthState(userId = 'default') {
  const payload = JSON.stringify({
    userId,
    nonce: crypto.randomBytes(8).toString('hex'),
    ts: Date.now(),
  });
  const base64Payload = Buffer.from(payload).toString('base64url');
  const signature = crypto
    .createHmac('sha256', process.env.TOKEN_ENCRYPTION_KEY)
    .update(base64Payload)
    .digest('base64url');
  return `${base64Payload}.${signature}`;
}

export function verifyGoogleOAuthState(stateToken) {
  if (!stateToken || !stateToken.includes('.')) {
    return { valid: false, userId: 'default' };
  }
  const [base64Payload, signature] = stateToken.split('.');
  const expectedSig = crypto
    .createHmac('sha256', process.env.TOKEN_ENCRYPTION_KEY)
    .update(base64Payload)
    .digest('base64url');

  if (signature !== expectedSig) {
    return { valid: false, userId: 'default' };
  }
  try {
    const data = JSON.parse(Buffer.from(base64Payload, 'base64url').toString('utf8'));
    return { valid: true, userId: data.userId || 'default' };
  } catch {
    return { valid: false, userId: 'default' };
  }
}

export function buildGoogleOAuthUrl(userId = 'default') {
  const state = createGoogleOAuthState(userId);
  const scopes = [
    'https://www.googleapis.com/auth/drive.readonly',
    'https://www.googleapis.com/auth/spreadsheets.readonly',
    'https://www.googleapis.com/auth/userinfo.email',
    'https://www.googleapis.com/auth/userinfo.profile',
  ].join(' ');

  const params = new URLSearchParams({
    client_id: process.env.GOOGLE_CLIENT_ID || '',
    redirect_uri: getGoogleRedirectUri(),
    response_type: 'code',
    scope: scopes,
    access_type: 'offline',
    prompt: 'consent',
    state,
  });

  return `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`;
}

export async function exchangeGoogleCodeForTokens(code) {
  const tokenUrl = 'https://oauth2.googleapis.com/token';
  const response = await axios.post(
    tokenUrl,
    new URLSearchParams({
      code,
      client_id: process.env.GOOGLE_CLIENT_ID || '',
      client_secret: process.env.GOOGLE_CLIENT_SECRET || '',
      redirect_uri: getGoogleRedirectUri(),
      grant_type: 'authorization_code',
    }).toString(),
    {
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      timeout: 15000,
    }
  );

  const { access_token, refresh_token, expires_in, scope } = response.data;
  return {
    accessToken: access_token,
    refreshToken: refresh_token || '',
    expiresAt: new Date(Date.now() + (expires_in || 3600) * 1000),
    scopes: scope ? scope.split(' ') : [],
  };
}

export async function fetchGoogleUserProfile(accessToken) {
  try {
    const { data } = await axios.get('https://www.googleapis.com/oauth2/v2/userinfo', {
      headers: { Authorization: `Bearer ${accessToken}` },
      timeout: 10000,
    });
    return {
      email: data.email || '',
      name: data.name || '',
      picture: data.picture || '',
    };
  } catch (err) {
    console.warn('Could not fetch Google profile:', err.message);
    return { email: '', name: '', picture: '' };
  }
}

export async function getGoogleConnection(userId = 'default') {
  if (isDbReady()) {
    return await GoogleConnection.findOne({ userId }).lean();
  }
  return memoryGoogleConnections.get(userId) || null;
}

export async function saveGoogleConnection(userId = 'default', data = {}) {
  const updates = {
    userId,
    workspaceId: data.workspaceId || userId,
    googleEmail: data.googleEmail || '',
    googleName: data.googleName || '',
    status: data.status || 'connected',
    expiryDate: data.expiryDate || null,
    scopes: data.scopes || [],
  };

  if (data.accessToken) {
    updates.encryptedAccessToken = encryptToken(data.accessToken);
  }
  if (data.refreshToken) {
    updates.encryptedRefreshToken = encryptToken(data.refreshToken);
  }

  if (isDbReady()) {
    return await GoogleConnection.findOneAndUpdate(
      { userId },
      { $set: updates },
      { new: true, upsert: true }
    ).lean();
  }

  const existing = memoryGoogleConnections.get(userId) || {};
  const merged = { ...existing, ...updates };
  memoryGoogleConnections.set(userId, merged);
  return merged;
}

export async function disconnectGoogleAccount(userId = 'default') {
  const updates = {
    status: 'disconnected',
    encryptedAccessToken: '',
    encryptedRefreshToken: '',
    googleEmail: '',
    googleName: '',
    expiryDate: null,
  };

  if (isDbReady()) {
    await GoogleConnection.findOneAndUpdate({ userId }, { $set: updates }, { upsert: true });
  } else {
    memoryGoogleConnections.delete(userId);
  }
  return { success: true };
}

/**
 * Returns a valid, auto-refreshed plaintext Google OAuth access token.
 * If token is expired or within 5 minutes of expiring, automatically uses refresh token.
 */
export async function getValidGoogleAccessToken(userId = 'default') {
  const conn = await getGoogleConnection(userId);
  if (!conn || conn.status !== 'connected' || !conn.encryptedAccessToken) {
    return null;
  }

  let accessToken = decryptToken(conn.encryptedAccessToken);
  const now = Date.now();
  const expiry = conn.expiryDate ? new Date(conn.expiryDate).getTime() : 0;

  // If token is still valid for at least 5 minutes, return it
  if (expiry - now > 5 * 60 * 1000 && accessToken) {
    return accessToken;
  }

  // Token expired or near expiry -> Refresh using refresh token
  const refreshToken = decryptToken(conn.encryptedRefreshToken);
  if (!refreshToken) {
    console.warn(`No refresh token available for Google connection ${userId}`);
    return accessToken || null;
  }

  try {
    const refreshRes = await axios.post(
      'https://oauth2.googleapis.com/token',
      new URLSearchParams({
        client_id: process.env.GOOGLE_CLIENT_ID || '',
        client_secret: process.env.GOOGLE_CLIENT_SECRET || '',
        refresh_token: refreshToken,
        grant_type: 'refresh_token',
      }).toString(),
      {
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        timeout: 15000,
      }
    );

    const newAccessToken = refreshRes.data.access_token;
    const expiresIn = refreshRes.data.expires_in || 3600;
    const newExpiry = new Date(Date.now() + expiresIn * 1000);

    await saveGoogleConnection(userId, {
      googleEmail: conn.googleEmail,
      googleName: conn.googleName,
      accessToken: newAccessToken,
      expiryDate: newExpiry,
      status: 'connected',
      scopes: conn.scopes,
    });

    return newAccessToken;
  } catch (refreshErr) {
    console.error(`Failed to refresh Google token for user ${userId}:`, refreshErr.response?.data || refreshErr.message);
    return accessToken || null;
  }
}

/**
 * Generates an HMAC-SHA256 signed HTTPS proxy URL for a private Google Drive file.
 * Meta Ads MCP can fetch this URL directly over HTTPS.
 */
export function generateSignedMediaProxyUrl(fileId, userId = 'default', ttlHours = 48) {
  const expiry = Date.now() + ttlHours * 3600 * 1000;
  const key = process.env.TOKEN_ENCRYPTION_KEY || 'default-secret-key';
  const dataToSign = `${fileId}:${userId}:${expiry}`;
  const signature = crypto.createHmac('sha256', key).update(dataToSign).digest('hex');

  const baseUrl = getBackendBaseUrl();
  return `${baseUrl}/api/data-warehouse/drive-proxy/${fileId}?uid=${encodeURIComponent(userId)}&exp=${expiry}&sig=${signature}`;
}

/**
 * Validates HMAC-SHA256 signature and expiration for media proxy requests.
 */
export function verifySignedMediaProxy(fileId, userId, exp, sig) {
  if (!fileId || !userId || !exp || !sig) return false;
  const expiryNum = parseInt(exp, 10);
  if (isNaN(expiryNum) || expiryNum < Date.now()) {
    return false;
  }

  const key = process.env.TOKEN_ENCRYPTION_KEY || 'default-secret-key';
  const dataToSign = `${fileId}:${userId}:${expiryNum}`;
  const expectedSig = crypto.createHmac('sha256', key).update(dataToSign).digest('hex');
  return crypto.timingSafeEqual(Buffer.from(sig, 'hex'), Buffer.from(expectedSig, 'hex'));
}
