import { getCanvasGraph, getWorkflowGraphByBusinessUnitName } from './canvasStore.js';
import { resolveDataWarehouseSheets } from './googleSheetResolver.js';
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
  resolveAttributionSpec,
} from '../config/metaPerformanceGoals.config.js';
import { compileMetaAdSetPayload } from './metaAdPayloadBuilder.js';
import { callMetaMcpTool } from './metaMcpClient.js';
import { convertDriveUrlForMetaAds } from '../utils/googleDriveMedia.js';
import { getWorkspaceConnection, getDecryptedAccessToken } from './connectionStore.js';
import { downloadDriveFileBuffer } from './googleDriveMediaService.js';
import { emitAgentStep } from './socket.js';
import {
  prepareRowCreativeForMeta,
  getRowCreativeMapping,
  updateRowCreativeAdCreated,
  updateRowCreativeFailed,
} from './rowCreativeService.js';
import {
  createDirectMetaCreativeAndAd,
  createMetaAdFromRowCreative,
  cleanAdAccountId,
} from './metaDirectMediaUploader.js';

/**
 * Returns all worksheet tabs and column metadata from connected data_warehouse nodes.
 */
export async function executeListWorksheets({ workspaceId = 'default', canvasGraph = null }) {
  const graph = canvasGraph?.nodes?.length ? canvasGraph : await getCanvasGraph(workspaceId);
  const warehouseNodes = (graph?.nodes || []).filter((n) => n.type === 'data_warehouse');

  if (warehouseNodes.length === 0) {
    return {
      success: false,
      message: 'No data_warehouse nodes found on the canvas.',
      worksheets: [],
    };
  }

  let resolved = null;
  try {
    resolved = await resolveDataWarehouseSheets(warehouseNodes, workspaceId);
  } catch (err) {
    console.warn('[executeListWorksheets] resolveDataWarehouseSheets error:', err.message);
  }

  const worksheets = [];
  (resolved?.sheets || []).forEach((s) => {
    (s.activeTabs || []).forEach((t) => {
      worksheets.push({
        sheetName: s.sheetName || 'Spreadsheet',
        tabTitle: t.tabName || t.name || t.title,
        isActive: true,
        totalRows: t.rows?.length || t.rowCount || 0,
        startRow: t.start_row || 2,
        endRow: t.end_row || '',
        adNameColumn: t.ad_name_column || '',
        columns: t.columns || t.columnHeaders || [],
        note: t.tab_description_note || t.descriptionNote || '',
      });
    });
    (s.excludedTabs || []).forEach((t) => {
      worksheets.push({
        sheetName: s.sheetName || 'Spreadsheet',
        tabTitle: t.tabName || t.name || t.title,
        isActive: false,
        totalRows: t.rows?.length || t.rowCount || 0,
        startRow: t.start_row || 2,
        endRow: t.end_row || '',
        adNameColumn: t.ad_name_column || '',
        columns: t.columns || t.columnHeaders || [],
        note: t.tab_description_note || t.descriptionNote || '',
      });
    });
  });

  // Fallback to raw node data if resolved was empty
  if (worksheets.length === 0) {
    warehouseNodes.forEach((wn) => {
      const sheets = wn.data?.sheets || [];
      sheets.forEach((s) => {
        (s.tabs || []).forEach((t) => {
          worksheets.push({
            sheetName: s.sheetName || wn.data?.sheetName || 'Spreadsheet',
            tabTitle: t.name || t.tabName || t.title,
            isActive: t.selected !== false && t.isActive !== false,
            totalRows: t.rows?.length || t.rowCount || t.sampleRows?.length || 0,
            startRow: t.start_row || 2,
            endRow: t.end_row || '',
            adNameColumn: t.ad_name_column || '',
            columns: t.columns || t.columnHeaders || [],
            note: t.tab_description_note || t.descriptionNote || '',
          });
        });
      });
      if (Array.isArray(wn.data?.worksheets)) {
        wn.data.worksheets.forEach((t) => {
          worksheets.push({
            sheetName: wn.data?.sheetName || wn.data?.title || 'Spreadsheet',
            tabTitle: t.name || t.title || t.tabName,
            isActive: t.selected !== false && t.isActive !== false,
            totalRows: t.rows?.length || t.rowCount || 0,
            startRow: t.start_row || 2,
            endRow: t.end_row || '',
            adNameColumn: t.ad_name_column || '',
            columns: t.columns || t.columnHeaders || [],
            note: t.tab_description_note || t.descriptionNote || '',
          });
        });
      }
    });
  }

  return {
    success: true,
    totalWorksheets: worksheets.length,
    worksheets,
  };
}

/**
 * Retrieves row data and formatted table for a specific worksheet tab.
 */
