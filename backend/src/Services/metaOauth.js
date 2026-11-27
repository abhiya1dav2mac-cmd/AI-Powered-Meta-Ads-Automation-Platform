import crypto from 'crypto';
import axios from 'axios';


const ALGORITHM = 'aes-256-gcm';
const DEFAULT_KEY_HEX = '82e02c3980d2363b1e1af38f1006898f4fc478cc515bc2b6a0745f821f0a4b9e';

function getEncryptionKey() {
  const keyHex = process.env.TOKEN_ENCRYPTION_KEY || DEFAULT_KEY_HEX;
  return Buffer.from(keyHex, 'hex');
}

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
    console.error('Failed to decrypt Meta token:', err.message);
    return '';
  }
}

export function createOAuthState(workspaceId = 'default') {
  const payload = JSON.stringify({
    workspaceId,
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

export function verifyOAuthState(stateToken) {
  if (!stateToken || !stateToken.includes('.')) {
    return { valid: false, workspaceId: 'default' };
  }
  const [base64Payload, signature] = stateToken.split('.');
  const expectedSig = crypto
    .createHmac('sha256', process.env.TOKEN_ENCRYPTION_KEY)
    .update(base64Payload)
    .digest('base64url');

  if (signature !== expectedSig) {
    return { valid: false, workspaceId: 'default' };
  }
  try {
    const data = JSON.parse(Buffer.from(base64Payload, 'base64url').toString('utf8'));
    return { valid: true, workspaceId: data.workspaceId || 'default' };
  } catch {
    return { valid: false, workspaceId: 'default' };
  }
}

export function buildMetaOAuthUrl(workspaceId = 'default') {
  const state = createOAuthState(workspaceId);
  const scopes = [
    'ads_management',
    'ads_read',
    'business_management',
    'pages_show_list',
    'pages_read_engagement',
  ].join(',');

  const params = new URLSearchParams({
    client_id: process.env.META_APP_ID,
    redirect_uri: process.env.META_REDIRECT_URI,
    state,
    scope: scopes,
    response_type: 'code',
  });

  return `https://www.facebook.com/${process.env.META_GRAPH_VERSION}/dialog/oauth?${params.toString()}`;
}

export async function exchangeCodeForToken(code) {
  const tokenUrl = `https://graph.facebook.com/${process.env.META_GRAPH_VERSION}/oauth/access_token`;
  const { data: shortTokenData } = await axios.get(tokenUrl, {
    params: {
      client_id: process.env.META_APP_ID,
      client_secret: process.env.META_APP_SECRET,
      redirect_uri: process.env.META_REDIRECT_URI,
      code,
    },
    timeout: 15000,
  });

  let accessToken = shortTokenData.access_token;
  let expiresIn = shortTokenData.expires_in || 5184000;

  // Exchange short-lived token for a 60-day long-lived user token if META_APP_SECRET is set
  if (process.env.META_APP_SECRET) {
    try {
      const { data: longTokenData } = await axios.get(tokenUrl, {
        params: {
          grant_type: 'fb_exchange_token',
          client_id: process.env.META_APP_ID,
          client_secret: process.env.META_APP_SECRET,
          fb_exchange_token: accessToken,
        },
        timeout: 15000,
      });
      if (longTokenData.access_token) {
        accessToken = longTokenData.access_token;
        expiresIn = longTokenData.expires_in || expiresIn;
      }
    } catch (err) {
      console.warn('Long-lived token exchange skipped:', err.response?.data || err.message);
    }
  }

  return {
    accessToken,
    expiresAt: new Date(Date.now() + expiresIn * 1000),
  };
}

export async function fetchMetaProfileAndAdAccounts(accessToken) {
  const graphBase = `https://graph.facebook.com/${process.env.META_GRAPH_VERSION}`;
  const [meRes, accountsRes] = await Promise.allSettled([
    axios.get(`${graphBase}/me`, {
      params: { fields: 'id,name', access_token: accessToken },
      timeout: 12000,
    }),
    axios.get(`${graphBase}/me/adaccounts`, {
      params: {
        fields: 'id,account_id,name,account_status,currency,business_name',
        limit: 50,
        access_token: accessToken,
      },
      timeout: 15000,
    }),
  ]);

  const user =
    meRes.status === 'fulfilled'
      ? meRes.value.data
      : { id: 'meta_user', name: 'Meta Advertiser' };

  const adAccounts =
    accountsRes.status === 'fulfilled' && Array.isArray(accountsRes.value.data?.data)
      ? accountsRes.value.data.data
      : [];

  return { user, adAccounts };
}