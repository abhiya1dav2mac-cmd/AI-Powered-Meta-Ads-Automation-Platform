/**
 * Node Data Context Compiler
 * Serializes raw canvas workflow nodes and edges of a matched Business Unit
 * into a structured, dependency-ordered "AI Context Object".
 */
import {
  META_PERFORMANCE_GOAL_MAP,
  resolvePerformanceGoalKey,
  resolveAttributionKey,
  resolveAttributionSpec,
} from '../config/metaPerformanceGoals.config.js';
import { buildPromotedObject } from './metaAdPayloadBuilder.js';
import { prepareCampaignParameters } from './campaignPreparationService.js';

/**
 * Topologically sorts nodes in the subgraph based on directed edges.
 * Uses Kahn's algorithm (indegree-based BFS).
 *
 * @param {Array<object>} nodes
 * @param {Array<object>} edges
 * @returns {{ sortedNodes: Array<object>, executionOrder: Array<object> }}
 */
export function topologicalSortNodes(nodes = [], edges = []) {
  if (!nodes || nodes.length <= 1) {
    return {
      sortedNodes: [...(nodes || [])],
      executionOrder: (nodes || []).map((n) => ({
        id: n.id,
        type: n.type,
        title: n.data?.title || n.data?.unitName || n.data?.productName || n.type,
      })),
    };
  }

  const nodeMap = new Map();
  const inDegree = new Map();
  const adj = new Map();

  for (const node of nodes) {
    nodeMap.set(node.id, node);
    inDegree.set(node.id, 0);
    adj.set(node.id, []);
  }

  // Populate graph edges within the subgraph
  for (const edge of edges) {
    if (inDegree.has(edge.source) && inDegree.has(edge.target)) {
      adj.get(edge.source).push(edge.target);
      inDegree.set(edge.target, (inDegree.get(edge.target) || 0) + 1);
    }
  }

  // Priority queue: business_unit nodes first if in-degree is 0, then others
  const queue = [];
  for (const [id, deg] of inDegree.entries()) {
    if (deg === 0) {
      const node = nodeMap.get(id);
      if (node?.type === 'business_unit') {
        queue.unshift(id); // Place root BU first
      } else {
        queue.push(id);
      }
    }
  }

  const sortedNodes = [];
  const visited = new Set();

  while (queue.length > 0) {
    const currentId = queue.shift();
    if (visited.has(currentId)) continue;
    visited.add(currentId);

    const currentNode = nodeMap.get(currentId);
    if (currentNode) {
      sortedNodes.push(currentNode);
    }

    const neighbors = adj.get(currentId) || [];
    for (const neighborId of neighbors) {
      const newDeg = (inDegree.get(neighborId) || 1) - 1;
      inDegree.set(neighborId, newDeg);
      if (newDeg === 0) {
        queue.push(neighborId);
      }
    }
  }

  // Append any nodes not reached (e.g. disconnected nodes or cycles)
  for (const node of nodes) {
    if (!visited.has(node.id)) {
      sortedNodes.push(node);
      visited.add(node.id);
    }
  }

  const executionOrder = sortedNodes.map((n, idx) => ({
    stepIndex: idx + 1,
    id: n.id,
    type: n.type,
    title: n.data?.title || n.data?.unitName || n.data?.productName || n.type,
    badge: n.data?.badge || n.type.toUpperCase(),
  }));

  return { sortedNodes, executionOrder };
}

/**
 * Validates the completeness of a Business Unit workflow graph
 * and checks for required downstream nodes (brief, product, ad_channel).
 *
 * @param {Array<object>} nodes
 * @param {object} businessUnit
 * @returns {{ isValid: boolean, missingNodes: Array<string>, warnings: Array<string> }}
 */
export function validateWorkflowGraph(nodes = [], businessUnit = {}) {
  const nodeTypes = new Set(nodes.map((n) => n.type));
  const missingNodes = [];
  const warnings = [];

  const buName = businessUnit.unitName || businessUnit.title || 'Business Unit';

  if (!nodeTypes.has('ad_channel')) {
    missingNodes.push('ad_channel');
    warnings.push(
      `Missing "ad_channel" node: "${buName}" has no ad channel configured. Automated ad deployment and campaign activation cannot proceed.`
    );
  }

  if (!nodeTypes.has('marketing_brief')) {
    missingNodes.push('marketing_brief');
    warnings.push(
      `Missing "marketing_brief" node: "${buName}" has no marketing brief. Ad copy angles, customer personas, and strategic hooks will need default assumptions.`
    );
  }

  if (!nodeTypes.has('product')) {
    missingNodes.push('product');
    warnings.push(
      `Missing "product" node: "${buName}" has no product catalog entry. Pricing, USPs, and destination URLs must be specified manually.`
    );
  }

  return {
    isValid: missingNodes.length === 0,
    missingNodes,
    warnings,
  };
}

/**
 * Derives dynamic, ordered workflow execution steps from the sorted nodes.
 *
 * @param {Array<object>} sortedNodes
 * @param {object} categorized
 * @returns {Array<object>}
 */