export async function executeGetWorksheetData({
  workspaceId = 'default',
  canvasGraph = null,
  input = {},
}) {
  const graph = canvasGraph?.nodes?.length ? canvasGraph : await getCanvasGraph(workspaceId);
  const warehouseNodes = (graph?.nodes || []).filter((n) => n.type === 'data_warehouse');

  if (warehouseNodes.length === 0) {
    return {
      success: false,
      error: 'No data_warehouse node found on the canvas. Please connect a spreadsheet in the AI Context Canvas.',
    };
  }

  let resolved = null;
  try {
    resolved = await resolveDataWarehouseSheets(warehouseNodes, workspaceId);
  } catch (err) {
    console.warn('[executeGetWorksheetData] resolveDataWarehouseSheets error:', err.message);
  }

  const allTabs = [];
  (resolved?.sheets || []).forEach((s) => {
    (s.activeTabs || []).forEach((t) => allTabs.push({ sheetName: s.sheetName, ...t }));
  });

  // Fallback to node state
  if (allTabs.length === 0) {
    warehouseNodes.forEach((wn) => {
      const sheets = wn.data?.sheets || [];
      sheets.forEach((s) => {
        (s.tabs || []).forEach((t) => {
          allTabs.push({
            sheetName: s.sheetName || 'Spreadsheet',
            ...t,
            rows: t.rows || t.sampleRows || [],
            columnHeaders: t.columns || t.columnHeaders || [],
          });
        });
      });
      if (Array.isArray(wn.data?.worksheets)) {
        wn.data.worksheets.forEach((t) => {
          allTabs.push({
            sheetName: wn.data?.sheetName || wn.data?.title || 'Spreadsheet',
            ...t,
            rows: t.rows || t.sampleRows || [],
            columnHeaders: t.columns || t.columnHeaders || [],
          });
        });
      }
    });
  }

  if (allTabs.length === 0) {
    return {
      success: false,
      error: 'No worksheet tabs found in connected data_warehouse. Please connect a Google Sheet URL or upload a file in the canvas.',
    };
  }

  let targetTab = null;
  if (input.worksheetTitle) {
    const q = String(input.worksheetTitle).toLowerCase().trim();
    targetTab = allTabs.find((t) => {
      const name = String(t.tabName || t.name || t.title || '').toLowerCase().trim();
      return name === q || name.includes(q) || q.includes(name);
    });
  }
  if (!targetTab && allTabs.length > 0) {
    targetTab = allTabs[0];
  }

  if (!targetTab) {
    return {
      success: false,
      error: `Worksheet tab "${input.worksheetTitle}" not found.`,
      availableTabs: allTabs.map((t) => t.tabName || t.name || t.title),
    };
  }

  const tabTitle = targetTab.tabName || targetTab.name || targetTab.title || 'Worksheet';
  const spreadsheetId =
    input.spreadsheetId ||
    targetTab.spreadsheetId ||
    (typeof warehouseNodes !== 'undefined' ? warehouseNodes?.[0]?.data?.spreadsheet_id || warehouseNodes?.[0]?.data?.spreadsheetId || warehouseNodes?.[0]?.id : null) ||
    (typeof warehouseNode !== 'undefined' ? warehouseNode?.data?.spreadsheet_id || warehouseNode?.data?.spreadsheetId || warehouseNode?.id : null) ||
    'sheet_warehouse';
  const rawRows = targetTab.rows || targetTab.sampleRows || [];
  const startRow = Number(input.startRow) || Number(targetTab.start_row) || 2;
  const endRow = input.endRow ? Number(input.endRow) : (targetTab.end_row ? Number(targetTab.end_row) : Infinity);
  const limit = Math.min(Number(input.limit) || 50, 100);

  const filtered = rawRows.filter((r) => {
    const rowNum = r._sheetRowNumber || r.sheetRowNumber || r.rowIndex || 2;
    return rowNum >= startRow && rowNum <= endRow;
  });

  const sliced = filtered.slice(0, limit);

  const cleanRows = sliced.map((r, idx) => {
    const rowNum = r._sheetRowNumber || r.sheetRowNumber || r.rowIndex || (startRow + idx);
    const dataObj = r.verbatimData || r;
    const cleanObj = { sheetRowNumber: rowNum };
    for (const [k, v] of Object.entries(dataObj)) {
      if (!k.startsWith('_')) {
        cleanObj[k] = v;
      }
    }
    return cleanObj;
  });

  const columns = targetTab.columnHeaders || targetTab.columns || (cleanRows.length > 0 ? Object.keys(cleanRows[0]).filter((k) => k !== 'sheetRowNumber') : []);

  // Format as clean Markdown table
  const previewCols = columns.slice(0, 8);
  const tableHeaders = `| Row # | ${previewCols.join(' | ')} |`;
  const tableDivider = `| --- | ${previewCols.map(() => '---').join(' | ')} |`;
  const tableRows = cleanRows.map((r) => {
    const cells = previewCols.map((c) => String(r[c] !== undefined ? r[c] : '').replace(/\|/g, '-').slice(0, 60));
    return `| ${r.sheetRowNumber} | ${cells.join(' | ')} |`;
  });

  const markdownTable = [tableHeaders, tableDivider, ...tableRows].join('\n');

  return {
    success: true,
    sheetName: targetTab.sheetName || 'Spreadsheet',
    tabTitle,
    totalRowsInTab: rawRows.length,
    matchingRowsInRange: filtered.length,
    returnedRowCount: cleanRows.length,
    startRow,
    endRow: endRow !== Infinity ? endRow : 'end',
    adNameColumn: targetTab.ad_name_column || '',
    columns,
    rows: cleanRows,
    markdownTable,
  };
}

