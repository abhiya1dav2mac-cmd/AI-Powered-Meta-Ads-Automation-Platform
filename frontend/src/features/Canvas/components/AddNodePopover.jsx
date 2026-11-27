import React, { useState } from 'react';

const NODE_CHOICES = [
  {
    type: 'ad_channel',
    badge: 'CHANNEL',
    title: 'Ad Channel',
    subtitle: 'Advertising network (Meta Ads, Google,...)',
    icon: '📢',
  },
  {
    type: 'product',
    badge: 'OFFERING',
    title: 'Product',
    subtitle: 'Catalog item, service tier, product landi...',
    icon: '📦',
  },
  {
    type: 'data_warehouse',
    badge: 'STORAGE',
    title: 'Data Warehouse',
    subtitle: 'Cloud analytical storage, BigQuery, or r...',
    icon: '🗄️',
  },
  {
    type: 'marketing_brief',
    badge: 'BRIEF',
    title: 'Marketing Brief',
    subtitle: 'Target audience, value prop, copy angles...',
    icon: '📄',
  },
  {
    type: 'business_unit',
    badge: 'ORG',
    title: 'Business Unit',
    subtitle: 'Core brand entity, region, or subsidiary...',
    icon: '🏢',
  },
];

export default function AddNodePopover({
  sourceNode,
  position,
  onClose,
  onAddChildNode,
}) {
  const [search, setSearch] = useState('');

  if (!sourceNode) return null;

  const filtered = NODE_CHOICES.filter(
    (c) =>
      c.title.toLowerCase().includes(search.toLowerCase()) ||
      c.subtitle.toLowerCase().includes(search.toLowerCase()) ||
      c.badge.toLowerCase().includes(search.toLowerCase())
  );

  const sourceTitle =
    sourceNode.data?.title ||
    sourceNode.data?.unitName ||
    sourceNode.data?.productName ||
    sourceNode.type.replace('_', ' ');

  return (
    <div
      className="newton-add-node-popover"
      onClick={(e) => e.stopPropagation()}
      onMouseDown={(e) => e.stopPropagation()}
      onPointerDown={(e) => e.stopPropagation()}
      onWheel={(e) => e.stopPropagation()}
      onTouchStart={(e) => e.stopPropagation()}
      style={{
        position: 'absolute',
        left: position.x,
        top: position.y,
        width: 320,
        backgroundColor: '#ffffff',
        borderRadius: 16,
        boxShadow: '0 20px 40px rgba(15, 23, 42, 0.16)',
        border: '1px solid #e2e8f0',
        padding: 16,
        zIndex: 1000,
        userSelect: 'none',
      }}
    >
      {/* Header */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          marginBottom: 12,
        }}
      >
        <span style={{ fontSize: 14, fontWeight: 700, color: '#0f172a' }}>
          Add Context Node
        </span>
        <button
          onClick={onClose}
          style={{
            width: 24,
            height: 24,
            borderRadius: 6,
            border: '1px solid #e2e8f0',
            color: '#64748b',
            fontSize: 12,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          ✕
        </button>
      </div>

      {/* Search Input */}
      <div style={{ position: 'relative', marginBottom: 10 }}>
        <input
          type="text"
          placeholder="Search context nodes..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          autoFocus
          style={{
            width: '100%',
            padding: '7px 10px 7px 28px',
            borderRadius: 8,
            border: '1px solid #cbd5e1',
            fontSize: 12,
            backgroundColor: '#ffffff',
            outline: 'none',
          }}
        />
        <span
          style={{
            position: 'absolute',
            left: 8,
            top: '50%',
            transform: 'translateY(-50%)',
            fontSize: 12,
            color: '#94a3b8',
          }}
        >
          🔍
        </span>
      </div>

      {/* Lineage Connecting Indicator */}
      <div
        style={{
          fontSize: 11.5,
          color: '#475569',
          marginBottom: 10,
          display: 'flex',
          alignItems: 'center',
          gap: 5,
        }}
      >
        <span style={{ color: '#2563eb' }}>✨</span>
        <span>
          Connecting from <strong>{sourceTitle}</strong>
        </span>
      </div>

      {/* List of Choice Nodes */}
      <div
        onWheel={(e) => e.stopPropagation()}
        onPointerDown={(e) => e.stopPropagation()}
        onMouseDown={(e) => e.stopPropagation()}
        style={{
          display: 'flex',
          flexDirection: 'column',
          gap: 6,
          maxHeight: 250,
          overflowY: 'auto',
          overscrollBehavior: 'contain',
        }}
      >
        {filtered.map((item) => (
          <div
            key={item.type}
            onClick={() => {
              onAddChildNode?.(sourceNode.id, item.type, item);
              onClose?.();
            }}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 10,
              padding: '8px 10px',
              borderRadius: 10,
              border: '1px solid #f1f5f9',
              cursor: 'pointer',
              transition: 'all 0.15s ease',
            }}
            onMouseEnter={(e) => {
              e.currentTarget.style.backgroundColor = '#f8fafc';
              e.currentTarget.style.borderColor = '#cbd5e1';
            }}
            onMouseLeave={(e) => {
              e.currentTarget.style.backgroundColor = 'transparent';
              e.currentTarget.style.borderColor = '#f1f5f9';
            }}
          >
            {/* Icon in Rounded Box */}
            <div
              style={{
                width: 34,
                height: 34,
                borderRadius: 8,
                border: '1px solid #e2e8f0',
                backgroundColor: '#ffffff',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontSize: 16,
                flexShrink: 0,
              }}
            >
              {item.icon}
            </div>

            {/* Info */}
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <span style={{ fontSize: 12.5, fontWeight: 700, color: '#0f172a' }}>
                  {item.title}
                </span>
                <span
                  style={{
                    fontSize: 9,
                    fontWeight: 700,
                    padding: '1px 5px',
                    borderRadius: 4,
                    backgroundColor: '#f1f5f9',
                    color: '#475569',
                  }}
                >
                  {item.badge}
                </span>
              </div>
              <div
                style={{
                  fontSize: 10.5,
                  color: '#64748b',
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  marginTop: 2,
                }}
              >
                {item.subtitle}
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