export function generateWorkflowExecutionPlan(sortedNodes = [], categorized = {}) {
  const steps = [];
  let stepIndex = 1;

  if (categorized.businessUnit) {
    const bu = categorized.businessUnit;
    steps.push({
      step: stepIndex++,
      phase: 'FOUNDATION',
      nodeType: 'business_unit',
      name: `Initialize ${bu.unitName || 'Brand'} Guardrails`,
      description: `Enforce currency (${bu.currency || 'INR'}), monthly spend cap (${bu.currency || '₹'}${bu.monthlyAdSpendCap || 500000}), and min ROAS guardrail (${bu.approvalGuardrails?.minRoasAlert || 2.0}).`,
      data: {
        unitId: bu.id,
        unitName: bu.unitName,
        brandTone: bu.brandGuidelines?.visualTone,
        guardrails: bu.approvalGuardrails,
      },
    });
  }

  if (categorized.dataWarehouses?.length) {
    for (const dw of categorized.dataWarehouses) {
      steps.push({
        step: stepIndex++,
        phase: 'INGESTION',
        nodeType: 'data_warehouse',
        name: `Ingest Catalog Feeds & Assets (${dw.title || 'Storage'})`,
        description: `Read active sheets/tabs and link Drive creatives for product generation.`,
        data: {
          nodeId: dw.id,
          sheets: (dw.sheets || []).map((s) => ({
            sheetName: s.sheetName,
            activeTabs: (s.tabs || []).filter((t) => t.selected !== false).map((t) => t.name),
          })),
          driveAssetCount: (dw.driveAssets || []).length,
        },
      });
    }
  }

  if (categorized.products?.length) {
    steps.push({
      step: stepIndex++,
      phase: 'OFFERING',
      nodeType: 'product',
      name: `Map Product Catalog (${categorized.products.length} Products Configured)`,
      description: `Configured ${categorized.products.length} distinct product offering(s): ${categorized.products.map(p => `"${p.productName}" (₹${p.offerPrice || p.pricing?.offerPrice || 0})`).join(', ')}.`,
      data: {
        totalProducts: categorized.products.length,
        products: categorized.products.map((p) => ({
          productId: p.id,
          productName: p.productName,
          categoryFormat: p.categoryFormat,
          coreUsp: p.coreUsp,
          pricing: p.pricing,
          landingPageUrl: p.landingPageUrl,
          featuresCount: (p.featuresToBenefits || []).length,
        })),
      },
    });
  }

  if (categorized.marketingBriefs?.length) {
    for (const brief of categorized.marketingBriefs) {
      steps.push({
        step: stepIndex++,
        phase: 'STRATEGY',
        nodeType: 'marketing_brief',
        name: `Apply Strategy Brief (${brief.title || 'Marketing Brief'})`,
        description: `Target ${brief.targetAudiencePersona?.demographics || 'Audience'} with ${brief.messagingStrategy?.angle || 'PAS'} angle. Offer: "${brief.coreOfferSummary || 'N/A'}"`,
        data: {
          nodeId: brief.id,
          coreOfferSummary: brief.coreOfferSummary,
          angle: brief.messagingStrategy?.angle,
          callToAction: brief.creativeGuidelines?.callToAction || 'Shop Now',
          targetRoas: brief.campaignObjectives?.targetRoas,
        },
      });
    }
  }

  if (categorized.adChannels?.length) {
    for (const ch of categorized.adChannels) {
      const funnels = ch.funnels || [];
      const launchParams = ch.campaignLaunchParameters || prepareCampaignParameters(ch);
      steps.push({
        step: stepIndex++,
        phase: 'EXECUTION',
        nodeType: 'ad_channel',
        name: `Synthesize & Deploy Ad Channels (${ch.accountName || ch.platform || 'Meta Ads'})`,
        description: `Configure ${funnels.length} funnel(s) with ODAX v21.0 [${launchParams.perfGoalLabel} → ${launchParams.convLoc}] and dispatch compliant ad variations.`,
        details: {
          campaignLaunchParameters: launchParams,
          performance_goal_key: launchParams.perfGoalKey,
          performance_goal_label: launchParams.perfGoalLabel,
          optimization_goal: launchParams.optGoal,
          billing_event: launchParams.billingEvent,
          campaign_objective: launchParams.campObj,
          conversion_location: launchParams.convLoc,
          destination_type: launchParams.destination_type,
          custom_event_type: launchParams.customEventType,
          promoted_object: launchParams.promoted_object || ch.promoted_object,
          attribution_setting: launchParams.attribution_setting || ch.attribution_setting,
          attributionSetting: launchParams.attributionSetting || ch.attributionSetting,
          attribution_spec: launchParams.attribution_spec || ch.attribution_spec,
        },
        campaignLaunchParameters: launchParams,
        data: {
          nodeId: ch.id,
          platform: ch.platform,
          adAccountId: ch.adAccountId,
          campaignLaunchParameters: launchParams,
          performance_goal_key: launchParams.perfGoalKey,
          performance_goal_label: launchParams.perfGoalLabel,
          optimization_goal: launchParams.optGoal,
          billing_event: launchParams.billingEvent,
          campaign_objective: launchParams.campObj,
          conversion_location: launchParams.convLoc,
          destination_type: launchParams.destination_type,
          custom_event_type: launchParams.customEventType,
          promoted_object: launchParams.promoted_object || ch.promoted_object,
          attribution_setting: launchParams.attribution_setting || ch.attribution_setting,
          attributionSetting: launchParams.attributionSetting || ch.attributionSetting,
          attribution_spec: launchParams.attribution_spec || ch.attribution_spec,
          funnels: funnels.map((f) => ({
            name: f.name,
            stage: f.classifiedStage,
            event: f.optimizationEvent,
            budgetPercent: f.budgetPercent,
            performance_goal_key: f.performance_goal_key || launchParams.perfGoalKey,
            optimization_goal: f.optimization_goal || launchParams.optGoal,
            conversion_location: f.conversion_location || launchParams.convLoc,
            attribution_setting: f.attribution_setting || launchParams.attribution_setting,
            attribution_spec: f.attribution_spec || launchParams.attribution_spec,
          })),
        },
      });
    }
  }

  return steps;
}

