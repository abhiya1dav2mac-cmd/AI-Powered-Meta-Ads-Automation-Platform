import React, { useState, useEffect, useRef, useCallback } from 'react';
import { canvasService } from '../service/canvas.service.js';
import { mcpService } from '../../McpChannel/service/mcp.service.js';
import CanvasNodeCard from '../components/CanvasNodeCard.jsx';
import AddNodePopover from '../components/AddNodePopover.jsx';
import NodeConfigDrawer from '../components/NodeConfigDrawer.jsx';
import VariationsModal from '../components/VariationsModal.jsx';
import { LivePulseDot } from '../../../components/icons.jsx';
import {
  resolveAttributionKey,
  resolveAttributionSpec,
} from '../config/metaPerformanceGoals.config.js';

// Vibrant branch stroke colors for 7+ Business Units
const BU_BRANCH_COLORS = [
  '#3b82f6', // BU 1: Blue
  '#10b981', // BU 2: Emerald
  '#8b5cf6', // BU 3: Purple
  '#f59e0b', // BU 4: Amber
  '#ec4899', // BU 5: Pink
  '#06b6d4', // BU 6: Cyan
  '#6366f1', // BU 7: Indigo
  '#14b8a6', // BU 8: Teal
];

// Subtree Spacing & Node Dimensions
const NODE_WIDTH = 240;
const NODE_HEIGHT = 120;
const HORIZONTAL_CHILD_GAP = 30;
const SUBTREE_GAP = 200; // Generous safety buffer gap between sibling Business Unit branches

/**
 * Calculates the bounding horizontal span [minX, maxX] for a Business Unit and its visible children
 */
function getBusinessUnitSubtreeBounds(buId, allNodes, collapsedSet) {
  const buNode = allNodes.find((n) => n.id === buId);
  if (!buNode) return { minX: 0, maxX: NODE_WIDTH, width: NODE_WIDTH };

  // If collapsed, only the BU node itself is visible
  if (collapsedSet?.has(buId)) {
    return {
      minX: buNode.position.x,
      maxX: buNode.position.x + NODE_WIDTH,
      width: NODE_WIDTH,
    };
  }

  // All visible nodes belonging to this business unit
  const subtreeNodes = allNodes.filter(
    (n) => n.businessUnitId === buId && n.type !== 'start_context'
  );

  if (subtreeNodes.length === 0) {
    return {
      minX: buNode.position.x,
      maxX: buNode.position.x + NODE_WIDTH,
      width: NODE_WIDTH,
    };
  }

  const minX = Math.min(...subtreeNodes.map((n) => n.position.x));
  const maxX = Math.max(...subtreeNodes.map((n) => n.position.x + NODE_WIDTH));

  return {
    minX,
    maxX,
    width: Math.max(NODE_WIDTH, maxX - minX),
  };
}

/**
 * Ensures no overlap between sibling Business Units by sorting them left-to-right
 * and pushing subsequent subtrees so they have at least SUBTREE_GAP between boundaries.
 */
function autoShiftSiblingUnits(allNodes, collapsedSet) {
  const buNodes = allNodes.filter((n) => n.type === 'business_unit');
  if (buNodes.length <= 1) return allNodes;

  // Sort BUs left-to-right by their position.x
  const sortedBus = [...buNodes].sort((a, b) => a.position.x - b.position.x);

  let updatedNodes = [...allNodes];

  for (let i = 0; i < sortedBus.length - 1; i++) {
    const currentBu = sortedBus[i];
    const nextBu = sortedBus[i + 1];

    const currentBounds = getBusinessUnitSubtreeBounds(currentBu.id, updatedNodes, collapsedSet);
    const nextBounds = getBusinessUnitSubtreeBounds(nextBu.id, updatedNodes, collapsedSet);

    const minAllowedLeftForNext = currentBounds.maxX + SUBTREE_GAP;

    if (nextBounds.minX < minAllowedLeftForNext) {
      const shiftAmount = minAllowedLeftForNext - nextBounds.minX;

      // Shift nextBu and ALL subsequent BUs (and all their subtree children)
      const busToShift = new Set();
      for (let j = i + 1; j < sortedBus.length; j++) {
        busToShift.add(sortedBus[j].id);
      }

      updatedNodes = updatedNodes.map((node) => {
        if (busToShift.has(node.businessUnitId) && node.type !== 'start_context') {
          return {
            ...node,
            position: {
              ...node.position,
              x: node.position.x + shiftAmount,
            },
          };
        }
        return node;
      });
    }
  }

  return updatedNodes;
}

