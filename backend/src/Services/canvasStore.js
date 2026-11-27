import mongoose from 'mongoose';
import { isMongoConnected } from '../config/db.js';
import { CanvasGraph } from '../Models/CanvasGraph.js';

const memoryCanvasStore = new Map();
const isDbReady = () => mongoose.connection.readyState === 1 || isMongoConnected;

export function getDefaultCanvasSeed(workspaceId = 'default') {
  const rootId = 'root_start';
  const bu1Id = 'bu_brand_1';
  const ac1Id = 'ac_1';
  const mb1Id = 'mb_1';
  const prod1Id = 'prod_1';
  const dw1Id = 'dw_1';

  return {
    workspaceId,
    nodes: [
      {
        id: rootId,
        type: 'start_context',
        position: { x: 420, y: 30 },
        businessUnitId: bu1Id,
        data: {
          badge: 'START CONTEXT',
          title: 'check',
          subtitle: 'Registered Flow Root',
        },
      },
      {
        id: bu1Id,
        type: 'business_unit',
        position: { x: 420, y: 160 },
        businessUnitId: bu1Id,
        data: {
          badge: 'ORG',
          title: 'Business Unit',
          subtitle: 'Core brand entity, region, or ...',
          unitName: 'Aura Luxe Wellness',
          branchType: 'D2C E-commerce',
          currency: 'INR',
          monthlyAdSpendCap: 500000,
          brandGuidelines: {
            logoUrl: 'https://images.unsplash.com/photo-1544367567-0f2fcb009e0b?w=120&auto=format&fit=crop&q=80',
            hexCodes: '#4F46E5, #10B981, #0F172A',
            visualTone: 'Clean aesthetic, minimalist, premium organic, trustworthy healthcare tone',
          },
          billingAndTaxInfo: {
            taxId: '27AAAAA0000A1Z5',
            billingProfile: 'HDFC Corporate Card 4921',
          },
          assignedTeamMembers: 'Utsav (Lead), Aditi (Creative), Rahul (Media Buyer)',
          global_ios_app_store_url: 'https://apps.apple.com/app/id647123991',
          global_android_play_store_url: 'https://play.google.com/store/apps/details?id=in.auraluxe.wellness',
          meta_app_id: 'fb_app_9921820',
          approvalGuardrails: {
            minRoasAlert: 2.2,
            dailySpendCapLimit: 25000,
          },
        },
      },
      {
        id: ac1Id,
        type: 'ad_channel',
        position: { x: 40, y: 320 },
        businessUnitId: bu1Id,
        data: {
          badge: 'CHANNEL',
          title: 'Meta Ads: UA Ad Accou...',
          subtitle: '• Purchase',
          platform: 'Meta Ads (Official MCP)',
          accountName: 'Meta Ads: UA Ad Account (act_1161306233741303)',
          adAccountId: 'act_1161306233741303',
          tokenScopes: ['ads_read', 'ads_management', 'business_management'],
          tokenStatus: 'valid',
          performance_goal_key: 'WEBSITE_CONVERSIONS',
          performance_goal_label: 'Maximize number of conversions (Website)',
          optimization_goal: 'OFFSITE_CONVERSIONS',
          billing_event: 'IMPRESSIONS',
          campaign_objective: 'OUTCOME_SALES',
          conversion_location: 'WEBSITE',
          destination_type: 'WEBSITE',
          custom_event_type: 'PURCHASE',
          funnels: [
            {
              id: 'funnel_1',
              name: 'Festive Flash Sale Campaign',
              rawPrompt: 'Diwali special flat 30% off on Radiance Glow Elixir with free Rose Quartz Roller, ends midnight. Drive immediate conversions.',
              classifiedStage: 'BoFU',
              optimizationEvent: 'Purchase',
              performance_goal_key: 'WEBSITE_CONVERSIONS',
              performance_goal_label: 'Maximize number of conversions (Website)',
              optimization_goal: 'OFFSITE_CONVERSIONS',
              billing_event: 'IMPRESSIONS',
              campaign_objective: 'OUTCOME_SALES',
              conversion_location: 'WEBSITE',
              destination_type: 'WEBSITE',
              custom_event_type: 'PURCHASE',
              targetingType: 'Cart Abandoners & 30-Day Website Engagers',
              budgetPercent: 50,
              pixelId: 'pixel_9921820491',
              generatedVariations: [],
              lastDeployedAt: null,
            },
          ],
        },
      },
      {
        id: mb1Id,
        type: 'marketing_brief',
        position: { x: 290, y: 320 },
        businessUnitId: bu1Id,
        data: {
          badge: 'BRIEF',
          title: 'Marketing Brief',
          subtitle: 'Target audience, value prop...',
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
        },
      },
      {
        id: prod1Id,
        type: 'product',
        position: { x: 540, y: 320 },
        businessUnitId: bu1Id,
        data: {
          badge: 'OFFERING',
          title: 'Product',
          subtitle: 'SKU catalog, pricing tiers, a...',
          productName: 'Aura Radiance Glow Elixir (30ml)',
          category: 'Skincare / Organic Serum',
          productFormat: 'Physical Item',
          landingPageUrl: 'https://auraluxe.in/products/glow-elixir',
          is_web_enabled: true,
          isWebEnabled: true,
          web_landing_page_url: 'https://auraluxe.in/products/glow-elixir',
          webLandingPageUrl: 'https://auraluxe.in/products/glow-elixir',
          web_tracking_pixel_id: 'pixel_9921820491',
          webTrackingPixelId: 'pixel_9921820491',
          is_mobile_enabled: true,
          isMobileEnabled: true,
          mobile_target_type: 'In-App Deep Linking',
          mobileTargetType: 'In-App Deep Linking',
          mobile_deep_link_url: 'auraluxe://product/glow-elixir',
          app_deep_link_uri: 'auraluxe://product/glow-elixir',
          appDeepLinkUri: 'auraluxe://product/glow-elixir',
          pricing: {
            basePrice: 1999,
            discountTag: 'Flat 30% OFF Diwali Special',
            targetAov: 2499,
          },
          featuresToBenefits: [
            { feature: '10% Niacinamide + Vitamin C', benefit: 'Clears acne marks & evens skin tone in 14 days' },
            { feature: 'Cold-pressed Botanical Base', benefit: 'Zero sticky residue, fast absorption' },
            { feature: 'Dermatologically Tested', benefit: 'Safe for sensitive and acne-prone skin' },
          ],
          coreUsp: '100% Organic clinical-grade serum with visible glow in 14 days guaranteed or full refund.',
          trustElements: {
            reviewScore: '4.8/5 (1,240+ verified buyer reviews)',
            badge: 'Ayush Certified & Cruelty Free',
            guarantee: '14-Day Money Back Guarantee',
            mediaUrls: 'https://images.unsplash.com/photo-1620916566398-39f1143ab7be?w=600&auto=format&fit=crop&q=80',
          },
          seasonality: 'Seasonal / Festive Gifting Trigger',
        },
      },
      {
        id: dw1Id,
        type: 'data_warehouse',
        position: { x: 790, y: 320 },
        businessUnitId: bu1Id,
        data: {
          badge: 'STORAGE',
          title: 'Data Warehouse (No Source Connected)',
          label: 'Data Warehouse (No Source Connected)',
          subtitle: 'No source connected',
          sheets: [],
          columnMapping: {
            itemId: 'SKU_ID',
            title: 'Product_Title',
            price: 'Regular_Price',
            salePrice: 'Offer_Price',
            landingLink: 'PDP_URL',
            imageLink: 'Drive_Creative_Image_URL',
            videoLink: 'Drive_UGC_Video_URL',
          },
          driveAssets: [],
          directAgentCommand: '',
        },
      },
    ],
    edges: [
      { id: 'e_root_bu', source: rootId, target: bu1Id, businessUnitId: bu1Id },
      { id: 'e_bu_ac', source: bu1Id, target: ac1Id, businessUnitId: bu1Id },
      { id: 'e_bu_mb', source: bu1Id, target: mb1Id, businessUnitId: bu1Id },
      { id: 'e_bu_prod', source: bu1Id, target: prod1Id, businessUnitId: bu1Id },
      { id: 'e_bu_dw', source: bu1Id, target: dw1Id, businessUnitId: bu1Id },
    ],
    businessUnitsMeta: {
      [bu1Id]: {
        unitId: bu1Id,
        unitName: 'Aura Luxe Wellness',
        colorHex: '#4F46E5',
        isCollapsed: false,
      },
    },
  };
}

