import React, { useState } from 'react';

export default function BusinessUnitNode({
  node,
  colorHex = '#4F46E5',
  isCollapsed = false,
  onToggleCollapse,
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

  const handleNestedChange = (parentField, childField, value) => {
    onUpdateData?.(node.id, {
      ...data,
      [parentField]: {
        ...(data[parentField] || {}),
        [childField]: value,
      },
    });
  };

  return (
    <div
      style={{
        width: 320,
        backgroundColor: '#ffffff',
        borderRadius: 14,
        border: `2px solid ${colorHex}`,
        boxShadow: '0 8px 24px rgba(15, 23, 42, 0.08)',
        overflow: 'hidden',
        userSelect: 'none',
        position: 'relative',
      }}
    >
      {/* Node Header */}
      <div
        style={{
          padding: '10px 14px',
          backgroundColor: colorHex,
          color: '#ffffff',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <span style={{ fontSize: 14 }}>🏢</span>
          <div>
            <div style={{ fontSize: 13, fontWeight: 700, lineHeight: 1.2 }}>
              {data.unitName || 'Business Unit'}
            </div>
            <div style={{ fontSize: 10.5, opacity: 0.9 }}>
              Root Architecture • {data.branchType || 'D2C E-commerce'}
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <button
            onClick={() => onToggleCollapse?.(node.id)}
            title={isCollapsed ? 'Expand child tree' : 'Collapse child tree to eliminate screen clutter'}
            style={{
              padding: '2px 8px',
              borderRadius: 6,
              backgroundColor: 'rgba(255,255,255,0.25)',
              color: '#ffffff',
              fontSize: 11,
              fontWeight: 600,
            }}
          >
            {isCollapsed ? '▶ Expand' : '▼ Collapse'}
          </button>
          <button
            onClick={() => onDeleteNode?.(node.id)}
            style={{
              width: 20,
              height: 20,
              borderRadius: 4,
              backgroundColor: 'rgba(0,0,0,0.2)',
              color: '#ffffff',
              fontSize: 11,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            ✕
          </button>
        </div>
      </div>

      {/* Node Body */}
      <div style={{ padding: 12, display: 'flex', flexDirection: 'column', gap: 8 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span style={{ fontSize: 11, color: '#64748b', fontWeight: 600 }}>Brand & Guardrails</span>
          <button
            onClick={() => setIsEditing(!isEditing)}
            style={{ fontSize: 11, color: '#2563eb', fontWeight: 600 }}
          >
            {isEditing ? 'Done' : 'Edit Specs'}
          </button>
        </div>

        {isEditing ? (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8, fontSize: 12 }}>
            <div>
              <label style={{ fontSize: 10.5, color: '#64748b' }}>Unit / Brand Name</label>
              <input
                type="text"
                value={data.unitName || ''}
                onChange={(e) => handleFieldChange('unitName', e.target.value)}
                style={{ width: '100%', padding: '4px 8px', borderRadius: 6, border: '1px solid #cbd5e1' }}
              />
            </div>

            <div>
              <label style={{ fontSize: 10.5, color: '#64748b' }}>Branch Type</label>
              <select
                value={data.branchType || 'D2C E-commerce'}
                onChange={(e) => handleFieldChange('branchType', e.target.value)}
                style={{ width: '100%', padding: '4px 8px', borderRadius: 6, border: '1px solid #cbd5e1' }}
              >
                <option value="D2C E-commerce">D2C E-commerce</option>
                <option value="B2B SaaS">B2B SaaS</option>
                <option value="Local Franchise">Local Franchise</option>
                <option value="Agency Client">Agency Client</option>
              </select>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6 }}>
              <div>
                <label style={{ fontSize: 10.5, color: '#64748b' }}>Currency</label>
                <select
                  value={data.currency || 'INR'}
                  onChange={(e) => handleFieldChange('currency', e.target.value)}
                  style={{ width: '100%', padding: '4px 6px', borderRadius: 6, border: '1px solid #cbd5e1' }}
                >
                  <option value="INR">INR (₹)</option>
                  <option value="USD">USD ($)</option>
                  <option value="EUR">EUR (€)</option>
                  <option value="GBP">GBP (£)</option>
                </select>
              </div>

              <div>
                <label style={{ fontSize: 10.5, color: '#64748b' }}>Monthly Cap</label>
                <input
                  type="number"
                  value={data.monthlyAdSpendCap || 500000}
                  onChange={(e) => handleFieldChange('monthlyAdSpendCap', Number(e.target.value))}
                  style={{ width: '100%', padding: '4px 6px', borderRadius: 6, border: '1px solid #cbd5e1' }}
                />
              </div>
            </div>

            <div>
              <label style={{ fontSize: 10.5, color: '#64748b' }}>Brand Hex Codes</label>
              <input
                type="text"
                placeholder="#4F46E5, #10B981"
                value={data.brandGuidelines?.hexCodes || ''}
                onChange={(e) => handleNestedChange('brandGuidelines', 'hexCodes', e.target.value)}
                style={{ width: '100%', padding: '4px 8px', borderRadius: 6, border: '1px solid #cbd5e1' }}
              />
            </div>

            <div>
              <label style={{ fontSize: 10.5, color: '#64748b' }}>Visual Tone Notes</label>
              <textarea
                rows={2}
                value={data.brandGuidelines?.visualTone || ''}
                onChange={(e) => handleNestedChange('brandGuidelines', 'visualTone', e.target.value)}
                style={{ width: '100%', padding: '4px 8px', borderRadius: 6, border: '1px solid #cbd5e1', fontSize: 11 }}
              />
            </div>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 11.5 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', padding: '4px 8px', backgroundColor: '#f8fafc', borderRadius: 6 }}>
              <span style={{ color: '#64748b' }}>Spend Cap:</span>
              <strong>{data.currency || 'INR'} {(data.monthlyAdSpendCap || 0).toLocaleString()}</strong>
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', padding: '4px 8px', backgroundColor: '#f8fafc', borderRadius: 6 }}>
              <span style={{ color: '#64748b' }}>Brand Palette:</span>
              <span style={{ fontWeight: 600, color: '#0f172a' }}>{data.brandGuidelines?.hexCodes || '#4F46E5, #10B981'}</span>
            </div>

            <div style={{ padding: '6px 8px', backgroundColor: '#f8fafc', borderRadius: 6, color: '#475569', fontSize: 11 }}>
              <strong>Visual Tone:</strong> {data.brandGuidelines?.visualTone || 'Clean, premium modern aesthetic'}
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', padding: '4px 8px', backgroundColor: '#ecfdf5', borderRadius: 6, color: '#047857' }}>
              <span>Min ROAS Threshold:</span>
              <strong>{data.approvalGuardrails?.minRoasAlert || 2.2}x</strong>
            </div>
          </div>
        )}
      </div>

      {/* Output Connector Handle */}
      <div
        onClick={() => onStartConnect?.(node.id, 'right')}
        title="Connect to Product, Data Warehouse, Marketing Brief, or Ad Channel"
        style={{
          position: 'absolute',
          top: '50%',
          right: -8,
          transform: 'translateY(-50%)',
          width: 16,
          height: 16,
          borderRadius: '50%',
          backgroundColor: colorHex,
          border: '2px solid #ffffff',
          boxShadow: '0 0 0 1px #cbd5e1',
          cursor: 'crosshair',
        }}
      />
    </div>
  );
}

