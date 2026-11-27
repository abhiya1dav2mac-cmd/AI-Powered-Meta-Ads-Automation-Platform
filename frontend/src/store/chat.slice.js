import { createSlice, createAsyncThunk } from '@reduxjs/toolkit';
import { chatService } from '../features/Chat/service/chat.service.js';

export const fetchChatHistory = createAsyncThunk(
  'chat/fetchHistory',
  async (workspaceId = 'default', { rejectWithValue }) => {
    try {
      const data = await chatService.getHistory(workspaceId);
      return {
        messages: data.messages || [],
        chats: data.chats || [],
      };
    } catch (err) {
      return rejectWithValue(err.response?.data?.error || err.message);
    }
  }
);

export const fetchChatsList = createAsyncThunk(
  'chat/fetchChatsList',
  async (workspaceId = 'default', { rejectWithValue }) => {
    try {
      const data = await chatService.listChats(workspaceId);
      return data.chats || [];
    } catch (err) {
      return rejectWithValue(err.response?.data?.error || err.message);
    }
  }
);

export const selectChatById = createAsyncThunk(
  'chat/selectChatById',
  async (chatId, { rejectWithValue }) => {
    try {
      const data = await chatService.getChatById(chatId);
      return {
        chatId,
        chat: data.chat,
        messages: data.messages || [],
      };
    } catch (err) {
      return rejectWithValue(err.response?.data?.error || err.message || 'Failed to load conversation');
    }
  }
);

export const deleteChatThunk = createAsyncThunk(
  'chat/deleteChatThunk',
  async (chatId) => {
    await chatService.deleteChat(chatId);
    return chatId;
  }
);

export const clearChatThunk = createAsyncThunk(
  'chat/clearHistory',
  async (workspaceId = 'default') => {
    await chatService.clearHistory(workspaceId);
    return [];
  }
);