export function sanitizeCanvasDataWarehouseNodes(graph) {
  if (!graph || !Array.isArray(graph.nodes)) return graph;
  let modified = false;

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

  const cleanedNodes = graph.nodes.map((node) => {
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
        modified = true;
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
    return node;
  });

  if (modified) {
    return { ...graph, nodes: cleanedNodes };
  }
  return graph;
}

export async function getCanvasGraph(workspaceId = 'default') {
  if (isDbReady()) {
    let doc = await CanvasGraph.findOne({ workspaceId }).lean();
    if (!doc) {
      const seed = getDefaultCanvasSeed(workspaceId);
      doc = (await CanvasGraph.create(seed)).toObject();
    }
    const sanitized = sanitizeCanvasDataWarehouseNodes(doc);
    if (sanitized !== doc) {
      await CanvasGraph.updateOne({ workspaceId }, { $set: { nodes: sanitized.nodes } });
      doc = sanitized;
    }
    return doc;
  }

  if (!memoryCanvasStore.has(workspaceId)) {
    memoryCanvasStore.set(workspaceId, getDefaultCanvasSeed(workspaceId));
  }
  const current = memoryCanvasStore.get(workspaceId);
  const sanitized = sanitizeCanvasDataWarehouseNodes(current);
  if (sanitized !== current) {
    memoryCanvasStore.set(workspaceId, sanitized);
  }
  return sanitized;
}

