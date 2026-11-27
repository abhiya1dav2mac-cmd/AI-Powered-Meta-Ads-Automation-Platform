import React from 'react';
import {
  NewtonLogo,
  AiAgentIcon,
  ChannelsIcon,
  AiContextIcon,
  CollapseLeftIcon,
} from '../../components/icons.jsx';

export default function SidebarNav({ activeTab, onSelectTab }) {
  return (
    <aside className="newton-nav-sidebar">
      <div>
        {/* Brand Header */}
        <div className="newton-brand-row">
          <div className="newton-brand-info">
            <div className="newton-brand-icon">
              <NewtonLogo size={32} />
            </div>
            <div>
              <div className="newton-brand-title">Newton</div>
              <div className="newton-brand-sub">AI Marketing</div>
            </div>
          </div>
          <button className="newton-icon-btn" title="Collapse Menu" style={{ width: 22, height: 22 }}>
            <CollapseLeftIcon size={12} />
          </button>
        </div>

        {/* Navigation Items: AI Agent, Channels, AI Context */}
        <nav className="newton-nav-list">
          <button
            className={`newton-nav-item ${activeTab === 'agent' ? 'active' : ''}`}
            onClick={() => onSelectTab('agent')}
          >
            <AiAgentIcon size={18} />
            <span>AI Agent</span>
          </button>

          <button
            className={`newton-nav-item ${activeTab === 'channels' ? 'active' : ''}`}
            onClick={() => onSelectTab('channels')}
          >
            <ChannelsIcon size={18} />
            <span>Channels</span>
          </button>

          <button
            className={`newton-nav-item ${activeTab === 'canvas' ? 'active' : ''}`}
            onClick={() => onSelectTab('canvas')}
          >
            <AiContextIcon size={18} />
            <span>AI Context</span>
          </button>
        </nav>
      </div>
    </aside>
  );
}

