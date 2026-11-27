import mongoose from 'mongoose';
import { Chat } from '../Models/Chat.js';
import { Message } from '../Models/Message.js';
import { isMongoConnected } from '../config/db.js';

// In-memory fallback store if MongoDB is offline
const memoryChats = new Map(); // chatId -> { _id, userId, workspaceId, title, createdAt, updatedAt }
const memoryMessages = new Map(); // chatId -> [ { _id, chatId, senderRole, content, status, toolCalls, createdAt } ]

const isDbReady = () => mongoose.connection.readyState === 1 || isMongoConnected;

export function generateChatTitle(firstPrompt = '') {
  if (!firstPrompt || typeof firstPrompt !== 'string') return 'New Chat';
  const clean = firstPrompt
    .replace(/^#+\s+/g, '')
    .replace(/[*_`~[\]]/g, '')
    .replace(/\s+/g, ' ')
    .trim();

  if (clean.length <= 45) return clean || 'New Chat';
  // Cut at last word boundary before 45 chars
  const truncated = clean.slice(0, 45);
  const lastSpace = truncated.lastIndexOf(' ');
  return (lastSpace > 20 ? truncated.slice(0, lastSpace) : truncated) + '...';
}

export async function createChatSession({ userId = 'default_user', workspaceId = 'default', initialPrompt = '' }) {
  const title = generateChatTitle(initialPrompt);
  const now = new Date();

  if (isDbReady()) {
    try {
      const doc = await Chat.create({
        userId,
        workspaceId,
        title,
      });
      const chatObj = doc.toObject();
      const formatted = {
        ...chatObj,
        id: String(chatObj._id),
        _id: String(chatObj._id),
      };
      memoryChats.set(formatted.id, formatted);
      memoryMessages.set(formatted.id, []);
      return formatted;
    } catch (e) {
      console.warn('Mongo createChatSession error, using memory fallback:', e.message);
    }
  }

  const id = `chat_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const chatObj = {
    _id: id,
    id,
    userId,
    workspaceId,
    title,
    createdAt: now,
    updatedAt: now,
  };
  memoryChats.set(id, chatObj);
  memoryMessages.set(id, []);
  return chatObj;
}

export async function listUserChats({ userId = 'default_user', workspaceId = 'default' }) {
  if (isDbReady()) {
    try {
      const chats = await Chat.find({
        $or: [{ userId }, { workspaceId }],
      })
        .sort({ updatedAt: -1 })
        .lean();
      return chats.map((c) => ({
        ...c,
        id: String(c._id || c.id),
        _id: String(c._id || c.id),
      }));
    } catch (e) {
      console.warn('Mongo listUserChats error, using memory fallback:', e.message);
    }
  }

  const chats = Array.from(memoryChats.values())
    .filter((c) => c.userId === userId || c.workspaceId === workspaceId)
    .sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt))
    .map((c) => ({
      ...c,
      id: String(c._id || c.id),
      _id: String(c._id || c.id),
    }));
  return chats;
}

export async function getChatWithMessages(chatId) {
  if (!chatId) return null;
  const strId = String(chatId).trim();
  if (!strId) return null;

  const isValidObjectId = mongoose.Types.ObjectId.isValid(strId);
  const isMemoryId = strId.startsWith('chat_');

  // Guard against invalid ID formats (e.g. route collision keywords like "history")
  if (!isValidObjectId && !isMemoryId) {
    return null;
  }

  // Construct matching query to support both string and ObjectId storage
  const chatIdQueries = [strId];
  if (isValidObjectId) {
    chatIdQueries.push(new mongoose.Types.ObjectId(strId));
  }

  if (isDbReady() && isValidObjectId) {
    try {
      const chat = await Chat.findById(strId).lean();
      if (chat) {
        const messages = await Message.find({ chatId: { $in: chatIdQueries } })
          .sort({ createdAt: 1 })
          .lean();

        const formattedChat = {
          ...chat,
          id: String(chat._id),
          _id: String(chat._id),
        };

        const formattedMessages = messages.map((m) => ({
          ...m,
          id: String(m._id),
          _id: String(m._id),
          chatId: strId,
          role: m.role || m.senderRole || 'user',
          senderRole: m.senderRole || m.role || 'user',
        }));

        // Mirror into memory store for fallback resilience
        memoryChats.set(strId, formattedChat);
        memoryMessages.set(strId, formattedMessages);

        return {
          chat: formattedChat,
          messages: formattedMessages,
        };
      }
    } catch (e) {
      console.warn('Mongo getChatWithMessages error, using memory fallback:', e.message);
    }
  }

  const chat = memoryChats.get(strId);
  if (!chat) return null;
  const messages = (memoryMessages.get(strId) || []).map((m) => ({
    ...m,
    id: String(m._id || m.id),
    _id: String(m._id || m.id),
    chatId: strId,
    role: m.role || m.senderRole || 'user',
    senderRole: m.senderRole || m.role || 'user',
  }));
  return { chat, messages };
}

export async function saveMessage({
  chatId,
  senderRole,
  role,
  content = '',
  status = 'completed',
  toolCalls = [],
}) {
  const normChatId = String(chatId).trim();
  const activeRole = role || senderRole || 'user';
  const now = new Date();

  if (isDbReady()) {
    try {
      const msg = await Message.create({
        chatId: normChatId,
        role: activeRole,
        senderRole: activeRole,
        content,
        status,
        toolCalls,
        createdAt: now,
      });

      // Update parent chat's updatedAt
      if (mongoose.Types.ObjectId.isValid(normChatId)) {
        await Chat.findByIdAndUpdate(normChatId, { $set: { updatedAt: now } });
      } else {
        await Chat.updateOne({ _id: normChatId }, { $set: { updatedAt: now } });
      }

      const msgObj = msg.toObject();
      const formatted = {
        ...msgObj,
        id: String(msgObj._id),
        _id: String(msgObj._id),
        chatId: normChatId,
        role: activeRole,
        senderRole: activeRole,
      };

      if (!memoryMessages.has(normChatId)) {
        memoryMessages.set(normChatId, []);
      }
      memoryMessages.get(normChatId).push(formatted);
      if (memoryChats.has(normChatId)) {
        memoryChats.get(normChatId).updatedAt = now;
      }

      return formatted;
    } catch (e) {
      console.warn('Mongo saveMessage error, using memory fallback:', e.message);
    }
  }

  const id = `msg_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const msgObj = {
    _id: id,
    id,
    chatId: normChatId,
    role: activeRole,
    senderRole: activeRole,
    content,
    status,
    toolCalls,
    createdAt: now,
  };

  if (!memoryMessages.has(normChatId)) {
    memoryMessages.set(normChatId, []);
  }
  memoryMessages.get(normChatId).push(msgObj);

  if (memoryChats.has(normChatId)) {
    const c = memoryChats.get(normChatId);
    c.updatedAt = now;
  }

  return msgObj;
}

export async function updateMessageStatus(messageId, { status, content }) {
  if (!messageId) return null;
  const updates = {};
  if (status) updates.status = status;
  if (content !== undefined) updates.content = content;

  if (isDbReady()) {
    try {
      if (mongoose.Types.ObjectId.isValid(messageId)) {
        return await Message.findByIdAndUpdate(messageId, { $set: updates }, { new: true }).lean();
      }
      return await Message.findOneAndUpdate({ _id: messageId }, { $set: updates }, { new: true }).lean();
    } catch (e) {
      console.warn('Mongo updateMessageStatus error, using memory fallback:', e.message);
    }
  }

  for (const list of memoryMessages.values()) {
    const item = list.find((m) => m._id === messageId || m.id === messageId);
    if (item) {
      Object.assign(item, updates);
      return item;
    }
  }
  return null;
}

export async function deleteChatSession(chatId) {
  if (!chatId) return { success: false, notFound: true };
  const strId = String(chatId).trim();
  const isValidObjectId = mongoose.Types.ObjectId.isValid(strId);
  const isMemoryId = strId.startsWith('chat_');

  if (!isValidObjectId && !isMemoryId) {
    return { success: false, invalidId: true };
  }

  const chatIdQueries = [strId];
  if (isValidObjectId) {
    chatIdQueries.push(new mongoose.Types.ObjectId(strId));
  }

  let wasDeleted = false;
  let deletedMessagesCount = 0;

  if (isDbReady() && isValidObjectId) {
    try {
      const deletedDoc = await Chat.findByIdAndDelete(strId);
      if (deletedDoc) {
        wasDeleted = true;
      }
      // Cascade-delete all conversation messages matching this chatId (both string & ObjectId formats)
      const deleteResult = await Message.deleteMany({
        $or: [
          { chatId: strId },
          { chatId: new mongoose.Types.ObjectId(strId) },
        ],
      });
      deletedMessagesCount = deleteResult?.deletedCount || 0;
      if (deletedMessagesCount > 0) {
        wasDeleted = true;
      }
    } catch (e) {
      console.warn('Mongo deleteChatSession error, using memory fallback:', e.message);
    }
  }

  if (memoryChats.has(strId)) {
    memoryChats.delete(strId);
    wasDeleted = true;
  }
  if (memoryMessages.has(strId)) {
    const memMsgs = memoryMessages.get(strId);
    deletedMessagesCount += memMsgs?.length || 0;
    memoryMessages.delete(strId);
    wasDeleted = true;
  }

  if (!wasDeleted) {
    return { success: false, notFound: true };
  }

  return {
    success: true,
    deletedChatId: strId,
    deletedMessagesCount,
  };
}
