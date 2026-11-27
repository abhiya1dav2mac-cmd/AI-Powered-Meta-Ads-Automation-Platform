import React, { useEffect } from 'react';
import { useDispatch } from 'react-redux';
import Routers from './Routers.jsx';
import { fetchMcpStatus, setConnectionFromSocket } from '../store/mcp.slice.js';
import {
  fetchChatHistory,
  appendStreamDelta,
  upsertActiveToolCall,
  completeStreamingMessage,
  setChatError,
} from '../store/chat.slice.js';
import { getChatSocket } from '../features/Chat/service/chat.service.js';
export default function App() {
  const dispatch = useDispatch();
  const workspaceId = 'default';

  useEffect(() => {
    dispatch(fetchMcpStatus(workspaceId));
    dispatch(fetchChatHistory(workspaceId));

    const socket = getChatSocket(workspaceId);

    socket.on('mcp:status_updated', (conn) => {
      dispatch(setConnectionFromSocket(conn));
    });

    socket.on('chat:stream_delta', ({ delta }) => {
      dispatch(appendStreamDelta(delta));
    });

    socket.on('chat:tool_start', ({ toolCall }) => {
      dispatch(upsertActiveToolCall(toolCall));
    });

    socket.on('chat:tool_result', ({ toolCall }) => {
      dispatch(upsertActiveToolCall(toolCall));
    });

    socket.on('chat:message_complete', ({ message }) => {
      dispatch(completeStreamingMessage(message));
    });

    socket.on('chat:error', ({ error }) => {
      dispatch(setChatError(error));
    });

    return () => {
      socket.off('mcp:status_updated');
      socket.off('chat:stream_delta');
      socket.off('chat:tool_start');
      socket.off('chat:tool_result');
      socket.off('chat:message_complete');
      socket.off('chat:error');
    };
  }, [dispatch, workspaceId]);

  return <Routers />;
}