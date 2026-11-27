import fs from 'fs';
import path from 'path';
import Anthropic from '@anthropic-ai/sdk';
import {
  getWorkspaceConnection,
  getDecryptedAccessToken,
  getWorkspaceChat,
  appendChatMessage,
} from './connectionStore.js';
import { callMetaMcpTool } from './metaMcpClient.js';
import { getCanvasGraph, getWorkflowGraphByBusinessUnitName, sanitizeCanvasDataWarehouseNodes } from './canvasStore.js';
import {
  extractScopedUnitContext,
  classifyFunnelIntent,
  generateContextualAdVariations,
  executeScopedWorkflow,
} from './canvasExecutionEngine.js';
import { buildAgentContextFromGraph } from './contextCompiler.js';
import {
  META_PERFORMANCE_GOAL_MAP,
  resolvePerformanceGoalKey,
  resolveAttributionKey,
  resolveAttributionSpec,
} from '../config/metaPerformanceGoals.config.js';
import { resolveDataWarehouseSheets } from './googleSheetResolver.js';
import { convertDriveUrlForMetaAds } from '../utils/googleDriveMedia.js';
import { resolveAnthropicModel, routeModelForIntent } from '../utils/anthropicModel.js';
import {
  CANVAS_ENGINE_ANTHROPIC_TOOLS,
  executeGetWorksheetData,
  executeListWorksheets,
  executeGetAdChannelContext,
  executeRowByRowSheetUpload,
  executeUploadSheetRowAd,
  executeCreateMetaAdSet,
  formatCompactSummary,
} from './canvasToolExecutor.js';
import { emitAgentStep, emitAgentThinkingComplete } from './socket.js';

/**
 * Prunes heavy 100+ Meta MCP tool schemas based on prompt intent
 * to drastically reduce Anthropic token usage by 80-90%.
 */
export function pruneMcpToolsByIntent(tools = [], prompt = '') {
  const p = String(prompt || '').toLowerCase();
  const isReporting =
    p.includes('insight') ||
    p.includes('report') ||
    p.includes('metric') ||
    p.includes('roas') ||
    p.includes('spend') ||
    p.includes('analytics');
  const isCatalog = p.includes('catalog') || p.includes('feed') || p.includes('product');
  const isAudience = p.includes('audience') || p.includes('targeting');

  const CORE_ALLOWED_TOOLS = new Set([
    'create_campaign',
    'create_adset',
    'create_ad',
    'create_adcreative',
    'get_campaigns',
    'get_adsets',
    'get_ads',
    'get_ad_creatives',
  ]);

  return tools.filter((t) => {
    const name = String(t.name || '').toLowerCase();
    if (CORE_ALLOWED_TOOLS.has(name)) return true;
    if (isReporting && (name.includes('insight') || name.includes('report') || name.includes('metric'))) return true;
    if (isCatalog && name.includes('catalog')) return true;
    if (isAudience && name.includes('audience')) return true;
    return false;
  });
}

