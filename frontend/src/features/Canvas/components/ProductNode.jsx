import React, { useState } from 'react';

export default function ProductNode({
  node,
  colorHex = '#10B981',
  onUpdateData,
  onDeleteNode,
  onStartConnect,
}) {
  const [isEditing, setIsEditing] = useState(false);
  const data = node.data || {};

  const handleFieldChange = (field, value) => {
    onUpdateData?.(node.id, {
      ...data,
      [field]: value,
    });
  };

  const handlePricingChange = (field, value) => {
    onUpdateData?.(node.id, {
      ...data,
      pricing: {
        ...(data.pricing || {}),
        [field]: value,
      },
    });
  };

  return (
    <div
      style={{
        width: 310,
        backgroundColor: '#ffffff',
        borderRadius: 14,
        border: '1px solid #e2e8f0',
        borderTop: `4px solid ${colorHex}`,
        boxShadow: '0 8px 24px rgba(15, 23, 42, 0.06)',
        userSelect: 'none',
        position: 'relative',
      }}
    >
      {/* Node Header */}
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
          <span style={{ fontSize: 14 }}>📦</span>
          <div>
            <div style={{ fontSize: 13, fontWeight: 700, color: '#0f172a' }}>
              {data.productName || 'Product Node'}
            </div>
            <div style={{ fontSize: 10.5, color: '#64748b' }}>
              {data.category || 'Commercial Product'} • {data.productFormat || 'Physical Item'}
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
          <span style={{ fontSize: 11, color: '#64748b', fontWeight: 600 }}>Commercial Specs</span>
          <button
            onClick={() => setIsEditing(!isEditing)}
            style={{ fontSize: 11, color: '#2563eb', fontWeight: 600 }}
          >
            {isEditing ? 'Done' : 'Edit Specs'}
          </button>
        </div>

        {isEditing ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 7, fontSize: 11.5 }}>
            <div>
              <label style={{ fontSize: 10.5, color: '#64748b' }}>Product Title</label>
              <input
                type="text"
                value={data.productName || ''}
                onChange={(e) => handleFieldChange('productName', e.target.value)}
                style={{ width: '100%', padding: '4px 6px', borderRadius: 6, border: '1px solid #cbd5e1' }}
              />
            </div>

            <div>
              <label style={{ fontSize: 10.5, color: '#64748b' }}>Web Landing Page URL</label>
              <input
                type="text"
                value={data.web_landing_page_url || data.landingPageUrl || ''}
                onChange={(e) => {
                  handleFieldChange('landingPageUrl', e.target.value);
                  handleFieldChange('web_landing_page_url', e.target.value);
                }}
                style={{ width: '100%', padding: '4px 6px', borderRadius: 6, border: '1px solid #cbd5e1' }}
              />
            </div>

            <div>
              <label style={{ fontSize: 10.5, color: '#64748b' }}>In-App Deep Link URL</label>
              <input
                type="text"
                placeholder="auraluxe://product/..."
                value={data.mobile_deep_link_url || data.app_deep_link_uri || ''}
                onChange={(e) => {
                  handleFieldChange('mobile_deep_link_url', e.target.value);
                  handleFieldChange('app_deep_link_uri', e.target.value);
                }}
                style={{ width: '100%', padding: '4px 6px', borderRadius: 6, border: '1px solid #cbd5e1' }}
              />
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
              <div>
                <label style={{ fontSize: 10.5, color: '#64748b' }}>Base Price (₹/$)</label>
                <input
                  type="number"
                  value={data.pricing?.basePrice || 1999}
                  onChange={(e) => handlePricingChange('basePrice', Number(e.target.value))}
                  style={{ width: '100%', padding: '4px 6px', borderRadius: 6, border: '1px solid #cbd5e1' }}
                />
              </div>
              <div>
                <label style={{ fontSize: 10.5, color: '#64748b' }}>Offer / Discount Tag</label>
                <input
                  type="text"
                  placeholder="Flat 30% OFF"
                  value={data.pricing?.discountTag || ''}
                  onChange={(e) => handlePricingChange('discountTag', e.target.value)}
                  style={{ width: '100%', padding: '4px 6px', borderRadius: 6, border: '1px solid #cbd5e1' }}
                />
              </div>
            </div>

            <div>
              <label style={{ fontSize: 10.5, color: '#64748b' }}>Core USP</label>
              <textarea
                rows={2}
                value={data.coreUsp || ''}
                onChange={(e) => handleFieldChange('coreUsp', e.target.value)}
                style={{ width: '100%', padding: '4px 6px', borderRadius: 6, border: '1px solid #cbd5e1', fontSize: 11 }}
              />
            </div>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 11.5 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', padding: '4px 8px', backgroundColor: '#f8fafc', borderRadius: 6 }}>
              <span style={{ color: '#64748b' }}>Price & Offer:</span>
              <strong>₹{data.pricing?.basePrice || 1999} ({data.pricing?.discountTag || 'Standard'})</strong>
            </div>

            <div style={{ padding: '6px 8px', backgroundColor: '#ecfdf5', borderRadius: 6, color: '#065f46', fontSize: 11 }}>
              <strong>Core USP:</strong> {data.coreUsp || 'High-performance formulation'}
            </div>

            <div style={{ fontSize: 11, color: '#475569' }}>
              <strong>Trust:</strong> {data.trustElements?.reviewScore || '4.8/5 Reviews'} • {data.trustElements?.guarantee || 'Money back'}
            </div>

            {(data.web_landing_page_url || data.landingPageUrl) && (
              <a
                href={data.web_landing_page_url || data.landingPageUrl}
                target="_blank"
                rel="noreferrer"
                style={{ fontSize: 10.5, color: '#2563eb', textDecoration: 'underline', wordBreak: 'break-all' }}
              >
                🌐 {data.web_landing_page_url || data.landingPageUrl}
              </a>
            )}

            {(data.mobile_deep_link_url || data.app_deep_link_uri) && (
              <div style={{ fontSize: 10, color: '#7c3aed', wordBreak: 'break-all' }}>
                📱 Deep Link: {data.mobile_deep_link_url || data.app_deep_link_uri}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Handles */}
      <div
        onClick={() => onStartConnect?.(node.id, 'left')}
        title="Input from Business Unit"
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
        title="Connect to Marketing Brief"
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