export default function CanvasStage(props) {
  const onNavigateToChannels = props?.onNavigateToChannels;
  void onNavigateToChannels;
  const [nodes, setNodes] = useState([]);
  const [edges, setEdges] = useState([]);
  const [businessUnitsMeta, setBusinessUnitsMeta] = useState({});
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 40, y: 30 });
  const [isPanning, setIsPanning] = useState(false);
  const [panStart, setPanStart] = useState({ x: 0, y: 0 });

  // Multi-Unit Collapse State: Set of collapsed businessUnitIds
  const [collapsedUnitIds, setCollapsedUnitIds] = useState(new Set());

  // Selected node for config drawer (Image 3)
  const [selectedNode, setSelectedNode] = useState(null);

  // Add Node popover state (Image 4)
  const [popoverState, setPopoverState] = useState(null);

  // Dragging node state
  const [draggingNodeId, setDraggingNodeId] = useState(null);
  const [_dragOffset, _setDragOffset] = useState({ x: 0, y: 0 });

  // Multi-Node Selection & Right-Click Marquee State
  const [selectedNodeIds, setSelectedNodeIds] = useState([]);
  const [selectionBox, setSelectionBox] = useState(null); // { startX, startY, currentX, currentY }
  const [isMarqueeSelecting, setIsMarqueeSelecting] = useState(false);

  // Group Dragging Refs
  const dragStartMouseRef = useRef({ x: 0, y: 0 });
  const dragStartPositionsRef = useRef({}); // { [nodeId]: { x, y } }

  // Variations Modal
  const [modalData, setModalData] = useState(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [notification, setNotification] = useState(null);

  // Live MCP status for 401 handling
  const [mcpStatus, setMcpStatus] = useState({ connected: true });

  const canvasRef = useRef(null);
  const [canvasDimensions, setCanvasDimensions] = useState({ width: 1200, height: 800 });

  useEffect(() => {
    if (!canvasRef.current) return;
    const updateSize = () => {
      if (canvasRef.current) {
        setCanvasDimensions({
          width: canvasRef.current.clientWidth || 1200,
          height: canvasRef.current.clientHeight || 800,
        });
      }
    };
    updateSize();
    const ro = new ResizeObserver(updateSize);
    ro.observe(canvasRef.current);
    return () => ro.disconnect();
  }, []);

  const refreshMcpStatus = () => {
    mcpService
      .getStatus('default')
      .then((res) => {
        const conn = res?.connection || res;
        const isConn =
          (conn?.handshakeStatus === 'connected' || res?.handshakeStatus === 'connected') &&
          !conn?.lastError &&
          !conn?.error;
        const accounts = conn?.adAccounts || res?.adAccounts || [];
        const activeId = conn?.selectedAdAccountId || res?.selectedAdAccountId || accounts[0]?.id;
        const metaUserName = conn?.metaUserName || res?.metaUserName;

        setMcpStatus({
          connected: isConn,
          status: conn?.handshakeStatus || res?.handshakeStatus,
          accounts,
          activeAdAccountId: activeId,
          metaUserName,
        });

        // Sync connected Meta account info to ad_channel nodes on canvas without clobbering selected accounts
        if (isConn && accounts.length > 0) {
          setNodes((prev) =>
            prev.map((n) => {
              if (n.type === 'ad_channel') {
                const existingId = n.data?.ad_account_id || n.data?.adAccountId || (n.data?.account_id ? `act_${n.data.account_id}` : null);
                const targetId = existingId || activeId || accounts[0]?.id;
                const matchedAcc = accounts.find((a) => {
                  const aClean = a.id?.startsWith('act_') ? a.id : `act_${a.account_id || a.id}`;
                  const tClean = targetId?.startsWith('act_') ? targetId : `act_${targetId}`;
                  return aClean === tClean || a.id === targetId || a.account_id === targetId;
                }) || accounts[0];

                if (!matchedAcc) return n;

                const cleanId = matchedAcc.id?.startsWith('act_') ? matchedAcc.id : `act_${matchedAcc.account_id || matchedAcc.id}`;
                const rawId = cleanId.replace(/^act_/, '');
                const accName = matchedAcc.name || n.data?.account_name || `Account ${rawId}`;
                const accCurrency = matchedAcc.currency || n.data?.currency || 'INR';

                return {
                  ...n,
                  data: {
                    ...n.data,
                    ad_account_id: cleanId,
                    adAccountId: cleanId,
                    account_id: rawId,
                    accountId: rawId,
                    account_name: accName,
                    accountName: `${accName} (${cleanId})`,
                    currency: accCurrency,
                    selected_account_label: `${accName} (${cleanId}, ${accCurrency})`,
                    label: `Meta Ads: ${accName}`,
                    title: `Meta Ads: ${accName}`,
                    subtitle: `• ${n.data?.funnels?.[0]?.optimizationEvent || n.data?.funnels?.[0]?.pixel_event || 'Purchase'}`,
                  },
                };
              }
              return n;
            })
          );
        }
      })
      .catch((err) => {
        console.warn('Canvas MCP status check fallback:', err.message);
        setMcpStatus({ connected: false });
      });
  };

  const handleStartMetaOAuth = async () => {
    try {
      const data = await mcpService.getOAuthUrl('default');
      if (data?.oauthUrl) {
        window.open(data.oauthUrl, 'MetaMcpOAuthPopup', 'width=640,height=740');
      }
    } catch (err) {
      alert('Failed to start Meta OAuth: ' + (err.response?.data?.error || err.message));
    }
  };

  // Load canvas & MCP status on mount
  useEffect(() => {
    canvasService
      .getCanvasGraph('default')
      .then((graph) => {
        if (graph) {
          const isDummySheet = (s) => {
            if (!s) return true;
            const name = s.sheetName || '';
            const url = s.sheetUrl || '';
            const tabs = Array.isArray(s.tabs) ? s.tabs : [];
            if (name.includes('Copy of Tamil') || name.includes('Catalog_Master.xlsx')) return true;
            if (url.includes('1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms')) return true;
            if (tabs.some((t) => t.name === 'Festive_Glow_Kits' || t.name === 'Daily_Skincare_Singles')) return true;
            return false;
          };

          const sanitizedNodes = (graph.nodes || []).map((node) => {
            if (node.type === 'data_warehouse') {
              const data = node.data || {};
              const sheets = Array.isArray(data.sheets) ? data.sheets : [];
              const realSheets = sheets.filter((s) => !isDummySheet(s));
              const isDummyTitle =
                data.title === 'Copy of Tamil & New Uc...' ||
                data.title === 'Excel & Drive Warehouse' ||
                data.subtitle === 'Copy of Tamil & New Uc...' ||
                data.sheetName === 'Copy of Tamil & New Uc...';

              if (realSheets.length !== sheets.length || isDummyTitle) {
                const newTitle =
                  realSheets.length > 0 && realSheets[0].sheetName
                    ? `Storage: ${realSheets[0].sheetName}`
                    : 'Data Warehouse (No Source Connected)';
                const newSubtitle =
                  realSheets.length > 0
                    ? `${realSheets.reduce((acc, s) => acc + (s.tabs?.length || 0), 0)} tabs • ${realSheets.length} sheet(s)`
                    : 'No source connected';

                return {
                  ...node,
                  data: {
                    ...data,
                    title: newTitle,
                    label: newTitle,
                    subtitle: newSubtitle,
                    sheetName: realSheets.length > 0 ? realSheets[0].sheetName : '',
                    sheets: realSheets,
                  },
                };
              }
            }

            if (node.type === 'product') {
              const data = node.data || {};
              const pName = data.productName || data.product_name || '';
              const webUrl = data.web_landing_page_url || data.webLandingPageUrl || data.landingPageUrl || '';
              if (
                pName.toLowerCase().includes('arctic pro') ||
                (pName === 'Aura Radiance Glow Elixir Kit' && !webUrl)
              ) {
                return {
                  ...node,
                  data: {
                    ...data,
                    title: 'Product Offering',
                    label: 'Product Offering',
                    productName: '',
                    product_name: '',
                    categoryFormat: 'Physical Item',
                    category_format: 'Physical Item',
                    pricing: { basePrice: '', offerPrice: '', discountTag: '' },
                    base_price: '',
                    offer_price: '',
                    target_aov: '',
                    coreUsp: '',
                    core_usp: '',
                    featuresToBenefits: [{ feature: '', benefit: '' }],
                    features_to_benefits: [{ feature: '', benefit: '' }],
                    promo_code: '',
                    default_media_url: '',
                    trustBadges: { ratingScore: '', guarantee: '' },
                    trust_rating_badge: '',
                    risk_reversal: '',
                  },
                };
              }
            }

            if (node.type === 'business_unit') {
              const data = node.data || {};
              const name = data.unitName || data.unit_name || data.label || data.title || 'Business Unit';
              return {
                ...node,
                data: {
                  ...data,
                  title: name,
                  label: name,
                },
              };
            }

            if (node.type === 'ad_channel') {
              const data = node.data || {};
              const accName = data.account_name || (data.accountName ? data.accountName.replace(/\s*\([^)]*\)$/, '').trim() : '');
              const accId = data.ad_account_id || data.adAccountId || (data.account_id ? `act_${data.account_id}` : '');
              const title = accName ? `Meta Ads: ${accName}` : accId ? `Meta Ads: ${accId}` : data.label || data.title || 'Meta Ads Channel';
              const attrKey = resolveAttributionKey(data.attributionSetting || data.attribution_setting || '7d_click_1d_view');
              const attrSpec = resolveAttributionSpec(data.attribution_spec || attrKey);
              return {
                ...node,
                data: {
                  ...data,
                  title,
                  label: title,
                  attributionSetting: attrKey,
                  attribution_setting: attrKey,
                  attribution_spec: attrSpec,
                },
              };
            }

            return node;
          });

          setNodes(sanitizedNodes);
          setEdges(graph.edges || []);
          setBusinessUnitsMeta(graph.businessUnitsMeta || {});

          // Synchronize snapshot for Chat-to-Canvas Graph State Bridge
          const snapshot = {
            nodes: sanitizedNodes,
            edges: graph.edges || [],
            businessUnitsMeta: graph.businessUnitsMeta || {},
            lastUpdated: Date.now(),
          };
          window.__NEWTON_CANVAS_GRAPH__ = snapshot;
          try {
            localStorage.setItem('newton_canvas_graph', JSON.stringify(snapshot));
          } catch {
            /* ignore */
          }
        }
      })
      .catch((err) => console.error('Failed to load canvas graph:', err));

    refreshMcpStatus();

    const onMessage = (event) => {
      if (event.data?.type === 'META_MCP_OAUTH_RESULT') {
        refreshMcpStatus();
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, []);

  const saveCanvas = useCallback((newNodes, newEdges, newMeta) => {
    const payloadNodes = newNodes ?? nodes;
    const payloadEdges = newEdges ?? edges;
    const payloadMeta = newMeta ?? businessUnitsMeta;

    // Persist live snapshot for real-time Chat-to-Canvas Graph State Bridge
    const snapshot = {
      nodes: payloadNodes,
      edges: payloadEdges,
      businessUnitsMeta: payloadMeta,
      lastUpdated: Date.now(),
    };
    window.__NEWTON_CANVAS_GRAPH__ = snapshot;
    try {
      localStorage.setItem('newton_canvas_graph', JSON.stringify(snapshot));
    } catch {
      /* ignore */
    }

    canvasService.saveCanvasGraph({
      nodes: payloadNodes,
      edges: payloadEdges,
      businessUnitsMeta: payloadMeta,
    });
  }, [nodes, edges, businessUnitsMeta]);

  // Global mouseup & Escape listener for marquee selection & dragging
  useEffect(() => {
    const handleGlobalMouseUp = () => {
      if (isMarqueeSelecting || draggingNodeId || isPanning) {
        setIsMarqueeSelecting(false);
        setSelectionBox(null);
        setIsPanning(false);
        if (draggingNodeId) {
          setDraggingNodeId(null);
          saveCanvas(nodes, edges, businessUnitsMeta);
        }
      }
    };
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        setSelectedNodeIds([]);
        setSelectionBox(null);
        setIsMarqueeSelecting(false);
      }
    };
    window.addEventListener('mouseup', handleGlobalMouseUp);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('mouseup', handleGlobalMouseUp);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isMarqueeSelecting, draggingNodeId, isPanning, nodes, edges, businessUnitsMeta, saveCanvas]);

  // Trackpad 2-finger panning & Pinch-to-zoom (Wheel listener with passive: false)
  useEffect(() => {
    const canvasEl = canvasRef.current;
    if (!canvasEl) return;

    const onWheel = (e) => {
      // Stop canvas panning & zooming when scrolling inside the Add Context Node popover
      if (e.target?.closest?.('.newton-popover') || e.target?.closest?.('.newton-add-node-popover')) {
        return;
      }

      e.preventDefault();
      if (e.ctrlKey || e.metaKey) {
        // Pinch-to-zoom / Ctrl+wheel
        const zoomDelta = -e.deltaY * 0.005;
        setZoom((prevZoom) => {
          const nextZoom = Math.min(2.5, Math.max(0.25, prevZoom + zoomDelta * prevZoom));
          const rect = canvasEl.getBoundingClientRect();
          const mouseX = e.clientX - rect.left;
          const mouseY = e.clientY - rect.top;
          setPan((prevPan) => ({
            x: mouseX - (mouseX - prevPan.x) * (nextZoom / prevZoom),
            y: mouseY - (mouseY - prevPan.y) * (nextZoom / prevZoom),
          }));
          return nextZoom;
        });
      } else {
        // Trackpad 2-finger pan or mouse wheel scroll
        setPan((prevPan) => ({
          x: prevPan.x - e.deltaX,
          y: prevPan.y - e.deltaY,
        }));
      }
    };

    canvasEl.addEventListener('wheel', onWheel, { passive: false });
    return () => canvasEl.removeEventListener('wheel', onWheel);
  }, []);

  const showNotification = (msg, type = 'success') => {
    setNotification({ msg, type });
    setTimeout(() => setNotification(null), 3500);
  };

  // Live Node Data Update from Drawer
  const handleUpdateLiveNodeData = (nodeId, updatedData) => {
    setNodes((prev) => {
      const next = prev.map((n) => (n.id === nodeId ? { ...n, data: updatedData } : n));
      const snapshot = {
        nodes: next,
        edges,
        businessUnitsMeta,
        lastUpdated: Date.now(),
      };
      window.__NEWTON_CANVAS_GRAPH__ = snapshot;
      try {
        localStorage.setItem('newton_canvas_graph', JSON.stringify(snapshot));
      } catch {
        /* ignore */
      }
      return next;
    });
    setSelectedNode((prev) => (prev?.id === nodeId ? { ...prev, data: updatedData } : prev));
  };

  // Node Save from Drawer
  const handleSaveNodeData = (nodeId, updatedData) => {
    setNodes((prev) => {
      let next = prev.map((n) => (n.id === nodeId ? { ...n, data: updatedData } : n));

      // 1-to-Many Reusability: If product node was updated, propagate commercial data to briefs
      const savedNode = prev.find((n) => n.id === nodeId);
      if (savedNode?.type === 'product') {
        const buId = savedNode.businessUnitId;
        const productsList = Array.isArray(updatedData.products) && updatedData.products.length > 0
          ? updatedData.products
          : [updatedData];
        const primaryProd = productsList[0] || {};
        next = next.map((n) => {
          if (n.type === 'marketing_brief' && n.businessUnitId === buId) {
            return {
              ...n,
              data: {
                ...n.data,
                coreOfferSummary: n.data.coreOfferSummary || primaryProd.core_usp || primaryProd.coreUsp,
                productReference: {
                  productName: primaryProd.product_name || primaryProd.productName,
                  offerPrice: primaryProd.pricing?.offerPrice || primaryProd.offer_price,
                  basePrice: primaryProd.pricing?.basePrice || primaryProd.base_price,
                  trustRating: primaryProd.trustBadges?.ratingScore || primaryProd.trust_rating_badge,
                  landingPageUrl: primaryProd.landingPageUrl || primaryProd.web_landing_page_url,
                  totalProducts: productsList.length,
                },
              },
            };
          }
          return n;
        });
      }

      saveCanvas(next, edges, businessUnitsMeta);
      return next;
    });
    setSelectedNode((prev) => (prev?.id === nodeId ? { ...prev, data: updatedData } : prev));
    showNotification('Node configuration saved and commercial data propagated!');
  };

  const handleDeleteNode = (nodeId) => {
    setNodes((prev) => {
      const nextNodes = prev.filter((n) => n.id !== nodeId);
      const nextEdges = edges.filter((e) => e.source !== nodeId && e.target !== nodeId);
      setEdges(nextEdges);
      saveCanvas(nextNodes, nextEdges, businessUnitsMeta);
      return nextNodes;
    });
    if (selectedNode?.id === nodeId) {
      setSelectedNode(null);
    }
    showNotification('Node deleted from canvas.');
  };

  // Expand / Collapse Business Unit Subgraph
  const handleToggleCollapseUnit = (unitId) => {
    setCollapsedUnitIds((prev) => {
      const next = new Set(prev);
      if (next.has(unitId)) {
        next.delete(unitId);
        showNotification('Expanded Business Unit subgraph.');
        // Shift sibling units if expanding reveals nodes that overlap
        setNodes((currentNodes) => {
          const shifted = autoShiftSiblingUnits(currentNodes, next);
          saveCanvas(shifted, edges, businessUnitsMeta);
          return shifted;
        });
      } else {
        next.add(unitId);
        showNotification('Collapsed Business Unit subgraph to clean canvas.');
      }
      return next;
    });
  };

  // Add a brand new independent Business Unit (supports 7+ parent units)
  const handleAddBusinessUnit = () => {
    const businessUnits = nodes.filter((n) => n.type === 'business_unit');
    const unitIndex = businessUnits.length + 1;
    const newBuId = `bu_brand_${Date.now()}`;
    const colorIndex = (unitIndex - 1) % BU_BRANCH_COLORS.length;

    // Subtree-aware placement: position outside the rightmost boundary of all existing subtrees + SUBTREE_GAP
    let spawnX = 420;
    if (businessUnits.length > 0) {
      let maxRightBound = 0;
      businessUnits.forEach((bu) => {
        const bounds = getBusinessUnitSubtreeBounds(bu.id, nodes, collapsedUnitIds);
        if (bounds.maxX > maxRightBound) {
          maxRightBound = bounds.maxX;
        }
      });
      spawnX = maxRightBound + SUBTREE_GAP;
    }
    const spawnY = 160;

    const newBuNode = {
      id: newBuId,
      type: 'business_unit',
      position: { x: spawnX, y: spawnY },
      businessUnitId: newBuId,
      color: BU_BRANCH_COLORS[colorIndex],
      data: {
        badge: 'ORG',
        title: `Business Unit #${unitIndex}`,
        subtitle: 'Core brand entity, region, or branch',
        unitName: `Brand Subsidiary ${unitIndex}`,
        branchType: 'D2C E-commerce',
        currency: 'INR',
        monthlyAdSpendCap: 500000,
        brandGuidelines: {
          hexCodes: BU_BRANCH_COLORS[colorIndex],
          visualTone: 'Clean aesthetic, conversion focused, premium tone',
        },
        billingAndTaxInfo: {
          taxId: `27AAAAA${unitIndex}000A1Z5`,
          billingProfile: 'Primary Corporate Account',
        },
        approvalGuardrails: {
          minRoasAlert: 2.0,
          dailySpendCapLimit: 25000,
        },
      },
    };

    // Also connect to start_context root if exists
    const rootNode = nodes.find((n) => n.type === 'start_context');
    const newEdges = [...edges];
    if (rootNode) {
      newEdges.push({
        id: `e_root_${newBuId}`,
        source: rootNode.id,
        target: newBuId,
        businessUnitId: newBuId,
        color: BU_BRANCH_COLORS[colorIndex],
      });
    }

    let nextNodes = [...nodes, newBuNode];
    nextNodes = autoShiftSiblingUnits(nextNodes, collapsedUnitIds);

    setNodes(nextNodes);
    setEdges(newEdges);
    saveCanvas(nextNodes, newEdges, businessUnitsMeta);
    setSelectedNode(newBuNode);

    // Auto-pan / Center on newly created Business Unit
    if (canvasRef.current) {
      const viewportW = canvasRef.current.clientWidth || 1000;
      const viewportH = canvasRef.current.clientHeight || 700;
      const targetPanX = Math.round(viewportW / 2 - (spawnX + NODE_WIDTH / 2) * zoom);
      const targetPanY = Math.round(viewportH / 3 - spawnY * zoom);
      setPan({ x: targetPanX, y: targetPanY });
    }

    showNotification(`Added Business Unit #${unitIndex} to canvas.`);
  };

  // Open "Add Context Node" popover anchored directly to the left of the clicked node
  const handleOpenAddNode = (sourceNode, e) => {
    e?.stopPropagation?.();

    // 1. Calculate or retrieve the bounding client rectangle of the specific node card
    const nodeEl = e?.currentTarget?.closest?.('.newton-node-card-wrapper') || e?.currentTarget;
    const nodeRect = nodeEl
      ? nodeEl.getBoundingClientRect()
      : {
          left: sourceNode.position.x * zoom + pan.x,
          top: sourceNode.position.y * zoom + pan.y,
          right: (sourceNode.position.x + NODE_WIDTH) * zoom + pan.x,
          bottom: (sourceNode.position.y + 100) * zoom + pan.y,
          width: NODE_WIDTH * zoom,
          height: 100 * zoom,
        };

    const canvasRect = canvasRef.current?.getBoundingClientRect() || {
      left: 0,
      top: 0,
      width: window.innerWidth,
      height: window.innerHeight,
    };

    const POPOVER_WIDTH = 320;
    const POPOVER_HEIGHT = 410;
    const GAP = 12;

    // 2. Position directly to the left of that specific node
    let targetLeft = (nodeRect.left - canvasRect.left) - POPOVER_WIDTH - GAP;
    // Align with the top of that specific node
    let targetTop = (nodeRect.top - canvasRect.top);

    // 3. Viewport boundary safety:
    // If opening on the left goes past the left edge of the visible canvas,
    // open neatly to the right of the node
    if (targetLeft < 16) {
      const rightAlternative = (nodeRect.right - canvasRect.left) + GAP;
      if (rightAlternative + POPOVER_WIDTH <= canvasRect.width - 16) {
        targetLeft = rightAlternative;
      } else {
        targetLeft = Math.max(16, targetLeft);
      }
    }

    // Ensure targetLeft stays within visible viewport bounds
    if (targetLeft + POPOVER_WIDTH > canvasRect.width - 16) {
      targetLeft = Math.max(16, canvasRect.width - POPOVER_WIDTH - 16);
    }
    // Ensure targetTop stays within visible viewport bounds
    if (targetTop + POPOVER_HEIGHT > canvasRect.height - 16) {
      targetTop = Math.max(16, canvasRect.height - POPOVER_HEIGHT - 16);
    }
    if (targetTop < 16) {
      targetTop = 16;
    }

    setPopoverState({
      sourceNode,
      position: {
        x: Math.round(targetLeft),
        y: Math.round(targetTop),
      },
    });
  };

  // Add child node from popover (Image 4)
  const handleAddChildNode = (sourceNodeId, childType, choiceMeta) => {
    const sourceNode = nodes.find((n) => n.id === sourceNodeId);
    const newId = `${childType}_${Date.now()}`;
    const targetBuId = sourceNode?.businessUnitId || sourceNode?.id || newId;

    // Subtree-aware child positioning: place to the right of existing children without overlapping
    const existingChildren = nodes.filter(
      (n) => n.businessUnitId === targetBuId && n.type !== 'business_unit' && n.type !== 'start_context'
    );
    let newX;
    let newY;
    if (existingChildren.length > 0) {
      const rightmostX = Math.max(...existingChildren.map((c) => c.position.x));
      newX = rightmostX + NODE_WIDTH + HORIZONTAL_CHILD_GAP;
      newY = existingChildren[0]?.position?.y || (sourceNode?.position?.y || 160) + 160;
    } else {
      newX = sourceNode?.position?.x || 300;
      newY = (sourceNode?.position?.y || 160) + 160;
    }

    const defaultDataMap = {
      ad_channel: {
        badge: 'CHANNEL',
        title: 'Meta Ads: UA Ad Account 3',
        label: 'Meta Ads: UA Ad Account 3',
        subtitle: '• Purchase',
        platform: 'Meta Ads (Official MCP)',
        account_name: 'UA Ad Account 3',
        accountName: 'UA Ad Account 3 (act_1405197426806546)',
        ad_account_id: 'act_1405197426806546',
        adAccountId: 'act_1405197426806546',
        account_id: '1405197426806546',
        accountId: '1405197426806546',
        currency: 'INR',
        selected_account_label: 'UA Ad Account 3 (act_1405197426806546, INR)',
        attributionSetting: '7d_click_1d_view',
        attribution_setting: '7d_click_1d_view',
        attribution_spec: resolveAttributionSpec('7d_click_1d_view'),
        funnels: [
          {
            id: `fun_${Date.now()}`,
            name: 'Acquisition Funnel',
            rawPrompt: 'Direct offer campaign targeting high intent customers.',
            classifiedStage: 'BoFU',
            optimizationEvent: 'Purchase',
            budgetPercent: 50,
            attributionSetting: '7d_click_1d_view',
            attribution_setting: '7d_click_1d_view',
            attribution_spec: resolveAttributionSpec('7d_click_1d_view'),
          },
        ],
      },
      product: {
        badge: 'OFFERING',
        title: 'Product Offering',
        label: 'Product Offering',
        subtitle: '1 Product Configured',
        products: [
          {
            id: `prod_${Date.now()}_1`,
            product_name: '',
            productName: '',
            category_format: 'Physical Item',
            categoryFormat: 'Physical Item',
            seasonality: 'Evergreen',
            base_price: '',
            offer_price: '',
            target_aov: '',
            pricing: { basePrice: '', offerPrice: '', discountTag: '' },
            core_usp: '',
            coreUsp: '',
            promo_code: '',
            default_media_url: '',
            is_web_enabled: true,
            isWebEnabled: true,
            web_landing_page_url: '',
            web_tracking_pixel_id: '',
            is_mobile_enabled: false,
            isMobileEnabled: false,
            mobile_target_type: 'In-App Deep Linking',
            mobile_deep_link_url: '',
            features_to_benefits: [{ feature: '', benefit: '' }],
            featuresToBenefits: [{ feature: '', benefit: '' }],
            trust_badges: { ratingScore: '', guarantee: '' },
            trustBadges: { ratingScore: '', guarantee: '' },
            trust_rating_badge: '',
            risk_reversal: '',
          },
        ],
        productName: '',
        product_name: '',
        categoryFormat: 'Physical Item',
        category_format: 'Physical Item',
        pricing: { basePrice: '', offerPrice: '', discountTag: '' },
        base_price: '',
        offer_price: '',
        target_aov: '',
        coreUsp: '',
        core_usp: '',
        featuresToBenefits: [{ feature: '', benefit: '' }],
        features_to_benefits: [{ feature: '', benefit: '' }],
        promo_code: '',
        default_media_url: '',
        trustBadges: { ratingScore: '', guarantee: '' },
        trust_rating_badge: '',
        risk_reversal: '',
        is_web_enabled: true,
        isWebEnabled: true,
      },
      data_warehouse: {
        badge: 'STORAGE',
        title: 'Data Warehouse (No Source Connected)',
        label: 'Data Warehouse (No Source Connected)',
        subtitle: 'No source connected',
        sheets: [],
      },
      marketing_brief: {
        badge: 'BRIEF',
        title: 'Marketing Brief',
        subtitle: 'Campaign strategy & angles',
        coreOfferSummary: 'Diwali special flat 30% off with free thermal gloves on orders above ₹1999.',
        messagingStrategy: { angle: 'Problem-Agitate-Solve (PAS)' },
        creativeGuidelines: { callToAction: 'Shop Now', toneOfVoice: 'Luxury / Premium' },
        targetAudiencePersona: {
          demographics: 'Men & Women, 24-40 yrs',
          geoTags: 'Tier-1 Metros (Delhi, Mumbai, Bengaluru)',
          temperature: 'Warm',
        },
      },
      business_unit: {
        badge: 'ORG',
        title: 'New Business Unit',
        subtitle: 'Core brand entity',
        unitName: 'New Brand Subsidiary',
        branchType: 'D2C E-commerce',
        currency: 'INR',
        monthlyAdSpendCap: 500000,
        global_ios_app_store_url: '',
        global_android_play_store_url: '',
        meta_app_id: '',
      },
    };

    const newNode = {
      id: newId,
      type: childType,
      position: { x: newX, y: newY },
      businessUnitId: targetBuId,
      data: {
        badge: choiceMeta?.badge || 'NODE',
        title: choiceMeta?.title || 'New Node',
        subtitle: choiceMeta?.subtitle || '',
        ...defaultDataMap[childType],
      },
    };

    const newEdge = {
      id: `e_${sourceNodeId}_${newId}_${Date.now()}`,
      source: sourceNodeId,
      target: newId,
      businessUnitId: targetBuId,
    };

    let nextNodes = [...nodes, newNode];
    nextNodes = autoShiftSiblingUnits(nextNodes, collapsedUnitIds);
    const nextEdges = [...edges, newEdge];
    setNodes(nextNodes);
    setEdges(nextEdges);
    saveCanvas(nextNodes, nextEdges, businessUnitsMeta);
    setSelectedNode(newNode);
    showNotification(`Added ${choiceMeta?.title || 'Node'} to workflow.`);
  };

  // Sync Brief to All Funnels in Business Unit
  const handleSyncBriefToFunnels = (briefNodeId, briefData) => {
    const briefNode = nodes.find((n) => n.id === briefNodeId);
    if (!briefNode) return;
    const buId = briefNode.businessUnitId;

    setNodes((prev) => {
      const next = prev.map((n) => {
        if (n.type === 'ad_channel' && n.businessUnitId === buId) {
          const currentFunnels = n.data.funnels || [{}];
          const updatedFunnels = currentFunnels.map((f, idx) => {
            const isBoFU = (f.auto_detected_stage || f.classifiedStage || '').toUpperCase().includes('BOFU') || idx === 0;
            // Retain stage-specific prompt if already customized, otherwise apply synced strategy
            const fallbackPrompt = isBoFU
              ? (f.funnel_prompt_box || f.rawPrompt || briefData.coreOfferSummary || 'Diwali BoFU special discount offer')
              : (f.funnel_prompt_box || f.rawPrompt || `${briefData.messagingStrategy?.angle || 'Problem-Agitate-Solve'}: ${briefData.coreOfferSummary || ''}`);

            return {
              ...f,
              rawPrompt: fallbackPrompt,
              funnel_prompt_box: fallbackPrompt,
              marketing_angle: briefData.messagingStrategy?.angle || briefData.marketing_angle || f.marketing_angle,
              tone_of_voice: briefData.creativeGuidelines?.toneOfVoice || briefData.tone_of_voice || f.tone_of_voice,
              cta_button: briefData.creativeGuidelines?.callToAction || briefData.cta_button || f.cta_button,
              target_persona: briefData.targetAudiencePersona?.demographics || briefData.target_persona || f.target_persona,
              target_geo: briefData.targetAudiencePersona?.geoTags || briefData.target_geo || f.target_geo,
              target_kpi: briefData.targetKpi || briefData.target_kpi || f.target_kpi,
            };
          });
          return { ...n, data: { ...n.data, funnels: updatedFunnels } };
        }
        return n;
      });
      saveCanvas(next, edges, businessUnitsMeta);
      return next;
    });
    showNotification('Synchronized brief strategy across all funnel stages without overwriting custom prompts!');
  };

  // Node Dragging & Group Dragging Handlers
  const handleNodeMouseDown = (e, nodeId) => {
    if (e.button !== 0) return; // Only drag with left mouse button
    e.stopPropagation();

    const clickedNode = nodes.find((n) => n.id === nodeId);
    if (!clickedNode) return;

    let targetSelectedIds = selectedNodeIds;

    // If clicked node is already in selected group, drag all selected together
    if (selectedNodeIds.includes(nodeId)) {
      targetSelectedIds = selectedNodeIds;
    } else if (e.shiftKey || e.ctrlKey || e.metaKey) {
      targetSelectedIds = [...selectedNodeIds, nodeId];
      setSelectedNodeIds(targetSelectedIds);
    } else {
      // Dragging an unselected node without Shift/Ctrl makes it the only active selected node
      targetSelectedIds = [nodeId];
      setSelectedNodeIds([nodeId]);
      setSelectedNode(clickedNode);
    }

    setDraggingNodeId(nodeId);

    // Save starting canvas coordinates for mouse
    const canvasRect = canvasRef.current.getBoundingClientRect();
    dragStartMouseRef.current = {
      x: (e.clientX - canvasRect.left - pan.x) / zoom,
      y: (e.clientY - canvasRect.top - pan.y) / zoom,
    };

    // Save initial coordinates of all selected nodes to maintain exact relative distance
    const initialPositions = {};
    nodes.forEach((n) => {
      if (targetSelectedIds.includes(n.id)) {
        initialPositions[n.id] = { ...n.position };
      }
    });
    dragStartPositionsRef.current = initialPositions;
  };

  const handleMouseMove = (e) => {
    // 1. Right-Click Marquee Box Selection
    if (isMarqueeSelecting && selectionBox && canvasRef.current) {
      const canvasRect = canvasRef.current.getBoundingClientRect();
      const currentX = (e.clientX - canvasRect.left - pan.x) / zoom;
      const currentY = (e.clientY - canvasRect.top - pan.y) / zoom;

      const minX = Math.min(selectionBox.startX, currentX);
      const maxX = Math.max(selectionBox.startX, currentX);
      const minY = Math.min(selectionBox.startY, currentY);
      const maxY = Math.max(selectionBox.startY, currentY);

      // Check collision/intersection with all visible nodes (card width 240, height ~120)
      const intersectingIds = visibleNodes
        .filter((node) => {
          const nodeLeft = node.position.x;
          const nodeRight = node.position.x + 240;
          const nodeTop = node.position.y;
          const nodeBottom = node.position.y + 120;

          return (
            minX <= nodeRight &&
            maxX >= nodeLeft &&
            minY <= nodeBottom &&
            maxY >= nodeTop
          );
        })
        .map((n) => n.id);

      setSelectedNodeIds(intersectingIds);
      setSelectionBox((prev) => (prev ? { ...prev, currentX, currentY } : null));
      return;
    }

    // 2. Multi-Node Synchronized Group Dragging (dx, dy delta applied to all selected nodes)
    if (draggingNodeId && canvasRef.current) {
      const canvasRect = canvasRef.current.getBoundingClientRect();
      const currentMouseX = (e.clientX - canvasRect.left - pan.x) / zoom;
      const currentMouseY = (e.clientY - canvasRect.top - pan.y) / zoom;

      const dx = currentMouseX - dragStartMouseRef.current.x;
      const dy = currentMouseY - dragStartMouseRef.current.y;
      const initialPositions = dragStartPositionsRef.current;

      setNodes((prev) =>
        prev.map((n) => {
          if (initialPositions[n.id]) {
            return {
              ...n,
              position: {
                x: Math.round(initialPositions[n.id].x + dx),
                y: Math.round(initialPositions[n.id].y + dy),
              },
            };
          }
          return n;
        })
      );
      return;
    }

    // 3. Canvas Panning
    if (isPanning) {
      setPan({
        x: e.clientX - panStart.x,
        y: e.clientY - panStart.y,
      });
    }
  };

  const handleMouseUp = () => {
    if (isMarqueeSelecting) {
      setIsMarqueeSelecting(false);
      setSelectionBox(null);
    }
    if (draggingNodeId) {
      setDraggingNodeId(null);
      saveCanvas(nodes, edges, businessUnitsMeta);
    }
    if (isPanning) {
      setIsPanning(false);
    }
  };

  const handleCanvasMouseDown = (e) => {
    // 1. Right mouse button (button === 2): Start Marquee Box Selection
    if (e.button === 2) {
      e.preventDefault();
      e.stopPropagation();
      const canvasRect = canvasRef.current.getBoundingClientRect();
      const startX = (e.clientX - canvasRect.left - pan.x) / zoom;
      const startY = (e.clientY - canvasRect.top - pan.y) / zoom;

      setIsMarqueeSelecting(true);
      setSelectionBox({ startX, startY, currentX: startX, currentY: startY });

      // Clear previous selection if not holding Shift/Ctrl
      if (!e.shiftKey && !e.ctrlKey && !e.metaKey) {
        setSelectedNodeIds([]);
        setSelectedNode(null);
      }
      setPopoverState(null);
      return;
    }

    // 2. Left mouse button (button === 0) on empty canvas: Clear selection & Pan
    if (e.button === 0) {
      const isCard = e.target.closest('.newton-node-card-wrapper') || e.target.closest('button') || e.target.closest('input') || e.target.closest('.newton-popover');
      if (!isCard) {
        setSelectedNodeIds([]);
        setSelectedNode(null);
        setIsPanning(true);
        setPanStart({ x: e.clientX - pan.x, y: e.clientY - pan.y });
        setPopoverState(null);
      }
    }
  };

  const handleSelectNode = (node, e) => {
    if (e?.shiftKey || e?.ctrlKey || e?.metaKey) {
      setSelectedNodeIds((prev) =>
        prev.includes(node.id) ? prev.filter((id) => id !== node.id) : [...prev, node.id]
      );
    } else {
      setSelectedNodeIds([node.id]);
      setSelectedNode(node);
    }
  };

  const handleDeleteSelectedNodes = () => {
    if (selectedNodeIds.length === 0) return;
    if (!window.confirm(`Delete ${selectedNodeIds.length} selected nodes from canvas?`)) return;

    setNodes((prev) => {
      const nextNodes = prev.filter((n) => !selectedNodeIds.includes(n.id));
      const nextEdges = edges.filter(
        (e) => !selectedNodeIds.includes(e.source) && !selectedNodeIds.includes(e.target)
      );
      setEdges(nextEdges);
      saveCanvas(nextNodes, nextEdges, businessUnitsMeta);
      return nextNodes;
    });
    setSelectedNodeIds([]);
    setSelectedNode(null);
    showNotification(`Deleted ${selectedNodeIds.length} nodes from canvas.`);
  };

  // Trigger Intent Classification & Variation Synthesis (Supports Multi-Funnel Arrays)
  const handleTriggerGenerate = async (node, customPrompt, customFunnels) => {
    const rawPrompt =
      customPrompt ||
      node.data?.funnels?.[0]?.funnel_prompt_box ||
      node.data?.funnels?.[0]?.rawPrompt ||
      'Diwali special flat 30% off on winter kits, ends midnight.';

    const funnels = customFunnels || node.data?.funnels || [];

    showNotification(
      funnels.length > 1
        ? `AI Engine: Synthesizing variations across ${funnels.length} funnel stages...`
        : 'AI Engine: Classifying intent & synthesizing variations...',
      'info'
    );

    try {
      const result = await canvasService.generateVariations({
        workspaceId: 'default',
        businessUnitId: node.businessUnitId,
        targetNodeId: node.id,
        funnelPrompt: rawPrompt,
        funnels,
      });

      // Update matched worksheet tab on ad_channel node state for live visual feedback
      if (result.funnelsResults?.length > 0) {
        setNodes((prev) =>
          prev.map((n) => {
            if (n.id === node.id) {
              const updatedFunnels = (n.data?.funnels || []).map((fn, idx) => {
                const match =
                  result.funnelsResults.find((fr) => fr.funnel_id === fn.funnel_id) ||
                  result.funnelsResults[idx];
                return match
                  ? {
                      ...fn,
                      auto_detected_stage: match.auto_detected_stage,
                      pixel_event: match.pixel_event,
                      matched_worksheet_tab: match.matched_worksheet_tab,
                      generated_variations: match.generated_variations,
                    }
                  : fn;
              });
              return { ...n, data: { ...n.data, funnels: updatedFunnels } };
            }
            return n;
          })
        );
      }

      setModalData(result);
      setIsModalOpen(true);
    } catch (err) {
      showNotification(`Generation error: ${err.message}`, 'error');
    }
  };

  const handleDeployToMeta = async (selectedVariation, options = {}) => {
    const adChannelNode =
      selectedNode?.type === 'ad_channel' ? selectedNode : nodes.find((n) => n.type === 'ad_channel');
    const adAccountId = adChannelNode?.data?.adAccountId || 'act_354818122576852';

    if (options.funnels && options.funnels.length > 0) {
      return await canvasService.deployToMeta({
        workspaceId: 'default',
        adAccountId,
        funnels: options.funnels,
      });
    }

    return await canvasService.deployToMeta({
      workspaceId: 'default',
      adAccountId,
      funnelPayload: {
        stage: modalData?.funnelIntent?.stage || 'ToFU',
        name: selectedVariation?.name || 'Campaign',
        optimizationEvent: modalData?.funnelIntent?.optimizationEvent || 'Purchase',
        variation: selectedVariation,
      },
    });
  };

  // Compute Hidden Nodes based on Collapsed Business Units
  const hiddenNodeIds = new Set();
  collapsedUnitIds.forEach((buId) => {
    nodes.forEach((n) => {
      if (n.businessUnitId === buId && n.id !== buId && n.type !== 'start_context') {
        hiddenNodeIds.add(n.id);
      }
    });
  });

  const visibleNodes = nodes.filter((n) => !hiddenNodeIds.has(n.id));
  const visibleEdges = edges.filter(
    (e) => !hiddenNodeIds.has(e.source) && !hiddenNodeIds.has(e.target)
  );

  // Business Unit child counters
  const getChildCountForBu = (buId) => {
    return nodes.filter(
      (n) => n.businessUnitId === buId && n.id !== buId && n.type !== 'start_context'
    ).length;
  };

  // Resolve edge stroke color based on business unit
  const getEdgeColor = (edge) => {
    const buNodes = nodes.filter((n) => n.type === 'business_unit');
    const buIndex = buNodes.findIndex((b) => b.id === edge.businessUnitId);
    if (buIndex >= 0) {
      return BU_BRANCH_COLORS[buIndex % BU_BRANCH_COLORS.length];
    }
    return '#cbd5e1';
  };

  // Resolve parent node for drawer lineage
  const selectedNodeParent = selectedNode
    ? nodes.find((n) => edges.some((e) => e.target === selectedNode.id && e.source === n.id))
    : null;

  return (
    <div
      onContextMenu={(e) => e.preventDefault()}
      style={{
        display: 'flex',
        flexDirection: 'column',
        width: '100%',
        height: '100%',
        backgroundColor: '#ffffff',
        position: 'relative',
        overflow: 'hidden',
      }}
      onMouseMove={handleMouseMove}
      onMouseUp={handleMouseUp}
    >
      {/* Top Header Bar */}
      <header
        style={{
          height: 52,
          minHeight: 52,
          backgroundColor: '#ffffff',
          borderBottom: '1px solid #e2e8f0',
          padding: '0 20px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          zIndex: 20,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
          <div>
            <div style={{ fontSize: 14, fontWeight: 700, color: '#0f172a' }}>
              AI Context Canvas Workspace
            </div>
            <div style={{ fontSize: 11, color: '#64748b' }}>
              Multi-Unit Governance • Isolated Subgraphs • 100% Real DB Persistence
            </div>
          </div>
        </div>

        {/* Action Controls */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          {/* Multi-selection count indicator & bulk delete */}
          {selectedNodeIds.length > 1 && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <div
                style={{
                  padding: '4px 10px',
                  borderRadius: 8,
                  backgroundColor: '#eff6ff',
                  border: '1px solid #bfdbfe',
                  color: '#1d4ed8',
                  fontSize: 11.5,
                  fontWeight: 600,
                  display: 'flex',
                  alignItems: 'center',
                  gap: 6,
                }}
              >
                <span>✓ {selectedNodeIds.length} nodes selected</span>
                <button
                  onClick={() => setSelectedNodeIds([])}
                  title="Clear selection (Esc)"
                  style={{
                    background: 'none',
                    border: 'none',
                    color: '#3b82f6',
                    cursor: 'pointer',
                    fontSize: 12,
                    fontWeight: 700,
                    padding: '0 2px',
                  }}
                >
                  ✕
                </button>
              </div>

              <button
                onClick={handleDeleteSelectedNodes}
                style={{
                  padding: '5px 10px',
                  borderRadius: 8,
                  border: '1px solid #fecaca',
                  backgroundColor: '#fef2f2',
                  color: '#dc2626',
                  fontSize: 11.5,
                  fontWeight: 600,
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 4,
                }}
              >
                🗑 Delete ({selectedNodeIds.length})
              </button>
            </div>
          )}

          {/* Add Independent Business Unit */}
          <button
            onClick={handleAddBusinessUnit}
            style={{
              padding: '6px 12px',
              borderRadius: 8,
              border: '1px solid #cbd5e1',
              backgroundColor: '#f8fafc',
              color: '#0f172a',
              fontSize: 12,
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            + Add Business Unit
          </button>

          {/* Quick Generate Action */}
          <button
            onClick={() => {
              const channelNode = nodes.find((n) => n.type === 'ad_channel');
              if (channelNode) handleTriggerGenerate(channelNode);
              else showNotification('No Ad Channel node found on canvas.', 'error');
            }}
            style={{
              padding: '6px 12px',
              borderRadius: 8,
              border: 'none',
              backgroundColor: '#0f172a',
              color: '#ffffff',
              fontSize: 12,
              fontWeight: 600,
              boxShadow: '0 2px 8px rgba(15, 23, 42, 0.15)',
              cursor: 'pointer',
            }}
          >
            ⚡ Run Context Engine
          </button>

          {/* Zoom controls */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 4,
              backgroundColor: '#f8fafc',
              padding: '2px 4px',
              borderRadius: 8,
              border: '1px solid #e2e8f0',
            }}
          >
            <button
              onClick={() => setZoom((z) => Math.max(0.4, z - 0.1))}
              style={{ width: 24, height: 24, borderRadius: 4, border: 'none', backgroundColor: 'transparent', fontSize: 13, color: '#475569', cursor: 'pointer' }}
            >
              -
            </button>
            <span style={{ fontSize: 11, fontWeight: 600, color: '#475569', minWidth: 36, textAlign: 'center' }}>
              {Math.round(zoom * 100)}%
            </span>
            <button
              onClick={() => setZoom((z) => Math.min(1.8, z + 0.1))}
              style={{ width: 24, height: 24, borderRadius: 4, border: 'none', backgroundColor: 'transparent', fontSize: 13, color: '#475569', cursor: 'pointer' }}
            >
              +
            </button>
            <button
              onClick={() => {
                setZoom(1);
                setPan({ x: 40, y: 30 });
              }}
              style={{ padding: '2px 6px', borderRadius: 4, border: 'none', backgroundColor: 'transparent', fontSize: 10.5, color: '#2563eb', fontWeight: 600, cursor: 'pointer' }}
            >
              Reset
            </button>
          </div>

          <div className="newton-live-badge" style={{ marginLeft: 4 }}>
            <LivePulseDot />
            <span>Scoped Isolation</span>
          </div>
        </div>
      </header>

      {/* Floating Notification Toast */}
      {notification && (
        <div
          style={{
            position: 'absolute',
            top: 64,
            left: '50%',
            transform: 'translateX(-50%)',
            padding: '8px 16px',
            borderRadius: 8,
            backgroundColor: notification.type === 'error' ? '#ef4444' : '#0f172a',
            color: '#ffffff',
            fontSize: 12,
            fontWeight: 600,
            boxShadow: '0 8px 24px rgba(0,0,0,0.15)',
            zIndex: 50,
          }}
        >
          {notification.msg}
        </div>
      )}

      {/* Canvas Viewport with Dotted Background (Image 2) */}
      <div
        ref={canvasRef}
        onMouseDown={handleCanvasMouseDown}
        onContextMenu={(e) => e.preventDefault()}
        style={{
          flex: 1,
          width: '100%',
          height: '100%',
          cursor: isMarqueeSelecting
            ? 'crosshair'
            : isPanning
            ? 'grabbing'
            : draggingNodeId
            ? 'grabbing'
            : 'grab',
          position: 'relative',
          overflow: 'hidden',
          backgroundColor: '#f8fafc',
          backgroundImage: 'radial-gradient(circle, #cbd5e1 1.2px, transparent 1.2px)',
          backgroundSize: '20px 20px',
        }}
      >
        <div
          style={{
            transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
            transformOrigin: '0 0',
            width: '100%',
            height: '100%',
            position: 'absolute',
            top: 0,
            left: 0,
          }}
        >
          {/* Smooth Curved Connecting Edges (Image 2) */}
          <svg
            style={{
              position: 'absolute',
              top: 0,
              left: 0,
              width: 6000,
              height: 6000,
              pointerEvents: 'none',
              overflow: 'visible',
            }}
          >
            {visibleEdges.map((edge) => {
              const srcNode = nodes.find((n) => n.id === edge.source);
              const tgtNode = nodes.find((n) => n.id === edge.target);
              if (!srcNode || !tgtNode) return null;

              // Source bottom "+" button point
              const x1 = srcNode.position.x + 120;
              const y1 = srcNode.position.y + 80;

              // Target top point
              const x2 = tgtNode.position.x + 120;
              const y2 = tgtNode.position.y;

              const dy = Math.max(30, (y2 - y1) * 0.55);
              const pathData = `M ${x1} ${y1} C ${x1} ${y1 + dy}, ${x2} ${y2 - dy}, ${x2} ${y2}`;
              const strokeColor = getEdgeColor(edge);

              return (
                <g key={edge.id}>
                  {/* Outer line */}
                  <path
                    d={pathData}
                    fill="none"
                    stroke={strokeColor}
                    strokeWidth="2"
                    strokeOpacity="0.75"
                  />
                  {/* Small connecting circular node dot on target */}
                  <circle cx={x2} cy={y2} r="3.5" fill={strokeColor} />
                </g>
              );
            })}
          </svg>

          {/* Right-Click Marquee Box Selection Overlay */}
          {selectionBox && (
            <div
              style={{
                position: 'absolute',
                left: Math.min(selectionBox.startX, selectionBox.currentX),
                top: Math.min(selectionBox.startY, selectionBox.currentY),
                width: Math.abs(selectionBox.currentX - selectionBox.startX),
                height: Math.abs(selectionBox.currentY - selectionBox.startY),
                backgroundColor: 'rgba(59, 130, 246, 0.12)',
                border: '1.5px dashed #2563eb',
                borderRadius: 4,
                pointerEvents: 'none',
                zIndex: 100,
              }}
            />
          )}

          {/* Render Compact Node Cards */}
          {visibleNodes.map((node) => {
            const isMulti = selectedNodeIds.includes(node.id);
            const isSingle = selectedNode?.id === node.id;
            return (
              <div
                key={node.id}
                className="newton-node-card-wrapper"
                style={{
                  position: 'absolute',
                  left: node.position.x,
                  top: node.position.y,
                  zIndex: isMulti || isSingle ? 25 : 15,
                }}
              >
                <CanvasNodeCard
                  node={node}
                  isSelected={isSingle}
                  isMultiSelected={isMulti}
                  isCollapsed={collapsedUnitIds.has(node.id)}
                  collapsedChildCount={getChildCountForBu(node.id)}
                  onToggleCollapse={handleToggleCollapseUnit}
                  onSelectNode={handleSelectNode}
                  onDeleteNode={handleDeleteNode}
                  onOpenAddNode={handleOpenAddNode}
                  onDragStart={handleNodeMouseDown}
                  mcpStatus={mcpStatus}
                  onReconnectMeta={handleStartMetaOAuth}
                />
              </div>
            );
          })}
        </div>

        {/* Add Context Node Popover: Mounted outside transformed container for pixel-perfect viewport alignment */}
        {popoverState && (
          <div
            className="newton-popover"
            onWheel={(e) => e.stopPropagation()}
            onPointerDown={(e) => e.stopPropagation()}
            onMouseDown={(e) => e.stopPropagation()}
          >
            <AddNodePopover
              sourceNode={popoverState.sourceNode}
              position={popoverState.position}
              onClose={() => setPopoverState(null)}
              onAddChildNode={handleAddChildNode}
            />
          </div>
        )}

        {/* Working Canvas Minimap Navigator (Part 1.3 requirement) */}
        {(() => {
          const xs = visibleNodes.map((n) => n.position.x);
          const ys = visibleNodes.map((n) => n.position.y);
          const minX = Math.min(0, ...(xs.length ? xs : [0])) - 80;
          const maxX = Math.max(1600, ...(xs.length ? xs : [1600])) + NODE_WIDTH + 100;
          const minY = Math.min(0, ...(ys.length ? ys : [0])) - 60;
          const maxY = Math.max(900, ...(ys.length ? ys : [900])) + NODE_HEIGHT + 100;
          const mapW = maxX - minX;
          const mapH = maxY - minY;

          const viewportW = canvasDimensions.width || 1000;
          const viewportH = canvasDimensions.height || 700;

          const vpLeft = ((-pan.x / zoom - minX) / mapW) * 154 + 8;
          const vpTop = ((-pan.y / zoom - minY) / mapH) * 64 + 8;
          const vpWidth = Math.max(16, (viewportW / zoom / mapW) * 154);
          const vpHeight = Math.max(12, (viewportH / zoom / mapH) * 64);

          return (
            <div
              style={{
                position: 'absolute',
                bottom: 20,
                right: 20,
                width: 170,
                height: 110,
                backgroundColor: '#ffffff',
                borderRadius: 10,
                border: '1px solid #cbd5e1',
                boxShadow: '0 4px 16px rgba(15, 23, 42, 0.1)',
                overflow: 'hidden',
                zIndex: 30,
                pointerEvents: 'auto',
              }}
            >
              <div
                style={{
                  padding: '4px 8px',
                  backgroundColor: '#f8fafc',
                  borderBottom: '1px solid #e2e8f0',
                  fontSize: 9.5,
                  fontWeight: 700,
                  color: '#64748b',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                }}
              >
                <span>MINIMAP</span>
                <span>{visibleNodes.length} nodes</span>
              </div>
              <svg style={{ width: '100%', height: '100%', backgroundColor: '#f8fafc' }}>
                {visibleNodes.map((n) => {
                  const mx = ((n.position.x - minX) / mapW) * 154 + 8;
                  const my = ((n.position.y - minY) / mapH) * 64 + 8;
                  return (
                    <rect
                      key={n.id}
                      x={Math.max(2, Math.min(154, mx))}
                      y={Math.max(2, Math.min(74, my))}
                      width="12"
                      height="7"
                      rx="2"
                      fill={n.type === 'business_unit' ? '#3b82f6' : '#94a3b8'}
                    />
                  );
                })}
                {/* Viewport Indicator */}
                <rect
                  x={Math.max(2, Math.min(150, vpLeft))}
                  y={Math.max(2, Math.min(70, vpTop))}
                  width={Math.min(156, vpWidth)}
                  height={Math.min(74, vpHeight)}
                  fill="rgba(59, 130, 246, 0.08)"
                  stroke="#3b82f6"
                  strokeWidth="1.2"
                  strokeDasharray="2 2"
                  rx="2"
                />
              </svg>
            </div>
          );
        })()}
      </div>

      {/* Right Slide-Over / Node Configuration Drawer (Image 3) */}
      {selectedNode && (
        <NodeConfigDrawer
          key={selectedNode.id}
          isOpen={Boolean(selectedNode)}
          node={selectedNode}
          parentNode={selectedNodeParent}
          allNodes={nodes}
          onClose={() => setSelectedNode(null)}
          onUpdateNode={handleUpdateLiveNodeData}
          onSaveNode={handleSaveNodeData}
          onDeleteNode={handleDeleteNode}
          onTriggerGenerate={handleTriggerGenerate}
          onTriggerDeploy={handleDeployToMeta}
          onSyncBriefToFunnels={handleSyncBriefToFunnels}
        />
      )}

      {/* Generated Ad Variations Review Modal */}
      <VariationsModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        data={modalData}
        onDeployVariation={handleDeployToMeta}
      />
    </div>
  );
}