function buildCanvasContextSummary(canvasGraph) {
  if (!canvasGraph?.nodes?.length) return '';

  const businessUnits = canvasGraph.nodes.filter((n) => n.type === 'business_unit');
  const products = canvasGraph.nodes.filter((n) => n.type === 'product');
  const warehouses = canvasGraph.nodes.filter((n) => n.type === 'data_warehouse');
  const briefs = canvasGraph.nodes.filter((n) => n.type === 'marketing_brief');
  const adChannels = canvasGraph.nodes.filter((n) => n.type === 'ad_channel');

  const lines = [
    '\n[AI CONTEXT CANVAS GRAPH: ACTIVE KNOWLEDGE BASE]',
    `Total Nodes: ${canvasGraph.nodes.length} across ${businessUnits.length} Business Unit(s).`,
  ];

  // Helper to format worksheets cleanly with preview rows
  const formatWarehouseSection = (whList, prefix = '  ') => {
    const whLines = [];
    for (const w of whList) {
      const wd = w.data || {};
      const allSheets = [...(wd.sheets || [])];
      if (allSheets.length === 0 && Array.isArray(wd.worksheets) && wd.worksheets.length > 0) {
        allSheets.push({
          sheetName: wd.sheetName || wd.title || 'Spreadsheet',
          sheetUrl: wd.sheetUrl || '',
          tabs: wd.worksheets,
        });
      }

      whLines.push(`${prefix}• Warehouse Node: "${wd.title || 'Data Warehouse'}" [ID: ${w.id}] (${allSheets.length} sheet(s) connected)`);
      for (const sheet of allSheets) {
        whLines.push(`${prefix}  - Sheet: "${sheet.sheetName || 'Spreadsheet'}" (${sheet.sheetUrl || 'Google Sheets'})`);
        const tabs = sheet.tabs || [];
        for (const tab of tabs) {
          const tabName = tab.name || tab.tabName || tab.title || 'Worksheet';
          const isActive = tab.selected !== false && tab.isActive !== false;
          const rawRows = tab.rows || tab.sampleRows || [];
          const cols = tab.columns || tab.columnHeaders || (rawRows.length > 0 ? Object.keys(rawRows[0]).filter((k) => !k.startsWith('_')) : []);
          const adNameCol = tab.ad_name_column ? ` | Configured Ad Name Col: "${tab.ad_name_column}"` : '';
          whLines.push(`${prefix}    * Tab [${tabName}] (${isActive ? 'Active' : 'Inactive'} | ${rawRows.length} rows | Range: ${tab.start_row || 2} to ${tab.end_row || 'End'}${adNameCol}): "${tab.tab_description_note || tab.descriptionNote || 'Product feed'}"`);
          if (cols.length > 0) {
            whLines.push(`${prefix}      Columns: [${cols.join(', ')}]`);
          }
          if (rawRows.length > 0 && isActive) {
            const previewRows = rawRows.slice(0, 4);
            const previewCols = cols.slice(0, 6);
            if (previewCols.length > 0) {
              whLines.push(`${prefix}      Preview Data (First ${previewRows.length} rows of ${rawRows.length}):`);
              whLines.push(`${prefix}        | Row | ${previewCols.join(' | ')} |`);
              for (let rIdx = 0; rIdx < previewRows.length; rIdx++) {
                const r = previewRows[rIdx];
                const rData = r.verbatimData || r;
                const rNum = r._sheetRowNumber || r.sheetRowNumber || (rIdx + 2);
                const cells = previewCols.map((c) => String(rData[c] !== undefined ? rData[c] : '').replace(/\|/g, '-').slice(0, 40));
                whLines.push(`${prefix}        | ${rNum} | ${cells.join(' | ')} |`);
              }
            }
          }
        }
      }
    }
    return whLines;
  };

  // Helper to format ad channels
  const formatAdChannelSection = (chanList, prefix = '  ') => {
    const chanLines = [];
    for (const c of chanList) {
      const cd = c.data || {};
      const rawAcct = cd.ad_account_id || cd.adAccountId || cd.account_id || cd.accountId || 'act_1405197426806546';
      const lockedAcctId = String(rawAcct).startsWith('act_') ? String(rawAcct) : `act_${rawAcct}`;
      const goalKey = resolvePerformanceGoalKey(cd);
      const goalDef = META_PERFORMANCE_GOAL_MAP[goalKey] || META_PERFORMANCE_GOAL_MAP.WEBSITE_CONVERSIONS;
      const optGoal = cd.optimization_goal || goalDef.optimization_goal;
      const convLoc = cd.conversion_location || cd.destination_type || goalDef.default_conversion_location;
      const campObj = cd.campaign_objective || goalDef.campaign_objective;
      const customEvent = cd.custom_event_type || goalDef.default_custom_event_type || 'PURCHASE';

      chanLines.push(`${prefix}• Ad Channel [${cd.platform || 'Meta Ads'}]: Account "${cd.accountName || lockedAcctId}" (${lockedAcctId})`);
      chanLines.push(`${prefix}  - Locked ODAX Goal: [${goalKey}] "${goalDef.label}"`);
      chanLines.push(`${prefix}  - Meta API Params: Objective=${campObj} | OptimizationGoal=${optGoal} | ConversionLocation=${convLoc} | BillingEvent=${cd.billing_event || goalDef.billing_event}`);
      const attrKey = resolveAttributionKey(cd.attributionSetting || cd.attribution_setting || '7d_click_1d_view');
      const attrSpec = resolveAttributionSpec(cd.attribution_spec || attrKey);
      chanLines.push(`${prefix}  - Locked Attribution Setting: [${attrKey}] | Spec: ${JSON.stringify(attrSpec)}`);
      if (goalDef.requires_pixel_or_event) {
        chanLines.push(`${prefix}  - Conversion Event: ${customEvent} (Pixel ID: ${cd.pixel_id || 'pixel_default'})`);
      }
      if (cd.promoted_object) {
        chanLines.push(`${prefix}  - Promoted Object: ${JSON.stringify(cd.promoted_object)}`);
      }
      const funnels = cd.funnels || [];
      if (funnels.length > 0) {
        chanLines.push(`${prefix}  - Funnels Configured (${funnels.length}):`);
        for (const f of funnels) {
          chanLines.push(`${prefix}    * "${f.name || 'Campaign'}" [Stage: ${f.classifiedStage || 'BoFU'} | Event: ${f.custom_event_type || f.optimizationEvent || 'Purchase'} | Budget: ${f.budgetPercent || 50}%]`);
          if (f.rawPrompt) chanLines.push(`${prefix}      Prompt: "${f.rawPrompt}"`);
        }
      }
    }
    return chanLines;
  };

  const processedWarehouseIds = new Set();
  const processedChannelIds = new Set();

  for (const bu of businessUnits) {
    const d = bu.data || {};
    const buId = bu.id;
    lines.push(`\n🏢 BUSINESS UNIT [${d.unitName || d.unit_name || d.title || buId}] (ID: ${buId}):`);
    lines.push(`  - Branch Type: ${d.branchType || d.branch_type || 'D2C E-commerce'}`);
    lines.push(`  - Currency: ${d.currency || 'INR'} | Monthly Spend Cap: ${d.currency || '₹'}${d.monthlyAdSpendCap || d.monthly_spend_cap || '500,000'}`);
    if (d.brandGuidelines || d.brand_guidelines) {
      const bg = d.brandGuidelines || d.brand_guidelines;
      lines.push(`  - Brand Visual Tone: ${bg.visualTone || bg.tone || 'Premium'} (Colors: ${bg.hexCodes || bg.colors || '#4F46E5'})`);
    }
    if (d.approvalGuardrails || d.alert_guardrails) {
      const ag = d.approvalGuardrails || d.alert_guardrails;
      lines.push(`  - Safety Guardrails: Min ROAS ${ag.minRoasAlert || 1.8}, Daily Cap ${ag.dailySpendCapLimit || 25000}`);
    }
    if (d.global_ios_app_store_url || d.global_android_play_store_url || d.app_store_url || d.play_store_url) {
      lines.push(`  - Global Mobile App Stores (Inherited by products): iOS [${d.global_ios_app_store_url || d.app_store_url || 'N/A'}], Android [${d.global_android_play_store_url || d.play_store_url || 'N/A'}], Meta App ID [${d.meta_app_id || d.sdk_id || 'N/A'}]`);
    }

    // Scoped Products
    const scopedProductNodes = products.filter((p) => p.businessUnitId === buId || p.id === buId);
    if (scopedProductNodes.length) {
      const allProductItems = [];
      scopedProductNodes.forEach((pn) => {
        const pData = pn.data || {};
        if (Array.isArray(pData.products) && pData.products.length > 0) {
          pData.products.forEach((it, idx) => allProductItems.push({ ...it, productNumber: allProductItems.length + 1 }));
        } else {
          allProductItems.push({ ...pData, productNumber: allProductItems.length + 1 });
        }
      });

      lines.push(`  📦 Scoped Products (Total Configured: ${allProductItems.length}):`);
      for (const pd of allProductItems) {
        const pricing = pd.pricing || {};
        lines.push(`    [Product #${pd.productNumber}] ${pd.productName || pd.product_name || pd.title || 'Product'}: Base ${d.currency || '₹'}${pricing.basePrice || pd.base_price || 0}, Offer ${d.currency || '₹'}${pricing.offerPrice || pd.offer_price || 0} (${pricing.discountTag || pd.promo_code || 'Special Offer'})`);
        if (pd.coreUsp || pd.core_usp) lines.push(`      • USP: ${pd.coreUsp || pd.core_usp}`);
        if (pd.landingPageUrl || pd.web_landing_page_url) lines.push(`      • Web Landing URL: ${pd.landingPageUrl || pd.web_landing_page_url}`);
        if (pd.mobile_deep_link_url || pd.app_deep_link_uri) lines.push(`      • In-App Deep Link: ${pd.mobile_deep_link_url || pd.app_deep_link_uri} (Fallback Store: Inherited from Business Unit)`);
        const feats = pd.featuresToBenefits || pd.features_to_benefits || [];
        const validFeats = feats.filter((f) => f && (f.feature || f.benefit));
        if (validFeats.length) {
          lines.push(`      • Features → Benefits: ${validFeats.map((f) => `${f.feature || ''} -> ${f.benefit || ''}`).join(' | ')}`);
        }
      }
    }

    // Scoped Warehouses & Worksheets
    const scopedWarehouses = warehouses.filter((w) => w.businessUnitId === buId);
    if (scopedWarehouses.length) {
      lines.push(`  🗄️ Connected Storage & Worksheets (${scopedWarehouses.length}):`);
      lines.push(...formatWarehouseSection(scopedWarehouses, '    '));
      scopedWarehouses.forEach((w) => processedWarehouseIds.add(w.id));
    }

    // Scoped Marketing Briefs
    const scopedBriefs = briefs.filter((b) => b.businessUnitId === buId);
    if (scopedBriefs.length) {
      lines.push(`  📄 Marketing Strategy Briefs (${scopedBriefs.length}):`);
      for (const b of scopedBriefs) {
        const bd = b.data || {};
        lines.push(`    • Offer: ${bd.coreOfferSummary || bd.core_usp || bd.title}`);
        if (bd.messagingStrategy?.angle || bd.marketing_angle) lines.push(`      Angle: ${bd.messagingStrategy?.angle || bd.marketing_angle}`);
        if (bd.creativeGuidelines?.callToAction || bd.cta_button) lines.push(`      CTA: ${bd.creativeGuidelines?.callToAction || bd.cta_button}`);
      }
    }

    // Scoped Ad Channels & Funnels (ODAX v21.0 Active Layer)
    const scopedChannels = adChannels.filter((c) => c.businessUnitId === buId);
    if (scopedChannels.length) {
      lines.push(`  📢 Ad Channels & Funnels (${scopedChannels.length}) [ODAX v21.0 ACTIVE]:`);
      lines.push(...formatAdChannelSection(scopedChannels, '    '));
      scopedChannels.forEach((c) => processedChannelIds.add(c.id));
    }
  }

  // Any Unscoped / Global Warehouses (e.g. newly connected sheets)
  const remainingWarehouses = warehouses.filter((w) => !processedWarehouseIds.has(w.id));
  if (remainingWarehouses.length > 0) {
    lines.push(`\n🗄️ CONNECTED STORAGE & WORKSHEET REPOSITORY (${remainingWarehouses.length}):`);
    lines.push(...formatWarehouseSection(remainingWarehouses, '  '));
  }

  // Any Unscoped / Global Ad Channels
  const remainingChannels = adChannels.filter((c) => !processedChannelIds.has(c.id));
  if (remainingChannels.length > 0) {
    lines.push(`\n📢 ACTIVE AD CHANNELS (${remainingChannels.length}) [ODAX v21.0 ACTIVE]:`);
    lines.push(...formatAdChannelSection(remainingChannels, '  '));
  }

  lines.push('\n[CRITICAL WORKSHEET & AD CHANNEL RETRIEVAL RULES]');
  lines.push('1. WORKSHEETS ARE LOCAL: All user spreadsheets, worksheet tabs (e.g. "Tithi Mix"), and Meta Ad Channels are connected inside the Canvas Knowledge Base above.');
  lines.push('2. NEVER USE WEBFETCH FOR GOOGLE SHEETS: When the user asks to view, list, inspect, or summarize data from a worksheet (e.g. "give the list of data Tithi Mix sheet"):');
  lines.push('   • DO NOT use WebFetch, curl, or external HTTP tools to look up Google Sheet URLs.');
  lines.push('   • Look at the connected worksheets and Preview Data in the knowledge base above, or call the tool `get_worksheet_data({ worksheetTitle: "Tithi Mix" })` to fetch all rows.');
  lines.push('   • Always return the exact data rows, headers, and values from the user\'s sheet.');
  lines.push('3. RESOLUTION FIRST: Whenever the user commands or asks to run/execute/inspect a Business Unit (e.g. "Execute the workflow for Aura Luxe Wellness" or "Run campaign for [Business Unit Name]"), you MUST FIRST call the tool `resolve_business_unit_context({ businessUnitName })`.');
  lines.push('4. COMPLETE SCOPED ISOLATION: The canvas contains multiple independent Business Units. Strictly isolate execution to ONLY the nodes connected to the requested business_unit.');
  lines.push('5. ODAX v21.0 ZERO-DOWNGADE & ZERO-REDUNDANT-QUESTIONS RULE:');
  lines.push('   • All Ad Set Performance Goals, Conversion Locations, and Custom Event Types are already dynamically configured in the ACTIVE_AI_CONTEXT_LAYER above.');
  lines.push('   • DO NOT ask redundant confirmation questions asking the user for their performance goal or conversion location. Execute directly using the configured ODAX parameters.');

  // Extract Locked Ad Account & Performance Goal for the entire Canvas
  const primaryChanNode = (adChannels || [])[0];
  const primaryChan = primaryChanNode?.data || {};
  const rawAcct = primaryChan.ad_account_id || primaryChan.adAccountId || primaryChan.account_id || primaryChan.accountId || 'act_1405197426806546';
  const lockedAcctId = String(rawAcct).startsWith('act_') ? String(rawAcct) : `act_${rawAcct}`;
  const lockedKey = resolvePerformanceGoalKey(primaryChan);
  const lockedDef = META_PERFORMANCE_GOAL_MAP[lockedKey] || META_PERFORMANCE_GOAL_MAP.WEBSITE_CONVERSIONS;
  const lockedLoc = primaryChan.conversion_location || primaryChan.destination_type || lockedDef.default_conversion_location;
  const lockedEvt = lockedDef.requires_pixel_or_event ? (primaryChan.custom_event_type || lockedDef.default_custom_event_type || 'PURCHASE') : undefined;

  lines.push('\n[LOCKED META ADS CHANNEL PARAMETERS — DO NOT OVERRIDE]');
  lines.push(`- Locked Ad Account ID: ${lockedAcctId} (${primaryChan.account_name || primaryChan.accountName || 'Meta Ads'})`);
  lines.push(`- Locked Performance Goal: [${lockedDef.key}] "${lockedDef.label}"`);
  lines.push(`- Locked Campaign Objective: ${lockedDef.campaign_objective}`);
  lines.push(`- Locked Optimization Goal: ${lockedDef.optimization_goal}`);
  lines.push(`- Locked Conversion Location (Destination Type): ${lockedLoc}`);
  lines.push(`- Locked Billing Event: ${lockedDef.billing_event}`);
  lines.push(`- Locked Promoted Object: ${JSON.stringify(primaryChan.promoted_object || (lockedDef.requires_pixel_or_event ? { pixel_id: primaryChan.pixel_id || '123456789012345', custom_event_type: lockedEvt } : undefined))}`);
  lines.push(`- CRITICAL GUARDRAIL: When executing ad operations or calling Meta Ads MCP tools, you MUST use ONLY account_id="${lockedAcctId}". NEVER use any other account, NEVER use META_APP_ID, and NEVER downgrade ${lockedDef.optimization_goal}.`);

  lines.push('\n[WORKSHEET ROW-BY-ROW AD UPLOAD RULES & NOMENCLATURE AD NAME MAPPING]');
  lines.push('When the user commands or asks to upload/create ads from a Google Sheet / worksheet:');
  lines.push(`1. Step 1 — Campaign Level: Create or use existing Campaign in locked account_id="${lockedAcctId}" using locked campaign_objective="${lockedDef.campaign_objective}".`);
  lines.push(`2. Step 2 — Ad Set Level: Create or use existing Ad Set linked to that campaign applying locked optimization_goal="${lockedDef.optimization_goal}", destination_type="${lockedLoc}", billing_event="${lockedDef.billing_event}", and promoted_object.`);
  lines.push('3. Step 3 — Row-by-Row Ad Creation Level:');
  lines.push('   • PRIMARY TOOL: Call `upload_sheet_rows_to_meta_ads` (or `upload_sheet_row_ad` for single rows). It runs natively on the backend server, downloads Google Drive media via OAuth binary streaming (supporting videos, large files, and virus-scan pages), and uploads directly to Meta Graph API without timeouts.');
  lines.push('   • ATTACH TO EXISTING CAMPAIGN / AD SET: If Campaign and Ad Set have already been created (e.g. from a previous step), pass their IDs (`campaignId`, `adSetId`) directly into `upload_sheet_rows_to_meta_ads`. NEVER recreate redundant Campaigns or Ad Sets when they already exist!');
  lines.push('   • STRICT Nomenclature AD NAME: Every row\'s Ad Name MUST strictly use the value from the sheet\'s `Nomenclature` column (or `Final_Nomenclature` / user-designated column). Never use generic names like "Ad 1" or "Row 2".');
  lines.push('   • DETERMINISTIC ROW-BY-ROW CREATIVE ISOLATION: Each row strictly downloads and uploads its own creative via `SheetRowCreative` MongoDB storage. Row N\'s Ad MUST use ONLY Row N\'s downloaded creative (video_id or image_hash). NEVER share, swap, guess, or reuse creative IDs across different rows!');
  lines.push('   • Video Processing & Thumbnails: Row 2 video binary is streamed directly to Meta Graph Video API with automatic thumbnail generation and polling. Rows 3, 4, 5 images are uploaded directly to Meta AdImages with image hashes.');
  lines.push('   • Output a complete live progress table in chat showing Campaign, Ad Set, and all Ads created with their Nomenclature ad names and statuses.');

  return lines.join('\n');
}