const chatSlice = createSlice({
  name: 'chat',
  initialState: {
    chats: [],
    activeChatId: null,
    messages: [],
    isLoadingMessages: false,
    currentLoadingRequestId: null,
    streamingText: '',
    activeToolCalls: [],
    activeThinkingSteps: [],
    isStreaming: false,
    isGenerating: false,
    isStopped: false,
    lastStoppedPrompt: null,
    error: '',
  },
  reducers: {
    startNewChat(state) {
      state.activeChatId = null;
      state.messages = [];
      state.isLoadingMessages = false;
      state.streamingText = '';
      state.activeToolCalls = [];
      state.activeThinkingSteps = [];
      state.isStreaming = false;
      state.isGenerating = false;
      state.isStopped = false;
      state.lastStoppedPrompt = null;
      state.error = '';
    },
    setActiveChatId(state, action) {
      const nextId = action.payload;
      if (state.activeChatId !== nextId) {
        state.activeChatId = nextId;
        state.messages = []; // Clear immediately when switching chats
        state.streamingText = '';
        state.activeToolCalls = [];
        state.activeThinkingSteps = [];
        state.isStreaming = false;
        state.isGenerating = false;
        state.isLoadingMessages = false;
        state.error = '';
      }
    },
    removeChat(state, action) {
      const deletedId = action.payload;
      state.chats = state.chats.filter((c) => (c.id || c._id) !== deletedId);
      if (state.activeChatId === deletedId) {
        state.activeChatId = null;
        state.messages = [];
        state.streamingText = '';
        state.activeToolCalls = [];
        state.activeThinkingSteps = [];
        state.isStreaming = false;
        state.isGenerating = false;
        state.isLoadingMessages = false;
        state.isStopped = false;
        state.lastStoppedPrompt = null;
        state.error = '';
      }
    },
    touchChat(state, action) {
      const chatId = action.payload;
      const idx = state.chats.findIndex((c) => (c.id || c._id) === chatId);
      if (idx >= 0) {
        const chat = { ...state.chats[idx], updatedAt: new Date().toISOString() };
        state.chats.splice(idx, 1);
        state.chats.unshift(chat);
      }
    },
    prependNewChat(state, action) {
      const { id, title, updatedAt } = action.payload;
      const exists = state.chats.some((c) => (c.id || c._id) === id);
      if (!exists) {
        state.chats.unshift({
          id,
          _id: id,
          title,
          updatedAt: updatedAt || new Date().toISOString(),
          createdAt: new Date().toISOString(),
        });
      }
      state.activeChatId = id;
    },
    addUserMessageOptimistic(state, action) {
      const prompt = action.payload;
      state.messages.push({
        id: `local_user_${Date.now()}`,
        senderRole: 'user',
        role: 'user',
        content: prompt,
        status: 'completed',
        toolCalls: [],
        createdAt: new Date().toISOString(),
      });
      state.isGenerating = true;
      state.isStreaming = true;
      state.isStopped = false;
      state.streamingText = '';
      state.activeToolCalls = [];
      state.error = '';
    },
    appendStreamDelta(state, action) {
      state.isStreaming = true;
      state.streamingText += action.payload;
    },
    upsertActiveToolCall(state, action) {
      const incoming = action.payload;
      const idx = state.activeToolCalls.findIndex((t) => t.id === incoming.id);
      if (idx >= 0) {
        state.activeToolCalls[idx] = incoming;
      } else {
        state.activeToolCalls.push(incoming);
      }
    },
    completeStreamingMessage(state, action) {
      state.isStreaming = false;
      state.isGenerating = false;
      state.streamingText = '';
      state.activeToolCalls = [];
      state.isStopped = false;
      state.lastStoppedPrompt = null;
      if (action.payload) {
        const payloadMsg = {
          ...action.payload,
          senderRole: action.payload.senderRole || action.payload.role || 'assistant',
          role: action.payload.senderRole || action.payload.role || 'assistant',
        };
        // Avoid duplicate message
        const exists = state.messages.some(
          (m) => m.id === payloadMsg.id || (payloadMsg._id && m.id === payloadMsg._id)
        );
        if (!exists) {
          state.messages.push(payloadMsg);
        }
      }
    },
    markGenerationStopped(state, action) {
      state.isStreaming = false;
      state.isGenerating = false;
      state.isStopped = true;
      state.lastStoppedPrompt = action.payload?.prompt || state.lastStoppedPrompt;
      const partial = action.payload?.partialContent || state.streamingText;
      state.streamingText = '';
      state.activeToolCalls = [];

      // Update or append stopped assistant message
      if (partial || state.messages.length > 0) {
        const lastMsg = state.messages[state.messages.length - 1];
        if (lastMsg && (lastMsg.senderRole === 'assistant' || lastMsg.role === 'assistant')) {
          lastMsg.status = 'stopped';
          if (partial) lastMsg.content = partial;
        } else {
          state.messages.push({
            id: `local_stopped_${Date.now()}`,
            senderRole: 'assistant',
            role: 'assistant',
            content: partial || 'Generation stopped.',
            status: 'stopped',
            toolCalls: [],
            createdAt: new Date().toISOString(),
          });
        }
      }
    },
    setChatError(state, action) {
      state.isStreaming = false;
      state.isGenerating = false;
      state.error = action.payload || 'Chat error occurred.';
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(fetchChatsList.fulfilled, (state, action) => {
        state.chats = action.payload;
      })
      .addCase(selectChatById.pending, (state, action) => {
        state.activeChatId = action.meta.arg;
        state.isLoadingMessages = true;
        state.messages = []; // Clear immediately to prevent old chat messages from bleeding through
        state.streamingText = '';
        state.activeToolCalls = [];
        state.activeThinkingSteps = [];
        state.isStreaming = false;
        state.isGenerating = false;
        state.currentLoadingRequestId = action.meta.requestId;
        state.error = '';
      })
      .addCase(selectChatById.fulfilled, (state, action) => {
        // Race condition prevention: only apply if this was the latest requested chat
        if (state.currentLoadingRequestId === action.meta.requestId) {
          state.isLoadingMessages = false;
          state.activeChatId = action.payload.chatId || action.payload.chat?._id || action.payload.chat?.id;
          state.messages = action.payload.messages;
          state.streamingText = '';
          state.activeToolCalls = [];
          state.activeThinkingSteps = [];
          state.isGenerating = false;
          state.isStreaming = false;
          state.isStopped = false;
          state.error = '';
        }
      })
      .addCase(selectChatById.rejected, (state, action) => {
        if (state.currentLoadingRequestId === action.meta.requestId) {
          state.isLoadingMessages = false;
          state.error = action.payload || 'Failed to load conversation messages.';
        }
      })
      .addCase(deleteChatThunk.fulfilled, (state, action) => {
        const deletedId = action.payload;
        state.chats = state.chats.filter((c) => (c.id || c._id) !== deletedId);
        if (state.activeChatId === deletedId) {
          state.activeChatId = null;
          state.messages = [];
          state.streamingText = '';
          state.activeToolCalls = [];
          state.activeThinkingSteps = [];
          state.isStreaming = false;
          state.isGenerating = false;
          state.isLoadingMessages = false;
          state.isStopped = false;
          state.lastStoppedPrompt = null;
          state.error = '';
        }
      })
      .addCase(fetchChatHistory.fulfilled, (state, action) => {
        if (action.payload?.chats?.length) {
          state.chats = action.payload.chats;
        }
        // Only set legacy messages if there is NO activeChatId, no existing chats, and messages is currently empty
        if (!state.activeChatId && state.messages.length === 0 && (!state.chats || state.chats.length === 0)) {
          state.messages = action.payload?.messages || [];
        }
      })
      .addCase(clearChatThunk.fulfilled, (state) => {
        state.messages = [];
        state.streamingText = '';
        state.activeToolCalls = [];
      });
  },
});

export const {
  startNewChat,
  setActiveChatId,
  removeChat,
  touchChat,
  prependNewChat,
  addUserMessageOptimistic,
  appendStreamDelta,
  upsertActiveToolCall,
  completeStreamingMessage,
  markGenerationStopped,
  setChatError,
} = chatSlice.actions;

export default chatSlice.reducer;
