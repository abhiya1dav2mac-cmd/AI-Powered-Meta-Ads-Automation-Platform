import mongoose from 'mongoose';
import { isMongoConnected } from '../config/db.js';
import { McpConnection } from '../Models/McpConnection.js';
import { ChatSession } from '../Models/chatSession.js';
import { encryptToken, decryptToken } from './metaOauth.js';


// In-memory fallback stores if MongoDB is not running locally
const memoryConnections = new Map();
const memoryChats = new Map();

const isDbReady = () => mongoose.connection.readyState === 1 || isMongoConnected;

export async function getWorkspaceConnection(workspaceId = 'default') {
  if (isDbReady()) {
    let doc = await McpConnection.findOne({ workspaceId }).lean();
    if (!doc) {
      doc = (await McpConnection.create({ workspaceId })).toObject();
    }
    return doc;
  }
  if (!memoryConnections.has(workspaceId)) {
    memoryConnections.set(workspaceId, {
      workspaceId,
      metaUserId: '',
      metaUserName: '',
      encryptedAccessToken: '',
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
      lastVerifiedAt: null,
    });
  }
  return memoryConnections.get(workspaceId);
}

export async function updateWorkspaceConnection(workspaceId = 'default', updates = {}) {
  if (isDbReady()) {
    const doc = await McpConnection.findOneAndUpdate(
      { workspaceId },
      { $set: updates },
      { new: true, upsert: true }
    ).lean();
    return doc;
  }
  const current = await getWorkspaceConnection(workspaceId);
  const updated = { ...current, ...updates, updatedAt: new Date() };
  memoryConnections.set(workspaceId, updated);
  return updated;
}

export async function getDecryptedAccessToken(workspaceId = 'default') {
  const conn = await getWorkspaceConnection(workspaceId);
  if (conn?.encryptedAccessToken) {
    const token = decryptToken(conn.encryptedAccessToken);
    if (token) return token;
  }
  return process.env.META_FALLBACK_ACCESS_TOKEN || '';
}

export async function getWorkspaceChat(workspaceId = 'default') {
  if (isMongoConnected) {
    let chat = await ChatSession.findOne({ workspaceId }).lean();
    if (!chat) {
      chat = (await ChatSession.create({ workspaceId, messages: [] })).toObject();
    }
    return chat;
  }
  if (!memoryChats.has(workspaceId)) {
    memoryChats.set(workspaceId, {
      workspaceId,
      claudeSessionId: '',
      messages: [],
    });
  }
  return memoryChats.get(workspaceId);
}

export async function appendChatMessage(workspaceId = 'default', message, claudeSessionId = '') {
  if (isMongoConnected) {
    const updateOps = { $push: { messages: message } };
    if (claudeSessionId) {
      updateOps.$set = { claudeSessionId };
    }
    return await ChatSession.findOneAndUpdate({ workspaceId }, updateOps, {
      new: true,
      upsert: true,
    }).lean();
  }
  const chat = await getWorkspaceChat(workspaceId);
  chat.messages.push(message);
  if (claudeSessionId) chat.claudeSessionId = claudeSessionId;
  memoryChats.set(workspaceId, chat);
  return chat;
}

export async function clearWorkspaceChat(workspaceId = 'default') {
  if (isMongoConnected) {
    return await ChatSession.findOneAndUpdate(
      { workspaceId },
      { $set: { messages: [], claudeSessionId: '' } },
      { new: true, upsert: true }
    ).lean();
  }
  const empty = { workspaceId, claudeSessionId: '', messages: [] };
  memoryChats.set(workspaceId, empty);
  return empty;
}
