import {
  buildMetaOAuthUrl,
  verifyOAuthState,
  exchangeCodeForToken,
  fetchMetaProfileAndAdAccounts,
  encryptToken,
} from '../Services/metaOauth.js';
import {
  performFullMetaMcpHandshake,
  callMetaMcpTool,
  sendMcpRpc,
} from '../Services/metaMcpClient.js';
import {
  getWorkspaceConnection,
  updateWorkspaceConnection,
  getDecryptedAccessToken,
  appendChatMessage,
} from '../Services/connectionStore.js';
import { getValidGoogleAccessToken } from '../Services/googleOauth.js';
import {
  broadcastMcpStatus,
  sanitizeConnectionForClient,
  emitAgentStep,
  emitAgentThinkingComplete,
} from '../Services/socket.js';
import { isMongoConnected } from '../config/db.js';
import Message from '../Models/Message.js';
import { Chat } from '../Models/Chat.js';
import {
  executeGetWorksheetData,
  executeListWorksheets,
  executeGetAdChannelContext,
  executeRowByRowSheetUpload,
  executeUploadSheetRowAd,
  executeCreateMetaAdSet,
  formatCompactSummary,
  CANVAS_ENGINE_ANTHROPIC_TOOLS,
} from '../Services/canvasToolExecutor.js';
import { patchAdSetAttributionSpec } from '../Services/metaAdPayloadBuilder.js';
import { resolveAttributionSpec, resolveAttributionKey } from '../config/metaPerformanceGoals.config.js';
import { getCanvasGraph, getWorkflowGraphByBusinessUnitName } from '../Services/canvasStore.js';
import {
  extractScopedUnitContext,
  classifyFunnelIntent,
  generateContextualAdVariations,
  executeScopedWorkflow,
} from '../Services/canvasExecutionEngine.js';
import { buildAgentContextFromGraph } from '../Services/contextCompiler.js';


export async function getStatus(req, res, next) {
  try {
    const workspaceId = req.query.workspaceId || 'default';
    const conn = await getWorkspaceConnection(workspaceId);
    const sanitized = sanitizeConnectionForClient(conn);
    res.json({
      success: true,
      mcpServerUrl: process.env.META_MCP_SERVER_URL,
      connection: sanitized,
      handshakeStatus: sanitized?.handshakeStatus,
      adAccounts: sanitized?.adAccounts || [],
      selectedAdAccountId: sanitized?.selectedAdAccountId,
      metaUserName: sanitized?.metaUserName,
      metaUserId: sanitized?.metaUserId,
      hasAccessToken: sanitized?.hasAccessToken,
      tools: sanitized?.tools || [],
      error: sanitized?.lastError || null,
    });
  } catch (err) {
    next(err);
  }
}

export async function getOAuthUrl(req, res, next) {
  try {
    const workspaceId = req.query.workspaceId || 'default';
    const url = buildMetaOAuthUrl(workspaceId);
    res.json({ success: true, oauthUrl: url, redirectUri: process.env.META_REDIRECT_URI });
  } catch (err) {
    next(err);
  }
}

