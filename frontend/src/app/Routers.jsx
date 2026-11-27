import React, { useState, useEffect } from 'react';
import SidebarNav from '../features/Layout/SidebarNav.jsx';
import ChatsDrawer from '../features/Layout/ChatsDrawer.jsx';
import AgentChatStage from '../features/Chat/pages/AgentChatStage.jsx';
import ChannelsStage from '../features/McpChannel/pages/ChannelsStage.jsx';
import CanvasStage from '../features/Canvas/pages/CanvasStage.jsx';
import { useDispatch, useSelector } from 'react-redux';
import { startNewChat, selectChatById } from '../store/chat.slice.js';
import { fetchMcpStatus } from '../store/mcp.slice.js';

export default function Routers() {
  const dispatch = useDispatch();
  const { activeChatId } = useSelector((state) => state.chat);

  // Read initial tab from URL query params (e.g. ?tab=channels or ?tab=canvas)
  const getInitialTab = () => {
    try {
      const params = new URLSearchParams(window.location.search);
      const tab = params.get('tab');
      if (tab === 'channels') return 'channels';
      if (tab === 'canvas' || tab === 'context') return 'canvas';
    } catch {
      // fallback
    }
    return 'agent';
  };

  const [activeTab, setActiveTab] = useState(getInitialTab);
  const [isChatsCollapsed, setIsChatsCollapsed] = useState(false);

  useEffect(() => {
    const handleOAuthResult = (event) => {
      if (event.data?.type === 'META_MCP_OAUTH_RESULT') {
        setActiveTab('channels');
        dispatch(fetchMcpStatus('default'));
      }
    };
    window.addEventListener('message', handleOAuthResult);
    return () => window.removeEventListener('message', handleOAuthResult);
  }, [dispatch]);

  const handleNewChat = () => {
    dispatch(startNewChat());
    setActiveTab('agent');
  };

  const handleSelectChat = (chat) => {
    setActiveTab('agent');
  };

  return (
    <div className="newton-layout">
      {/* 1. Leftmost Navigation Sidebar (AI Agent, Channels, AI Context) */}
      <SidebarNav
        activeTab={activeTab}
        onSelectTab={(tab) => setActiveTab(tab)}
      />

      {/* 2. Second Column: Chats History Drawer (Shown in AI Agent view) */}
      {activeTab === 'agent' && (
        <ChatsDrawer
          isCollapsed={isChatsCollapsed}
          onToggleCollapse={() => setIsChatsCollapsed(!isChatsCollapsed)}
          onNewChat={handleNewChat}
          onSelectChat={handleSelectChat}
          activeChatId={activeChatId}
        />
      )}

      {/* 3. Main Stage Content */}
      {activeTab === 'agent' && (
        <AgentChatStage
          onNavigateToChannels={() => setActiveTab('channels')}
          isSidebarCollapsed={isChatsCollapsed}
          onToggleSidebar={() => setIsChatsCollapsed(!isChatsCollapsed)}
          onNewChat={handleNewChat}
        />
      )}
      {activeTab === 'channels' && (
        <ChannelsStage onBackToChat={() => setActiveTab('agent')} />
      )}
      {activeTab === 'canvas' && (
        <CanvasStage onNavigateToChannels={() => setActiveTab('channels')} />
      )}
    </div>
  );
}