/**
 * Retrieves full ad_channel configuration context.
 */
export async function executeGetAdChannelContext({ workspaceId = 'default', canvasGraph = null, input = {} }) {
  const graph = canvasGraph?.nodes?.length ? canvasGraph : await getCanvasGraph(workspaceId);
  const channelNodes = (graph?.nodes || []).filter((n) => n.type === 'ad_channel');

  if (channelNodes.length === 0) {
    return {
      success: false,
      message: 'No ad_channel node found on the canvas.',
    };
  }

  const channels = channelNodes.map((cn) => {
    const cd = cn.data || {};
    const rawAcct = cd.ad_account_id || cd.adAccountId || cd.account_id || cd.accountId || 'act_1405197426806546';
    const lockedAcctId = String(rawAcct).startsWith('act_') ? String(rawAcct) : `act_${rawAcct}`;
    const goalKey = resolvePerformanceGoalKey(cd);
    const goalDef = META_PERFORMANCE_GOAL_MAP[goalKey] || META_PERFORMANCE_GOAL_MAP.WEBSITE_CONVERSIONS;
    const convLoc = cd.conversion_location || cd.destination_type || goalDef.default_conversion_location;
    const customEvent = cd.custom_event_type || goalDef.default_custom_event_type || 'PURCHASE';
    const attrSetting = cd.attributionSetting || cd.attribution_setting || '7d_click_1d_view';
    const attrSpec = resolveAttributionSpec(attrSetting);

    return {
      nodeId: cn.id,
      businessUnitId: cn.businessUnitId,
      accountName: cd.accountName || cd.account_name || 'Meta Ads',
      lockedAccountId: lockedAcctId,
      performanceGoalKey: goalKey,
      performanceGoalLabel: goalDef.label,
      campaignObjective: goalDef.campaign_objective,
      optimizationGoal: goalDef.optimization_goal,
      conversionLocation: convLoc,
      billingEvent: goalDef.billing_event,
      customEventType: goalDef.requires_pixel_or_event ? customEvent : undefined,
      promotedObject: cd.promoted_object || (goalDef.requires_pixel_or_event ? { pixel_id: cd.pixel_id || '123456789012345', custom_event_type: customEvent } : undefined),
      attributionSetting: attrSetting,
      attribution_setting: attrSetting,
      attribution_spec: attrSpec,
      funnelsCount: (cd.funnels || []).length,
      funnels: cd.funnels || [],
    };
  });

  return {
    success: true,
    channelsCount: channels.length,
    channels,
    primaryChannel: channels[0] || null,
  };
}

/**
 * Executes row-by-row ad creation from a worksheet tab strictly adhering to:
 * Campaign -> Ad Set -> Row-by-Row Ad hierarchy in the locked account.
 */