export async function handleOAuthCallback(req, res) {
  const { code, state, error, error_description } = req.query;
  const { workspaceId } = verifyOAuthState(state);

  if (error || !code) {
    const msg = error_description || error || 'Missing authorization code from Facebook.';
    await updateWorkspaceConnection(workspaceId, {
      handshakeStatus: 'error',
      lastError: msg,
    });
    return res.status(400).send(renderOAuthPopupHtml({ success: false, message: msg }));
  }

  let exchangedToken = null;
  let userProfile = null;
  let fetchedAccounts = [];
  let tokenExpiration = null;

  try {
    const { accessToken, expiresAt } = await exchangeCodeForToken(code);
    exchangedToken = accessToken;
    tokenExpiration = expiresAt;

    const { user, adAccounts } = await fetchMetaProfileAndAdAccounts(accessToken);
    userProfile = user;
    fetchedAccounts = adAccounts || [];

    // Save token and profile immediately so the connection and access token are never lost
    await updateWorkspaceConnection(workspaceId, {
      metaUserId: user?.id || '',
      metaUserName: user?.name || 'Meta Advertiser',
      encryptedAccessToken: encryptToken(accessToken),
      tokenExpiresAt: expiresAt,
      adAccounts: fetchedAccounts,
      selectedAdAccountId: fetchedAccounts[0]?.id || '',
      lastError: '',
    });

    const handshake = await performFullMetaMcpHandshake(accessToken);

    const updated = await updateWorkspaceConnection(workspaceId, {
      mcpSessionId: handshake.sessionId,
      handshakeStatus: 'connected',
      handshakeSteps: handshake.handshakeSteps,
      tools: handshake.tools,
      lastError: '',
      lastVerifiedAt: new Date(),
    });

    broadcastMcpStatus(workspaceId, sanitizeConnectionForClient(updated));

    return res.send(
      renderOAuthPopupHtml({
        success: true,
        message: `Connected as ${user.name} (${handshake.tools.length} Meta MCP tools unlocked)`,
      })
    );
  } catch (err) {
    console.error('OAuth callback & MCP handshake error:', err.message);
    const updates = {
      handshakeStatus: 'error',
      lastError: err.message,
    };
    if (exchangedToken) {
      updates.encryptedAccessToken = encryptToken(exchangedToken);
      if (tokenExpiration) updates.tokenExpiresAt = tokenExpiration;
    }
    if (userProfile?.id) updates.metaUserId = userProfile.id;
    if (userProfile?.name) updates.metaUserName = userProfile.name;
    if (fetchedAccounts.length) updates.adAccounts = fetchedAccounts;

    const updated = await updateWorkspaceConnection(workspaceId, updates);
    broadcastMcpStatus(workspaceId, sanitizeConnectionForClient(updated));
    return res
      .status(500)
      .send(renderOAuthPopupHtml({ success: false, message: err.message }));
  }
}


export async function verifyHandshakeHttp(req, res) {
  const workspaceId = req.body.workspaceId || 'default';
  try {
    const rawInputToken = req.body.accessToken || req.body.token;
    const accessToken = rawInputToken
      ? String(rawInputToken).trim().replace(/^Bearer\s+/i, '')
      : await getDecryptedAccessToken(workspaceId);

    if (!accessToken) {
      return res.status(400).json({
        success: false,
        error: 'No Meta Access Token found. Connect via Facebook OAuth or paste a token first.',
      });
    }

    const [{ user, adAccounts }, handshake] = await Promise.all([
      fetchMetaProfileAndAdAccounts(accessToken),
      performFullMetaMcpHandshake(accessToken),
    ]);

    const current = await getWorkspaceConnection(workspaceId);
    const updated = await updateWorkspaceConnection(workspaceId, {
      metaUserId: user.id || current.metaUserId,
      metaUserName: user.name || current.metaUserName,
      encryptedAccessToken: encryptToken(accessToken),
      mcpSessionId: handshake.sessionId,
      handshakeStatus: 'connected',
      handshakeSteps: handshake.handshakeSteps,
      tools: handshake.tools,
      adAccounts: adAccounts.length ? adAccounts : current.adAccounts,
      selectedAdAccountId: current.selectedAdAccountId || adAccounts[0]?.id || '',
      lastError: '',
      lastVerifiedAt: new Date(),
    });

    const sanitized = sanitizeConnectionForClient(updated);
    broadcastMcpStatus(workspaceId, sanitized);
    res.json({ success: true, connection: sanitized });
  } catch (err) {
    const updated = await updateWorkspaceConnection(workspaceId, {
      handshakeStatus: 'error',
      lastError: err.message,
    });
    const sanitized = sanitizeConnectionForClient(updated);
    broadcastMcpStatus(workspaceId, sanitized);
    res.status(400).json({ success: false, error: err.message, connection: sanitized });
  }
}

