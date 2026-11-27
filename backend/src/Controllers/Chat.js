import mongoose from 'mongoose';
import {
  createChatSession,
  listUserChats,
  getChatWithMessages,
  saveMessage,
  updateMessageStatus,
  deleteChatSession,
} from '../Services/chatPersistenceService.js';
import { executeAgentTurn } from '../Services/claudeAgent.js';
import {
  getWorkspaceChat,
  clearWorkspaceChat,
} from '../Services/connectionStore.js';
import {
  saveCanvasGraph,
  getCanvasGraph,
  sanitizeCanvasDataWarehouseNodes,
} from '../Services/canvasStore.js';

// Active abort controllers map for generation control: chatId -> AbortController
const activeAbortControllers = new Map();

/**
 * GET /api/chats
 * Returns all chat sessions sorted by updatedAt: -1
 */
export async function listChats(req, res, next) {
  try {
    const userId = req.query.userId || 'default_user';
    const workspaceId = req.query.workspaceId || 'default';
    const chats = await listUserChats({ userId, workspaceId });
    res.json({
      success: true,
      chats: chats.map((c) => ({
        id: c._id || c.id,
        _id: c._id || c.id,
        title: c.title || 'New Chat',
        createdAt: c.createdAt,
        updatedAt: c.updatedAt,
      })),
    });
  } catch (err) {
    next(err);
  }
}

/**
 * GET /api/chats/:chatId
 * Returns full chat session with all messages sorted chronologically
 */
export async function getChatById(req, res, next) {
  try {
    const { chatId } = req.params;
    const isValidMongoId = mongoose.Types.ObjectId.isValid(chatId);
    const isMemoryId = typeof chatId === 'string' && chatId.startsWith('chat_');

    if (!isValidMongoId && !isMemoryId) {
      return res.status(400).json({ success: false, error: 'Invalid chatId format.' });
    }

    const session = await getChatWithMessages(chatId);
    if (!session || !session.chat) {
      return res.status(404).json({ success: false, error: 'Chat not found.' });
    }

    const reqUserId = req.query?.userId || req.user?.id || req.user?._id;
    if (
      reqUserId &&
      reqUserId !== 'default_user' &&
      session.chat.userId &&
      session.chat.userId !== 'default_user' &&
      session.chat.userId !== reqUserId
    ) {
      return res.status(403).json({ success: false, error: 'Access denied: unauthorized chat access.' });
    }

    const formattedMessages = (session.messages || []).map((m) => ({
      id: String(m._id || m.id),
      _id: String(m._id || m.id),
      chatId: String(m.chatId),
      role: m.role || m.senderRole || 'user',
      senderRole: m.senderRole || m.role || 'user',
      content: m.content || '',
      status: m.status || 'completed',
      toolCalls: m.toolCalls || [],
      createdAt: m.createdAt,
    }));

    res.json({
      success: true,
      chat: {
        id: String(session.chat._id || session.chat.id),
        _id: String(session.chat._id || session.chat.id),
        title: session.chat.title || 'New Chat',
        userId: session.chat.userId,
        workspaceId: session.chat.workspaceId,
        createdAt: session.chat.createdAt,
        updatedAt: session.chat.updatedAt,
      },
      messages: formattedMessages,
    });
  } catch (err) {
    next(err);
  }
}

/**
 * GET /api/chats/:chatId/messages
 * Explicit endpoint returning array of messages for a chat session
 */
export async function getChatMessages(req, res, next) {
  try {
    const { chatId } = req.params;
    const session = await getChatWithMessages(chatId);
    if (!session || !session.chat) {
      return res.status(404).json({ success: false, error: 'Chat not found.' });
    }

    const formattedMessages = session.messages.map((m) => ({
      id: String(m._id || m.id),
      _id: String(m._id || m.id),
      chatId: String(m.chatId),
      role: m.role || m.senderRole || 'user',
      senderRole: m.senderRole || m.role || 'user',
      content: m.content || '',
      status: m.status || 'completed',
      toolCalls: m.toolCalls || [],
      createdAt: m.createdAt,
    }));

    res.json({
      success: true,
      chatId: String(chatId),
      messages: formattedMessages,
    });
  } catch (err) {
    next(err);
  }
}

/**
 * POST /api/chats
 * Handles creating a chat session or sending a message if message body is present
 */