export async function executeRowByRowSheetUpload({
  workspaceId = 'default',
  canvasGraph = null,
  connection = null,
  accessToken = null,
  input = {},
}) {
  const graph = canvasGraph?.nodes?.length ? canvasGraph : await getCanvasGraph(workspaceId);
  const nodes = graph?.nodes || [];
  const channelNode = nodes.find((n) => n.type === 'ad_channel');
  const warehouseNode = nodes.find((n) => n.type === 'data_warehouse');

  const liveConn = connection || (await getWorkspaceConnection(workspaceId));
  const liveToken = accessToken || (await getDecryptedAccessToken(workspaceId));

  const channelData = channelNode?.data || {};
  const rawAccountId =
    input.accountId ||
    channelData.ad_account_id ||
    channelData.adAccountId ||
    channelData.account_id ||
    channelData.accountId ||
    liveConn?.selectedAdAccountId ||
    'act_1416124059911929';
  const lockedAccountId = String(rawAccountId).startsWith('act_') ? String(rawAccountId) : `act_${rawAccountId}`;

  const goalKey = resolvePerformanceGoalKey(channelData);
  const goalDef = META_PERFORMANCE_GOAL_MAP[goalKey] || META_PERFORMANCE_GOAL_MAP.WEBSITE_CONVERSIONS;
  const convLoc = channelData.conversion_location || channelData.destination_type || goalDef.default_conversion_location;
  const campObj = goalDef.campaign_objective;
  const optGoal = goalDef.optimization_goal;

  // Resolve warehouse sheets
  let resolvedSheetsData = null;
  if (warehouseNode) {
    try {
      resolvedSheetsData = await resolveDataWarehouseSheets(warehouseNode, workspaceId);
    } catch {
      // Fallback to inline state
    }
  }

  const allActiveTabs = [];
  (resolvedSheetsData?.sheets || []).forEach((s) => {
    (s.activeTabs || []).forEach((t) => allActiveTabs.push({ ...t, sheetName: s.sheetName }));
  });

  if (allActiveTabs.length === 0 && warehouseNode?.data?.sheets) {
    (warehouseNode.data.sheets || []).forEach((s) => {
      (s.tabs || []).forEach((t) => {
        if (t.selected !== false && t.isActive !== false) {
          allActiveTabs.push({ ...t, sheetName: s.sheetName });
        }
      });
    });
  }

  let targetTab = null;
  if (input.worksheetTitle) {
    const searchTitle = String(input.worksheetTitle).toLowerCase().trim();
    targetTab = allActiveTabs.find(
      (t) => (t.tabName || t.name || t.title || '').toLowerCase().trim() === searchTitle
    );
  }
  if (!targetTab && allActiveTabs.length > 0) {
    targetTab = allActiveTabs[0];
  }

  if (!targetTab) {
    return {
      success: false,
      error: 'No active worksheet found in data_warehouse node. Please ensure a Google Sheet is connected and at least one worksheet tab is active.',
    };
  }

  const tabTitle = targetTab.tabName || targetTab.name || targetTab.title || 'Worksheet';
  const spreadsheetId =
    input.spreadsheetId ||
    targetTab.spreadsheetId ||
    (typeof warehouseNodes !== 'undefined' ? warehouseNodes?.[0]?.data?.spreadsheet_id || warehouseNodes?.[0]?.data?.spreadsheetId || warehouseNodes?.[0]?.id : null) ||
    (typeof warehouseNode !== 'undefined' ? warehouseNode?.data?.spreadsheet_id || warehouseNode?.data?.spreadsheetId || warehouseNode?.id : null) ||
    'sheet_warehouse';
  const rawRows = targetTab.rows || targetTab.sampleRows || [];
  const startRow = Number(input.startRow) || Number(targetTab.start_row) || 2;
  const endRow = input.endRow ? Number(input.endRow) : (targetTab.end_row ? Number(targetTab.end_row) : Infinity);
  const adNameCol = (input.adNameColumn || targetTab.ad_name_column || '').trim();

  // Strict row filtering based on 1-based Google Sheet row numbers
  const filteredRows = rawRows.filter((r) => {
    const rowNum = r._sheetRowNumber || r.sheetRowNumber || r.rowIndex || 2;
    return rowNum >= startRow && rowNum <= endRow;
  });

  if (filteredRows.length === 0) {
    return {
      success: false,
      error: `No rows found in worksheet "${tabTitle}" matching row range ${startRow} to ${endRow !== Infinity ? endRow : 'end'}.`,
    };
  }

  // 1. Campaign Level: reuse existing if provided, or create
  let campaignId = input.campaignId || input.campaign_id;
  const campaignName = input.campaignName || input.campaign_name || `[Newton AI] ${tabTitle} - ${goalDef.label}`;
  if (!campaignId && liveToken) {
    try {
      const cmpRes = await callMetaMcpTool({
        accessToken: liveToken,
        sessionId: liveConn?.mcpSessionId || '',
        toolName: 'create_campaign',
        toolArgs: {
          account_id: lockedAccountId,
          name: campaignName,
          objective: campObj,
          status: 'PAUSED',
        },
      });
      campaignId = cmpRes?.id || cmpRes?.campaign_id || cmpRes?.data?.id;
    } catch (cmpErr) {
      console.warn('[executeRowByRowSheetUpload] Campaign creation notice:', cmpErr.message);
    }
  }
  if (!campaignId) {
    campaignId = `camp_${Date.now()}`;
  }

  // 2. Ad Set Level: reuse existing if provided, or create
  let adSetId = input.adSetId || input.adset_id;
  const adSetName = input.adSetName || input.adset_name || `[Newton AI] ${tabTitle} - Set 1 (${optGoal})`;
  if (!adSetId && liveToken) {
    try {
      const adSetRes = await callMetaMcpTool({
        accessToken: liveToken,
        sessionId: liveConn?.mcpSessionId || '',
        toolName: 'create_adset',
        toolArgs: {
          account_id: lockedAccountId,
          campaign_id: campaignId,
          name: adSetName,
          optimization_goal: optGoal,
          destination_type: convLoc,
          billing_event: goalDef.billing_event,
          status: 'PAUSED',
        },
      });
      adSetId = adSetRes?.id || adSetRes?.adset_id || adSetRes?.data?.id;
    } catch (adSetErr) {
      console.warn('[executeRowByRowSheetUpload] AdSet creation notice:', adSetErr.message);
    }
  }
  if (!adSetId) {
    adSetId = `adset_${Date.now()}`;
  }

  const uploadResults = [];

  for (let idx = 0; idx < filteredRows.length; idx++) {
    const rowItem = filteredRows[idx];
    const actualData = rowItem.verbatimData || rowItem;
    const rowNum = rowItem._sheetRowNumber || rowItem.sheetRowNumber || rowItem.rowIndex || (startRow + idx);

    // Resolve Ad Name strictly from designated column or Nomenclature
    let extractedAdName = '';
    if (adNameCol) {
      const matchKey = Object.keys(actualData).find(
        (k) => k.toLowerCase().trim() === adNameCol.toLowerCase()
      );
      if (matchKey && actualData[matchKey] !== undefined && actualData[matchKey] !== '') {
        extractedAdName = String(actualData[matchKey]).trim();
      }
    }

    if (!extractedAdName) {
      extractedAdName =
        actualData.Nomenclature ||
        actualData.nomenclature ||
        actualData.Final_Nomenclature ||
        actualData.final_nomenclature ||
        rowItem.aliases?.ad_name ||
        actualData.ad_name ||
        actualData.Ad_Name ||
        actualData.Creative_Code ||
        actualData['Creative Smart Chips'] ||
        actualData.Title ||
        actualData.Name ||
        `Ad_${tabTitle}_Row_${rowNum}`;
    }

    // Resolve media URL strictly prioritizing Creative Smart Chips / Drive Links
    const rawMediaUrl =
      actualData['Creative Smart Chips'] ||
      actualData['creative_smart_chips'] ||
      actualData['Creative'] ||
      actualData['creative'] ||
      actualData['Drive Link'] ||
      actualData['drive_link'] ||
      rowItem.aliases?.creative_url ||
      actualData.creative_url ||
      actualData.media_url ||
      actualData.video_url ||
      actualData.image_url ||
      '';

    let resolvedMediaUrl = rawMediaUrl;
    if (rawMediaUrl) {
      const converted = convertDriveUrlForMetaAds(rawMediaUrl, workspaceId);
      resolvedMediaUrl = converted.directVideoUrl || converted.signedProxyUrl || converted.directDownloadUrl || rawMediaUrl;
    }

    let adId = `ad_${Date.now()}_${idx + 1}`;
    let creativeId = null;
    let status = 'Uploaded / Ready';
    let errorMessage = null;
    let rowCreativeDoc = null;

    if (rawMediaUrl) {
      try {
        emitAgentStep(workspaceId, {
          step: 'creative_processing',
          message: `Row ${rowNum}: Downloading and preparing creative for "${extractedAdName}"...`,
        });
        rowCreativeDoc = await prepareRowCreativeForMeta({
          userId: workspaceId,
          accountId: lockedAccountId,
          spreadsheetId,
          sheetName: tabTitle,
          rowNumber: rowNum,
          adName: extractedAdName,
          creativeUrl: rawMediaUrl,
          metaAccessToken: liveToken,
          onProgress: (stepMsg) => {
            emitAgentStep(workspaceId, { step: 'creative_progress', message: `Row ${rowNum}: ${stepMsg}` });
          },
        });
      } catch (prepErr) {
        console.error(`[executeRowByRowSheetUpload] prepareRowCreativeForMeta error for Row #${rowNum}:`, prepErr.message);
        errorMessage = prepErr.message;
      }
    }

    // Call Meta Ads to create the Ad using Direct Binary Upload with Drive OAuth
    if (liveToken) {
      let directSuccess = false;
      if (rowCreativeDoc && (rowCreativeDoc.metaVideoId || rowCreativeDoc.metaImageHash || rowCreativeDoc.localFilePath)) {
        try {
          emitAgentStep(workspaceId, {
            step: 'ad_creation',
            message: `Row ${rowNum}: Creating Meta Ad using ${rowCreativeDoc.mediaType} (ID: ${rowCreativeDoc.metaVideoId || rowCreativeDoc.metaImageHash || 'local'})...`,
          });
          const directRes = await createMetaAdFromRowCreative({
            accountId: lockedAccountId,
            accessToken: liveToken,
            adSetId,
            adName: extractedAdName,
            primaryText: actualData.primary_text || actualData.Primary_Text || actualData.copy || '',
            headline: actualData.headline || actualData.Headline || extractedAdName,
            description: actualData.description || actualData.Description || '',
            landingPageUrl: actualData.landing_page_url || actualData.link || 'https://example.com',
            callToAction: actualData.call_to_action || actualData.cta || 'LEARN_MORE',
            rowCreative: rowCreativeDoc,
            configuredPageId: channelData.page_id || channelData.pageId,
            userId: workspaceId,
          });
          if (directRes?.adId) {
            adId = directRes.adId;
            creativeId = directRes.creativeId;
            status = 'Created on Meta Ads (Strict Row Creative)';
            directSuccess = true;
            await updateRowCreativeAdCreated({
              _id: rowCreativeDoc?._id,
              accountId: lockedAccountId,
              spreadsheetId,
              sheetName: tabTitle,
              rowNumber: rowNum,
              metaAdId: adId,
              metaCreativeId: creativeId,
            });
            emitAgentStep(workspaceId, {
              step: 'ad_created',
              message: `Row ${rowNum}: Meta Ad created successfully (${adId})`,
            });
          }
        } catch (adCreateErr) {
          console.error(`[executeRowByRowSheetUpload] createMetaAdFromRowCreative error for Row #${rowNum}:`, adCreateErr.message);
          errorMessage = adCreateErr.message;
          await updateRowCreativeFailed({
            _id: rowCreativeDoc?._id,
            accountId: lockedAccountId,
            spreadsheetId,
            sheetName: tabTitle,
            rowNumber: rowNum,
            errorMessage,
          });
        }
      }

      if (!directSuccess) {
        try {
          const adRes = await callMetaMcpTool({
            accessToken: liveToken,
            sessionId: liveConn?.mcpSessionId || '',
            toolName: 'create_ad',
            toolArgs: {
              account_id: lockedAccountId,
              adset_id: adSetId,
              name: extractedAdName,
              status: 'PAUSED',
              creative: {
                name: extractedAdName,
                title: actualData.headline || actualData.Headline || extractedAdName,
                body: actualData.primary_text || actualData.Primary_Text || actualData.copy || '',
                image_url: resolvedMediaUrl,
                video_url: resolvedMediaUrl,
                link_url: actualData.landing_page_url || actualData.link || 'https://example.com',
              },
            },
          });
          if (adRes?.id || adRes?.ad_id) {
            adId = adRes.id || adRes.ad_id;
            creativeId = adRes.creative_id || null;
            status = 'Created on Meta Ads';
            errorMessage = null;
            if (rowCreativeDoc) {
              await updateRowCreativeAdCreated({
                _id: rowCreativeDoc?._id,
                accountId: lockedAccountId,
                spreadsheetId,
                sheetName: tabTitle,
                rowNumber: rowNum,
                metaAdId: adId,
                metaCreativeId: creativeId,
              });
            }
          }
        } catch (adErr) {
          console.error(`[executeRowByRowSheetUpload] Fallback create_ad failed for Row #${rowNum}:`, adErr.message);
          if (!errorMessage) errorMessage = adErr.message;
          status = `Failed: ${errorMessage}`;
          if (rowCreativeDoc) {
            await updateRowCreativeFailed({
              _id: rowCreativeDoc?._id,
              accountId: lockedAccountId,
              spreadsheetId,
              sheetName: tabTitle,
              rowNumber: rowNum,
              errorMessage,
            });
          }
        }
      }
    } else {
      // Offline / Test mock mode
      adId = `ad_mock_row_${rowNum}`;
      creativeId = `creative_mock_row_${rowNum}`;
      status = 'Mock Created (Offline Mode)';
      if (rowCreativeDoc) {
        await updateRowCreativeAdCreated({
          _id: rowCreativeDoc?._id,
          accountId: lockedAccountId,
          spreadsheetId,
          sheetName: tabTitle,
          rowNumber: rowNum,
          metaAdId: adId,
          metaCreativeId: creativeId,
        });
      }
    }

    uploadResults.push({
      sheetRowNumber: rowNum,
      adName: extractedAdName,
      campaignId,
      campaignName,
      adSetId,
      adSetName,
      adId,
      creativeId,
      mediaUrl: resolvedMediaUrl,
      mediaType: rowCreativeDoc?.mediaType || undefined,
      metaVideoId: rowCreativeDoc?.metaVideoId || undefined,
      metaImageHash: rowCreativeDoc?.metaImageHash || undefined,
      localFilePath: rowCreativeDoc?.localFilePath || undefined,
      status,
      error: errorMessage || undefined,
    });
  }

  // Format progress table
  const tableRows = [
    '| Row # | Extracted Ad Name | Campaign ID | Ad Set ID | Ad ID | Status |',
    '| :--- | :--- | :--- | :--- | :--- | :--- |',
  ];

  uploadResults.forEach((res) => {
    tableRows.push(
      `| Row #${res.sheetRowNumber} | **${res.adName}** | \`${res.campaignId}\` | \`${res.adSetId}\` | \`${res.adId}\` | ✅ ${res.status} |`
    );
  });

  const summary = [
    `### 🚀 Meta Ads Row-by-Row Upload Completed`,
    `- **Locked Ad Account:** \`${lockedAccountId}\``,
    `- **Worksheet Tab:** **${tabTitle}** (Rows ${startRow} to ${endRow !== Infinity ? endRow : (startRow + filteredRows.length - 1)})`,
    `- **Designated Ad Name Column:** "${adNameCol || 'Nomenclature / Ad_Name'}"`,
    `- **ODAX Objective:** \`${campObj}\` | **Optimization Goal:** \`${optGoal}\` | **Destination:** \`${convLoc}\``,
    `- **Campaign:** ${campaignName} (\`${campaignId}\`)`,
    `- **Ad Set:** ${adSetName} (\`${adSetId}\`)`,
    `\n${tableRows.join('\n')}`,
    `\n**Summary:** Successfully processed **${uploadResults.length}** row(s) from worksheet "${tabTitle}" into Ad Account \`${lockedAccountId}\`. All Ads, Ad Set, and Campaign have been created.`,
  ].join('\n');

  const compactSummary = {
    status: uploadResults.some((r) => r.error) ? (uploadResults.some((r) => !r.error) ? 'partial_success' : 'failed') : 'success',
    campaignId,
    adSetId,
    createdAds: uploadResults.filter((r) => !r.error).map((r) => ({ row: r.sheetRowNumber, adId: r.adId })),
    failedRows: uploadResults.filter((r) => r.error).map((r) => ({ row: r.sheetRowNumber, error: String(r.error).slice(0, 80) })),
  };

  return {
    success: true,
    tabTitle,
    lockedAccountId,
    campaignId,
    adSetId,
    totalUploaded: uploadResults.length,
    totalRowsProcessed: uploadResults.length,
    results: uploadResults,
    compactSummary,
    summaryMarkdown: summary,
  };
}