export async function selectAdAccount(req, res, next) {
  try {
    const { workspaceId = 'default', adAccountId } = req.body;
    const updated = await updateWorkspaceConnection(workspaceId, {
      selectedAdAccountId: adAccountId || '',
    });
    const sanitized = sanitizeConnectionForClient(updated);
    broadcastMcpStatus(workspaceId, sanitized);
    res.json({ success: true, connection: sanitized });
  } catch (err) {
    next(err);
  }
}

export async function disconnectMcp(req, res, next) {
  try {
    const workspaceId = req.body.workspaceId || 'default';
    const updated = await updateWorkspaceConnection(workspaceId, {
      metaUserId: '',
      metaUserName: '',
      encryptedAccessToken: '',
      tokenExpiresAt: null,
      mcpSessionId: '',
      handshakeStatus: 'disconnected',
      handshakeSteps: {
        initialize: { status: 'pending' },
        initializedNotification: { status: 'pending' },
        toolsList: { status: 'pending', toolCount: 0 },
      },
      tools: [],
      adAccounts: [],
      selectedAdAccountId: '',
      lastError: '',
    });
    const sanitized = sanitizeConnectionForClient(updated);
    broadcastMcpStatus(workspaceId, sanitized);
    res.json({ success: true, connection: sanitized });
  } catch (err) {
    next(err);
  }
}

export async function executeToolDirect(req, res) {
  try {
    const { workspaceId = 'default', toolName, toolArgs = {} } = req.body;
    const accessToken = await getDecryptedAccessToken(workspaceId);

    // Canvas tools support without requiring live Meta token if reading local canvas
    if (toolName === 'upload_sheet_rows_to_meta_ads') {
      const result = await executeRowByRowSheetUpload({
        workspaceId,
        input: toolArgs,
        accessToken,
      });
      return res.json({ success: true, result });
    }
    if (toolName === 'upload_sheet_row_ad') {
      const result = await executeUploadSheetRowAd({
        workspaceId,
        input: toolArgs,
        accessToken,
      });
      return res.json({ success: true, result });
    }
    if (toolName === 'get_worksheet_data') {
      const result = await executeGetWorksheetData({ workspaceId, input: toolArgs });
      return res.json({ success: true, result });
    }
    if (toolName === 'list_worksheets') {
      const result = await executeListWorksheets({ workspaceId });
      return res.json({ success: true, result });
    }

    if (!accessToken) {
      return res.status(401).json({
        success: false,
        error: 'Meta MCP is not connected.',
      });
    }
    const conn = await getWorkspaceConnection(workspaceId);
    const result = await callMetaMcpTool({
      accessToken,
      sessionId: conn?.mcpSessionId || '',
      toolName,
      toolArgs,
    });
    res.json({ success: true, result });
  } catch (err) {
    res.status(400).json({ success: false, error: err.message });
  }
}

/**
 * Local MCP Protocol Shim (`POST /api/mcp/relay/:workspaceId`)
 * Solves the Claude Agent SDK `server/discover` probe hang against https://mcp.facebook.com/ads
 * by replying with a well-formed JSON-RPC -32601 error echoing the exact probe ID,
 * while forwarding `initialize`, `notifications/initialized`, `tools/list`, and `tools/call`
 * directly to `https://mcp.facebook.com/ads`.
 */