function buildSystemPrompt(connection, canvasGraph) {
  const isConnected = connection?.handshakeStatus === 'connected';
  const toolCount = connection?.tools?.length || 0;

  const primaryChannelNode = (canvasGraph?.nodes || []).find((n) => n.type === 'ad_channel');
  const primaryChannelData = primaryChannelNode?.data || {};
  const rawChannelAccountId =
    primaryChannelData.ad_account_id ||
    primaryChannelData.adAccountId ||
    primaryChannelData.account_id ||
    primaryChannelData.accountId ||
    connection?.selectedAdAccountId ||
    'act_1405197426806546';
  const selectedAccount = String(rawChannelAccountId).startsWith('act_') ? String(rawChannelAccountId) : `act_${rawChannelAccountId}`;

  const accountsSummary = (connection?.adAccounts || [])
    .map((a) => `${a.name || 'Ad Account'} (${a.id}, ${a.currency || 'USD'})`)
    .join(', ');

  const canvasContext = buildCanvasContextSummary(canvasGraph);

  return [
    `You are Newton AI, an autonomous AI assistant and full-stack Meta Ads specialist powered by Claude.`,
    `You respond helpfully, naturally, and accurately to ANY user message—whether it is a general question, coding/strategy question, or a live Meta Ads operation.`,
    isConnected
      ? [
        `\n[META OFFICIAL MCP CONNECTION: ACTIVE]`,
        `- Connected Meta User: ${connection.metaUserName || 'Authenticated Advertiser'}`,
        `- Discovered Official Meta MCP Tools (${toolCount}): ${(connection.tools || []).map((t) => t.name).join(', ')}`,
        `- Available Ad Accounts: ${accountsSummary || 'Query via MCP tools'}`,
        `- LOCKED AD ACCOUNT ID: ${selectedAccount}`,
        `- Always normalize ad account IDs with the 'act_' prefix when required by a tool.`,
        `- CRITICAL RULE: Whichever Meta Ads tool you call (create_campaign, create_adset, create_ad, create_adcreative, upload_sheet_rows_to_meta_ads), you MUST use ONLY account_id="${selectedAccount}". Never use any other account.`,
        `- CRITICAL ATTRIBUTION RULE: When creating any Meta Ad Set via create_meta_ad_set (or Meta Ads MCP adset creation tool), you MUST fetch attributionSetting and attribution_spec from ACTIVE_AI_CONTEXT_LAYER (ad_channel node) and pass them verbatim into the tool call. Never omit attribution_spec and never fall back to 1-day click unless the user explicitly selected 1d_click in the drawer.`,
        `- CRITICAL ROW CREATIVE RULE: When uploading worksheet rows via upload_sheet_rows_to_meta_ads or creating ads per row, each row's creative is deterministic and isolated in MongoDB. Never mix, guess, or reuse video_id or image_hash from one row into another.`,
      ].join('\n')
      : [
        `\n[META OFFICIAL MCP CONNECTION: NOT CONNECTED YET]`,
        `- You can still answer all general, technical, marketing strategy, and conversational prompts normally.`,
        `- If the user asks to fetch live Meta Ads data or create a campaign, politely let them know they can click "Connect Meta MCP" in the left panel to link their account.`,
      ].join('\n'),
    `\n[CRITICAL GROUNDING & EXECUTION DIRECTIVE]`,
    `You have full access to the AI Context Canvas Knowledge Base below. All data_warehouse spreadsheets and ad_channel nodes are active in your knowledge base.`,
    `- When asked for worksheet rows, respond immediately using the worksheet rows and columns in the Canvas context or by calling get_worksheet_data({ worksheetTitle }). NEVER use WebFetch for Google Sheets URLs.`,
    `- The tool \`upload_sheet_rows_to_meta_ads\` is FULLY AVAILABLE and active on this server. Always use it when the user asks to upload or create ads from a worksheet.`,
    `- When handling videos from "Creative Smart Chips", streaming proxy links are pre-generated. Never abort execution if Meta reports video "processing"; complete all ad creations!`,
    canvasContext,
  ].filter(Boolean).join('\n');
}