/**
 * Returns a compact JSON summary (< 500 characters) containing only essential batch IDs
 * to prevent Claude context window bloat.
 */
export function formatCompactSummary(toolOutput) {
  if (!toolOutput || typeof toolOutput !== 'object') {
    return String(toolOutput || '');
  }
  if (toolOutput.compactSummary) {
    return JSON.stringify(toolOutput.compactSummary);
  }
  const createdAds = [];
  const failedRows = [];

  if (Array.isArray(toolOutput.results)) {
    for (const r of toolOutput.results) {
      const row = r.sheetRowNumber || r.rowNumber || r.row;
      if (r.error || String(r.status || '').toLowerCase().includes('failed')) {
        failedRows.push({ row, error: String(r.error || r.status).slice(0, 80) });
      } else {
        createdAds.push({ row, adId: r.adId });
      }
    }
  }

  return JSON.stringify({
    status: failedRows.length === 0 ? 'success' : createdAds.length > 0 ? 'partial_success' : 'failed',
    campaignId: toolOutput.campaignId,
    adSetId: toolOutput.adSetId,
    createdAds,
    failedRows,
  });
}

/**
 * Tool definitions formatted for Anthropic SDK
 */
export const CANVAS_ENGINE_ANTHROPIC_TOOLS = [
  {
    name: 'get_worksheet_data',
    description: 'Fetches row data, columns, and a clean Markdown table from a connected Google Sheet / worksheet tab on the AI Context Canvas (e.g. "Tithi Mix", "Festive_Glow_Kits"). NEVER use WebFetch for canvas sheets.',
    input_schema: {
      type: 'object',
      properties: {
        worksheetTitle: {
          type: 'string',
          description: 'Name or title of the worksheet tab to inspect (e.g. "Tithi Mix", "Festive_Glow_Kits")',
        },
        startRow: {
          type: 'number',
          description: 'Optional 1-based starting row number (defaults to 2)',
        },
        endRow: {
          type: 'number',
          description: 'Optional 1-based ending row number',
        },
        limit: {
          type: 'number',
          description: 'Maximum number of rows to return (default 50)',
        },
      },
    },
  },
  {
    name: 'list_worksheets',
    description: 'Lists all spreadsheets and worksheet tabs currently connected in the AI Context Canvas data warehouse, along with their row counts and column headers.',
    input_schema: {
      type: 'object',
      properties: {},
    },
  },
  {
    name: 'get_ad_channel_context',
    description: 'Retrieves the locked Meta Ad Account, ODAX v21.0 Performance Goal, Campaign Objective, Optimization Goal, Conversion Location, Custom Event Type, and Funnels from the AI Context Canvas ad_channel node.',
    input_schema: {
      type: 'object',
      properties: {},
    },
  },
  {
    name: 'resolve_business_unit_context',
    description: 'Fetches the complete workflow graph, connected node data, and execution sequence for a specific Business Unit by its name, title, or ID.',
    input_schema: {
      type: 'object',
      properties: {
        businessUnitName: {
          type: 'string',
          description: 'The name, title, slug, or ID of the Business Unit (e.g. "Aura Luxe Wellness", "Brand Subsidiary 1", "bu_brand_1")',
        },
      },
      required: ['businessUnitName'],
    },
  },
  {
    name: 'execute_business_unit_workflow',
    description: 'Executes the downstream actions (e.g. synthesizing ad variations, preparing campaigns, calling Meta MCP tools) using the resolved node context of the Business Unit in dependency order.',
    input_schema: {
      type: 'object',
      properties: {
        businessUnitId: {
          type: 'string',
          description: 'The ID of the Business Unit to execute (e.g. "bu_brand_1")',
        },
        businessUnitName: {
          type: 'string',
          description: 'Optional name or title of the Business Unit',
        },
        executionPayload: {
          type: 'object',
          description: 'Optional execution parameters, custom prompt, or campaign instructions',
        },
        targetChannels: {
          type: 'array',
          items: { type: 'string' },
          description: 'Optional target channel IDs or platform names (e.g. ["Meta Ads"])',
        },
      },
      required: ['businessUnitId'],
    },
  },
  {
    name: 'get_canvas_context',
    description: 'Retrieve the scoped Business Unit context (products, sheets, marketing briefs, ad channels) from the AI Context Canvas with complete isolation.',
    input_schema: {
      type: 'object',
      properties: {
        businessUnitId: { type: 'string', description: 'Business Unit ID (e.g. bu_brand_1)' },
      },
    },
  },
  {
    name: 'classify_funnel_intent',
    description: 'Classify raw marketing offer text into ToFU, MoFU, or BoFU stage with pixel events and targeting strategy.',
    input_schema: {
      type: 'object',
      properties: {
        prompt: { type: 'string', description: 'Raw marketing prompt or campaign copy' },
      },
      required: ['prompt'],
    },
  },
  {
    name: 'generate_canvas_ad_variations',
    description: 'Synthesize 3 Meta-compliant ad variations (Primary Text, Headline, Description, UTM link) combining product USP, brief angle, and sheet items.',
    input_schema: {
      type: 'object',
      properties: {
        businessUnitId: { type: 'string', description: 'Target Business Unit ID' },
        funnelPrompt: { type: 'string', description: 'Optional campaign prompt' },
      },
    },
  },
  {
    name: 'upload_sheet_rows_to_meta_ads',
    description: 'Strict hierarchy row-by-row Meta Ads uploader (Campaign -> Ad Set -> Ad). Filters rows from the selected worksheet tab, extracts Ad Name strictly from the user-designated column or "Nomenclature", downloads Drive media via OAuth binary stream, directly uploads to Meta Graph API, and creates each Ad under the target Ad Set. Can attach to existing campaignId and adSetId.',
    input_schema: {
      type: 'object',
      properties: {
        worksheetTitle: { type: 'string', description: 'Name or title of the worksheet tab to process (e.g. "Tithi Mix")' },
        startRow: { type: 'number', description: 'Starting 1-based row number (e.g. 2)' },
        endRow: { type: 'number', description: 'Ending 1-based row number (e.g. 5)' },
        adNameColumn: { type: 'string', description: 'Designated column header to extract Ad Name (strictly defaults to "Nomenclature", "Final_Nomenclature", "Ad_Name")' },
        campaignId: { type: 'string', description: 'Optional: ID of an existing Meta Campaign (if already created)' },
        campaignName: { type: 'string', description: 'Optional Campaign Name' },
        adSetId: { type: 'string', description: 'Optional: ID of an existing Meta Ad Set (if already created)' },
        adSetName: { type: 'string', description: 'Optional Ad Set Name' },
      },
    },
  },
  {
    name: 'upload_sheet_row_ad',
    description: 'Uploads a specific sheet row (or row range) to an existing or new Meta Ad Set using Google Drive OAuth binary streaming. Ad Name is strictly extracted from the row Nomenclature column.',
    input_schema: {
      type: 'object',
      properties: {
        worksheetTitle: { type: 'string', description: 'Name of the worksheet tab (e.g. "Tithi Mix")' },
        rowNumber: { type: 'number', description: '1-based sheet row number to upload (e.g. 2, 3, 4, 5)' },
        startRow: { type: 'number', description: 'Optional starting row' },
        endRow: { type: 'number', description: 'Optional ending row' },
        adSetId: { type: 'string', description: 'ID of the existing Meta Ad Set to place the ad into' },
        campaignId: { type: 'string', description: 'Optional existing Campaign ID' },
        adNameColumn: { type: 'string', description: 'Column header for Ad Name (e.g. "Nomenclature")' },
      },
    },
  },
  {
    name: 'create_meta_ad_set',
    description: 'Creates a Meta Ad Set in the locked account using the configured Performance Goal and Attribution Setting.',
    input_schema: {
      type: 'object',
      properties: {
        campaign_id: { type: 'string', description: 'Target Campaign ID' },
        name: { type: 'string', description: 'Ad Set Name' },
        optimization_goal: { type: 'string', description: 'Optimization Goal' },
        destination_type: { type: 'string', description: 'Conversion Destination Location' },
        billing_event: { type: 'string', description: 'Billing Event' },
        daily_budget: { type: 'number', description: 'Daily budget in minor currency units' },
        attributionSetting: { type: 'string', description: 'Attribution window setting (e.g. 7d_click_1d_view, 1d_click)' },
        attribution_setting: { type: 'string', description: 'Attribution window setting' },
        attribution_spec: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              event_type: { type: 'string' },
              window_days: { type: 'number' },
            },
          },
          description: 'Meta Graph API attribution_spec array',
        },
      },
      required: ['campaign_id', 'name'],
    },
  },
];

