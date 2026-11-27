import React, { useState } from 'react';
import { MetaLogo } from '../../../components/icons.jsx';
import {
  META_PERFORMANCE_GOAL_MAP,
  resolvePerformanceGoalKey,
  resolveAttributionBadge,
} from '../config/metaPerformanceGoals.config.js';

export default function AdChannelNode({
  node,
  colorHex = '#2563eb',
  onUpdateData,
  onDeleteNode,
  onStartConnect,
  onGenerateVariations,
  onDeployToMeta,
  onReconnectMeta,
}) {
  const data = node.data || {};
  const funnels = data.funnels || [];
  const activeFunnel = funnels[0] || {};

  const perfGoalKey = data.performance_goal_key || resolvePerformanceGoalKey(data);
  const goalDef = META_PERFORMANCE_GOAL_MAP[perfGoalKey] || META_PERFORMANCE_GOAL_MAP.WEBSITE_CONVERSIONS;
  const convLocation = data.conversion_location || data.destination_type || goalDef.default_conversion_location;
  const campObjective = data.campaign_objective || goalDef.campaign_objective;

  const [promptText, setPromptText] = useState(activeFunnel.rawPrompt || '');
  const [isGenerating, setIsGenerating] = useState(false);
  const [isDeploying, setIsDeploying] = useState(false);
  const [authError401, setAuthError401] = useState(false);

  const handlePromptChange = (val) => {
    setPromptText(val);
    const updatedFunnels = [...funnels];
    updatedFunnels[0] = {
      ...activeFunnel,
      rawPrompt: val,
    };
    onUpdateData?.(node.id, {
      ...data,
      funnels: updatedFunnels,
    });
  };

  const handleAccountChange = (val) => {
    onUpdateData?.(node.id, {
      ...data,
      adAccountId: val,
    });
  };

  const triggerGenerate = async () => {
    setIsGenerating(true);
    setAuthError401(false);
    try {
      await onGenerateVariations?.(node.id, promptText);
    } catch (err) {
      if (err.response?.status === 401 || err.message?.includes('401')) {
        setAuthError401(true);
      }
    } finally {
      setIsGenerating(false);
    }
  };

  const triggerDeploy = async () => {
    setIsDeploying(true);
    setAuthError401(false);
    try {
      const res = await onDeployToMeta?.(node.id, data.adAccountId, activeFunnel);
      if (res?.status === 401 || res?.errorCode === 'OAUTH_UNAUTHORIZED') {
        setAuthError401(true);
      }
    } catch (err) {
      if (err.response?.status === 401 || err.message?.includes('401')) {
        setAuthError401(true);
      }
    } finally {
      setIsDeploying(false);
    }
  };

  return (
    <div
      style={{
        width: 360,
        backgroundColor: '#ffffff',
        borderRadius: 14,
        border: '1px solid #e2e8f0',
        borderTop: `4px solid ${colorHex}`,
        boxShadow: '0 8px 24px rgba(15, 23, 42, 0.08)',
        userSelect: 'none',
        position: 'relative',
      }}
    >
      {/* Header */}
      <div
        style={{
          padding: '10px 14px',
          borderBottom: '1px solid #f1f5f9',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <div
            style={{
              width: 28,
              height: 28,
              borderRadius: 8,
              backgroundColor: '#eff6ff',
              border: '1px solid #bfdbfe',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <MetaLogo size={18} />
          </div>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <span style={{ fontSize: 13, fontWeight: 700, color: '#0f172a' }}>
                Meta Ad Channel
              </span>
              <span
                style={{
                  fontSize: 9.5,
                  padding: '1px 5px',
                  borderRadius: 4,
                  backgroundColor: '#eff6ff',
                  color: '#1d4ed8',
                  fontWeight: 700,
                  border: '1px solid #bfdbfe',
                }}
              >
                [{campObjective}]
              </span>
            </div>
            <div style={{ fontSize: 10.5, color: '#64748b' }}>
              Multi-Account • MCP Engine
            </div>
          </div>
        </div>

        <button
          onClick={() => onDeleteNode?.(node.id)}
          style={{ width: 18, height: 18, borderRadius: 4, color: '#94a3b8', fontSize: 11 }}
        >
          ✕
        </button>
      </div>

      {/* Live ODAX v21.0 Performance Goal Status Pill */}
      <div style={{ padding: '6px 12px', borderBottom: '1px solid #f1f5f9', backgroundColor: '#f0fdf4' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 4 }}>
          <span style={{ fontSize: 10.5, fontWeight: 700, color: '#166534', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            🎯 {goalDef.label} → {convLocation}
          </span>
          <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
            <span
              style={{
                fontSize: 9,
                fontWeight: 700,
                padding: '1px 5px',
                borderRadius: 4,
                backgroundColor: '#ede9fe',
                color: '#6d28d9',
                border: '1px solid #ddd6fe',
                whiteSpace: 'nowrap',
              }}
            >
              {resolveAttributionBadge(data.attributionSetting || data.attribution_setting)}
            </span>
            {goalDef.requires_pixel_or_event && (data.custom_event_type || goalDef.default_custom_event_type) && (
              <span
                style={{
                  fontSize: 9,
                  fontWeight: 700,
                  padding: '1px 5px',
                  borderRadius: 4,
                  backgroundColor: '#dcfce7',
                  color: '#15803d',
                  border: '1px solid #86efac',
                  whiteSpace: 'nowrap',
                }}
              >
                {data.custom_event_type || goalDef.default_custom_event_type}
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Account Specs & Token Validation Badge */}
      <div style={{ padding: '8px 12px', borderBottom: '1px solid #f1f5f9', backgroundColor: '#f8fafc' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <label style={{ fontSize: 10.5, fontWeight: 600, color: '#475569' }}>
            Meta Ad Account:
          </label>
          <span
            style={{
              fontSize: 10,
              padding: '1px 6px',
              borderRadius: 999,
              backgroundColor: authError401 ? '#fef2f2' : '#ecfdf5',
              color: authError401 ? '#dc2626' : '#059669',
              fontWeight: 600,
            }}
          >
            {authError401 ? '✕ 401 Unauthorized' : '✓ Scopes: ads_read, ads_management'}
          </span>
        </div>

        <input
          type="text"
          value={data.adAccountId || 'act_1161306233741303'}
          onChange={(e) => handleAccountChange(e.target.value)}
          placeholder="act_0000000000"
          style={{
            width: '100%',
            marginTop: 4,
            padding: '4px 8px',
            borderRadius: 6,
            border: '1px solid #cbd5e1',
            fontSize: 11.5,
            backgroundColor: '#ffffff',
          }}
        />

        {/* 401 One-Click Reconnect Trigger */}
        {authError401 && (
          <div
            style={{
              marginTop: 6,
              padding: '6px 8px',
              borderRadius: 6,
              backgroundColor: '#fef2f2',
              border: '1px solid #fecaca',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
            }}
          >
            <span style={{ fontSize: 10.5, color: '#dc2626' }}>
              Session expired. Check ads_management.
            </span>
            <button
              onClick={() => onReconnectMeta?.()}
              style={{
                fontSize: 10.5,
                fontWeight: 600,
                color: '#2563eb',
                backgroundColor: '#ffffff',
                padding: '2px 6px',
                borderRadius: 4,
                border: '1px solid #bfdbfe',
              }}
            >
              Reconnect
            </button>
          </div>
        )}
      </div>

      {/* Dynamic Funnel Card */}
      <div style={{ padding: 12, display: 'flex', flexDirection: 'column', gap: 8 }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <span style={{ fontSize: 11.5, fontWeight: 700, color: '#0f172a' }}>
            🎯 Intent-Driven Funnel Card
          </span>
          <span
            style={{
              fontSize: 10.5,
              fontWeight: 700,
              padding: '2px 8px',
              borderRadius: 999,
              backgroundColor:
                activeFunnel.classifiedStage === 'BoFU'
                  ? '#fef2f2'
                  : activeFunnel.classifiedStage === 'MoFU'
                  ? '#eff6ff'
                  : '#f0fdf4',
              color:
                activeFunnel.classifiedStage === 'BoFU'
                  ? '#dc2626'
                  : activeFunnel.classifiedStage === 'MoFU'
                  ? '#2563eb'
                  : '#16a34a',
              border: '1px solid #e2e8f0',
            }}
          >
            {activeFunnel.classifiedStage || 'Auto-Routing'}
          </span>
        </div>

        {/* Free-form text input box */}
        <textarea
          rows={3}
          placeholder="Write raw campaign thoughts, offers or instructions... (e.g. Diwali special flat 50% off on winter jackets, ends tonight)"
          value={promptText}
          onChange={(e) => handlePromptChange(e.target.value)}
          style={{
            width: '100%',
            padding: '8px',
            borderRadius: 8,
            border: '1px solid #cbd5e1',
            fontSize: 11.5,
            resize: 'none',
            lineHeight: 1.4,
          }}
        />

        {/* Auto-detected Funnel Meta Pills */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6, fontSize: 10.5 }}>
          <div style={{ padding: '4px 6px', backgroundColor: '#f8fafc', borderRadius: 6 }}>
            <span style={{ color: '#64748b' }}>Pixel Event:</span>{' '}
            <strong>{activeFunnel.optimizationEvent || 'Purchase'}</strong>
          </div>
          <div style={{ padding: '4px 6px', backgroundColor: '#f8fafc', borderRadius: 6 }}>
            <span style={{ color: '#64748b' }}>Budget Alloc:</span>{' '}
            <strong>{activeFunnel.budgetPercent || 50}%</strong>
          </div>
        </div>

        <div style={{ padding: '4px 6px', backgroundColor: '#f8fafc', borderRadius: 6, fontSize: 10.5, color: '#475569' }}>
          <strong>Targeting:</strong> {activeFunnel.targetingType || 'Cart Abandoners & Engagers'}
        </div>

        {/* Action Buttons */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, marginTop: 4 }}>
          <button
            onClick={triggerGenerate}
            disabled={isGenerating || !promptText.trim()}
            style={{
              padding: '8px 10px',
              borderRadius: 8,
              backgroundColor: '#0f172a',
              color: '#ffffff',
              fontSize: 11.5,
              fontWeight: 600,
              opacity: isGenerating || !promptText.trim() ? 0.6 : 1,
            }}
          >
            {isGenerating ? '⚡ Synthesizing...' : '✨ Generate AI Variations'}
          </button>

          <button
            onClick={triggerDeploy}
            disabled={isDeploying}
            style={{
              padding: '8px 10px',
              borderRadius: 8,
              backgroundColor: '#2563eb',
              color: '#ffffff',
              fontSize: 11.5,
              fontWeight: 600,
              opacity: isDeploying ? 0.6 : 1,
            }}
          >
            {isDeploying ? '🚀 Deploying...' : '🚀 Push to Meta Ads'}
          </button>
        </div>
      </div>

      {/* Input Handle */}
      <div
        onClick={() => onStartConnect?.(node.id, 'left')}
        title="Input from Marketing Brief"
        style={{
          position: 'absolute',
          top: '50%',
          left: -8,
          transform: 'translateY(-50%)',
          width: 14,
          height: 14,
          borderRadius: '50%',
          backgroundColor: '#94a3b8',
          border: '2px solid #ffffff',
          cursor: 'pointer',
        }}
      />
    </div>
  );
}

