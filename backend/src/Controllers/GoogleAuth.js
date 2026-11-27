import axios from 'axios';
import {
  buildGoogleOAuthUrl,
  verifyGoogleOAuthState,
  exchangeGoogleCodeForTokens,
  fetchGoogleUserProfile,
  saveGoogleConnection,
  getGoogleConnection,
  disconnectGoogleAccount,
  getValidGoogleAccessToken,
  verifySignedMediaProxy,
  getGoogleRedirectUri,
} from '../Services/googleOauth.js';

export async function getAuthUrl(req, res, next) {
  try {
    const userId = req.query.userId || req.query.workspaceId || 'default';
    if (!process.env.GOOGLE_CLIENT_ID || !process.env.GOOGLE_CLIENT_SECRET) {
      return res.status(400).json({
        success: false,
        message: 'Missing GOOGLE_CLIENT_ID or GOOGLE_CLIENT_SECRET in backend/.env. Add your Google OAuth credentials and restart the backend.',
      });
    }
    const authUrl = buildGoogleOAuthUrl(userId);
    res.json({
      success: true,
      authUrl,
      redirectUri: getGoogleRedirectUri(),
    });
  } catch (err) {
    next(err);
  }
}

export async function handleGoogleOAuthCallback(req, res) {
  const { code, state, error, error_description } = req.query;
  const { userId } = verifyGoogleOAuthState(state);

  if (error || !code) {
    const msg = error_description || error || 'Missing authorization code from Google.';
    return res.status(400).send(renderGoogleOAuthPopupHtml({ success: false, message: msg }));
  }

  try {
    const tokens = await exchangeGoogleCodeForTokens(code);
    const profile = await fetchGoogleUserProfile(tokens.accessToken);

    await saveGoogleConnection(userId, {
      googleEmail: profile.email,
      googleName: profile.name,
      accessToken: tokens.accessToken,
      refreshToken: tokens.refreshToken,
      expiryDate: tokens.expiresAt,
      scopes: tokens.scopes,
      status: 'connected',
    });

    return res.status(200).send(
      renderGoogleOAuthPopupHtml({
        success: true,
        email: profile.email,
        message: `Successfully connected Google Account (${profile.email || 'Drive & Sheets'})!`,
      })
    );
  } catch (err) {
    console.error('Google OAuth callback error:', err.response?.data || err.message);
    const msg = err.response?.data?.error_description || err.message;
    return res.status(400).send(renderGoogleOAuthPopupHtml({ success: false, message: msg }));
  }
}

export async function getGoogleStatus(req, res, next) {
  try {
    const userId = req.query.userId || req.query.workspaceId || 'default';
    const conn = await getGoogleConnection(userId);
    const connected = conn?.status === 'connected' && Boolean(conn.encryptedAccessToken);

    res.json({
      success: true,
      connected,
      status: conn?.status || 'disconnected',
      googleEmail: conn?.googleEmail || '',
      googleName: conn?.googleName || '',
      expiryDate: conn?.expiryDate || null,
    });
  } catch (err) {
    next(err);
  }
}

export async function disconnectGoogle(req, res, next) {
  try {
    const userId = req.body.userId || req.body.workspaceId || 'default';
    await disconnectGoogleAccount(userId);
    res.json({
      success: true,
      message: 'Google account disconnected successfully.',
    });
  } catch (err) {
    next(err);
  }
}

/**
 * Signed HTTPS Media Proxy Endpoint
 * GET /api/data-warehouse/drive-proxy/:fileId?uid=...&exp=...&sig=...
 * Streams private Google Drive images and videos over HTTPS directly to Meta Ads MCP.
 */
export async function handleDriveMediaProxy(req, res) {
  const { fileId } = req.params;
  const { uid = 'default', exp, sig } = req.query;

  if (!fileId || !exp || !sig) {
    return res.status(400).json({ success: false, error: 'Missing required signature or expiration parameter' });
  }

  const isValidSig = verifySignedMediaProxy(fileId, uid, exp, sig);
  if (!isValidSig) {
    return res.status(403).json({ success: false, error: 'Invalid or expired media proxy signature' });
  }

  try {
    const accessToken = await getValidGoogleAccessToken(uid);
    if (!accessToken) {
      return res.status(401).json({
        success: false,
        error: 'Google OAuth account is not connected or token expired. Please connect Google Drive.',
      });
    }

    const driveStream = await axios.get(`https://www.googleapis.com/drive/v3/files/${fileId}?alt=media`, {
      headers: { Authorization: `Bearer ${accessToken}` },
      responseType: 'stream',
      timeout: 30000,
    });

    const contentType = driveStream.headers['content-type'] || 'application/octet-stream';
    const contentLength = driveStream.headers['content-length'];

    res.setHeader('Content-Type', contentType);
    if (contentLength) {
      res.setHeader('Content-Length', contentLength);
    }
    res.setHeader('Cache-Control', 'public, max-age=86400');
    res.setHeader('Access-Control-Allow-Origin', '*');

    driveStream.data.pipe(res);
  } catch (err) {
    console.error(`Media proxy streaming failed for file ${fileId}:`, err.response?.data || err.message);
    const statusCode = err.response?.status || 500;
    return res.status(statusCode).json({
      success: false,
      error: `Failed to stream Drive asset: ${err.message}`,
    });
  }
}

function renderGoogleOAuthPopupHtml({ success, email = '', message = '' }) {
  const safeMsg = String(message || '').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const targetUrl = `${process.env.FRONTEND_URL || 'http://localhost:5173'}?tab=canvas`;
  return `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <title>Newton AI — Google Drive Authentication</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; background: #ffffff; color: #0f172a; display: flex; align-items: center; justify-content: center; height: 100vh; margin: 0; }
    .card { background: #ffffff; border: 1px solid #e2e8f0; border-radius: 16px; padding: 32px; max-width: 440px; text-align: center; box-shadow: 0 10px 30px rgba(0,0,0,0.06); }
    .badge { display: inline-block; padding: 6px 14px; border-radius: 999px; font-size: 13px; font-weight: 600; margin-bottom: 12px; background: ${success ? '#ecfdf5' : '#fef2f2'}; color: ${success ? '#059669' : '#dc2626'}; border: 1px solid ${success ? '#a7f3d0' : '#fecaca'}; }
    p { color: #475569; font-size: 14px; line-height: 1.5; margin: 8px 0; }
    .btn { display: inline-block; margin-top: 14px; padding: 10px 18px; border-radius: 8px; background: #2563eb; color: #ffffff; text-decoration: none; font-size: 13px; font-weight: 600; }
  </style>
</head>
<body>
  <div class="card">
    <div class="badge">${success ? '✓ Google Drive Connected' : '✕ Connection Error'}</div>
    <p><strong>${safeMsg}</strong></p>
    <p style="font-size:12px;color:#94a3b8;">Closing window and returning to Newton AI...</p>
    <a class="btn" href="${targetUrl}">Return to App</a>
  </div>
  <script>
    try {
      if (window.opener && !window.opener.closed) {
        window.opener.postMessage({
          type: 'GOOGLE_OAUTH_SUCCESS',
          success: ${Boolean(success)},
          email: ${JSON.stringify(email)},
          message: ${JSON.stringify(message)}
        }, '*');
        setTimeout(() => window.close(), 1200);
      } else {
        setTimeout(() => {
          window.location.href = "${targetUrl}";
        }, 1200);
      }
    } catch (e) {
      setTimeout(() => {
        window.location.href = "${targetUrl}";
      }, 1200);
    }
  </script>
</body>
</html>`;
}
