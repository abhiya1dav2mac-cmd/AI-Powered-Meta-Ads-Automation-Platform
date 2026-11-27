import { Server } from 'socket.io';
import { executeAgentTurn } from './claudeAgent.js';
import {
  getWorkspaceConnection,
  getDecryptedAccessToken,
  updateWorkspaceConnection,
} from './connectionStore.js';
import { performFullMetaMcpHandshake } from './metaMcpClient.js';

let ioInstance = null;

export function getIO() {
  return ioInstance;
}

export function broadcastMcpStatus(workspaceId, statusPayload) {
  if (ioInstance) {
    ioInstance.to(`workspace:${workspaceId}`).emit('mcp:status_updated', statusPayload);
  }
}

export function emitAgentStep(workspaceId, step) {
  if (ioInstance) {
    ioInstance.to(`workspace:${workspaceId}`).emit('agent:step', step);
  }
}

export function emitAgentThinkingComplete(workspaceId, payload) {
  if (ioInstance) {
    ioInstance.to(`workspace:${workspaceId}`).emit('agent:thinking_complete', payload);
  }
}

export function initSocketServer(httpServer) {
  ioInstance = new Server(httpServer, {
    cors: {
      origin: (origin, callback) => callback(null, true),
      methods: ['GET', 'POST'],
      credentials: true,
    },
  });

  ioInstance.on('connection', (socket) => {
    const workspaceId = socket.handshake.query?.workspaceId || 'default';
    socket.join(`workspace:${workspaceId}`);

    socket.on('chat:send', async (payload) => {
      const prompt = String(payload?.message || '').trim();
      const targetWorkspace = payload?.workspaceId || workspaceId;
      if (!prompt) return;

      const streamMessageId = `stream_${Date.now()}`;
      socket.emit('chat:stream_start', { id: streamMessageId });

      try {
        const assistantMessage = await executeAgentTurn({
          workspaceId: targetWorkspace,
          userPrompt: prompt,
          onDelta: (deltaText) => {
            socket.emit('chat:stream_delta', {
              id: streamMessageId,
              delta: deltaText,
            });
          },
          onToolStart: (toolCall) => {
            socket.emit('chat:tool_start', {
              streamId: streamMessageId,
              toolCall,
            });
          },
          onToolResult: (toolCall) => {
            socket.emit('chat:tool_result', {
              streamId: streamMessageId,
              toolCall,
            });
          },
        });

        socket.emit('chat:message_complete', {
          streamId: streamMessageId,
          message: assistantMessage,
        });
      } catch (err) {
        console.error('Socket chat error:', err);
        socket.emit('chat:error', {
          streamId: streamMessageId,
          error: err.message || 'Failed to generate agent response.',
        });
      }
    });

    socket.on('mcp:verify_handshake', async (payload) => {
      const targetWorkspace = payload?.workspaceId || workspaceId;
      try {
        const accessToken = await getDecryptedAccessToken(targetWorkspace);
        if (!accessToken) {
          throw new Error('No Meta Access Token stored. Please connect via OAuth or paste a token first.');
        }

        const handshake = await performFullMetaMcpHandshake(accessToken);
        const updated = await updateWorkspaceConnection(targetWorkspace, {
          mcpSessionId: handshake.sessionId,
          handshakeStatus: 'connected',
          handshakeSteps: handshake.handshakeSteps,
          tools: handshake.tools,
          lastError: '',
          lastVerifiedAt: new Date(),
        });

        broadcastMcpStatus(targetWorkspace, sanitizeConnectionForClient(updated));
      } catch (err) {
        const updated = await updateWorkspaceConnection(targetWorkspace, {
          handshakeStatus: 'error',
          lastError: err.message,
        });
        broadcastMcpStatus(targetWorkspace, sanitizeConnectionForClient(updated));
      }
    });
  });

  return ioInstance;
}

export function sanitizeConnectionForClient(conn) {
  if (!conn) return null;
  return {
    workspaceId: conn.workspaceId || 'default',
    metaUserId: conn.metaUserId || '',
    metaUserName: conn.metaUserName || '',
    hasAccessToken: Boolean(conn.encryptedAccessToken),
    tokenExpiresAt: conn.tokenExpiresAt || null,
    handshakeStatus: conn.handshakeStatus || 'disconnected',
    handshakeSteps: conn.handshakeSteps || {},
    tools: conn.tools || [],
    adAccounts: conn.adAccounts || [],
    selectedAdAccountId: conn.selectedAdAccountId || '',
    lastError: conn.lastError || '',
    lastVerifiedAt: conn.lastVerifiedAt || null,
  };
}