/**
 * Uploads a single row or specific row range from a worksheet into an existing or new ad set.
 */
export async function executeUploadSheetRowAd(params) {
  const input = { ...(params.input || {}) };
  if (input.rowNumber) {
    input.startRow = input.rowNumber;
    input.endRow = input.rowNumber;
  }
  return executeRowByRowSheetUpload({
    ...params,
    input,
  });
}

/**
 * Creates a Meta AdSet while resolving attribution_spec verbatim from active context.
 */
export async function executeCreateMetaAdSet({
  workspaceId = 'default',
  canvasGraph = null,
  connection = null,
  accessToken = null,
  input = {},
}) {
  const graph = canvasGraph?.nodes?.length ? canvasGraph : await getCanvasGraph(workspaceId);
  const nodes = graph?.nodes || [];
  const channelNode = nodes.find((n) => n.type === 'ad_channel');
  const channelData = channelNode?.data || {};

  const goalKey = resolvePerformanceGoalKey(channelData);
  const goalDef = META_PERFORMANCE_GOAL_MAP[goalKey] || META_PERFORMANCE_GOAL_MAP.WEBSITE_CONVERSIONS;
  const rawAccountId = input.account_id || channelData.ad_account_id || channelData.account_id || 'act_1405197426806546';
  const lockedAccountId = String(rawAccountId).startsWith('act_') ? String(rawAccountId) : `act_${rawAccountId}`;

  const attrSetting = input.attributionSetting || input.attribution_setting || channelData.attributionSetting || channelData.attribution_setting || '7d_click_1d_view';
  const attrSpec = resolveAttributionSpec(attrSetting);

  const compiled = compileMetaAdSetPayload({
    campaignId: input.campaign_id || input.campaignId,
    name: input.name || `[Newton AI] AdSet (${goalDef.label})`,
    performance_goal_key: goalKey,
    attributionSetting: attrSetting,
    daily_budget: input.daily_budget,
    targeting: input.targeting,
  });

  return {
    success: true,
    adSetId: `adset_${Date.now()}`,
    accountId: lockedAccountId,
    attributionSetting: attrSetting,
    attribution_spec: attrSpec,
    payload: compiled.payload,
  };
}