/**
 * Builds a formatted Markdown summary string for direct injection into LLM prompts.
 *
 * @param {object} context
 * @returns {string}
 */
export function formatAiContextMarkdown(context) {
  const { businessUnit, products, marketingBriefs, dataWarehouses, adChannels, validation, workflowSteps } = context;

  const lines = [
    `# AI CONTEXT: BUSINESS UNIT WORKFLOW [${businessUnit?.unitName || 'Unnamed'}]`,
    `Business Unit ID: ${businessUnit?.id || 'N/A'} | Status: ${validation.isValid ? 'READY' : 'INCOMPLETE'}`,
    `Currency: ${businessUnit?.currency || 'INR'} | Monthly Spend Cap: ${businessUnit?.currency || '₹'}${businessUnit?.monthlySpendCap || businessUnit?.monthlyAdSpendCap || 500000}`,
  ];

  if (businessUnit?.min_roas_guardrail || businessUnit?.max_cpa_limit || businessUnit?.assigned_marketer) {
    lines.push(`Guardrails & Ownership: Min ROAS ${businessUnit.min_roas_guardrail || '1.5'}x | Max CPA ₹${businessUnit.max_cpa_limit || '450'} | Owner: ${businessUnit.assigned_marketer || 'abhishek@newton.ai'} | Auto-Alert: ${businessUnit.auto_alert_on_cap ? 'ON' : 'OFF'}`);
  }

  if (businessUnit?.brandGuidelines?.visualTone) {
    lines.push(`Brand Visual Tone: ${businessUnit.brandGuidelines.visualTone} (Colors: ${businessUnit.brandGuidelines.hexCodes || '#4F46E5'})`);
  }
  if (businessUnit?.approvalGuardrails) {
    lines.push(`Safety Guardrails: Min ROAS ${businessUnit.approvalGuardrails.minRoasAlert || 2.0}, Daily Cap Limit ${businessUnit.currency || '₹'}${businessUnit.approvalGuardrails.dailySpendCapLimit || 25000}`);
  }

  // Global Mobile App Store Routing (Inherited by all child products)
  const hasGlobalStores =
    businessUnit?.global_ios_app_store_url ||
    businessUnit?.global_android_play_store_url ||
    businessUnit?.app_store_url ||
    businessUnit?.play_store_url ||
    businessUnit?.meta_app_id;

  if (hasGlobalStores) {
    const iosUrl = businessUnit.global_ios_app_store_url || businessUnit.app_store_url || 'Not Set';
    const androidUrl = businessUnit.global_android_play_store_url || businessUnit.play_store_url || 'Not Set';
    const appId = businessUnit.meta_app_id || businessUnit.sdk_id || 'Not Set';
    lines.push(`Global Mobile App Store Configuration (Inherited by all products):`);
    lines.push(`  • iOS App Store URL: ${iosUrl}`);
    lines.push(`  • Android Play Store URL: ${androidUrl}`);
    lines.push(`  • Meta App ID / SDK ID: ${appId}`);
  }

  if (validation.warnings?.length > 0) {
    lines.push('\n### ⚠️ WORKFLOW VALIDATION NOTICES:');
    for (const warn of validation.warnings) {
      lines.push(`- ${warn}`);
    }
  }

  if (products?.length > 0) {
    lines.push(`\n### 📦 PRODUCTS / CATALOG (Total Products: ${products.length}):`);
    lines.push(`Strict Isolation Rule: This Business Unit owns ${products.length} distinct product offering(s). Each product has independent commercial pricing, unique destination URLs, and its own dedicated feature-to-benefit mapping. Keep features strictly scoped to their respective product.\n`);

    products.forEach((p, idx) => {
      const num = idx + 1;
      const currency = businessUnit?.currency || 'INR';
      const currSymbol = currency === 'USD' ? '$' : currency === 'EUR' ? '€' : '₹';
      lines.push(`================================================================================`);
      lines.push(`PRODUCT ${num} OF ${products.length}: ${p.productName || 'Product'} [ID: ${p.id}]`);
      lines.push(`--------------------------------------------------------------------------------`);
      lines.push(`• Category / Format: ${p.categoryFormat || 'Physical Item'} | Seasonality: ${p.seasonality || 'Evergreen'}`);
      lines.push(`• Commercial Pricing: Base ${currSymbol}${p.basePrice || 0} | Offer ${currSymbol}${p.offerPrice || 0}${p.targetAov ? ` | Target AOV: ${currSymbol}${p.targetAov}` : ''}${p.promo_code ? ` | Promo Code: ${p.promo_code}` : ''}`);
      if (p.coreUsp) {
        lines.push(`• Flagship Core USP: "${p.coreUsp}"`);
      }
      if (p.default_media_url) {
        lines.push(`• Default Media Asset: ${p.default_media_url}`);
      }
      if (p.isWebEnabled) {
        lines.push(`• Web Destination: ${p.landingPageUrl || 'N/A'}${p.webTrackingPixelId ? ` (Meta Pixel: ${p.webTrackingPixelId})` : ''}`);
      }
      if (p.isMobileEnabled) {
        lines.push(`• Mobile App Destination (Deep Link): ${p.mobile_deep_link_url || 'N/A'} (Routing Mode: ${p.mobileTargetType || 'In-App Deep Linking'})`);
        lines.push(`  ↳ Fallback Store URLs (Inherited from Parent Business Unit): iOS: ${businessUnit?.global_ios_app_store_url || businessUnit?.app_store_url || 'N/A'} | Play Store: ${businessUnit?.global_android_play_store_url || businessUnit?.play_store_url || 'N/A'}`);
      }

      // Dynamic Feature-to-Benefit Mapping (Strictly Scoped)
      const featPairs = p.featuresToBenefits || p.features_to_benefits || [];
      const validPairs = featPairs.filter((f) => f && (f.feature || f.benefit));
      if (validPairs.length > 0) {
        lines.push(`• Features & Customer Benefits (Strictly Scoped to Product #${num} "${p.productName}"):`);
        validPairs.forEach((fp, fIdx) => {
          lines.push(`    [${fIdx + 1}] Technical Feature: "${fp.feature || 'Feature'}" → Customer Benefit: "${fp.benefit || 'Benefit'}"`);
        });
      } else {
        lines.push(`• Features & Customer Benefits: None specified.`);
      }

      const tb = p.trustBadges || p.trust_badges || {};
      const rating = tb.ratingScore || p.trust_rating_badge;
      const guarantee = tb.guarantee || p.risk_reversal;
      if (rating || guarantee) {
        lines.push(`• Trust & Guarantees: ${rating ? `Rating: ${rating}` : ''}${rating && guarantee ? ' | ' : ''}${guarantee ? `Guarantee: ${guarantee}` : ''}`);
      }
    });
    lines.push(`================================================================================\n`);
  }

  if (marketingBriefs?.length > 0) {
    lines.push('\n### 📄 MARKETING STRATEGY BRIEFS:');
    for (const b of marketingBriefs) {
      lines.push(`- **Core Offer:** ${b.coreOfferSummary || 'Direct Offer'}`);
      if (b.messagingStrategy?.angle || b.marketing_angle) lines.push(`  Copywriting Angle: ${b.messagingStrategy?.angle || b.marketing_angle}`);
      if (b.targetAudiencePersona?.demographics || b.target_persona) lines.push(`  Audience: ${b.targetAudiencePersona?.demographics || b.target_persona} (${b.targetAudiencePersona?.temperature || 'Warm'})`);
      if (b.target_geo) lines.push(`  Target Geo: ${b.target_geo}`);
      if (b.pain_points) lines.push(`  Pain Points: ${b.pain_points}`);
      if (b.campaign_objective) lines.push(`  Objective: ${b.campaign_objective}`);
      if (b.creativeGuidelines?.callToAction || b.cta_button) lines.push(`  Call To Action: ${b.creativeGuidelines?.callToAction || b.cta_button}`);
    }
  }

  if (dataWarehouses?.length > 0) {
    lines.push('\n### 🗄️ CONNECTED STORAGE & WORKSHEET ROW-RANGE FILTERING:');
    for (const dw of dataWarehouses) {
      for (const s of dw.sheets || []) {
        lines.push(`- Sheet: ${s.sheetName || 'Catalog Sheet'}`);
        for (const t of s.tabs || []) {
          if (t.selected !== false && t.isActive !== false) {
            let driveNote = '';
            if (t.driveValidation && t.driveValidation.totalDriveLinks > 0) {
              const { publicCount = 0, oauthCount = 0, totalDriveLinks = 0, allReady = false, allPublic = false } = t.driveValidation;
              if (oauthCount > 0) {
                driveNote = ` [Drive Links: ${totalDriveLinks} Ready (${publicCount} Public, ${oauthCount} via Google OAuth Proxy)${allReady ? ' ✓' : ''}]`;
              } else {
                driveNote = ` [Drive Links: ${publicCount}/${totalDriveLinks} Public${allPublic || allReady ? ' ✓' : ''}]`;
              }
            }
            const tabNote = t.tab_description_note || t.descriptionNote || 'Product feed';
            const startRow = t.start_row || 2;
            const endRow = t.end_row || (t.rowCount ? t.rowCount + 1 : '');
            const adNameCol = t.ad_name_column ? ` | Configured Ad Name Column: "${t.ad_name_column}"` : '';
            lines.push(`  - **Active Worksheet:** [${t.name || t.tabName || t.title}] "${tabNote}" (Row Range: ${startRow} to ${endRow || 'End'}, ${t.rowCount || t.itemCount || 0} rows)${adNameCol}${driveNote}`);
            if (t.columns && t.columns.length > 0) {
              lines.push(`    - Available Column Headers: [${t.columns.join(', ')}]`);
            }

            // Provide direct media URLs info for Meta Ads MCP creative ingestion
            if (t.sampleRows && t.sampleRows.length > 0) {
              const mediaSamples = t.sampleRows
                .map((r) => {
                  const mediaKey = Object.keys(r).find((k) => k.endsWith('_direct_download') || k.endsWith('_direct_image') || k.endsWith('_signed_proxy'));
                  return mediaKey ? r[mediaKey] : null;
                })
                .filter(Boolean)
                .slice(0, 3);
              if (mediaSamples.length > 0) {
                lines.push(`    - Direct Media Assets (Meta MCP Ingestion): ${mediaSamples.join(', ')}`);
              }
            }
          }
        }
      }
    }
  }

  if (adChannels?.length > 0) {
    lines.push('\n### [LOCKED META ADS CHANNEL PARAMETERS — DO NOT OVERRIDE]');
    for (const ac of adChannels) {
      const lp = ac.campaignLaunchParameters || {};
      const accId = ac.account_id || ac.ad_account_id || ac.adAccountId || 'act_1405197426806546';
      lines.push(`- **Locked Ad Account ID:** ${accId} (${ac.account_name || ac.accountName || ac.platform || 'Meta Ads'})`);
      lines.push(`  • Locked Performance Goal: [${lp.performance_goal_key || ac.performance_goal_key || 'WEBSITE_CONVERSIONS'}] — "${lp.performance_goal_label || ac.performance_goal_label || 'Maximize number of conversions'}"`);
      lines.push(`  • Locked Campaign Objective: [${lp.campaign_objective || ac.campaign_objective || 'OUTCOME_SALES'}]`);
      lines.push(`  • Locked Optimization Goal: [${lp.optimization_goal || ac.optimization_goal || 'OFFSITE_CONVERSIONS'}] | Billing Event: [${lp.billing_event || ac.billing_event || 'IMPRESSIONS'}]`);
      lines.push(`  • Locked Conversion Location / Destination: [${lp.conversion_location || ac.conversion_location || 'WEBSITE'}]`);
      if (lp.custom_event_type || ac.custom_event_type) {
        lines.push(`  • Locked Conversion Event Type: [${lp.custom_event_type || ac.custom_event_type}]`);
      }
      if (lp.promoted_object || ac.promoted_object) {
        lines.push(`  • Locked Promoted Object: ${JSON.stringify(lp.promoted_object || ac.promoted_object)}`);
      }
      const lockedAttrKey = ac.attribution_setting || ac.attributionSetting || lp.attribution_setting || '7d_click_1d_view';
      const lockedAttrSpec = ac.attribution_spec || lp.attribution_spec || resolveAttributionSpec(lockedAttrKey);
      lines.push(`  • Locked Attribution Setting: [${lockedAttrKey}]`);
      lines.push(`  • Locked Attribution Spec: ${JSON.stringify(lockedAttrSpec)}`);
      lines.push(`  • STRICT DIRECTIVE: When creating campaigns or ad sets, pass account_id="${accId}" and use the above objective, optimization_goal, and attribution_spec verbatim.`);

      for (const f of ac.funnels || []) {
        lines.push(`  - Funnel: "${f.name}" | Stage: ${f.classifiedStage || f.auto_detected_stage || 'BoFU'} | Event: ${f.custom_event_type || f.optimizationEvent || f.pixel_event || 'Purchase'} | Budget: ${f.budget_split || f.budgetPercent || 50}%`);
        if (f.performance_goal_key) {
          lines.push(`    Goal: [${f.performance_goal_key}] (${f.optimization_goal} → ${f.conversion_location})`);
        }
        if (f.audience_type) lines.push(`    Targeting: ${f.audience_type} (Exclude Purchasers: ${f.exclude_purchasers ? 'YES' : 'NO'})`);
        if (f.funnel_prompt_box || f.rawPrompt) lines.push(`    Prompt: "${f.funnel_prompt_box || f.rawPrompt}"`);
      }
    }
  }

  lines.push('\n### 🎯 ADS CREATION & ROUTING INTELLIGENCE:');
  lines.push('1. WEB CAMPAIGNS: When the campaign destination is Web, route traffic directly to the product\'s `web_landing_page_url` (with UTM parameters).');
  lines.push('2. MOBILE APP CAMPAIGNS: When the campaign destination is Mobile App:');
  lines.push('   • Primary In-App Destination (Deep Link): Always use the specific product\'s `mobile_deep_link_url` (e.g. `auraluxe://product/...`) as the direct app route so existing app users land directly on this exact product screen.');
  lines.push('   • Install & Download Fallback: Use the parent Business Unit\'s `global_ios_app_store_url` (for iOS) and `global_android_play_store_url` (for Android) as the primary app store download destination for new users.');
  lines.push('   • Attribution & Tracking: Bind the parent Business Unit\'s `meta_app_id` to the ad set for mobile app install and in-app event tracking.');
  lines.push('3. META ODAX v21.0 ZERO-DOWNGADE RULE:');
  lines.push('   • Always respect the user-configured Performance Goal and Conversion Location.');
  lines.push('   • When the goal is WEBSITE_CONVERSION_VALUE, the optimization_goal is strictly VALUE (never downgrade to OFFSITE_CONVERSIONS unless Meta API returns subcode 2446146).');
  lines.push('   • When creating Ad Sets, pass destination_type and promoted_object exactly as compiled in campaignLaunchParameters.');
  lines.push('4. CRITICAL ATTRIBUTION RULE: When creating any Meta Ad Set via `create_meta_ad_set` (or Meta Ads MCP adset creation tool), you MUST fetch `attributionSetting` and `attribution_spec` from `ACTIVE_AI_CONTEXT_LAYER` (`ad_channel` node) and pass them verbatim into the tool call. Never omit `attribution_spec` and never fall back to `1-day click` unless the user explicitly selected `1d_click` in the drawer.');
  lines.push('5. CRITICAL ROW CREATIVE RULE: When uploading worksheet rows via `upload_sheet_rows_to_meta_ads` or creating ads per row, each row\'s creative is deterministic and isolated in MongoDB. Row N\'s Meta Ad ALWAYS uses ONLY Row N\'s downloaded video/image ID and never mixes or fails across rows.');

  if (workflowSteps?.length > 0) {
    lines.push('\n### 📋 ORDERED WORKFLOW EXECUTION PLAN:');
    for (const step of workflowSteps) {
      lines.push(`${step.step}. [${step.phase}] ${step.name}: ${step.description}`);
    }
  }

  return lines.join('\n');
}

