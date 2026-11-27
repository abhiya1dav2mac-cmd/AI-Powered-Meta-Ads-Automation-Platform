import axios from 'axios';
import { io } from 'socket.io-client';

const RAW_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:3000/api';
const API_BASE_URL = RAW_URL.replace(/\/+$/, '').endsWith('/api')
  ? RAW_URL.replace(/\/+$/, '')
  : `${RAW_URL.replace(/\/+$/, '')}/api`;
const SOCKET_URL = import.meta.env.VITE_SOCKET_URL || 'http://localhost:3000';

const chatHttp = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
    'ngrok-skip-browser-warning': 'true',
  },
  withCredentials: true,
});

let socketInstance = null;

export function getChatSocket(workspaceId = 'default') {
  if (!socketInstance) {
    socketInstance = io(SOCKET_URL, {
      query: { workspaceId },
      extraHeaders: {
        'ngrok-skip-browser-warning': 'true',
      },
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionAttempts: 10,
    });
  }
  return socketInstance;
}

export const chatService = {
  // Chat Sessions
  async listChats(workspaceId = 'default') {
    const { data } = await chatHttp.get('/chats', { params: { workspaceId } });
    return data;
  },

  async getChatById(chatId) {
    const { data } = await chatHttp.get(`/chats/${chatId}`);
    return data;
  },

  async getChatMessages(chatId) {
    const { data } = await chatHttp.get(`/chats/${chatId}/messages`);
    return data;
  },

  async createChat({ title, initialPrompt, workspaceId = 'default' } = {}) {
    const { data } = await chatHttp.post('/chats', { title, initialPrompt, workspaceId });
    return data;
  },

  async sendMessage({ chatId, message, resumeFromMessageId, workspaceId = 'default', canvasState, signal }) {
    let activeCanvas = canvasState;
    if (!activeCanvas && typeof window !== 'undefined') {
      try {
        const cached = window.__NEWTON_CANVAS_GRAPH__ || JSON.parse(localStorage.getItem('newton_canvas_graph') || 'null');
        if (cached && (cached.nodes || cached.edges)) activeCanvas = cached;
      } catch (e) {
        // ignore
      }
    }

    const { data } = await chatHttp.post(
      '/chats/message',
      {
        chatId,
        message,
        resumeFromMessageId,
        workspaceId,
        canvasState: activeCanvas,
        canvasGraph: activeCanvas,
        liveCanvasGraph: activeCanvas,
      },
      { signal }
    );
    return data;
  },

  async stopGeneration(chatId) {
    if (!chatId) return { success: true };
    const { data } = await chatHttp.post(`/chats/${chatId}/stop`);
    return data;
  },

  async deleteChat(chatId) {
    const { data } = await chatHttp.delete(`/chat/${chatId}`);
    return data;
  },

  // Backwards compatibility
  async getHistory(workspaceId = 'default') {
    const { data } = await chatHttp.get('/chat/history', { params: { workspaceId } });
    return data;
  },
  async sendMessageHttp(message, workspaceId = 'default', signal) {
    return this.sendMessage({ message, workspaceId, signal });
  },
  async clearHistory(workspaceId = 'default') {
    const { data } = await chatHttp.post('/chat/clear', { workspaceId });
    return data;
  },
};