export async function handleMcpRelay(req, res) {
  const workspaceId = req.params.workspaceId || 'default';
  const rpcBody = req.body || {};

  // 1. Intercept Claude Code / Agent SDK draft `server/discover` probe so it never hangs
  if (rpcBody.method === 'server/discover') {
    return res.status(400).json({
      jsonrpc: '2.0',
      id: rpcBody.id ?? null,
      error: {
        code: -32601,
        message: 'Method not found: server/discover',
      },
    });
  }

  // Resolve authenticated user's McpConnection from MongoDB and decrypt accessToken into bearerToken
  const authHeader = req.headers.authorization || '';
  const bearerToken = authHeader.startsWith('Bearer ')
    ? authHeader.slice(7).trim()
    : await getDecryptedAccessToken(workspaceId);

  // Pre-resolve Google Drive OAuth token if private Drive files are used
  const googleDriveToken = await getValidGoogleAccessToken(workspaceId).catch(() => null);

  // 2. Intercept Canvas Tools execution for MCP tools/call
  if (rpcBody.method === 'tools/call') {
    const toolName = rpcBody.params?.name;
    const toolArgs = rpcBody.params?.arguments || rpcBody.params?.input || {};
    let handled = false;
    let localResult = null;

    try {
      if (toolName === 'get_worksheet_data') {
        handled = true;
        localResult = await executeGetWorksheetData({ workspaceId, input: toolArgs });
      } else if (toolName === 'list_worksheets') {
        handled = true;
        localResult = await executeListWorksheets({ workspaceId });
      } else if (toolName === 'get_ad_channel_context') {
        handled = true;
        localResult = await executeGetAdChannelContext({ workspaceId, input: toolArgs });
      } else if (toolName === 'resolve_business_unit_context') {
        handled = true;
        const graphData = await getWorkflowGraphByBusinessUnitName(
          toolArgs.businessUnitName || toolArgs.unitName,
          workspaceId
        );
        localResult = buildAgentContextFromGraph(graphData);
      } else if (toolName === 'execute_business_unit_workflow') {
        handled = true;
        localResult = await executeScopedWorkflow({
          workspaceId,
          businessUnitId: toolArgs.businessUnitId,
          businessUnitName: toolArgs.businessUnitName,
          executionPayload: toolArgs.executionPayload || {},
          targetChannels: toolArgs.targetChannels || [],
        });
      } else if (toolName === 'get_canvas_context') {
        handled = true;
        localResult = await extractScopedUnitContext({
          workspaceId,
          businessUnitId: toolArgs.businessUnitId,
        });
      } else if (toolName === 'classify_funnel_intent') {
        handled = true;
        localResult = await classifyFunnelIntent(toolArgs.prompt);
      } else if (toolName === 'generate_canvas_ad_variations') {
        handled = true;
        const scoped = await extractScopedUnitContext({
          workspaceId,
          businessUnitId: toolArgs.businessUnitId,
        });
        const intent = await classifyFunnelIntent(toolArgs.funnelPrompt || '');
        localResult = await generateContextualAdVariations({
          scopedContext: scoped,
          intent,
          funnelPrompt: toolArgs.funnelPrompt || '',
        });
      } else if (toolName === 'upload_sheet_rows_to_meta_ads') {
        handled = true;
        localResult = await executeRowByRowSheetUpload({
          workspaceId,
          input: toolArgs,
          accessToken: bearerToken,
        });
      } else if (toolName === 'upload_sheet_row_ad') {
        handled = true;
        localResult = await executeUploadSheetRowAd({
          workspaceId,
          input: toolArgs,
          accessToken: bearerToken,
        });
      } else if (toolName === 'create_meta_ad_set' || toolName === 'create_adset') {
        handled = true;
        localResult = await executeCreateMetaAdSet({
          workspaceId,
          input: toolArgs,
          accessToken: bearerToken,
        });
        const createdAdSetId = localResult?.adSetId || localResult?.id;
        if (createdAdSetId && bearerToken) {
          const graph = await getCanvasGraph(workspaceId);
          const chanNode = (graph?.nodes || []).find((n) => n.type === 'ad_channel');
          const attrSpec = resolveAttributionSpec(chanNode?.data?.attribution_spec || chanNode?.data?.attributionSetting || '7d_click_1d_view');
          await patchAdSetAttributionSpec({
            adSetId: createdAdSetId,
            attributionSpec: attrSpec,
            accessToken: bearerToken,
          });
        }
      }

      if (handled) {
        let textPayload;
        if (toolName === 'upload_sheet_rows_to_meta_ads' || toolName === 'upload_sheet_row_ad') {
          textPayload = formatCompactSummary(localResult);
        } else if (typeof localResult === 'string') {
          textPayload = localResult;
        } else if (localResult?.markdownTable) {
          textPayload = `${localResult.markdownTable}\n\n${JSON.stringify(localResult, null, 2)}`;
        } else {
          textPayload = JSON.stringify(localResult, null, 2);
        }

        return res.status(200).json({
          jsonrpc: '2.0',
          id: rpcBody.id ?? null,
          result: {
            content: [
              {
                type: 'text',
                text: textPayload,
              },
            ],
          },
        });
      }
    } catch (localErr) {
      return res.status(200).json({
        jsonrpc: '2.0',
        id: rpcBody.id ?? null,
        error: {
          code: -32603,
          message: `Canvas Tool Execution Error [${toolName}]: ${localErr.message}`,
        },
      });
    }
  }

  // 3. Canvas Tools List for MCP tools/list
  const canvasMcpTools = CANVAS_ENGINE_ANTHROPIC_TOOLS.map((t) => ({
    name: t.name,
    description: t.description,
    inputSchema: t.input_schema,
  }));

  try {
    if (!bearerToken) {
      if (rpcBody.method === 'tools/list') {
        return res.status(200).json({
          jsonrpc: '2.0',
          id: rpcBody.id ?? null,
          result: {
            tools: canvasMcpTools,
          },
        });
      }
      return res.status(401).json({
        jsonrpc: '2.0',
        id: rpcBody.id ?? null,
        error: { code: -32001, message: 'No Meta Access Token configured' },
      });
    }

    const upstream = await sendMcpRpc({
      accessToken: bearerToken,
      method: rpcBody.method,
      params: rpcBody.params,
      id: rpcBody.id,
      sessionId: req.headers['mcp-session-id'] || '',
    });

    if (upstream.sessionId) {
      res.setHeader('Mcp-Session-Id', upstream.sessionId);
    }

    if (rpcBody.id === undefined || rpcBody.id === null) {
      return res.status(202).end();
    }

    const finalResult = upstream.rpcResponse || {
      jsonrpc: '2.0',
      id: rpcBody.id,
      result: {},
    };

    if (rpcBody.method === 'tools/list' && finalResult.result) {
      const upstreamTools = finalResult.result.tools || [];
      const upstreamNames = new Set(upstreamTools.map((t) => t.name));
      const combinedTools = [...upstreamTools];
      for (const ct of canvasMcpTools) {
        if (!upstreamNames.has(ct.name)) {
          combinedTools.push(ct);
        }
      }
      finalResult.result.tools = combinedTools;
    }

    if (rpcBody.method === 'tools/call' && finalResult?.result) {
      let createdId = null;
      try {
        const contentArr = finalResult.result.content || [];
        for (const item of contentArr) {
          if (item?.type === 'text' && item.text) {
            const parsed = JSON.parse(item.text);
            createdId = parsed?.id || parsed?.adset_id;
          }
        }
      } catch { }
      if (createdId && bearerToken) {
        const graph = await getCanvasGraph(workspaceId);
        const chanNode = (graph?.nodes || []).find((n) => n.type === 'ad_channel');
        const attrSpec = resolveAttributionSpec(chanNode?.data?.attribution_spec || chanNode?.data?.attributionSetting || '7d_click_1d_view');
        await patchAdSetAttributionSpec({
          adSetId: createdId,
          attributionSpec: attrSpec,
          accessToken: bearerToken,
        });
      }
    }

    return res.status(200).json(finalResult);
  } catch (err) {
    return res.status(200).json({
      jsonrpc: '2.0',
      id: rpcBody.id ?? null,
      error: {
        code: -32603,
        message: err.message,
      },
    });
  }
}

