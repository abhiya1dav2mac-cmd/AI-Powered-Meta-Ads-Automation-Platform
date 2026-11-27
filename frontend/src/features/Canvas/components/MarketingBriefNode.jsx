import React, { useState } from 'react';

export default function MarketingBriefNode({
  node,
  colorHex = '#8B5CF6',
  onUpdateData,
  onDeleteNode,
  onStartConnect,
}) {
  const [isEditing, setIsEditing] = useState(false);
  const [isAutoFilling, setIsAutoFilling] = useState(false);
  const data = node.data || {};

  const handleFieldChange = (field, value) => {
    onUpdateData?.(node.id, {
      ...data,
      [field]: value,
    });
  };

  const handleNestedChange = (parentField, childField, value) => {
    onUpdateData?.(node.id, {
      ...data,
      [parentField]: {
        ...(data[parentField] || {}),
        [childField]: value,
      },
    });
  };

  const handleAutoFillWithAi = () => {
    setIsAutoFilling(true);
    setTimeout(() => {
      onUpdateData?.(node.id, {
        ...data,
        coreOfferSummary: 'Diwali Glow Festival: Buy Radiance Glow Elixir at 30% OFF + Free Rose Quartz Roller with orders above ₹1999',
        targetAudiencePersona: {
          temperature: 'Cold to Warm',
          demographics: 'Women & Men, 21-38 yrs',
          geoTags: 'Tier-1 & Tier-2 Metros (Mumbai, Delhi-NCR, Bengaluru, Pune, Hyderabad)',
          painPoints: 'Dull skin, dark spots, pollution damage, pre-festive breakouts',
          desires: 'Glass-like glowing skin for family gatherings & weddings without heavy makeup',
        },
        messagingStrategy: {
          angle: 'PAS [Pain-Agitate-Solution]',
          toneOfVoice: 'Empathetic, premium, scientifically backed, aspirational',
          hookStyle: 'Question Hook: Tired of concealers hiding dull skin before Diwali?',
        },
        creativeGuidelines: {
          visualPreference: 'UGC-style unboxing mixed with high-res macro skin texture shots',
          callToAction: 'Shop Now',
          metaCharLimits: 'Primary text < 280 chars, Headline < 40 chars, Description < 30 chars',
        },
        campaignObjectives: {
          objectiveType: 'Sales / Conversions',
          targetRoas: 3.5,
          maxCpa: 450,
        },
      });
      setIsAutoFilling(false);
    }, 600);
  };

  return (
    <div
      style={{
        width: 330,
        backgroundColor: '#ffffff',
        borderRadius: 14,
        border: '1px solid #e2e8f0',
        borderTop: `4px solid ${colorHex}`,
        boxShadow: '0 8px 24px rgba(15, 23, 42, 0.06)',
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
          <span style={{ fontSize: 14 }}>🧠</span>
          <div>
            <div style={{ fontSize: 13, fontWeight: 700, color: '#0f172a' }}>
              Marketing Brief Brain
            </div>
            <div style={{ fontSize: 10.5, color: '#64748b' }}>
              Angle: {data.messagingStrategy?.angle || 'PAS'} • {data.creativeGuidelines?.callToAction || 'Shop Now'}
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

      {/* Body */}
      <div style={{ padding: 12, display: 'flex', flexDirection: 'column', gap: 8 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <button
            onClick={handleAutoFillWithAi}
            disabled={isAutoFilling}
            style={{
              fontSize: 11,
              fontWeight: 600,
              color: '#4338ca',
              backgroundColor: '#eef2ff',
              padding: '3px 8px',
              borderRadius: 6,
              border: '1px solid #c7d2fe',
            }}
          >
            {isAutoFilling ? '⚡ Analyzing...' : '✨ Auto-Fill with AI'}
          </button>

          <button
            onClick={() => setIsEditing(!isEditing)}
            style={{ fontSize: 11, color: '#2563eb', fontWeight: 600 }}
          >
            {isEditing ? 'Done' : 'Edit Strategy'}
          </button>
        </div>

        {isEditing ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 7, fontSize: 11.5 }}>
            <div>
              <label style={{ fontSize: 10.5, color: '#64748b' }}>Core Offer Summary</label>
              <textarea
                rows={2}
                value={data.coreOfferSummary || ''}
                onChange={(e) => handleFieldChange('coreOfferSummary', e.target.value)}
                style={{ width: '100%', padding: '4px 6px', borderRadius: 6, border: '1px solid #cbd5e1', fontSize: 11 }}
              />
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
              <div>
                <label style={{ fontSize: 10.5, color: '#64748b' }}>Messaging Angle</label>
                <select
                  value={data.messagingStrategy?.angle || 'PAS [Pain-Agitate-Solution]'}
                  onChange={(e) => handleNestedChange('messagingStrategy', 'angle', e.target.value)}
                  style={{ width: '100%', padding: '4px 6px', borderRadius: 6, border: '1px solid #cbd5e1' }}
                >
                  <option value="PAS [Pain-Agitate-Solution]">PAS (Pain-Agitate-Solution)</option>
                  <option value="Social Proof & Review">Social Proof & Review</option>
                  <option value="Urgency & Scarcity">Urgency & Scarcity</option>
                  <option value="Curiosity & FOMO">Curiosity & FOMO</option>
                </select>
              </div>

              <div>
                <label style={{ fontSize: 10.5, color: '#64748b' }}>Call To Action</label>
                <select
                  value={data.creativeGuidelines?.callToAction || 'Shop Now'}
                  onChange={(e) => handleNestedChange('creativeGuidelines', 'callToAction', e.target.value)}
                  style={{ width: '100%', padding: '4px 6px', borderRadius: 6, border: '1px solid #cbd5e1' }}
                >
                  <option value="Shop Now">Shop Now</option>
                  <option value="Get Offer">Get Offer</option>
                  <option value="Sign Up Free">Sign Up Free</option>
                  <option value="Learn More">Learn More</option>
                </select>
              </div>
            </div>

            <div>
              <label style={{ fontSize: 10.5, color: '#64748b' }}>Target Pain Points</label>
              <input
                type="text"
                value={data.targetAudiencePersona?.painPoints || ''}
                onChange={(e) => handleNestedChange('targetAudiencePersona', 'painPoints', e.target.value)}
                style={{ width: '100%', padding: '4px 6px', borderRadius: 6, border: '1px solid #cbd5e1' }}
              />
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
              <div>
                <label style={{ fontSize: 10.5, color: '#64748b' }}>Target ROAS</label>
                <input
                  type="number"
                  step="0.1"
                  value={data.campaignObjectives?.targetRoas || 3.5}
                  onChange={(e) => handleNestedChange('campaignObjectives', 'targetRoas', Number(e.target.value))}
                  style={{ width: '100%', padding: '4px 6px', borderRadius: 6, border: '1px solid #cbd5e1' }}
                />
              </div>
              <div>
                <label style={{ fontSize: 10.5, color: '#64748b' }}>Max CPA (₹)</label>
                <input
                  type="number"
                  value={data.campaignObjectives?.maxCpa || 450}
                  onChange={(e) => handleNestedChange('campaignObjectives', 'maxCpa', Number(e.target.value))}
                  style={{ width: '100%', padding: '4px 6px', borderRadius: 6, border: '1px solid #cbd5e1' }}
                />
              </div>
            </div>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 11.5 }}>
            <div style={{ padding: '6px 8px', backgroundColor: '#f8fafc', borderRadius: 6, color: '#1e293b', fontSize: 11 }}>
              <strong>Offer:</strong> {data.coreOfferSummary || 'Diwali Glow Festival: Flat 30% Off'}
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', padding: '4px 8px', backgroundColor: '#f8fafc', borderRadius: 6 }}>
              <span style={{ color: '#64748b' }}>Angle:</span>
              <strong>{data.messagingStrategy?.angle || 'PAS'}</strong>
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', padding: '4px 8px', backgroundColor: '#f8fafc', borderRadius: 6 }}>
              <span style={{ color: '#64748b' }}>Audience Temp:</span>
              <span style={{ color: '#ea580c', fontWeight: 600 }}>{data.targetAudiencePersona?.temperature || 'Cold to Warm'}</span>
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', padding: '4px 8px', backgroundColor: '#f8fafc', borderRadius: 6 }}>
              <span style={{ color: '#64748b' }}>Target ROAS / CPA:</span>
              <strong>{data.campaignObjectives?.targetRoas || 3.5}x / ₹{data.campaignObjectives?.maxCpa || 450}</strong>
            </div>
          </div>
        )}
      </div>

      {/* Handles */}
      <div
        onClick={() => onStartConnect?.(node.id, 'left')}
        title="Input from Product or Data Warehouse"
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
      <div
        onClick={() => onStartConnect?.(node.id, 'right')}
        title="Connect to Ad Channel"
        style={{
          position: 'absolute',
          top: '50%',
          right: -8,
          transform: 'translateY(-50%)',
          width: 14,
          height: 14,
          borderRadius: '50%',
          backgroundColor: colorHex,
          border: '2px solid #ffffff',
          cursor: 'crosshair',
        }}
      />
    </div>
  );
}