export async function createChat(req, res, next) {
  try {
    if (req.body.message) {
      return sendMessage(req, res, next);
    }

    const {
      userId = 'default_user',
      workspaceId = 'default',
      title = 'New Chat',
      initialPrompt = '',
    } = req.body;

    const chat = await createChatSession({
      userId,
      workspaceId,
      initialPrompt: initialPrompt || title,
    });

    res.status(201).json({
      success: true,
      chatId: chat.id,
      chat,
    });
  } catch (err) {
    next(err);
  }
}

/**
 * POST /api/chats/message
 * Handles sending a message, auto-creating a chat on first message,
 * streaming or synchronous generation, and client abort control.
 */
export async function sendMessage(req, res, next) {
  const abortController = new AbortController();
  let clientDisconnected = false;
  let activeChatId = null;
  let assistantMsgRecord = null;

  // Only abort if client socket terminates prematurely before response finishes
  res.on('close', () => {
    if (!res.writableEnded && req.socket?.destroyed) {
      clientDisconnected = true;
      abortController.abort();
      if (activeChatId && activeAbortControllers.has(activeChatId)) {
        activeAbortControllers.delete(activeChatId);
      }
      if (assistantMsgRecord?._id) {
        updateMessageStatus(assistantMsgRecord._id, { status: 'stopped' }).catch(() => { });
      }
    }
  });

  try {
    const {
      chatId,
      message,
      resumeFromMessageId,
      workspaceId = 'default',
      userId = 'default_user',
      canvasState,
      canvasGraph: clientCanvasGraph,
    } = req.body;

    const liveCanvas = clientCanvasGraph || canvasState || null;
    let resolvedCanvas = (liveCanvas && Array.isArray(liveCanvas.nodes) && liveCanvas.nodes.length > 0)
      ? liveCanvas
      : await getCanvasGraph(workspaceId);

    if (resolvedCanvas && Array.isArray(resolvedCanvas.nodes) && resolvedCanvas.nodes.length > 0) {
      resolvedCanvas = sanitizeCanvasDataWarehouseNodes(resolvedCanvas);
      if (liveCanvas && Array.isArray(liveCanvas.nodes) && liveCanvas.nodes.length > 0) {
        try {
          await saveCanvasGraph(workspaceId, {
            nodes: resolvedCanvas.nodes,
            edges: resolvedCanvas.edges || [],
            businessUnitsMeta: resolvedCanvas.businessUnitsMeta || {},
          });
        } catch (saveErr) {
          console.warn('Auto-persisting canvas snapshot in chat message failed:', saveErr.message);
        }
      }
    }

    const prompt = String(message || '').trim();
    if (!prompt) {
      return res.status(400).json({ success: false, error: 'Message cannot be empty.' });
    }

    let currentChat = null;
    let isNewChat = false;

    // 1. Resolve or Create Chat Session
    if (!chatId) {
      isNewChat = true;
      currentChat = await createChatSession({
        userId,
        workspaceId,
        initialPrompt: prompt,
      });
      activeChatId = String(currentChat.id || currentChat._id);
    } else {
      activeChatId = String(chatId);
      const existing = await getChatWithMessages(activeChatId);
      if (existing?.chat) {
        currentChat = existing.chat;
      } else {
        // ChatId was provided but not found; auto-create
        currentChat = await createChatSession({
          userId,
          workspaceId,
          initialPrompt: prompt,
        });
        activeChatId = String(currentChat.id || currentChat._id);
        isNewChat = true;
      }
    }

    activeAbortControllers.set(activeChatId, abortController);

    // 2. Save User Message
    const userMessage = await saveMessage({
      chatId: activeChatId,
      role: 'user',
      senderRole: 'user',
      content: prompt,
      status: 'completed',
    });

    // 3. Fetch past conversation history for LLM context
    const chatData = await getChatWithMessages(activeChatId);
    const history = (chatData?.messages || [])
      .filter((m) => (m._id || m.id) !== (userMessage._id || userMessage.id))
      .map((m) => ({
        role: m.role || m.senderRole || 'user',
        content: m.content,
      }));

    // 4. Execute Claude AI Agent Turn
    let streamAccumulator = '';
    const turnResult = await executeAgentTurn({
      workspaceId,
      chatId: activeChatId,
      userPrompt: prompt,
      historyMessages: history,
      abortSignal: abortController.signal,
      canvasGraph: resolvedCanvas,
      onDelta: (chunk) => {
        streamAccumulator += chunk;
      },
    });

    const isStopped = clientDisconnected || abortController.signal.aborted;
    const finalContent = turnResult.content || streamAccumulator || (isStopped ? 'Generation stopped.' : '');
    const finalStatus = isStopped ? 'stopped' : 'completed';

    // 5. Save Assistant Message
    assistantMsgRecord = await saveMessage({
      chatId: activeChatId,
      role: 'assistant',
      senderRole: 'assistant',
      content: finalContent,
      status: finalStatus,
      toolCalls: turnResult.toolCalls || [],
    });

    activeAbortControllers.delete(activeChatId);

    if (res.writableEnded) return;

    return res.json({
      success: true,
      chatId: activeChatId,
      title: currentChat.title,
      isNewChat,
      userMessage: {
        id: String(userMessage._id || userMessage.id),
        _id: String(userMessage._id || userMessage.id),
        chatId: activeChatId,
        senderRole: 'user',
        role: 'user',
        content: userMessage.content,
        status: userMessage.status,
        createdAt: userMessage.createdAt,
      },
      assistantMessage: {
        id: String(assistantMsgRecord._id || assistantMsgRecord.id),
        _id: String(assistantMsgRecord._id || assistantMsgRecord.id),
        chatId: activeChatId,
        senderRole: 'assistant',
        role: 'assistant',
        content: assistantMsgRecord.content,
        status: assistantMsgRecord.status,
        toolCalls: assistantMsgRecord.toolCalls || [],
        createdAt: assistantMsgRecord.createdAt,
      },
    });
  } catch (err) {
    if (activeChatId && activeAbortControllers.has(activeChatId)) {
      activeAbortControllers.delete(activeChatId);
    }
    if (abortController.signal.aborted || err.name === 'AbortError') {
      if (!res.writableEnded) {
        return res.json({
          success: true,
          chatId: activeChatId,
          status: 'stopped',
          assistantMessage: {
            chatId: activeChatId,
            senderRole: 'assistant',
            role: 'assistant',
            content: 'Generation stopped.',
            status: 'stopped',
            createdAt: new Date(),
          },
        });
      }
      return;
    }
    next(err);
  }
}

