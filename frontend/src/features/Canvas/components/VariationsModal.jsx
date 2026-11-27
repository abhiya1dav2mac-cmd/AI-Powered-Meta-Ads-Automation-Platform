import React, { useState } from 'react';

export default function VariationsModal({
  isOpen,
  onClose,
  data,
  onDeployVariation,
}) {
  const [activeFunnelIdx, setActiveFunnelIdx] = useState(0);
  const [selectedVariationId, setSelectedVariationId] = useState('var_1');
  const [isDeploying, setIsDeploying] = useState(false);
  const [deployResult, setDeployResult] = useState(null);

  if (!isOpen || !data) return null;

  const funnelsResults = data.funnelsResults || [];
  const activeFunnel = funnelsResults[activeFunnelIdx];

  const currentVariations = activeFunnel?.generated_variations || data.variations || [];
  const currentStage = activeFunnel?.auto_detected_stage || data.funnelIntent?.stage || 'ToFU';
  const currentEvent = activeFunnel?.pixel_event || data.funnelIntent?.optimizationEvent || 'Purchase';
  const currentMatchedTab = activeFunnel?.matched_worksheet_tab || data.matchedWorksheet?.selectedTabName || 'Primary Tab';
  const currentMediaCount = activeFunnel?.drive_media_count ?? data.matchedWorksheet?.driveMediaUrls?.length ?? 1;

  const handleDeploy = async () => {
    setIsDeploying(true);
    setDeployResult(null);
    try {
      const selectedVar =
        currentVariations.find((v) => v.id === selectedVariationId) || currentVariations[0];
      const res = await onDeployVariation?.(selectedVar, {
        funnel: activeFunnel,
      });
      setDeployResult(res);
    } catch (err) {
      setDeployResult({ success: false, message: err.message });
    } finally {
      setIsDeploying(false);
    }
  };

  const handleDeployAllFunnels = async () => {
    setIsDeploying(true);
    setDeployResult(null);
    try {
      const res = await onDeployVariation?.(null, {
        funnels: funnelsResults,
      });
      setDeployResult(res);
    } catch (err) {
      setDeployResult({ success: false, message: err.message });
    } finally {
      setIsDeploying(false);
    }
  };

  return (
    <div
      style={{
        position: 'fixed',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        backgroundColor: 'rgba(15, 23, 42, 0.65)',
        backdropFilter: 'blur(4px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 100,
        padding: 20,
      }}
    >
      <div
        style={{
          width: '100%',
          maxWidth: 820,
          maxHeight: '90vh',
          backgroundColor: '#ffffff',
          borderRadius: 18,
          boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.25)',
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
        }}
      >
        {/* Modal Header */}
        <div
          style={{
            padding: '16px 20px',
            borderBottom: '1px solid #e2e8f0',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <div>
            <div style={{ fontSize: 16, fontWeight: 700, color: '#0f172a' }}>
              ✨ Synthesized Meta Ad Creatives & Multi-Funnel Plan
            </div>
            <div style={{ fontSize: 12, color: '#64748b', marginTop: 2 }}>
              Scoped Isolation: <strong>{data.scopedContext?.businessUnitName || 'Business Unit'}</strong> • Zero Data Leakage
            </div>
          </div>

          <button
            onClick={onClose}
            style={{
              width: 28,
              height: 28,
              borderRadius: 6,
              color: '#64748b',
              fontSize: 16,
              border: '1px solid #e2e8f0',
              cursor: 'pointer',
              backgroundColor: 'transparent',
            }}
          >
            ✕
          </button>
        </div>

        {/* Multi-Funnel Stage Selector Tabs if > 1 */}
        {funnelsResults.length > 1 && (
          <div
            style={{
              display: 'flex',
              padding: '8px 20px',
              backgroundColor: '#f8fafc',
              borderBottom: '1px solid #e2e8f0',
              gap: 8,
              overflowX: 'auto',
            }}
          >
            {funnelsResults.map((fn, idx) => (
              <button
                key={fn.funnel_id || idx}
                onClick={() => {
                  setActiveFunnelIdx(idx);
                  setSelectedVariationId('var_1');
                }}
                style={{
                  padding: '6px 12px',
                  borderRadius: 8,
                  border: activeFunnelIdx === idx ? '1.5px solid #2563eb' : '1px solid #cbd5e1',
                  backgroundColor: activeFunnelIdx === idx ? '#eff6ff' : '#ffffff',
                  color: activeFunnelIdx === idx ? '#2563eb' : '#475569',
                  fontSize: 12,
                  fontWeight: 700,
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 6,
                  whiteSpace: 'nowrap',
                }}
              >
                <span>Stage #{idx + 1}</span>
                <span
                  style={{
                    padding: '1px 5px',
                    borderRadius: 4,
                    backgroundColor: activeFunnelIdx === idx ? '#2563eb' : '#e2e8f0',
                    color: activeFunnelIdx === idx ? '#ffffff' : '#475569',
                    fontSize: 10,
                  }}
                >
                  {fn.auto_detected_stage || 'Stage'}
                </span>
              </button>
            ))}
          </div>
        )}

        {/* Modal Body */}
        <div style={{ padding: 20, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 16 }}>
          {/* Intelligence Highlights */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(3, 1fr)',
              gap: 10,
              padding: 12,
              borderRadius: 12,
              backgroundColor: '#f8fafc',
              border: '1px solid #e2e8f0',
            }}
          >
            <div>
              <div style={{ fontSize: 11, color: '#64748b' }}>Classified Funnel Stage:</div>
              <div style={{ fontSize: 13, fontWeight: 700, color: '#2563eb' }}>
                {currentStage} ({currentEvent})
              </div>
            </div>
            <div>
              <div style={{ fontSize: 11, color: '#64748b' }}>Matched Worksheet Tab:</div>
              <div style={{ fontSize: 13, fontWeight: 700, color: '#0f172a' }}>
                📄 {currentMatchedTab}
              </div>
            </div>
            <div>
              <div style={{ fontSize: 11, color: '#64748b' }}>Drive Media Assets:</div>
              <div style={{ fontSize: 13, fontWeight: 700, color: '#16a34a' }}>
                ✓ {currentMediaCount} Verified Asset(s)
              </div>
            </div>
          </div>

          {/* Variations List */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div style={{ fontSize: 13, fontWeight: 700, color: '#0f172a' }}>
              Select Creative Variation to Deploy:
            </div>

            {currentVariations.map((v) => {
              const isSelected = selectedVariationId === v.id;
              return (
                <div
                  key={v.id}
                  onClick={() => setSelectedVariationId(v.id)}
                  style={{
                    padding: 14,
                    borderRadius: 12,
                    border: isSelected ? '2px solid #2563eb' : '1px solid #cbd5e1',
                    backgroundColor: isSelected ? '#eff6ff' : '#ffffff',
                    cursor: 'pointer',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 8,
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <input
                        type="radio"
                        checked={isSelected}
                        onChange={() => setSelectedVariationId(v.id)}
                      />
                      <strong style={{ fontSize: 13, color: '#0f172a' }}>{v.name}</strong>
                    </div>
                    <span
                      style={{
                        padding: '2px 8px',
                        borderRadius: 6,
                        backgroundColor: '#ffffff',
                        border: '1px solid #cbd5e1',
                        fontSize: 11,
                        fontWeight: 600,
                        color: '#2563eb',
                      }}
                    >
                      CTA: {v.callToAction}
                    </span>
                  </div>

                  {/* Primary text */}
                  <div style={{ fontSize: 12.5, color: '#1e293b', whiteSpace: 'pre-wrap', lineHeight: 1.5 }}>
                    {v.primaryText}
                  </div>

                  {/* Headline & Description */}
                  <div style={{ display: 'flex', gap: 12, fontSize: 12, color: '#475569' }}>
                    <span><strong>Headline:</strong> {v.headline}</span>
                    <span>•</span>
                    <span><strong>Description:</strong> {v.description}</span>
                  </div>

                  {/* UTM Link Preview */}
                  <div
                    style={{
                      padding: '4px 8px',
                      borderRadius: 6,
                      backgroundColor: isSelected ? '#ffffff' : '#f8fafc',
                      fontSize: 11,
                      color: '#64748b',
                      wordBreak: 'break-all',
                    }}
                  >
                    🔗 <strong>Auto-UTM:</strong> {v.destinationUrl}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Deployment Feedback */}
          {deployResult && (
            <div
              style={{
                padding: '12px 14px',
                borderRadius: 10,
                backgroundColor: deployResult.success ? '#ecfdf5' : '#fef2f2',
                border: deployResult.success ? '1px solid #a7f3d0' : '1px solid #fecaca',
                color: deployResult.success ? '#065f46' : '#dc2626',
                fontSize: 12.5,
              }}
            >
              {deployResult.success ? (
                <div>
                  <strong>✓ Successfully Deployed to Meta Ads API!</strong> Campaign dispatched in draft state for ad account{' '}
                  <code>{deployResult.adAccountId || 'Meta Ads'}</code>.
                  {deployResult.deployedFunnelsCount && (
                    <div style={{ marginTop: 4 }}>
                      Deployed <strong>{deployResult.deployedFunnelsCount}</strong> separate funnel campaigns simultaneously.
                    </div>
                  )}
                </div>
              ) : (
                <div>
                  <strong>✕ Deployment Error:</strong> {deployResult.message}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div
          style={{
            padding: '14px 20px',
            borderTop: '1px solid #e2e8f0',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            backgroundColor: '#f8fafc',
          }}
        >
          <button
            onClick={onClose}
            style={{
              padding: '8px 14px',
              borderRadius: 8,
              border: '1px solid #cbd5e1',
              backgroundColor: '#ffffff',
              fontSize: 12.5,
              fontWeight: 500,
              cursor: 'pointer',
            }}
          >
            Cancel
          </button>

          <div style={{ display: 'flex', gap: 8 }}>
            {funnelsResults.length > 1 && (
              <button
                onClick={handleDeployAllFunnels}
                disabled={isDeploying}
                style={{
                  padding: '8px 16px',
                  borderRadius: 8,
                  border: '1px solid #cbd5e1',
                  backgroundColor: '#ffffff',
                  color: '#0f172a',
                  fontSize: 12.5,
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                🚀 Push All {funnelsResults.length} Funnels
              </button>
            )}

            <button
              onClick={handleDeploy}
              disabled={isDeploying}
              style={{
                padding: '8px 18px',
                borderRadius: 8,
                backgroundColor: '#2563eb',
                color: '#ffffff',
                fontSize: 13,
                fontWeight: 600,
                border: 'none',
                boxShadow: '0 2px 8px rgba(37, 99, 235, 0.25)',
                opacity: isDeploying ? 0.7 : 1,
                cursor: 'pointer',
              }}
            >
              {isDeploying ? '🚀 Pushing to Meta Ads API...' : '🚀 Push Selected Ad to Meta Ads'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