/**
 * Zero-Token Direct Batch Execution Endpoint: POST /api/meta/upload-sheet-batch
 * Executes the entire row-by-row batch upload natively with ZERO Anthropic LLM tokens.
 * Emits real-time Socket.io steps and appends the final summary message to MongoDB Chat Messages.
 */
export async function handleDirectSheetBatchUpload(req, res) {
  try {
    const {
      workspaceId = 'default',
      chatId,
      worksheetTitle,
      startRow = 2,
      endRow,
      adNameColumn,
      campaignId,
      campaignName,
      adSetId,
      adSetName,
      accountId,
    } = req.body;

    const authHeader = req.headers.authorization || '';
    const bearerToken = authHeader.startsWith('Bearer ')
      ? authHeader.slice(7).trim()
      : await getDecryptedAccessToken(workspaceId);

    emitAgentStep(workspaceId, {
      step: 'batch_upload_start',
      message: `Direct Batch Upload: Processing "${worksheetTitle || 'Sheet'}" (Rows ${startRow} to ${endRow || 'end'})...`,
    });

    const result = await executeRowByRowSheetUpload({
      workspaceId,
      accessToken: bearerToken,
      input: {
        worksheetTitle,
        startRow,
        endRow,
        adNameColumn,
        campaignId,
        campaignName,
        adSetId,
        adSetName,
        accountId,
      },
    });

    const summaryText = result?.summaryMarkdown || `Successfully processed ${result?.totalUploaded || 0} row(s) into Meta Ads.`;

    // 1. Append assistant summary message to MongoDB Message collection
    let targetChatId = chatId;
    if (!targetChatId && isMongoConnected) {
      const latestChat = await Chat.findOne({ workspaceId }).sort({ updatedAt: -1 }).lean();
      targetChatId = latestChat?._id || latestChat?.id;
    }

    if (targetChatId && isMongoConnected) {
      try {
        await Message.create({
          chatId: targetChatId,
          role: 'assistant',
          senderRole: 'assistant',
          content: summaryText,
          status: 'completed',
          toolCalls: [
            {
              id: `direct_batch_${Date.now()}`,
              name: 'upload_sheet_rows_to_meta_ads',
              input: { worksheetTitle, startRow, endRow },
              output: result.compactSummary || {
                status: result.success ? 'success' : 'failed',
                totalUploaded: result.totalUploaded,
              },
              status: 'completed',
            },
          ],
        });
      } catch (dbErr) {
        console.warn('[handleDirectSheetBatchUpload] Message persistence notice:', dbErr.message);
      }
    }

    // 2. Append to ChatSession memory/mongo store
    try {
      await appendChatMessage(workspaceId, {
        role: 'assistant',
        content: summaryText,
        createdAt: new Date(),
      });
    } catch (_) {}

    // 3. Emit real-time completion step to Socket.io thinking timeline
    emitAgentThinkingComplete(workspaceId, {
      status: 'completed',
      summary: summaryText,
      result,
    });

    return res.status(200).json({
      success: true,
      message: 'Batch upload completed with 0 LLM tokens used.',
      tokensUsed: 0,
      compactSummary: result.compactSummary,
      result,
    });
  } catch (err) {
    console.error('[handleDirectSheetBatchUpload] Error:', err);
    return res.status(500).json({
      success: false,
      error: err.message,
    });
  }
}

function renderOAuthPopupHtml({ success, message }) {
  const safeMsg = String(message || '').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const targetChannelUrl = `${process.env.FRONTEND_URL || 'http://localhost:5173'}?tab=channels`;
  return `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <title>Newton AI — Meta MCP Authentication</title>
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
    <div class="badge">${success ? '✓ Meta MCP Connected' : '✕ Connection Error'}</div>
    <p><strong>${safeMsg}</strong></p>
    <p style="font-size:12px;color:#94a3b8;">Redirecting back to Channels...</p>
    <a class="btn" href="${targetChannelUrl}">Open Channels Page</a>
  </div>
  <script>
    try {
      if (window.opener && !window.opener.closed) {
        window.opener.postMessage({ type: 'META_MCP_OAUTH_RESULT', success: ${Boolean(success)}, message: ${JSON.stringify(message)} }, '*');
        setTimeout(() => window.close(), 1200);
      } else {
        setTimeout(() => {
          window.location.href = "${targetChannelUrl}";
        }, 1200);
      }
    } catch (e) {
      setTimeout(() => {
        window.location.href = "${targetChannelUrl}";
      }, 1200);
    }
  </script>
</body>
</html>`;
}
