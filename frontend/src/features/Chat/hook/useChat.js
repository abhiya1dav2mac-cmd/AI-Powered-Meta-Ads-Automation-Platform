import { useState, useRef, useEffect, useCallback } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import {
  addUserMessageOptimistic,
  completeStreamingMessage,
  markGenerationStopped,
  setChatError,
  clearChatThunk,
  deleteChatThunk,
  removeChat,
  prependNewChat,
  touchChat,
  startNewChat as startNewChatAction,
  selectChatById,
} from '../../../store/chat.slice.js';
import { chatService } from '../service/chat.service.js';

export function useChat(workspaceId = 'default') {
  const dispatch = useDispatch();
  const {
    chats,
    activeChatId,
    messages,
    isLoadingMessages,
    streamingText,
    activeToolCalls,
    isStreaming,
    isGenerating,
    isStopped,
    lastStoppedPrompt,
    error,
  } = useSelector((state) => state.chat);
  const { connection } = useSelector((state) => state.mcp);

  const [input, setInput] = useState('');
  const bottomRef = useRef(null);
  const abortControllerRef = useRef(null);

  // Auto scroll to bottom
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, streamingText, activeToolCalls, isGenerating]);

  // Send message with auto-create, auto-titling, and AbortController
  const sendMessage = useCallback(
    async (overridePrompt) => {
      const prompt = String(overridePrompt ?? input).trim();
      if (!prompt || isGenerating || isStreaming) return;

      setInput('');
      dispatch(addUserMessageOptimistic(prompt));

      // Create new AbortController
      abortControllerRef.current = new AbortController();

      try {
        const liveCanvasSnapshot =
          typeof window !== 'undefined'
            ? window.__NEWTON_CANVAS_GRAPH__ || JSON.parse(localStorage.getItem('newton_canvas_graph') || 'null')
            : null;

        const data = await chatService.sendMessage({
          chatId: activeChatId || undefined,
          workspaceId,
          message: prompt,
          canvasState: liveCanvasSnapshot,
          signal: abortControllerRef.current.signal,
        });

        // If this was a new chat creation, register it in the sidebar
        if (data.isNewChat || (!activeChatId && data.chatId)) {
          dispatch(
            prependNewChat({
              id: data.chatId,
              title: data.title || prompt.slice(0, 45),
            })
          );
        } else if (data.chatId || activeChatId) {
          dispatch(touchChat(data.chatId || activeChatId));
        }

        if (data.assistantMessage) {
          dispatch(completeStreamingMessage(data.assistantMessage));
        }
      } catch (err) {
        if (err.name === 'CanceledError' || err.message === 'canceled') {
          // User aborted via Stop button
          dispatch(
            markGenerationStopped({
              prompt,
            })
          );
        } else {
          dispatch(setChatError(err.response?.data?.error || err.message || 'Generation failed'));
        }
      } finally {
        abortControllerRef.current = null;
      }
    },
    [dispatch, input, isGenerating, isStreaming, activeChatId, workspaceId]
  );

  // Stop current generation mid-way
  const stopGeneration = useCallback(async () => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }
    if (activeChatId) {
      try {
        await chatService.stopGeneration(activeChatId);
      } catch {
        // ignore error on stop notify
      }
    }
    dispatch(markGenerationStopped({ prompt: input || lastStoppedPrompt }));
  }, [dispatch, activeChatId, input, lastStoppedPrompt]);

  // Resume generation
  const resumeGeneration = useCallback(() => {
    if (lastStoppedPrompt) {
      sendMessage(lastStoppedPrompt);
    }
  }, [lastStoppedPrompt, sendMessage]);

  // Start new conversation
  const startNewChat = useCallback(() => {
    dispatch(startNewChatAction());
  }, [dispatch]);

  // Select chat from history
  const selectChat = useCallback(
    (chatId) => {
      dispatch(selectChatById(chatId));
    },
    [dispatch]
  );

  const clearChat = useCallback(() => {
    dispatch(clearChatThunk(workspaceId));
  }, [dispatch, workspaceId]);

  // Delete chat session with clean cascade and URL reset if active
  const deleteChat = useCallback(
    async (chatId) => {
      if (!chatId) return;
      try {
        await dispatch(deleteChatThunk(chatId)).unwrap();
        if (activeChatId === chatId && typeof window !== 'undefined') {
          const url = new URL(window.location.href);
          if (url.searchParams.has('chatId')) {
            url.searchParams.delete('chatId');
            window.history.replaceState({}, '', url.pathname + (url.searchParams.toString() ? `?${url.searchParams.toString()}` : ''));
          }
        }
      } catch (err) {
        console.error('Failed to delete chat:', err);
      }
    },
    [dispatch, activeChatId]
  );

  return {
    chats,
    activeChatId,
    messages,
    isLoadingMessages,
    streamingText,
    activeToolCalls,
    isStreaming,
    isGenerating,
    isStopped,
    lastStoppedPrompt,
    error,
    connection,
    input,
    setInput,
    bottomRef,
    sendMessage,
    stopGeneration,
    resumeGeneration,
    startNewChat,
    selectChat,
    deleteChat,
    clearChat,
  };
}
