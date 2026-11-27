import React, { useState } from 'react';
import {
  META_PERFORMANCE_GOAL_MAP,
  resolvePerformanceGoalKey,
  resolveAttributionBadge,
} from '../config/metaPerformanceGoals.config.js';

export default function CanvasNodeCard({
  node,
  isSelected = false,
  isMultiSelected = false,
  isCollapsed = false,
  collapsedChildCount = 0,
  onToggleCollapse,
  onSelectNode,
  onDeleteNode,
  onOpenAddNode,
  onDragStart,
  onReconnectMeta,
  mcpStatus,
}) {
  const [isHoveringPlus, setIsHoveringPlus] = useState(false);
  const data = node.data || {};

  // Resolve Badge and Colors
  const getBadgeInfo = () => {
    switch (node.type) {
      case 'start_context':
        return { label: 'START CONTEXT', dotColor: '#10b981', icon: '👤', color: '#64748b' };
      case 'business_unit':
        return { label: 'ORG', dotColor: '#10b981', icon: '🏢', color: '#3b82f6' };
      case 'ad_channel':
        return { label: 'CHANNEL', dotColor: '#10b981', icon: '📢', color: '#ec4899' };
      case 'marketing_brief':
        return { label: 'BRIEF', dotColor: '#10b981', icon: '📄', color: '#8b5cf6' };
      case 'product':
        return { label: 'OFFERING', dotColor: '#10b981', icon: '📦', color: '#f59e0b' };
      case 'data_warehouse':
        return { label: 'STORAGE', dotColor: '#10b981', icon: '🗄️', color: '#10b981' };
      default:
        return { label: 'NODE', dotColor: '#10b981', icon: '🔹', color: '#64748b' };
    }
  };

  const badgeInfo = getBadgeInfo();

  let displayTitle = data.label || data.title || 'Node';
  if (node.type === 'ad_channel') {
    const accName = data.account_name || (data.accountName ? data.accountName.replace(/\s*\([^)]*\)$/, '').trim() : null);
    displayTitle = accName && accName !== 'New Channel' ? `Meta Ads: ${accName}` : data.label || data.title || 'Meta Ads Channel';
  } else if (node.type === 'business_unit') {
    displayTitle = data.unitName || data.unit_name || data.title || 'Business Unit';
  } else if (node.type === 'product') {
    const productsList = Array.isArray(data.products) && data.products.length > 0 ? data.products : null;
    if (productsList) {
      if (productsList.length === 1) {
        displayTitle = productsList[0].product_name || productsList[0].productName || data.title || 'Product Offering';
      } else {
        const first = productsList[0].product_name || productsList[0].productName || 'Product 1';
        displayTitle = `${first} (+${productsList.length - 1} more)`;
      }
    } else {
      displayTitle = data.productName || data.product_name || data.title || 'Product Offering';
    }
  } else if (node.type === 'data_warehouse') {
    const hasSheets = Array.isArray(data.sheets) && data.sheets.length > 0;
    displayTitle =
      data.title ||
      data.label ||
      (hasSheets && data.sheets[0].sheetName ? `Storage: ${data.sheets[0].sheetName}` : 'Data Warehouse (No Source Connected)');
  }

  const channelPerfKey = node.type === 'ad_channel' ? (data.performance_goal_key || resolvePerformanceGoalKey(data)) : null;
  const channelGoalDef = channelPerfKey ? (META_PERFORMANCE_GOAL_MAP[channelPerfKey] || META_PERFORMANCE_GOAL_MAP.WEBSITE_CONVERSIONS) : null;
  const channelConvLoc = channelGoalDef ? (data.conversion_location || data.destination_type || channelGoalDef.default_conversion_location) : null;
  const channelCampObj = channelGoalDef ? (data.campaign_objective || channelGoalDef.campaign_objective) : null;

  const displaySubtitle =
    node.type === 'ad_channel'
      ? data.ad_account_id || data.adAccountId
        ? `[${channelCampObj}] ${data.ad_account_id || data.adAccountId} • ${data.currency || 'INR'}`
        : `[${channelCampObj}] ${data.subtitle || 'Meta Ads Account'}`
      : node.type === 'data_warehouse'
      ? Array.isArray(data.sheets) && data.sheets.length > 0
        ? `${data.sheets.reduce((acc, s) => acc + (s.tabs?.length || 0), 0)} tabs • ${data.sheets.length} sheet(s)`
        : data.subtitle || 'No source connected'
      : node.type === 'product'
      ? Array.isArray(data.products) && data.products.length > 0
        ? `${data.products.length} Product${data.products.length > 1 ? 's' : ''} Configured`
        : data.subtitle || data.categoryFormat || data.category_format || 'Product Offering'
      : data.subtitle || data.branchType || data.category || 'Configuration';

  const hasMcpError = Boolean(mcpStatus?.error || mcpStatus?.status === 'error');
  const isChannel401 =
    node.type === 'ad_channel' &&
    mcpStatus &&
    !mcpStatus.connected &&
    hasMcpError;
  const isChannelDisconnected =
    node.type === 'ad_channel' &&
    mcpStatus &&
    !mcpStatus.connected &&
    !hasMcpError;

  const isHighlighted = isSelected || isMultiSelected;

  return (
    <div
      onContextMenu={(e) => e.preventDefault()}
      onMouseDown={(e) => {
        if (e.button === 0 && !e.target.closest('button') && !e.target.closest('input')) {
          onDragStart?.(e, node.id);
        }
      }}
      onClick={(e) => onSelectNode?.(node, e)}
      style={{
        width: 240,
        backgroundColor: '#ffffff',
        borderRadius: 14,
        border: isHighlighted
          ? '2px solid #2563eb'
          : isChannel401
          ? '1.5px solid #fecaca'
          : '1px solid #e2e8f0',
        boxShadow: isHighlighted
          ? '0 0 0 3px rgba(37, 99, 235, 0.25), 0 10px 25px -5px rgba(37, 99, 235, 0.18)'
          : '0 4px 14px rgba(15, 23, 42, 0.04)',
        padding: '10px 12px 14px 12px',
        position: 'relative',
        userSelect: 'none',
        cursor: 'grab',
        transition: 'all 0.15s ease',
      }}
    >
      {/* Top Header Row */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          marginBottom: 8,
        }}
      >
        {/* Category Badge with Green Dot */}
        <span
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 5,
            padding: '2px 8px',
            borderRadius: 6,
            border: '1px solid #e2e8f0',
            backgroundColor: '#ffffff',
            fontSize: 9.5,
            fontWeight: 700,
            color: '#334155',
            letterSpacing: '0.04em',
          }}
        >
          <span
            style={{
              width: 5,
              height: 5,
              borderRadius: '50%',
              backgroundColor: isChannel401 ? '#dc2626' : badgeInfo.dotColor,
            }}
          />
          {data.badge || badgeInfo.label}
        </span>

        {/* Business Unit Collapse/Expand Pill */}
        {node.type === 'business_unit' && collapsedChildCount > 0 && (
          <button
            onClick={(e) => {
              e.stopPropagation();
              onToggleCollapse?.(node.id);
            }}
            style={{
              padding: '2px 7px',
              borderRadius: 6,
              border: '1px solid #dbeafe',
              backgroundColor: isCollapsed ? '#eff6ff' : '#f8fafc',
              color: isCollapsed ? '#2563eb' : '#64748b',
              fontSize: 9.5,
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            {isCollapsed ? `▶ Expand (${collapsedChildCount})` : `▼ Collapse (${collapsedChildCount})`}
          </button>
        )}

        {/* Top Right Actions: Delete & Move Handle */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <button
            onClick={(e) => {
              e.stopPropagation();
              onDeleteNode?.(node.id);
            }}
            title="Delete Node"
            style={{
              color: '#94a3b8',
              fontSize: 12,
              padding: 2,
              lineHeight: 1,
              border: 'none',
              backgroundColor: 'transparent',
              cursor: 'pointer',
              transition: 'color 0.15s',
            }}
            onMouseEnter={(e) => (e.currentTarget.style.color = '#ef4444')}
            onMouseLeave={(e) => (e.currentTarget.style.color = '#94a3b8')}
          >
            🗑
          </button>

          <span
            onMouseDown={(e) => onDragStart?.(e, node.id)}
            title="Drag to Reposition"
            style={{
              color: '#94a3b8',
              fontSize: 12,
              cursor: 'move',
              lineHeight: 1,
            }}
          >
            ✢
          </span>
        </div>
      </div>

      {/* Node Content Row */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
        {/* Icon in Rounded Box */}
        <div
          style={{
            width: 36,
            height: 36,
            borderRadius: 10,
            border: '1px solid #e2e8f0',
            backgroundColor: '#f8fafc',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontSize: 16,
            flexShrink: 0,
          }}
        >
          {badgeInfo.icon}
        </div>

        {/* Title and Subtitle */}
        <div style={{ flex: 1, minWidth: 0 }}>
          <div
            style={{
              fontSize: 12.5,
              fontWeight: 700,
              color: '#0f172a',
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              lineHeight: 1.3,
            }}
          >
            {displayTitle}
          </div>
          <div
            style={{
              fontSize: 10.5,
              color: '#64748b',
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              marginTop: 2,
              display: 'flex',
              alignItems: 'center',
              gap: 4,
            }}
          >
            {node.type === 'ad_channel' && (
              <span style={{ color: isChannel401 ? '#dc2626' : '#10b981', fontWeight: 600 }}>•</span>
            )}
            {node.type === 'data_warehouse' && (
              <span style={{ color: '#16a34a', fontSize: 10 }}>📊</span>
            )}
            <span>{displaySubtitle}</span>
          </div>
        </div>
      </div>

      {/* Product Node: Web & Mobile Platform Badges & Products Count */}
      {node.type === 'product' && (() => {
        const productsList = Array.isArray(data.products) && data.products.length > 0 ? data.products : [data];
        const hasWeb = productsList.some((p) => p.is_web_enabled !== undefined ? Boolean(p.is_web_enabled) : (p.isWebEnabled !== undefined ? Boolean(p.isWebEnabled) : true));
        const hasMobile = productsList.some((p) => p.is_mobile_enabled !== undefined ? Boolean(p.is_mobile_enabled) : Boolean(p.isMobileEnabled));

        return (
          <div style={{ display: 'flex', gap: 5, marginTop: 8, flexWrap: 'wrap' }}>
            <span
              style={{
                fontSize: 9.5,
                fontWeight: 700,
                padding: '2px 6px',
                borderRadius: 4,
                backgroundColor: '#f1f5f9',
                color: '#334155',
                border: '1px solid #cbd5e1',
                display: 'inline-flex',
                alignItems: 'center',
                gap: 3,
              }}
            >
              📦 {productsList.length} Product{productsList.length > 1 ? 's' : ''}
            </span>
            {hasWeb && (
              <span
                style={{
                  fontSize: 9.5,
                  fontWeight: 700,
                  padding: '2px 6px',
                  borderRadius: 4,
                  backgroundColor: '#eff6ff',
                  color: '#2563eb',
                  border: '1px solid #bfdbfe',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 3,
                }}
              >
                🌐 Web
              </span>
            )}
            {hasMobile && (
              <span
                style={{
                  fontSize: 9.5,
                  fontWeight: 700,
                  padding: '2px 6px',
                  borderRadius: 4,
                  backgroundColor: '#f5f3ff',
                  color: '#7c3aed',
                  border: '1px solid #ddd6fe',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 3,
                }}
              >
                📱 Mobile
              </span>
            )}
          </div>
        );
      })()}

      {/* Business Unit Node: Global App Stores Configured Badge */}
      {node.type === 'business_unit' && Boolean(data.global_ios_app_store_url || data.global_android_play_store_url || data.app_store_url || data.play_store_url) && (
        <div style={{ display: 'flex', gap: 5, marginTop: 8, flexWrap: 'wrap' }}>
          <span
            style={{
              fontSize: 9.5,
              fontWeight: 700,
              padding: '2px 6px',
              borderRadius: 4,
              backgroundColor: '#f0fdf4',
              color: '#15803d',
              border: '1px solid #bbf7d0',
              display: 'inline-flex',
              alignItems: 'center',
              gap: 3,
            }}
          >
            📱 Mobile Stores Active
          </span>
        </div>
      )}

      {/* Ad Channel Node: Selected Account Badge & Active Funnels Summary */}
      {node.type === 'ad_channel' && (
        <div style={{ marginTop: 8, display: 'flex', flexDirection: 'column', gap: 5 }}>
          {/* Active Account Pill */}
          <div
            style={{
              fontSize: 10,
              fontWeight: 600,
              padding: '3px 7px',
              borderRadius: 6,
              backgroundColor: '#ecfdf5',
              color: '#047857',
              border: '1px solid #a7f3d0',
              display: 'flex',
              alignItems: 'center',
              gap: 4,
              overflow: 'hidden',
              textOverflow: 'ellipsis',
              whiteSpace: 'nowrap',
            }}
            title={`${data.account_name || 'Account'} (${data.ad_account_id || data.adAccountId || 'No ID'} • ${data.currency || 'INR'})`}
          >
            <span style={{ fontSize: 8 }}>🟢</span>
            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
              {data.account_name || 'Meta Account'} ({data.ad_account_id || data.adAccountId || 'act_xxxx'} • {data.currency || 'INR'})
            </span>
          </div>

          {/* Live ODAX Status Pill */}
          {channelGoalDef && (
            <div
              style={{
                fontSize: 9.5,
                fontWeight: 600,
                padding: '3px 6px',
                borderRadius: 5,
                backgroundColor: '#f0fdf4',
                color: '#166534',
                border: '1px solid #bbf7d0',
                display: 'flex',
                alignItems: 'center',
                gap: 4,
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
              }}
              title={`🎯 ${channelGoalDef.label} → ${channelConvLoc}`}
            >
              <span>🎯</span>
              <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {channelGoalDef.label} → {channelConvLoc}
              </span>
            </div>
          )}

          {/* Active Attribution Window Badge */}
          <div
            style={{
              fontSize: 9.5,
              fontWeight: 700,
              padding: '2.5px 6px',
              borderRadius: 5,
              backgroundColor: '#f5f3ff',
              color: '#6d28d9',
              border: '1px solid #ddd6fe',
              display: 'inline-flex',
              alignItems: 'center',
              gap: 4,
              width: 'fit-content',
            }}
            title={`Attribution Window: ${data.attributionSetting || data.attribution_setting || '7d_click_1d_view'}`}
          >
            <span>{resolveAttributionBadge(data.attributionSetting || data.attribution_setting)}</span>
          </div>

          {/* Active Funnel Stages Summary Pill */}
          {((data.funnels && data.funnels.length > 0) || (data.funnel_stages && data.funnel_stages.length > 0)) && (
            <div
              style={{
                fontSize: 9.5,
                fontWeight: 600,
                padding: '2px 6px',
                borderRadius: 5,
                backgroundColor: '#eff6ff',
                color: '#1d4ed8',
                border: '1px solid #bfdbfe',
                display: 'flex',
                alignItems: 'center',
                gap: 4,
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
              }}
            >
              <span>⚡</span>
              <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {(data.funnels || data.funnel_stages).length} Active Funnel Stage{(data.funnels || data.funnel_stages).length > 1 ? 's' : ''} (
                {(data.funnels || data.funnel_stages).map((s) => s.auto_detected_stage || s.classifiedStage || s.stage_type || 'BoFU').join(', ')})
              </span>
            </div>
          )}
        </div>
      )}

      {/* HTTP 401 Reconnect Alert Trigger for ad_channel */}
      {isChannel401 && (
        <div
          style={{
            marginTop: 8,
            padding: '6px 8px',
            borderRadius: 6,
            backgroundColor: '#fef2f2',
            border: '1px solid #fecaca',
            fontSize: 10,
            color: '#dc2626',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <span>HTTP 401: Scope needed</span>
          <button
            onClick={(e) => {
              e.stopPropagation();
              onReconnectMeta?.();
            }}
            style={{
              padding: '2px 6px',
              borderRadius: 4,
              border: 'none',
              backgroundColor: '#dc2626',
              color: '#ffffff',
              fontSize: 9.5,
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            Reconnect
          </button>
        </div>
      )}

      {/* Disconnected State for ad_channel */}
      {isChannelDisconnected && (
        <div
          style={{
            marginTop: 8,
            padding: '5px 8px',
            borderRadius: 6,
            backgroundColor: '#f8fafc',
            border: '1px solid #e2e8f0',
            fontSize: 9.5,
            color: '#64748b',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <span>Meta Not Connected</span>
          <button
            onClick={(e) => {
              e.stopPropagation();
              onReconnectMeta?.();
            }}
            style={{
              padding: '2px 6px',
              borderRadius: 4,
              border: '1px solid #cbd5e1',
              backgroundColor: '#ffffff',
              color: '#2563eb',
              fontSize: 9.5,
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            Connect
          </button>
        </div>
      )}

      {/* Bottom Center Circular "+" Button & Tooltip (Image 1) */}
      <div
        style={{
          position: 'absolute',
          bottom: -11,
          left: '50%',
          transform: 'translateX(-50%)',
          zIndex: 10,
        }}
        onMouseEnter={() => setIsHoveringPlus(true)}
        onMouseLeave={() => setIsHoveringPlus(false)}
      >
        <button
          onClick={(e) => {
            e.stopPropagation();
            onOpenAddNode?.(node, e);
          }}
          style={{
            width: 22,
            height: 22,
            borderRadius: '50%',
            backgroundColor: '#0f172a',
            color: '#ffffff',
            border: '2px solid #ffffff',
            boxShadow: '0 2px 8px rgba(37, 99, 235, 0.35)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontSize: 14,
            fontWeight: 700,
            cursor: 'pointer',
            transition: 'transform 0.15s, background-color 0.15s',
          }}
          onMouseDown={(e) => e.stopPropagation()}
        >
          +
        </button>

        {/* Hover Tooltip (Image 1) */}
        {isHoveringPlus && (
          <div
            style={{
              position: 'absolute',
              top: '50%',
              left: 30,
              transform: 'translateY(-50%)',
              backgroundColor: '#334155',
              color: '#ffffff',
              fontSize: 11,
              fontWeight: 500,
              padding: '5px 10px',
              borderRadius: 6,
              whiteSpace: 'nowrap',
              boxShadow: '0 4px 12px rgba(0,0,0,0.15)',
              pointerEvents: 'none',
              zIndex: 30,
            }}
          >
            Add next node to workflow
          </div>
        )}
      </div>
    </div>
  );
}