/**
 * Main Context Compiler Entry Point:
 * Transforms the raw nodes & edges of a matched Business Unit graph
 * into a structured AI Context Object.
 *
 * @param {{
 *   workspaceId: string,
 *   businessUnitId: string,
 *   businessUnitNode: object,
 *   nodes: Array<object>,
 *   edges: Array<object>
 * }} graphData
 * @returns {object} The serialized AI Context Object
 */
export function buildAgentContextFromGraph(graphData) {
  const { workspaceId = 'default', businessUnitNode, nodes = [], edges = [] } = graphData;

  // 1. Topological Sorting
  const { sortedNodes, executionOrder } = topologicalSortNodes(nodes, edges);

  // 2. Categorized Node Extraction
  const businessUnit = businessUnitNode
    ? {
        id: businessUnitNode.id,
        businessUnitId: businessUnitNode.businessUnitId || businessUnitNode.id,
        global_ios_app_store_url:
          businessUnitNode.data?.global_ios_app_store_url ||
          businessUnitNode.data?.app_store_url ||
          businessUnitNode.data?.appStoreUrl ||
          '',
        global_android_play_store_url:
          businessUnitNode.data?.global_android_play_store_url ||
          businessUnitNode.data?.play_store_url ||
          businessUnitNode.data?.playStoreUrl ||
          '',
        meta_app_id:
          businessUnitNode.data?.meta_app_id ||
          businessUnitNode.data?.metaAppId ||
          businessUnitNode.data?.sdk_id ||
          '',
        ...businessUnitNode.data,
      }
    : null;

  const productNodes = sortedNodes.filter((n) => n.type === 'product');
  const products = [];

  for (const pNode of productNodes) {
    const pData = pNode.data || {};
    const items = Array.isArray(pData.products) && pData.products.length > 0
      ? pData.products
      : [pData];

    items.forEach((item, idx) => {
      products.push({
        id: item.id || `prod_${pNode.id}_${idx + 1}`,
        nodeId: pNode.id,
        businessUnitId: pNode.businessUnitId,
        productIndex: idx + 1,
        productName: item.productName || item.product_name || item.title || pData.title || `Product ${idx + 1}`,
        product_name: item.productName || item.product_name || item.title || pData.title || `Product ${idx + 1}`,
        category: item.category || item.categoryFormat || item.category_format || 'Standard',
        categoryFormat: item.categoryFormat || item.category_format || 'Physical Item',
        category_format: item.category_format || item.categoryFormat || 'Physical Item',
        seasonality: item.seasonality || 'Evergreen',
        basePrice: item.pricing?.basePrice ?? item.base_price ?? '',
        base_price: item.pricing?.basePrice ?? item.base_price ?? '',
        offerPrice: item.pricing?.offerPrice ?? item.offer_price ?? '',
        offer_price: item.pricing?.offerPrice ?? item.offer_price ?? '',
        targetAov: item.targetAov ?? item.target_aov ?? '',
        target_aov: item.targetAov ?? item.target_aov ?? '',
        pricing: item.pricing || {
          basePrice: item.base_price ?? '',
          offerPrice: item.offer_price ?? '',
          discountTag: item.promo_code ?? '',
        },
        coreUsp: item.coreUsp || item.core_usp || '',
        core_usp: item.coreUsp || item.core_usp || '',
        promo_code: item.promo_code || item.promoCode || item.pricing?.discountTag || '',
        promoCode: item.promo_code || item.promoCode || item.pricing?.discountTag || '',
        default_media_url: item.default_media_url || item.defaultMediaUrl || '',
        defaultMediaUrl: item.default_media_url || item.defaultMediaUrl || '',
        is_web_enabled: item.is_web_enabled !== undefined ? Boolean(item.is_web_enabled) : (item.isWebEnabled !== undefined ? Boolean(item.isWebEnabled) : true),
        isWebEnabled: item.is_web_enabled !== undefined ? Boolean(item.is_web_enabled) : (item.isWebEnabled !== undefined ? Boolean(item.isWebEnabled) : true),
        landingPageUrl: item.web_landing_page_url || item.webLandingPageUrl || item.landingPageUrl || item.landing_page_url || '',
        web_landing_page_url: item.web_landing_page_url || item.webLandingPageUrl || item.landingPageUrl || item.landing_page_url || '',
        web_tracking_pixel_id: item.web_tracking_pixel_id || item.webTrackingPixelId || '',
        webTrackingPixelId: item.web_tracking_pixel_id || item.webTrackingPixelId || '',
        is_mobile_enabled: item.is_mobile_enabled !== undefined ? Boolean(item.is_mobile_enabled) : Boolean(item.isMobileEnabled),
        isMobileEnabled: item.is_mobile_enabled !== undefined ? Boolean(item.is_mobile_enabled) : Boolean(item.isMobileEnabled),
        mobile_target_type: item.mobile_target_type || item.mobileTargetType || 'In-App Deep Linking',
        mobileTargetType: item.mobile_target_type || item.mobileTargetType || 'In-App Deep Linking',
        mobile_deep_link_url: item.mobile_deep_link_url || item.mobileDeepLinkUrl || item.app_deep_link_uri || '',
        app_deep_link_uri: item.mobile_deep_link_url || item.mobileDeepLinkUrl || item.app_deep_link_uri || '',
        inherited_global_ios_app_store_url: businessUnit?.global_ios_app_store_url || businessUnit?.app_store_url || '',
        inherited_global_android_play_store_url: businessUnit?.global_android_play_store_url || businessUnit?.play_store_url || '',
        inherited_meta_app_id: businessUnit?.meta_app_id || businessUnit?.sdk_id || '',
        featuresToBenefits: item.featuresToBenefits || item.features_to_benefits || [],
        features_to_benefits: item.featuresToBenefits || item.features_to_benefits || [],
        trustBadges: item.trustBadges || item.trust_badges || { ratingScore: '', guarantee: '' },
        trust_badges: item.trustBadges || item.trust_badges || { ratingScore: '', guarantee: '' },
        trust_rating_badge: item.trust_rating_badge || item.trustBadges?.ratingScore || '',
        risk_reversal: item.risk_reversal || item.trustBadges?.guarantee || '',
      });
    });
  }

  const marketingBriefs = sortedNodes
    .filter((n) => n.type === 'marketing_brief')
    .map((n) => ({
      id: n.id,
      businessUnitId: n.businessUnitId,
      ...n.data,
    }));

  const dataWarehouses = sortedNodes
    .filter((n) => n.type === 'data_warehouse')
    .map((n) => ({
      id: n.id,
      businessUnitId: n.businessUnitId,
      ...n.data,
    }));

  const adChannels = sortedNodes
    .filter((n) => n.type === 'ad_channel')
    .map((n) => {
      const d = { ...n.data };
      const rawFunnels = Array.isArray(d.funnels) && d.funnels.length > 0 ? d.funnels : [];

      // Resolve goalKey from node data or fallback
      const resolvedGoalKey = resolvePerformanceGoalKey(d);
      const goalDef = META_PERFORMANCE_GOAL_MAP[resolvedGoalKey] || META_PERFORMANCE_GOAL_MAP.WEBSITE_CONVERSIONS;
      const conversionLocation = d.conversion_location || d.destination_type || goalDef.default_conversion_location;
      const customEventType = goalDef.requires_pixel_or_event
        ? d.custom_event_type || goalDef.default_custom_event_type || 'PURCHASE'
        : undefined;

      // Resolve Attribution Setting & Spec deterministically
      const resolvedAttributionKey = resolveAttributionKey(
        d.attributionSetting || d.attribution_setting || '7d_click_1d_view'
      );
      const resolvedAttributionSpec = resolveAttributionSpec(
        Array.isArray(d.attribution_spec) && d.attribution_spec.length > 0
          ? d.attribution_spec
          : resolvedAttributionKey
      );

      const primaryProduct = products[0] || {};
      const pixelId = d.pixel_id || d.pixelId || primaryProduct.web_tracking_pixel_id || primaryProduct.webTrackingPixelId || '';
      const appId = d.application_id || d.appId || businessUnit?.meta_app_id || businessUnit?.metaAppId || primaryProduct.meta_app_id || '';
      const storeUrl = d.object_store_url || d.storeUrl || businessUnit?.global_ios_app_store_url || businessUnit?.global_android_play_store_url || '';
      const pageId = d.page_id || d.pageId || '';

      const promotedObject = buildPromotedObject({
        goalDef,
        pixelId,
        customEventType,
        appId,
        storeUrl,
        pageId,
      });

      const campaignLaunchParameters = {
        performance_goal_key: resolvedGoalKey,
        performance_goal_label: goalDef.label,
        optimization_goal: goalDef.optimization_goal,
        billing_event: goalDef.billing_event,
        campaign_objective: goalDef.campaign_objective,
        conversion_location: conversionLocation,
        destination_type: conversionLocation,
        custom_event_type: customEventType,
        promoted_object: promotedObject,
        requires_pixel_or_event: goalDef.requires_pixel_or_event,
        promoted_object_type: goalDef.promoted_object_type,
        attribution_setting: resolvedAttributionKey,
        attributionSetting: resolvedAttributionKey,
        attribution_spec: resolvedAttributionSpec,
      };

      const funnels = (rawFunnels.length > 0
        ? rawFunnels
        : [
            {
              name: 'Primary Funnel',
              classifiedStage: 'BoFU',
              stage_type: 'BoFU',
              optimizationEvent: customEventType || 'Purchase',
              budget_split: 100,
            },
          ]
      ).map((f) => {
        const fGoalKey = resolvePerformanceGoalKey(f.performance_goal_key || f || resolvedGoalKey);
        const fGoalDef = META_PERFORMANCE_GOAL_MAP[fGoalKey] || goalDef;
        const fConvLoc = f.conversion_location || f.destination_type || conversionLocation;
        const fCustomEvent = fGoalDef.requires_pixel_or_event
          ? f.custom_event_type || customEventType || fGoalDef.default_custom_event_type || 'PURCHASE'
          : undefined;
        const fPromotedObj = buildPromotedObject({
          goalDef: fGoalDef,
          pixelId,
          customEventType: fCustomEvent,
          appId,
          storeUrl,
          pageId,
        });

        const fAttrKey = resolveAttributionKey(
          f.attributionSetting || f.attribution_setting || resolvedAttributionKey
        );
        const fAttrSpec = resolveAttributionSpec(
          Array.isArray(f.attribution_spec) && f.attribution_spec.length > 0
            ? f.attribution_spec
            : fAttrKey
        );

        return {
          ...f,
          performance_goal_key: fGoalKey,
          performance_goal_label: fGoalDef.label,
          optimization_goal: fGoalDef.optimization_goal,
          billing_event: fGoalDef.billing_event,
          campaign_objective: fGoalDef.campaign_objective,
          conversion_location: fConvLoc,
          destination_type: fConvLoc,
          custom_event_type: fCustomEvent,
          promoted_object: fPromotedObj,
          attribution_setting: fAttrKey,
          attributionSetting: fAttrKey,
          attribution_spec: fAttrSpec,
        };
      });

      const rawAccId = d.ad_account_id || d.adAccountId || d.account_id || d.accountId || 'act_1405197426806546';
      const cleanAccId = String(rawAccId).startsWith('act_') ? String(rawAccId) : `act_${rawAccId}`;
      const accName = d.account_name || d.accountName || `Meta Ads (${cleanAccId})`;

      const resolvedMetaParams = {
        campaign_objective: goalDef.campaign_objective,
        optimization_goal: goalDef.optimization_goal,
        destination_type: conversionLocation,
        conversion_location: conversionLocation,
        billing_event: goalDef.billing_event,
        promoted_object: promotedObject,
        promoted_object_type: goalDef.promoted_object_type,
        requires_pixel_or_event: goalDef.requires_pixel_or_event,
        attribution_setting: resolvedAttributionKey,
        attribution_spec: resolvedAttributionSpec,
      };

      return {
        id: n.id,
        businessUnitId: n.businessUnitId,
        ...d,
        account_id: cleanAccId,
        ad_account_id: cleanAccId,
        adAccountId: cleanAccId,
        account_name: accName,
        performance_goal_key: resolvedGoalKey,
        performance_goal_label: goalDef.label,
        optimization_goal: goalDef.optimization_goal,
        billing_event: goalDef.billing_event,
        campaign_objective: goalDef.campaign_objective,
        conversion_location: conversionLocation,
        destination_type: conversionLocation,
        custom_event_type: customEventType,
        promoted_object: promotedObject,
        resolved_meta_params: resolvedMetaParams,
        attribution_setting: resolvedAttributionKey,
        attributionSetting: resolvedAttributionKey,
        attribution_spec: resolvedAttributionSpec,
        campaignLaunchParameters: {
          ...campaignLaunchParameters,
          account_id: cleanAccId,
          ad_account_id: cleanAccId,
          adAccountId: cleanAccId,
          resolved_meta_params: resolvedMetaParams,
        },
        funnels,
      };
    });

  const categorized = {
    businessUnit,
    products,
    marketingBriefs,
    dataWarehouses,
    adChannels,
  };

  // 3. Validation & Missing Node Detection
  const validation = validateWorkflowGraph(sortedNodes, businessUnit || {});

  // 4. Execution Plan Generation
  const workflowSteps = generateWorkflowExecutionPlan(sortedNodes, categorized);

  const primaryChannel = adChannels[0];
  const primaryLaunchParams = primaryChannel?.campaignLaunchParameters || null;

  const contextObject = {
    workspaceId,
    businessUnitId: businessUnit?.id || '',
    unitName: businessUnit?.unitName || businessUnit?.title || 'Business Unit',
    validation,
    topologicalOrder: executionOrder,
    workflowSteps,
    categorized,
    businessUnit,
    products,
    marketingBriefs,
    dataWarehouses,
    adChannels,
    campaignLaunchParameters: primaryLaunchParams,
    activeAiContextLayer: {
      locked_ad_account_id: primaryChannel?.account_id || primaryChannel?.adAccountId || 'act_1405197426806546',
      locked_account_name: primaryChannel?.account_name || 'Meta Ads',
      performance_goal_key: primaryLaunchParams?.performance_goal_key || 'WEBSITE_CONVERSIONS',
      performance_goal_label: primaryLaunchParams?.performance_goal_label || 'Maximize number of conversions (Website)',
      optimization_goal: primaryLaunchParams?.optimization_goal || 'OFFSITE_CONVERSIONS',
      billing_event: primaryLaunchParams?.billing_event || 'IMPRESSIONS',
      campaign_objective: primaryLaunchParams?.campaign_objective || 'OUTCOME_SALES',
      conversion_location: primaryLaunchParams?.conversion_location || 'WEBSITE',
      destination_type: primaryLaunchParams?.destination_type || 'WEBSITE',
      custom_event_type: primaryLaunchParams?.custom_event_type || 'PURCHASE',
      promoted_object: primaryLaunchParams?.promoted_object,
      promoted_object_type: primaryLaunchParams?.promoted_object_type || 'PIXEL_EVENT',
      requires_pixel_or_event: primaryLaunchParams?.requires_pixel_or_event ?? true,
      attribution_setting: primaryLaunchParams?.attribution_setting || primaryChannel?.attribution_setting || '7d_click_1d_view',
      attributionSetting: primaryLaunchParams?.attributionSetting || primaryChannel?.attributionSetting || '7d_click_1d_view',
      attribution_spec: primaryLaunchParams?.attribution_spec || primaryChannel?.attribution_spec || resolveAttributionSpec('7d_click_1d_view'),
      resolved_meta_params: primaryChannel?.resolved_meta_params || null,
      channelCount: adChannels.length,
      primaryAccountId: primaryChannel?.account_id || primaryChannel?.adAccountId || 'Auto',
      channel: primaryLaunchParams || null,
    },
    rawNodes: sortedNodes,
    rawEdges: edges,
  };

  // 5. Generate formatted prompt block
  contextObject.aiPromptContextBlock = formatAiContextMarkdown(contextObject);

  return contextObject;
}
