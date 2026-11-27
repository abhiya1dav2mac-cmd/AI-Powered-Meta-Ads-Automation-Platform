import React, { useState } from 'react';
import { extractSpreadsheetId } from '../utils/sheets.js';

export default function DataWarehouseNode({
  node,
  colorHex = '#3B82F6',
  onUpdateData,
  onDeleteNode,
  onStartConnect,
}) {
  const data = node.data || {};
  const [newSheetUrl, setNewSheetUrl] = useState('');
  const [activeTabTab, setActiveTabTab] = useState('tabs'); // 'tabs' | 'mapping' | 'command'

  const sheets = data.sheets || [];

  const handleToggleTab = (sheetIndex, tabId) => {
    const updatedSheets = [...sheets];
    const sheet = { ...updatedSheets[sheetIndex] };
    sheet.tabs = (sheet.tabs || []).map((t) =>
      t.id === tabId ? { ...t, selected: !t.selected } : t
    );
    updatedSheets[sheetIndex] = sheet;
    onUpdateData?.(node.id, { ...data, sheets: updatedSheets });
  };

  const handleUpdateTabDescription = (sheetIndex, tabId, note) => {
    const updatedSheets = [...sheets];
    const sheet = { ...updatedSheets[sheetIndex] };
    sheet.tabs = (sheet.tabs || []).map((t) =>
      t.id === tabId ? { ...t, descriptionNote: note, tab_description_note: note } : t
    );
    updatedSheets[sheetIndex] = sheet;
    onUpdateData?.(node.id, { ...data, sheets: updatedSheets });
  };

  const handleAddSheet = (e) => {
    e.preventDefault();
    const rawInput = newSheetUrl.trim();
    if (!rawInput) return;
    const cleanId = extractSpreadsheetId(rawInput);
    const cleanUrl = rawInput.includes('docs.google.com/spreadsheets')
      ? rawInput
      : `https://docs.google.com/spreadsheets/d/${cleanId}/edit`;

    const newSheet = {
      sheetUrl: cleanUrl,
      spreadsheetId: cleanId,
      sheetName: `Sheet_Catalog_${sheets.length + 1}.xlsx`,
      connectedAt: new Date().toISOString(),
      tabs: [
        {
          id: `tab_${Date.now()}_1`,
          name: 'Main_Products',
          selected: true,
          descriptionNote: 'Core catalogue products and bestsellers for primary funnels.',
          tab_description_note: 'Core catalogue products and bestsellers for primary funnels.',
          itemCount: 36,
        },
        {
          id: `tab_${Date.now()}_2`,
          name: 'Promotional_Clearance',
          selected: false,
          descriptionNote: 'Discounted inventory for bottom-of-funnel conversion push.',
          tab_description_note: 'Discounted inventory for bottom-of-funnel conversion push.',
          itemCount: 14,
        },
      ],
    };
    onUpdateData?.(node.id, {
      ...data,
      sheets: [...sheets, newSheet],
    });
    setNewSheetUrl('');
  };

  const handleCommandChange = (cmd) => {
    onUpdateData?.(node.id, {
      ...data,
      directAgentCommand: cmd,
    });
  };

  return (
    <div
      style={{
        width: 360,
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
          <span style={{ fontSize: 14 }}>📊</span>
          <div>
            <div style={{ fontSize: 13, fontWeight: 700, color: '#0f172a' }}>
              Data Warehouse & Catalog
            </div>
            <div style={{ fontSize: 10.5, color: '#64748b' }}>
              Multi-Sheet • Tabs & Drive Media Pipeline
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

      {/* Tabs Subheader */}
      <div style={{ display: 'flex', borderBottom: '1px solid #f1f5f9', backgroundColor: '#f8fafc' }}>
        {[
          { key: 'tabs', label: 'Worksheets (Tabs)' },
          { key: 'mapping', label: 'Drive & Columns' },
          { key: 'command', label: 'Agent Command' },
        ].map((tab) => (
          <button
            key={tab.key}
            onClick={() => setActiveTabTab(tab.key)}
            style={{
              flex: 1,
              padding: '7px 4px',
              fontSize: 11,
              fontWeight: activeTabTab === tab.key ? 700 : 500,
              color: activeTabTab === tab.key ? '#2563eb' : '#64748b',
              borderBottom: activeTabTab === tab.key ? '2px solid #2563eb' : 'none',
              backgroundColor: activeTabTab === tab.key ? '#ffffff' : 'transparent',
            }}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Body Content */}
      <div style={{ padding: 12, display: 'flex', flexDirection: 'column', gap: 10, maxHeight: 320, overflowY: 'auto' }}>
        {activeTabTab === 'tabs' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {/* Connected Sheets List */}
            {sheets.map((sheet, sIdx) => (
              <div
                key={sIdx}
                style={{
                  padding: 8,
                  borderRadius: 8,
                  backgroundColor: '#f8fafc',
                  border: '1px solid #e2e8f0',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 }}>
                  <span style={{ fontSize: 11.5, fontWeight: 600, color: '#0f172a' }}>
                    📑 {sheet.sheetName}
                  </span>
                  <span style={{ fontSize: 10, color: '#16a34a', fontWeight: 600 }}>Connected</span>
                </div>

                {/* Tabs List */}
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  {(sheet.tabs || []).map((tab) => (
                    <div
                      key={tab.id}
                      style={{
                        padding: 6,
                        borderRadius: 6,
                        backgroundColor: '#ffffff',
                        border: tab.selected ? '1px solid #93c5fd' : '1px solid #e2e8f0',
                      }}
                    >
                      <label style={{ display: 'flex', alignItems: 'center', gap: 6, cursor: 'pointer' }}>
                        <input
                          type="checkbox"
                          checked={Boolean(tab.selected)}
                          onChange={() => handleToggleTab(sIdx, tab.id)}
                        />
                        <span style={{ fontSize: 11.5, fontWeight: 600, color: '#1e293b' }}>
                          {tab.name}
                        </span>
                        <span style={{ fontSize: 10, color: '#64748b', marginLeft: 'auto' }}>
                          ({tab.itemCount} items)
                        </span>
                      </label>

                      {/* Per-Tab Description Note Box */}
                      {tab.selected && (
                        <div style={{ marginTop: 4 }}>
                          <input
                            type="text"
                            placeholder="Description note for AI routing..."
                            value={tab.tab_description_note || tab.descriptionNote || ''}
                            onChange={(e) =>
                              handleUpdateTabDescription(sIdx, tab.id, e.target.value)
                            }
                            style={{
                              width: '100%',
                              padding: '3px 6px',
                              borderRadius: 4,
                              border: '1px solid #cbd5e1',
                              fontSize: 10.5,
                              backgroundColor: '#f8fafc',
                            }}
                          />
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            ))}

            {/* Attach Google Sheet Link Form */}
            <form onSubmit={handleAddSheet} style={{ display: 'flex', gap: 6 }}>
              <input
                type="text"
                placeholder="Paste Google Sheets URL or .xlsx link..."
                value={newSheetUrl}
                onChange={(e) => setNewSheetUrl(e.target.value)}
                style={{
                  flex: 1,
                  padding: '5px 8px',
                  borderRadius: 6,
                  border: '1px solid #cbd5e1',
                  fontSize: 11,
                }}
              />
              <button
                type="submit"
                style={{
                  padding: '5px 10px',
                  borderRadius: 6,
                  backgroundColor: '#0f172a',
                  color: '#ffffff',
                  fontSize: 11,
                  fontWeight: 600,
                }}
              >
                + Connect
              </button>
            </form>
          </div>
        )}

        {activeTabTab === 'mapping' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8, fontSize: 11.5 }}>
            <div style={{ fontSize: 11, fontWeight: 600, color: '#475569' }}>
              Google Drive & CDN Media Assets:
            </div>

            {(data.driveAssets || []).map((asset, i) => (
              <div
                key={i}
                style={{
                  padding: '6px 8px',
                  borderRadius: 6,
                  backgroundColor: '#f8fafc',
                  border: '1px solid #e2e8f0',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 0 }}>
                  <span>{asset.type === 'video' ? '🎬' : '🖼️'}</span>
                  <div style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    <div style={{ fontWeight: 600, fontSize: 11 }}>{asset.title}</div>
                    <a
                      href={asset.url}
                      target="_blank"
                      rel="noreferrer"
                      style={{ fontSize: 10, color: '#2563eb' }}
                    >
                      {asset.url.slice(0, 35)}...
                    </a>
                  </div>
                </div>
                <span
                  style={{
                    padding: '2px 6px',
                    borderRadius: 999,
                    backgroundColor: '#ecfdf5',
                    color: '#059669',
                    fontSize: 10,
                    fontWeight: 600,
                  }}
                >
                  ✓ Valid Drive
                </span>
              </div>
            ))}

            <div style={{ fontSize: 10.5, color: '#64748b', marginTop: 4 }}>
              Column Mapping: SKU_ID → item_id, PDP_URL → link, Drive_Creative_Image_URL → image_link.
            </div>
          </div>
        )}

        {activeTabTab === 'command' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <label style={{ fontSize: 11, fontWeight: 600, color: '#475569' }}>
              Direct Agent Command Box:
            </label>
            <textarea
              rows={3}
              placeholder="e.g. Filter products with discount > 25% and stock > 50 units for any high-intent festive campaigns."
              value={data.directAgentCommand || ''}
              onChange={(e) => handleCommandChange(e.target.value)}
              style={{
                width: '100%',
                padding: '6px 8px',
                borderRadius: 6,
                border: '1px solid #cbd5e1',
                fontSize: 11,
              }}
            />
            <span style={{ fontSize: 10, color: '#94a3b8' }}>
              The AI Context Engine parses this instruction prior to selecting products for funnels.
            </span>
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