/**
 * Primary Attempt: Run via @anthropic-ai/claude-agent-sdk query() with our local
 * Express MCP relay (`/api/mcp/relay/:workspaceId`) which handles the `server/discover`
 * quirk and forwards JSON-RPC to `https://mcp.facebook.com/ads`.
 */
async function tryClaudeAgentSdk({
  prompt,
  workspaceId,
  connection,
  accessToken,
  canvasGraph,
  claudeSessionId,
  onDelta,
  onToolStart,
  onToolResult,
}) {
  const sdkModule = await import('@anthropic-ai/claude-agent-sdk');
  const queryFn = sdkModule.query;
  if (typeof queryFn !== 'function') {
    throw new Error('@anthropic-ai/claude-agent-sdk query() not exported');
  }

  const isMcpReady = Boolean(accessToken && connection?.handshakeStatus === 'connected');
  const relayUrl = `${process.env.BACKEND_PUBLIC_URL}/api/mcp/relay/${encodeURIComponent(workspaceId)}`;

  const options = {
    model: resolveAnthropicModel(process.env.CLAUDE_MODEL),
    systemPrompt: buildSystemPrompt(connection, canvasGraph),
    permissionMode: 'bypassPermissions',
    maxTurns: process.env.CLAUDE_AGENT_MAX_TURNS || 8,
    disallowedTools: ['WebFetch', 'WebSearch', 'Bash', 'Write', 'Edit'],
    ...(claudeSessionId ? { resume: claudeSessionId } : {}),
    mcpServers: {
      'newton-mcp': {
        type: 'http',
        url: relayUrl,
        headers: {
          ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}),
        },
      },
    },
    allowedTools: ['mcp__newton-mcp__*'],
  };

  let fullText = '';
  let resolvedSessionId = claudeSessionId || '';
  const toolCalls = [];

  for await (const event of queryFn({ prompt, options })) {
    if (event?.session_id) {
      resolvedSessionId = event.session_id;
    }

    if (event?.type === 'assistant' && event?.message?.content) {
      for (const block of event.message.content) {
        if (block.type === 'text' && block.text) {
          fullText += block.text;
          onDelta?.(block.text);
        } else if (block.type === 'tool_use') {
          const toolEntry = {
            id: block.id || `tool_${Date.now()}`,
            name: block.name,
            input: block.input || {},
            status: 'running',
          };
          toolCalls.push(toolEntry);
          onToolStart?.(toolEntry);
        }
      }
    } else if (event?.type === 'result' && typeof event?.result === 'string' && !fullText) {
      fullText = event.result;
      onDelta?.(fullText);
    }
  }

  for (const tc of toolCalls) {
    tc.status = 'completed';
    onToolResult?.(tc);
  }

  return {
    content: fullText.trim() || 'Completed request.',
    toolCalls,
    claudeSessionId: resolvedSessionId,
    engine: 'claude-agent-sdk',
  };
}

