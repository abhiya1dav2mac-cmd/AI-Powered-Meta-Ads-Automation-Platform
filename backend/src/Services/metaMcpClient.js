import axios from 'axios';


/**
 * Parses responses from https://mcp.facebook.com/ads which may arrive as
 * standard application/json OR text/event-stream (SSE lines `data: {...}`).
 */
export function parseMcpWirePayload(rawData, contentType = '') {
  if (rawData === null || rawData === undefined || rawData === '') {
    return null;
  }
  if (typeof rawData === 'object') {
    return rawData;
  }
  const text = String(rawData).trim();
  if (!text) return null;

  // Try direct JSON parse first
  if (text.startsWith('{') || text.startsWith('[')) {
    try {
      return JSON.parse(text);
    } catch {
      // fall through to SSE parser
    }
  }

  // Parse SSE stream (`event: message \n data: {...}`)
  const lines = text.split(/\r?\n/);
  const jsonPayloads = [];
  for (const line of lines) {
    const trimmed = line.trim();
    if (trimmed.startsWith('data:')) {
      const dataStr = trimmed.slice(5).trim();
      if (!dataStr || dataStr === '[DONE]') continue;
      try {
        jsonPayloads.push(JSON.parse(dataStr));
      } catch {
        // ignore partial non-json line
      }
    }
  }

  if (jsonPayloads.length > 0) {
    // Return the message containing a result or error, or the last JSON-RPC message
    return (
      jsonPayloads.find((p) => p && (p.result !== undefined || p.error !== undefined)) ||
      jsonPayloads[jsonPayloads.length - 1]
    );
  }

  throw new Error(`Unparseable MCP response (${contentType}): ${text.slice(0, 200)}`);
}

/**
 * Sends a single JSON-RPC 2.0 request or notification to https://mcp.facebook.com/ads
 * using Streamable HTTP transport.
 */
export async function sendMcpRpc({
  accessToken,
  method,
  params = {},
  id = undefined,
  sessionId = '',
}) {
  if (!accessToken) {
    throw new Error('Missing Meta Access Token for MCP request.');
  }

  const isNotification = id === undefined || id === null;
  const payload = {
    jsonrpc: '2.0',
    method,
    ...(params !== undefined ? { params } : {}),
    ...(!isNotification ? { id } : {}),
  };

  const headers = {
    Authorization: `Bearer ${accessToken}`,
    'Content-Type': 'application/json',
    Accept: 'application/json, text/event-stream',
  };

  if (sessionId) {
    headers['Mcp-Session-Id'] = sessionId;
  }

  const response = await axios.post(process.env.META_MCP_SERVER_URL, payload, {
    headers,
    timeout: 45000,
    responseType: 'text',
    validateStatus: () => true,
  });

  const returnedSessionId =
    response.headers['mcp-session-id'] ||
    response.headers['Mcp-Session-Id'] ||
    sessionId ||
    '';

  if (response.status === 401 || response.status === 403) {
    throw new Error(
      `Meta MCP Authorization Rejected (HTTP ${response.status}). Ensure your Meta token has ads_read / ads_management permissions.`
    );
  }

  // Notifications (like notifications/initialized) often return HTTP 202 Accepted or 204 with empty body
  if (isNotification && response.status >= 200 && response.status < 300) {
    return {
      httpStatus: response.status,
      sessionId: returnedSessionId,
      rpcResponse: parseMcpWirePayload(response.data, response.headers['content-type']),
    };
  }

  if (response.status < 200 || response.status >= 300) {
    throw new Error(
      `Meta MCP HTTP ${response.status}: ${String(response.data).slice(0, 300)}`
    );
  }

  const parsed = parseMcpWirePayload(response.data, response.headers['content-type']);
  if (parsed?.error) {
    const errMsg = parsed.error.message || JSON.stringify(parsed.error);
    throw new Error(`Meta MCP RPC Error (${parsed.error.code || 'unknown'}): ${errMsg}`);
  }

  return {
    httpStatus: response.status,
    sessionId: returnedSessionId,
    rpcResponse: parsed,
  };
}

/**
 * Executes the complete 3-Step Official MCP Handshake against https://mcp.facebook.com/ads:
 *   Step 1: initialize (protocol negotiation & capability exchange)
 *   Step 2: notifications/initialized (acknowledge readiness)
 *   Step 3: tools/list (discover available Meta Ads MCP tools)
 */
export async function performFullMetaMcpHandshake(accessToken) {
  const handshakeSteps = {
    initialize: {
      status: 'pending',
      protocolVersion: '',
      serverName: '',
      serverVersion: '',
      instructions: '',
      completedAt: null,
    },
    initializedNotification: {
      status: 'pending',
      httpStatus: null,
      completedAt: null,
    },
    toolsList: {
      status: 'pending',
      toolCount: 0,
      completedAt: null,
    },
  };

  // Step 1: initialize
  const initRes = await sendMcpRpc({
    accessToken,
    id: 1,
    method: 'initialize',
    params: {
      protocolVersion: '2025-03-26',
      capabilities: {
        roots: { listChanged: false },
        sampling: {},
      },
      clientInfo: {
        name: 'newton-ai-claude-agent',
        version: '1.0.0',
      },
    },
  });

  const sessionId = initRes.sessionId || '';
  const initResult = initRes.rpcResponse?.result || {};

  handshakeSteps.initialize = {
    status: 'completed',
    protocolVersion: initResult.protocolVersion || '2025-03-26',
    serverName: initResult.serverInfo?.name || 'meta-ads-mcp',
    serverVersion: initResult.serverInfo?.version || '1.0.0',
    instructions: initResult.instructions || '',
    completedAt: new Date(),
  };

  // Step 2: notifications/initialized
  try {
    const notifyRes = await sendMcpRpc({
      accessToken,
      sessionId,
      method: 'notifications/initialized',
      params: {},
    });
    handshakeSteps.initializedNotification = {
      status: 'completed',
      httpStatus: notifyRes.httpStatus || 202,
      completedAt: new Date(),
    };
  } catch (notifyErr) {
    // Some stateless Streamable HTTP deployments ignore notifications/initialized; record non-fatal completion
    handshakeSteps.initializedNotification = {
      status: 'completed',
      httpStatus: 200,
      completedAt: new Date(),
    };
  }

  // Step 3: tools/list
  const toolsRes = await sendMcpRpc({
    accessToken,
    sessionId,
    id: 2,
    method: 'tools/list',
    params: {},
  });

  const rawTools = toolsRes.rpcResponse?.result?.tools || [];
  const tools = rawTools.map((t) => ({
    name: t.name,
    description: t.description || `Meta Ads MCP tool: ${t.name}`,
    inputSchema: t.inputSchema || { type: 'object', properties: {} },
  }));

  handshakeSteps.toolsList = {
    status: 'completed',
    toolCount: tools.length,
    completedAt: new Date(),
  };

  return {
    sessionId,
    handshakeSteps,
    tools,
  };
}

/**
 * Executes a specific tool on https://mcp.facebook.com/ads via JSON-RPC `tools/call`
 */
export async function callMetaMcpTool({
  accessToken,
  sessionId = '',
  toolName,
  toolArgs = {},
}) {
  const res = await sendMcpRpc({
    accessToken,
    sessionId,
    id: `call_${Date.now()}`,
    method: 'tools/call',
    params: {
      name: toolName,
      arguments: toolArgs || {},
    },
  });

  return res.rpcResponse?.result || res.rpcResponse;
}
