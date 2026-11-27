import React, { useState, useEffect } from 'react';
import { useDispatch, useSelector } from 'react-redux';
import {
  PlusIcon,
  CollapseLeftIcon,
  CollapseRightIcon,
  SearchIcon,
  DocumentIcon,
} from '../../components/icons.jsx';
import {
  fetchChatsList,
  selectChatById,
  deleteChatThunk,
  startNewChat,
} from '../../store/chat.slice.js';

function formatChatDate(timestamp) {
  if (!timestamp) return 'Just now';
  try {
    const d = new Date(timestamp);
    if (isNaN(d.getTime())) return 'Recently';
    const day = String(d.getDate()).padStart(2, '0');
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const year = d.getFullYear();
    return `${day}/${month}/${year}`;
  } catch {
    return 'Recently';
  }
}

export default function ChatsDrawer({
  isCollapsed,
  onToggleCollapse,
  onNewChat,
  onSelectChat,
  activeChatId: propActiveChatId,
  workspaceId = 'default',
}) {
  const dispatch = useDispatch();
  const { chats, activeChatId: storeActiveChatId } = useSelector((state) => state.chat);
  const [search, setSearch] = useState('');

  const currentActiveId = propActiveChatId || storeActiveChatId;

  useEffect(() => {
    dispatch(fetchChatsList(workspaceId));
    try {
      const paramChatId = new URLSearchParams(window.location.search).get('chatId');
      if (paramChatId && !currentActiveId) {
        dispatch(selectChatById(paramChatId));
      }
    } catch {
      // ignore URL parse errors
    }
  }, [dispatch, workspaceId]);

  const handleStartNewChat = () => {
    dispatch(startNewChat());
    if (typeof window !== 'undefined') {
      try {
        const url = new URL(window.location.href);
        if (url.searchParams.has('chatId')) {
          url.searchParams.delete('chatId');
          window.history.replaceState({}, '', url.pathname + (url.searchParams.toString() ? `?${url.searchParams.toString()}` : ''));
        }
      } catch {}
    }
    if (onNewChat) onNewChat();
  };

  const handleSelect = (chat) => {
    const chatId = chat.id || chat._id;
    dispatch(selectChatById(chatId));
    if (typeof window !== 'undefined') {
      try {
        const url = new URL(window.location.href);
        url.searchParams.set('chatId', chatId);
        window.history.replaceState({}, '', url.pathname + `?${url.searchParams.toString()}`);
      } catch {}
    }
    if (onSelectChat) onSelectChat(chat);
  };

  const handleDelete = async (e, chatId) => {
    e.stopPropagation();
    if (window.confirm('Delete this chat session?')) {
      try {
        await dispatch(deleteChatThunk(chatId)).unwrap();
        // If the deleted chat was currently open, clean URL params immediately
        if (currentActiveId === chatId && typeof window !== 'undefined') {
          try {
            const url = new URL(window.location.href);
            if (url.searchParams.has('chatId')) {
              url.searchParams.delete('chatId');
              window.history.replaceState({}, '', url.pathname + (url.searchParams.toString() ? `?${url.searchParams.toString()}` : ''));
            }
          } catch {}
        }
      } catch (err) {
        console.error('Failed to delete chat:', err);
      }
    }
  };

  const filteredChats = (chats || []).filter((c) =>
    (c.title || 'Untitled Chat').toLowerCase().includes(search.toLowerCase())
  );

  return (
    <>
      <aside className={`newton-chats-sidebar ${isCollapsed ? 'collapsed' : ''}`}>
        <div className="newton-chats-sidebar-content">
          {/* Header */}
          <div className="newton-chats-header">
            <span className="newton-chats-title">Chats</span>
            <div className="newton-chats-actions">
              <button
                className="newton-icon-btn primary"
                title="New Chat"
                aria-label="New Chat"
                onClick={handleStartNewChat}
              >
                <PlusIcon size={14} />
              </button>
              <button
                className="newton-icon-btn"
                title="Collapse Chats Sidebar"
                aria-label="Collapse Chats Sidebar"
                onClick={onToggleCollapse}
              >
                <CollapseLeftIcon size={14} />
              </button>
            </div>
          </div>

          {/* Search Bar */}
          <div className="newton-search-box">
            <span className="newton-search-icon">
              <SearchIcon size={14} />
            </span>
            <input
              type="text"
              className="newton-search-input"
              placeholder="Search chats..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>

          {/* Chat History List */}
          <div className="newton-chats-list">
            {filteredChats.length === 0 ? (
              <div style={{ padding: '24px 16px', textAlign: 'center', color: '#94a3b8', fontSize: 12 }}>
                {search ? 'No matching chats found' : 'No previous chats. Start a new conversation!'}
              </div>
            ) : (
              filteredChats.map((chat) => {
                const chatId = chat.id || chat._id;
                const isActive = currentActiveId === chatId;
                return (
                  <div
                    key={chatId}
                    className={`newton-chat-item ${isActive ? 'active' : ''}`}
                    onClick={() => handleSelect(chat)}
                    style={{ position: 'relative', display: 'flex', alignItems: 'center' }}
                  >
                    <span className="newton-chat-item-icon">
                      <DocumentIcon size={15} />
                    </span>
                    <div className="newton-chat-item-content" style={{ flex: 1, minWidth: 0, paddingRight: 20 }}>
                      <div
                        className="newton-chat-item-title"
                        style={{
                          whiteSpace: 'nowrap',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                        }}
                        title={chat.title}
                      >
                        {chat.title || 'New Conversation'}
                      </div>
                      <div className="newton-chat-item-date">{formatChatDate(chat.updatedAt || chat.createdAt)}</div>
                    </div>

                    <button
                      onClick={(e) => handleDelete(e, chatId)}
                      title="Delete Chat"
                      style={{
                        position: 'absolute',
                        right: 8,
                        background: 'none',
                        border: 'none',
                        color: '#94a3b8',
                        cursor: 'pointer',
                        fontSize: 12,
                        opacity: 0.6,
                        padding: 4,
                      }}
                      onMouseEnter={(e) => {
                        e.currentTarget.style.color = '#ef4444';
                        e.currentTarget.style.opacity = '1';
                      }}
                      onMouseLeave={(e) => {
                        e.currentTarget.style.color = '#94a3b8';
                        e.currentTarget.style.opacity = '0.6';
                      }}
                    >
                      ×
                    </button>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </aside>

      {/* Reopen trigger docked at top-left of the main area when sidebar is collapsed */}
      {isCollapsed && (
        <div className="newton-chats-collapsed-trigger">
          <button
            className="newton-icon-btn"
            title="Expand Chats Sidebar"
            aria-label="Expand Chats Sidebar"
            onClick={onToggleCollapse}
          >
            <CollapseRightIcon size={14} />
          </button>
        </div>
      )}
    </>
  );
}