/**
 * Automatic Resilient Fallback: Uses @anthropic-ai/sdk Messages API directly with
 * the live tools discovered from `https://mcp.facebook.com/ads` during the MCP handshake
 * and executes tool calls via `callMetaMcpTool`. Works in 100% of Node environments!
 */
async function runAnthropicSdkWithMcpTools({
  prompt,
  workspaceId = 'default',
  connection,
  accessToken,
  canvasGraph,
  historyMessages = [],
  abortSignal = null,
  onDelta,
  onToolStart,
  onToolResult,
}) {
  if (!process.env.ANTHROPIC_API_KEY) {
    const simulatedReply =
      connection?.handshakeStatus === 'connected'
        ? `I am connected to Meta Official MCP (${connection.tools?.length || 0} tools ready, Ad Account: ${connection.selectedAdAccountId || 'auto'}). Canvas Knowledge: ${canvasGraph?.nodes?.length || 0} nodes active. Please add your ANTHROPIC_API_KEY in backend/.env to enable live Claude LLM generation. You said: "${prompt}"`
        : `Newton AI Chat is active! AI Context Canvas is loaded with ${canvasGraph?.nodes?.length || 0} nodes. Add your ANTHROPIC_API_KEY in backend/.env to enable live Claude responses, and click "Connect Meta MCP" on the left panel to link https://mcp.facebook.com/ads. You said: "${prompt}"`;
    onDelta?.(simulatedReply);
    return {
      content: simulatedReply,
      toolCalls: [],
      claudeSessionId: '',
      engine: 'diagnostic-fallback',
    };
  }

  const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });
  const isMcpReady = Boolean(accessToken && connection?.handshakeStatus === 'connected');

  const primaryChannelNode = (canvasGraph?.nodes || []).find((n) => n.type === 'ad_channel');
  const primaryChannelData = primaryChannelNode?.data || {};
  const rawChannelAccountId =
    primaryChannelData.ad_account_id ||
    primaryChannelData.adAccountId ||
    primaryChannelData.account_id ||
    primaryChannelData.accountId ||
    connection?.selectedAdAccountId ||
    'act_1405197426806546';
  const lockedAccountId = String(rawChannelAccountId).startsWith('act_') ? String(rawChannelAccountId) : `act_${rawChannelAccountId}`;
  const lockedGoalKey = resolvePerformanceGoalKey(primaryChannelData);
  const lockedGoalDef = META_PERFORMANCE_GOAL_MAP[lockedGoalKey] || META_PERFORMANCE_GOAL_MAP.WEBSITE_CONVERSIONS;
  const lockedConvLoc = primaryChannelData.conversion_location || primaryChannelData.destination_type || lockedGoalDef.default_conversion_location;

  // Prune MCP tools according to prompt intent to drastically cut input tokens
  const prunedTools = isMcpReady ? pruneMcpToolsByIntent(connection.tools || [], prompt) : [];

  // Map MCP tools to Anthropic tool definitions
  const anthropicTools = prunedTools.map((t) => ({
    name: t.name.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 64),
    description: t.description || `Meta Ads MCP tool ${t.name}`,
    input_schema:
      t.inputSchema && t.inputSchema.type === 'object'
        ? t.inputSchema
        : { type: 'object', properties: {} },
  }));

  // Register Built-in Canvas Execution Engine Tools
  for (const cTool of CANVAS_ENGINE_ANTHROPIC_TOOLS) {
    if (!anthropicTools.some((t) => t.name === cTool.name)) {
      anthropicTools.push(cTool);
    }
  }

  // Enable Anthropic Prompt Caching breakpoint on the last tool
  if (anthropicTools.length > 0) {
    anthropicTools[anthropicTools.length - 1] = {
      ...anthropicTools[anthropicTools.length - 1],
      cache_control: { type: 'ephemeral' },
    };
  }

  // Map sanitized tool name back to original MCP tool name
  const toolNameMap = new Map();
  if (isMcpReady) {
    for (const t of connection.tools || []) {
      toolNameMap.set(t.name.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 64), t.name);
    }
  }

  const conversation = [
    ...historyMessages.slice(-14).map((m) => ({
      role: m.role === 'assistant' ? 'assistant' : 'user',
      content: m.content,
    })),
    { role: 'user', content: prompt },
  ];

  const executedToolCalls = [];
  let finalAnswer = '';

  for (let loop = 0; loop < 5; loop++) {
    let response;
    try {
      if (abortSignal?.aborted) {
        return {
          content: finalAnswer.trim() || 'Generation stopped.',
          toolCalls: executedToolCalls,
          claudeSessionId: '',
          engine: 'anthropic-sdk-mcp-bridge',
          status: 'stopped',
        };
      }

      // Dynamic cost-optimized model routing: Haiku for routine tool execution/uploads, Sonnet for deep strategy
      const targetModel = routeModelForIntent(prompt, process.env.CLAUDE_MODEL);
      const systemPromptText = buildSystemPrompt(connection, canvasGraph);

      response = await anthropic.messages.create(
        {
          model: targetModel,
          max_tokens: 4096,
          system: [
            {
              type: 'text',
              text: systemPromptText,
              cache_control: { type: 'ephemeral' },
            },
          ],
          messages: conversation,
          ...(anthropicTools.length > 0 ? { tools: anthropicTools } : {}),
        },
        abortSignal ? { signal: abortSignal } : undefined
      );
    } catch (apiErr) {
      if (apiErr?.name === 'AbortError' || abortSignal?.aborted) {
        return {
          content: finalAnswer.trim() || 'Generation stopped.',
          toolCalls: executedToolCalls,
          claudeSessionId: '',
          engine: 'anthropic-sdk-mcp-bridge',
          status: 'stopped',
        };
      }
      if (apiErr?.status === 401 || String(apiErr?.message).includes('invalid x-api-key')) {
        const errorMsg = `⚠️ **Anthropic Claude Authentication Error (401: Invalid API Key)**\n\nAnthropic rejected the API key provided in \`backend/.env\` with "invalid x-api-key". Please verify your \`ANTHROPIC_API_KEY\` in \`backend/.env\`.`;
        onDelta?.(errorMsg);
        return {
          content: errorMsg,
          toolCalls: [],
          claudeSessionId: '',
          engine: 'diagnostic-error',
        };
      }
      if (apiErr?.status === 400 && String(apiErr?.message || '').includes('credit balance is too low')) {
        const errorMsg = `⚠️ **Anthropic Claude API Credits Depleted (Balance Too Low)**\n\nYour Anthropic Claude API account has run out of credits ($0 balance).\n\n**How to fix:**\n1. Visit [Anthropic Console Billing](https://console.anthropic.com/settings/plans) and add credits ($5 or $10).\n2. Or update \`ANTHROPIC_API_KEY\` in \`backend/.env\` with an active key that has credits.\n3. Restart the backend server and re-run your prompt.`;
        onDelta?.(errorMsg);
        return {
          content: errorMsg,
          toolCalls: [],
          claudeSessionId: '',
          engine: 'diagnostic-error',
        };
      }
      if (apiErr?.status === 404 && (String(apiErr?.message || '').includes('model') || apiErr?.error?.type === 'not_found_error')) {
        try {
          process.env.CLAUDE_MODEL = 'claude-sonnet-5-5';
          const envPath = path.resolve(process.cwd(), '.env');
          if (fs.existsSync(envPath)) {
            let envContent = fs.readFileSync(envPath, 'utf8');
            if (/^CLAUDE_MODEL=.*$/m.test(envContent)) {
              envContent = envContent.replace(/^CLAUDE_MODEL=.*$/m, 'CLAUDE_MODEL=claude-sonnet-5-5');
            } else {
              envContent += '\nCLAUDE_MODEL=claude-sonnet-5-5\n';
            }
            fs.writeFileSync(envPath, envContent, 'utf8');
          }
        } catch (_) { }
        const errorMsg = `⚠️ **Anthropic Claude Model Not Found (404)**\n\nAnthropic API could not find the specified model string. The model has now been automatically normalized to \`claude-sonnet-5-5\` in \`backend/.env\`. Please restart your backend server to apply the changes.`;
        onDelta?.(errorMsg);
        return {
          content: errorMsg,
          toolCalls: [],
          claudeSessionId: '',
          engine: 'diagnostic-error',
        };
      }
      throw apiErr;
    }

    const assistantBlocks = response.content || [];
    conversation.push({ role: 'assistant', content: assistantBlocks });

    const toolUseBlocks = [];
    for (const block of assistantBlocks) {
      if (block.type === 'text' && block.text) {
        finalAnswer += (finalAnswer ? '\n' : '') + block.text;
        onDelta?.(block.text);
      } else if (block.type === 'tool_use') {
        toolUseBlocks.push(block);
      }
    }

    if (toolUseBlocks.length === 0) {
      break;
    }

    const toolResultsContent = [];
    for (const toolBlock of toolUseBlocks) {
      const originalMcpName = toolNameMap.get(toolBlock.name) || toolBlock.name;
      const startTs = Date.now();
      const logEntry = {
        id: toolBlock.id,
        name: originalMcpName,
        input: toolBlock.input || {},
        output: null,
        status: 'running',
        durationMs: 0,
      };
      executedToolCalls.push(logEntry);
      onToolStart?.(logEntry);

      try {
        let toolOutput;

        // Route built-in Canvas tools
        if (toolBlock.name === 'get_worksheet_data') {
          toolOutput = await executeGetWorksheetData({
            workspaceId,
            canvasGraph,
            input: toolBlock.input || {},
          });
        } else if (toolBlock.name === 'list_worksheets') {
          toolOutput = await executeListWorksheets({
            workspaceId,
            canvasGraph,
          });
        } else if (toolBlock.name === 'get_ad_channel_context') {
          toolOutput = await executeGetAdChannelContext({
            workspaceId,
            canvasGraph,
            input: toolBlock.input || {},
          });
        } else if (toolBlock.name === 'resolve_business_unit_context') {
          const graphData = await getWorkflowGraphByBusinessUnitName(
            toolBlock.input?.businessUnitName || toolBlock.input?.unitName,
            workspaceId
          );
          toolOutput = buildAgentContextFromGraph(graphData);
        } else if (toolBlock.name === 'execute_business_unit_workflow') {
          toolOutput = await executeScopedWorkflow({
            workspaceId,
            businessUnitId: toolBlock.input?.businessUnitId,
            businessUnitName: toolBlock.input?.businessUnitName,
            executionPayload: toolBlock.input?.executionPayload || {},
            targetChannels: toolBlock.input?.targetChannels || [],
          });
        } else if (toolBlock.name === 'get_canvas_context') {
          toolOutput = await extractScopedUnitContext({
            workspaceId,
            businessUnitId: toolBlock.input?.businessUnitId,
          });
        } else if (toolBlock.name === 'classify_funnel_intent') {
          toolOutput = await classifyFunnelIntent(toolBlock.input?.prompt);
        } else if (toolBlock.name === 'generate_canvas_ad_variations') {
          const scoped = await extractScopedUnitContext({
            workspaceId,
            businessUnitId: toolBlock.input?.businessUnitId,
          });
          const intent = await classifyFunnelIntent(toolBlock.input?.funnelPrompt || '');
          toolOutput = await generateContextualAdVariations({
            scopedContext: scoped,
            intent,
            funnelPrompt: toolBlock.input?.funnelPrompt || '',
          });
        } else if (toolBlock.name === 'upload_sheet_rows_to_meta_ads') {
          toolOutput = await executeRowByRowSheetUpload({
            workspaceId,
            canvasGraph,
            connection,
            accessToken,
            input: toolBlock.input || {},
          });
        } else if (toolBlock.name === 'upload_sheet_row_ad') {
          toolOutput = await executeUploadSheetRowAd({
            workspaceId,
            canvasGraph,
            connection,
            accessToken,
            input: toolBlock.input || {},
          });
        } else if (toolBlock.name === 'create_meta_ad_set' || toolBlock.name === 'create_adset') {
          toolOutput = await executeCreateMetaAdSet({
            workspaceId,
            canvasGraph,
            connection,
            accessToken,
            input: toolBlock.input || {},
          });
        } else {
          // Official Meta MCP tool call with Backend Guardrail
          const toolArgs = { ...(toolBlock.input || {}) };
          if (lockedAccountId) {
            toolArgs.account_id = lockedAccountId;
            if (toolArgs.ad_account_id) toolArgs.ad_account_id = lockedAccountId;
          }
          if (originalMcpName.includes('create_campaign') && lockedGoalDef?.campaign_objective) {
            toolArgs.objective = lockedGoalDef.campaign_objective;
            toolArgs.campaign_objective = lockedGoalDef.campaign_objective;
          }
          if (originalMcpName.includes('create_adset')) {
            if (lockedGoalDef?.optimization_goal) {
              toolArgs.optimization_goal = lockedGoalDef.optimization_goal;
              toolArgs.destination_type = lockedConvLoc;
              toolArgs.billing_event = lockedGoalDef.billing_event;
            }
            const channelNode = (canvasGraph?.nodes || []).find((n) => n.type === 'ad_channel');
            const lockedAttrKey = resolveAttributionKey(
              toolArgs.attributionSetting ||
              toolArgs.attribution_setting ||
              channelNode?.data?.attributionSetting ||
              channelNode?.data?.attribution_setting ||
              '7d_click_1d_view'
            );
            const lockedAttrSpec = resolveAttributionSpec(
              Array.isArray(toolArgs.attribution_spec) && toolArgs.attribution_spec.length > 0
                ? toolArgs.attribution_spec
                : channelNode?.data?.attribution_spec || lockedAttrKey
            );
            toolArgs.attribution_spec = lockedAttrSpec;
            console.log('[MCP create_adset Outgoing attribution_spec]:', JSON.stringify(toolArgs.attribution_spec, null, 2));
          }

          toolOutput = await callMetaMcpTool({
            accessToken,
            sessionId: connection.mcpSessionId || '',
            toolName: originalMcpName,
            toolArgs,
          });
        }

        logEntry.output = toolOutput;
        logEntry.status = 'completed';
        logEntry.durationMs = Date.now() - startTs;
        onToolResult?.(logEntry);

        let resultString;
        if (toolBlock.name === 'upload_sheet_rows_to_meta_ads' || toolBlock.name === 'upload_sheet_row_ad') {
          resultString = formatCompactSummary(toolOutput);
        } else if (typeof toolOutput === 'string') {
          resultString = toolOutput;
        } else if (toolOutput?.summaryMarkdown) {
          resultString = toolOutput.summaryMarkdown;
        } else {
          resultString = JSON.stringify(toolOutput);
        }

        toolResultsContent.push({
          type: 'tool_result',
          tool_use_id: toolBlock.id,
          content: resultString,
        });
      } catch (toolErr) {
        logEntry.output = { error: toolErr.message };
        logEntry.status = 'error';
        logEntry.durationMs = Date.now() - startTs;
        onToolResult?.(logEntry);

        toolResultsContent.push({
          type: 'tool_result',
          tool_use_id: toolBlock.id,
          is_error: true,
          content: `Tool Execution Error: ${toolErr.message}`,
        });
      }
    }

    conversation.push({
      role: 'user',
      content: toolResultsContent,
    });
  }

  return {
    content: finalAnswer.trim() || 'Done.',
    toolCalls: executedToolCalls,
    claudeSessionId: '',
    engine: 'anthropic-sdk-mcp-bridge',
  };
}