export async function saveCanvasGraph(workspaceId = 'default', payload = {}) {
  const { nodes = [], edges = [], businessUnitsMeta = {} } = payload;
  const updates = {
    nodes,
    edges,
    businessUnitsMeta,
  };

  if (isDbReady()) {
    const doc = await CanvasGraph.findOneAndUpdate(
      { workspaceId },
      { $set: updates },
      { new: true, upsert: true }
    ).lean();
    return doc;
  }

  const current = await getCanvasGraph(workspaceId);
  const updated = {
    ...current,
    ...updates,
    updatedAt: new Date(),
  };
  memoryCanvasStore.set(workspaceId, updated);
  return updated;
}

/**
 * Resolves a Business Unit by its name, title, slug, or ID from the canvas graph,
 * and traverses downstream connected nodes & edges to return the isolated workflow graph.
 *
 * @param {string} unitName - The Business Unit name, slug, or ID
 * @param {string} workspaceId - Target workspace
 * @returns {Promise<{
 *   workspaceId: string,
 *   businessUnitId: string,
 *   businessUnitNode: object,
 *   unitName: string,
 *   nodes: Array<object>,
 *   edges: Array<object>,
 *   meta: object
 * }>}
 */
export async function getWorkflowGraphByBusinessUnitName(unitName, workspaceId = 'default') {
  const canvas = await getCanvasGraph(workspaceId);
  const nodes = canvas.nodes || [];
  const edges = canvas.edges || [];

  const rawQuery = String(unitName || '').trim();
  const queryLower = rawQuery.toLowerCase();
  const queryNormalized = queryLower.replace(/[-_]+/g, ' ').replace(/\s+/g, ' ').trim();

  // Find all Business Unit nodes on the canvas
  const businessUnitNodes = nodes.filter((n) => n.type === 'business_unit');

  if (businessUnitNodes.length === 0) {
    const err = new Error(`No Business Unit nodes exist on the canvas for workspace "${workspaceId}".`);
    err.statusCode = 404;
    err.availableUnits = [];
    throw err;
  }

  // Matching strategy:
  // 1. Exact match on ID or businessUnitId
  // 2. Exact match on unitName, unit_name, name, title
  // 3. Normalized slug / phrase match (e.g. "aura-luxe-wellness" === "aura luxe wellness")
  // 4. Case-insensitive substring match
  // 5. Fallback check inside businessUnitsMeta
  let matchedBu = businessUnitNodes.find(
    (n) => n.id.toLowerCase() === queryLower || (n.businessUnitId && n.businessUnitId.toLowerCase() === queryLower)
  );

  if (!matchedBu) {
    matchedBu = businessUnitNodes.find((n) => {
      const d = n.data || {};
      const uName = String(d.unitName || d.unit_name || d.name || d.title || '').trim().toLowerCase();
      return uName === queryLower;
    });
  }

  if (!matchedBu) {
    matchedBu = businessUnitNodes.find((n) => {
      const d = n.data || {};
      const uName = String(d.unitName || d.unit_name || d.name || d.title || '')
        .toLowerCase()
        .replace(/[-_]+/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
      return uName === queryNormalized;
    });
  }

  if (!matchedBu) {
    matchedBu = businessUnitNodes.find((n) => {
      const d = n.data || {};
      const uName = String(d.unitName || d.unit_name || d.name || d.title || '').toLowerCase();
      return uName.includes(queryLower) || queryLower.includes(uName);
    });
  }

  if (!matchedBu && canvas.businessUnitsMeta) {
    for (const [metaId, metaObj] of Object.entries(canvas.businessUnitsMeta)) {
      const metaName = String(metaObj.unitName || metaObj.name || '').toLowerCase();
      if (metaName === queryLower || metaName.includes(queryLower)) {
        matchedBu = businessUnitNodes.find((n) => n.id === metaId || n.businessUnitId === metaId);
        if (matchedBu) break;
      }
    }
  }

  // If still not found, throw error with list of available Business Units
  if (!matchedBu) {
    const availableUnits = businessUnitNodes.map(
      (n) => n.data?.unitName || n.data?.title || n.id
    );
    const err = new Error(
      `Business Unit "${rawQuery}" not found on canvas (workspace: "${workspaceId}"). Available Business Units: ${
        availableUnits.length ? availableUnits.map((u) => `"${u}"`).join(', ') : 'None'
      }`
    );
    err.statusCode = 404;
    err.availableUnits = availableUnits;
    throw err;
  }

  const resolvedUnitId = matchedBu.id;
  const resolvedUnitName =
    matchedBu.data?.unitName || matchedBu.data?.title || matchedBu.data?.name || resolvedUnitId;

  // Graph Traversal (BFS) starting from matched Business Unit node
  const visitedNodeIds = new Set([resolvedUnitId]);
  const queue = [resolvedUnitId];

  while (queue.length > 0) {
    const currentId = queue.shift();
    for (const edge of edges) {
      if (edge.source === currentId) {
        if (!visitedNodeIds.has(edge.target)) {
          const targetNode = nodes.find((n) => n.id === edge.target);
          if (targetNode) {
            visitedNodeIds.add(edge.target);
            queue.push(edge.target);
          }
        }
      }
    }
  }

  // Also include any node explicitly tagged with this businessUnitId (excluding start_context root)
  for (const node of nodes) {
    if (
      node.type !== 'start_context' &&
      (node.businessUnitId === resolvedUnitId || node.businessUnitId === matchedBu.businessUnitId)
    ) {
      visitedNodeIds.add(node.id);
    }
  }

  // Collect isolated subgraph nodes & edges
  const matchedNodes = nodes.filter((n) => visitedNodeIds.has(n.id));
  const matchedEdges = edges.filter(
    (e) => visitedNodeIds.has(e.source) && visitedNodeIds.has(e.target)
  );

  return {
    workspaceId,
    businessUnitId: resolvedUnitId,
    businessUnitNode: matchedBu,
    unitName: resolvedUnitName,
    nodes: matchedNodes,
    edges: matchedEdges,
    meta: canvas.businessUnitsMeta?.[resolvedUnitId] || {},
  };
}