/**
 * POST /api/chats/:chatId/stop
 * Allows explicit stop trigger from the frontend
 */
export async function stopGeneration(req, res) {
  const { chatId } = req.params;
  const controller = activeAbortControllers.get(chatId);
  if (controller) {
    controller.abort();
    activeAbortControllers.delete(chatId);
    return res.json({ success: true, message: 'Generation stop signal sent.' });
  }
  return res.json({ success: true, message: 'No active generation found for this chat.' });
}

/**
 * DELETE /api/chats/:chatId
 * Delete a specific chat session and all its messages
 */
export async function deleteChat(req, res, next) {
  try {
    const { chatId } = req.params;
    const isValidMongoId = mongoose.Types.ObjectId.isValid(chatId);
    const isMemoryId = typeof chatId === 'string' && chatId.startsWith('chat_');

    if (!isValidMongoId && !isMemoryId) {
      return res.status(400).json({ success: false, error: 'Invalid chatId format.' });
    }

    // Abort active generation if running for this chat
    const controller = activeAbortControllers.get(chatId);
    if (controller) {
      controller.abort();
      activeAbortControllers.delete(chatId);
    }

    const result = await deleteChatSession(chatId);
    if (result.notFound) {
      return res.status(404).json({ success: false, error: 'Chat not found.' });
    }
    if (result.invalidId) {
      return res.status(400).json({ success: false, error: 'Invalid chatId format.' });
    }

    res.json({ success: true, deletedChatId: chatId });
  } catch (err) {
    next(err);
  }
}

// -------------------------------------------------------------
// Backwards Compatibility Handlers
// -------------------------------------------------------------
export async function getHistory(req, res, next) {
  try {
    const userId = req.query.userId || 'default_user';
    const workspaceId = req.query.workspaceId || 'default';
    const chats = await listUserChats({ userId, workspaceId });
    const formattedChats = chats.map((c) => ({
      id: c._id || c.id,
      _id: c._id || c.id,
      title: c.title || 'New Chat',
      createdAt: c.createdAt,
      updatedAt: c.updatedAt,
    }));

    let legacyMessages = [];
    try {
      const chat = await getWorkspaceChat(workspaceId);
      legacyMessages = chat?.messages || [];
    } catch {
      legacyMessages = [];
    }

    res.json({
      success: true,
      chats: formattedChats,
      messages: legacyMessages,
    });
  } catch (err) {
    next(err);
  }
}

export async function sendMessageHttp(req, res, next) {
  return sendMessage(req, res, next);
}

export async function clearHistory(req, res, next) {
  try {
    const workspaceId = req.body.workspaceId || req.query.workspaceId || 'default';
    await clearWorkspaceChat(workspaceId);
    res.json({ success: true, messages: [] });
  } catch (err) {
    next(err);
  }
}