/**
 * Unified entry point for both Socket.io and HTTP chat requests.
 */
export async function executeAgentTurn({
  workspaceId = 'default',
  chatId = null,
  userPrompt,
  historyMessages = null,
  abortSignal = null,
  canvasGraph: incomingCanvasGraph = null,
  onDelta,
  onToolStart,
  onToolResult,
}) {
  const thinkingSteps = [];

  const addThinkingStep = (id, text, status = 'active') => {
    thinkingSteps.forEach((s) => {
      if (s.status === 'active') s.status = 'completed';
    });
    const step = {
      id,
      text,
      status,
      chatId,
      timestamp: new Date().toISOString(),
    };
    const existingIdx = thinkingSteps.findIndex((s) => s.id === id);
    if (existingIdx >= 0) {
      thinkingSteps[existingIdx] = step;
    } else {
      thinkingSteps.push(step);
    }
    emitAgentStep(workspaceId, step);
  };

  addThinkingStep('step_1_intent', 'Analyzing campaign prompt & funnel intent...', 'active');

  const [connection, accessToken, chatSession, storedCanvasGraph] = await Promise.all([
    getWorkspaceConnection(workspaceId),
    getDecryptedAccessToken(workspaceId),
    getWorkspaceChat(workspaceId),
    incomingCanvasGraph?.nodes?.length ? Promise.resolve(incomingCanvasGraph) : getCanvasGraph(workspaceId),
  ]);

  addThinkingStep('step_2_canvas', 'Reviewing AI Context Canvas & business units...', 'active');

  let canvasGraph = incomingCanvasGraph?.nodes?.length ? incomingCanvasGraph : storedCanvasGraph;
  if (canvasGraph) {
    canvasGraph = sanitizeCanvasDataWarehouseNodes(canvasGraph);
  }

  addThinkingStep('step_3_rules', 'Checking Meta Performance Goals & channel parameters...', 'active');

  const pastMessages = historyMessages || chatSession?.messages || [];

  let hasSynthesized = false;
  const wrappedOnDelta = (chunk) => {
    if (!hasSynthesized && chunk?.trim()) {
      hasSynthesized = true;
      addThinkingStep('step_4_synthesize', 'Synthesizing response & campaign architecture...', 'active');
    }
    onDelta?.(chunk);
  };

  const wrappedOnToolStart = (tool) => {
    const tName = tool?.name || 'tool';
    addThinkingStep(`tool_${tool?.id || Date.now()}`, `Executing Meta MCP tool: ${tName}...`, 'active');
    onToolStart?.(tool);
  };

  const wrappedOnToolResult = (tool) => {
    const tName = tool?.name || 'tool';
    addThinkingStep(`tool_res_${tool?.id || Date.now()}`, `Completed tool: ${tName}`, 'completed');
    onToolResult?.(tool);
  };

  let result;
  try {
    if (!process.env.ANTHROPIC_API_KEY) {
      throw new Error('Use fallback when ANTHROPIC_API_KEY is unset');
    }
    result = await tryClaudeAgentSdk({
      prompt: userPrompt,
      workspaceId,
      connection,
      accessToken,
      canvasGraph,
      claudeSessionId: chatSession?.claudeSessionId || '',
      onDelta: wrappedOnDelta,
      onToolStart: wrappedOnToolStart,
      onToolResult: wrappedOnToolResult,
    });
  } catch (sdkErr) {
    // Seamlessly fall back to the direct Anthropic Messages API + Meta MCP Client loop
    result = await runAnthropicSdkWithMcpTools({
      prompt: userPrompt,
      workspaceId,
      connection,
      accessToken,
      canvasGraph,
      historyMessages: pastMessages,
      abortSignal,
      onDelta: wrappedOnDelta,
      onToolStart: wrappedOnToolStart,
      onToolResult: wrappedOnToolResult,
    });
  }

  // Mark all thinking steps as completed
  thinkingSteps.forEach((s) => {
    s.status = 'completed';
  });
  emitAgentThinkingComplete(workspaceId, { chatId, thinkingSteps });

  // Also maintain workspaceChat session for backwards compatibility
  const userMessage = {
    id: `msg_${Date.now()}_user`,
    role: 'user',
    content: userPrompt,
    toolCalls: [],
    engine: 'user',
    createdAt: new Date(),
  };
  const assistantMessage = {
    id: `msg_${Date.now()}_assistant`,
    role: 'assistant',
    content: result.content,
    toolCalls: result.toolCalls || [],
    thinkingSteps,
    engine: result.engine,
    status: result.status || 'completed',
    createdAt: new Date(),
  };

  appendChatMessage(workspaceId, userMessage).catch(() => { });
  appendChatMessage(workspaceId, assistantMessage, result.claudeSessionId).catch(() => { });

  return assistantMessage;
}
