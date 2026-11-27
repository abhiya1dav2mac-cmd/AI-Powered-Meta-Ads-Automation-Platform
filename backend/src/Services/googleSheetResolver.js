import * as XLSX from 'xlsx';
import axios from 'axios';
import { extractDriveFileId, convertDriveUrlForMetaAds } from '../utils/googleDriveMedia.js';
import { getValidGoogleAccessToken } from './googleOauth.js';
import { extractSpreadsheetId, fetchSpreadsheetViaApi } from './googleSheetsService.js';

/**
 * Normalizes a column name for fuzzy matching (lowercase, alphanumeric only).
 */
function normalizeColumnKey(str = '') {
  return String(str).toLowerCase().replace(/[^a-z0-9]/g, '');
}

/**
 * Creates a normalized alias dictionary for a row object.
 * Maps common marketing fields (ad_name, headline, etc.) regardless of user column naming.
 */
function buildRowAliasMap(row = {}) {
  const aliases = {
    ad_name: '',
    campaign_name: '',
    adset_name: '',
    headline: '',
    primary_text: '',
    description: '',
    cta: '',
    landing_page_url: '',
    creative_url: '',
  };

  for (const [col, val] of Object.entries(row)) {
    if (val === undefined || val === null) continue;
    const normKey = normalizeColumnKey(col);
    const strVal = String(val).trim();

    // Ad Name / Nomenclature
    if (!aliases.ad_name && (normKey === 'nomenclature' || normKey === 'adname' || normKey === 'adtitle' || normKey === 'name')) {
      aliases.ad_name = strVal;
    }
    // Campaign Name
    if (!aliases.campaign_name && (normKey === 'campaignname' || normKey === 'campaign' || normKey === 'campaignobjective')) {
      aliases.campaign_name = strVal;
    }
    // Adset Name
    if (!aliases.adset_name && (normKey === 'adsetname' || normKey === 'adset' || normKey === 'audience')) {
      aliases.adset_name = strVal;
    }
    // Headline
    if (!aliases.headline && (normKey === 'headline' || normKey === 'title' || normKey === 'heading' || normKey === 'hook')) {
      aliases.headline = strVal;
    }
    // Primary Text / Copy / Body
    if (!aliases.primary_text && (normKey === 'primarytext' || normKey === 'body' || normKey === 'copy' || normKey === 'caption' || normKey === 'text')) {
      aliases.primary_text = strVal;
    }
    // Description
    if (!aliases.description && (normKey === 'description' || normKey === 'subheadline' || normKey === 'subhead')) {
      aliases.description = strVal;
    }
    // CTA
    if (!aliases.cta && (normKey === 'cta' || normKey === 'calltoaction' || normKey === 'button')) {
      aliases.cta = strVal;
    }
    // Landing Page URL
    if (!aliases.landing_page_url && (normKey === 'landingpageurl' || normKey === 'landingpage' || normKey === 'url' || normKey === 'link' || normKey === 'destinationurl')) {
      aliases.landing_page_url = strVal;
    }
    // Creative / Media URL / Video / Smart Chips
    if (!aliases.creative_url && (
      normKey.includes('creative') ||
      normKey.includes('smartchip') ||
      normKey.includes('chip') ||
      normKey.includes('video') ||
      normKey.includes('image') ||
      normKey.includes('media') ||
      normKey.includes('asset') ||
      normKey.includes('drive') ||
      normKey === 'link' ||
      normKey === 'url'
    )) {
      aliases.creative_url = strVal;
    }
  }

  // Fallback: if ad_name not matched, check if first non-empty column could be ad name
  if (!aliases.ad_name) {
    const keys = Object.keys(row);
    if (keys.length > 0 && row[keys[0]]) {
      aliases.ad_name = String(row[keys[0]]).trim();
    }
  }

  return aliases;
}

/**
 * Downloads a Google Sheet workbook buffer from URL.
 * Supports public spreadsheets and private ones unlocked via user's Google OAuth token.
 */
async function fetchSheetBuffer(sheetUrl, userId = 'default') {
  if (!sheetUrl) return null;

  const sheetId = extractSpreadsheetId(sheetUrl);
  if (!sheetId) return null;

  // 1. Try public export first
  const exportUrl = `https://docs.google.com/spreadsheets/d/${sheetId}/export?format=xlsx`;
  try {
    const resp = await axios.get(exportUrl, {
      responseType: 'arraybuffer',
      timeout: 15000,
      maxRedirects: 5,
      validateStatus: () => true,
    });

    const contentType = resp.headers['content-type'] || '';
    const finalUrl = resp.request?.res?.responseUrl || '';
    const previewText = resp.data ? Buffer.from(resp.data).toString('utf-8', 0, 400) : '';

    const isPrivate =
      resp.status === 401 ||
      resp.status === 403 ||
      finalUrl.includes('accounts.google.com') ||
      finalUrl.includes('ServiceLogin') ||
      contentType.includes('text/html') ||
      previewText.includes('ServiceLogin') ||
      previewText.includes('<html');

    if (!isPrivate && resp.status === 200 && resp.data) {
      return Buffer.from(resp.data);
    }
  } catch (err) {
    // Continue to OAuth attempt
  }

  // 2. Try private export using Google OAuth access token
  try {
    const accessToken = await getValidGoogleAccessToken(userId);
    if (accessToken) {
      const oauthResp = await axios.get(
        `https://www.googleapis.com/drive/v3/files/${sheetId}/export?mimeType=application/vnd.openxmlformats-officedocument.spreadsheetml.sheet`,
        {
          headers: { Authorization: `Bearer ${accessToken}` },
          responseType: 'arraybuffer',
          timeout: 20000,
          validateStatus: () => true,
        }
      );
      if (oauthResp.status === 200 && oauthResp.data) {
        return Buffer.from(oauthResp.data);
      }
    }
  } catch (oauthErr) {
    console.warn('[googleSheetResolver] OAuth sheet download failed:', oauthErr.message);
  }

  return null;
}

/**
 * Resolves all connected sheets in data_warehouse node(s).
 * Parses rows with verbatim original headers and attaches normalized aliases.
 *
 * @param {object|Array<object>} dataWarehouseInput - The data_warehouse node or array of nodes
 * @param {string} userId - User or workspace ID for OAuth access
 * @returns {Promise<{
 *   sheets: Array<object>,
 *   totalActiveTabs: number,
 *   totalActiveRows: number,
 *   summaryMarkdown: string
 * }>}
 */
export async function resolveDataWarehouseSheets(dataWarehouseInput, userId = 'default') {
  const nodes = Array.isArray(dataWarehouseInput)
    ? dataWarehouseInput
    : dataWarehouseInput
      ? [dataWarehouseInput]
      : [];

  const resolvedSheets = [];
  let totalActiveTabs = 0;
  let totalActiveRows = 0;

  for (const node of nodes) {
    const rawSheets = node.data?.sheets || node.sheets || [];

    for (const sheet of rawSheets) {
      const sheetName = sheet.sheetName || sheet.name || 'Connected Sheet';
      const sheetUrl = sheet.sheetUrl || sheet.url || '';

      // Tab objects already saved in the node state
      let rawTabs = sheet.tabs || [];
      const sheetId = extractSpreadsheetId(sheetUrl);

      // If tabs are missing or empty and sheet identifier exists, attempt live fetch & parse
      if ((!rawTabs || rawTabs.length === 0) && sheetId) {
        let fetchedSuccessfully = false;

        // Try Google Sheets API v4 first
        try {
          const accessToken = await getValidGoogleAccessToken(userId);
          const apiResult = await fetchSpreadsheetViaApi(sheetId, { userId, accessToken });
          if (apiResult && apiResult.tabs && apiResult.tabs.length > 0) {
            rawTabs = apiResult.tabs;
            fetchedSuccessfully = true;
          }
        } catch (apiErr) {
          // Log and continue to fallback
          console.warn(`[googleSheetResolver] API fetch attempt failed for ${sheetId}:`, apiErr.message);
        }

        // Fallback to export buffer if API didn't populate tabs
        if (!fetchedSuccessfully) {
          try {
            const buffer = await fetchSheetBuffer(sheetUrl, userId);
            if (buffer) {
              const workbook = XLSX.read(buffer, { type: 'buffer' });
              rawTabs = (workbook.SheetNames || []).map((name) => {
                const ws = workbook.Sheets[name];
                const parsedRows = XLSX.utils.sheet_to_json(ws, { defval: '' });
                const columns = parsedRows.length > 0 ? Object.keys(parsedRows[0]) : [];
                return {
                  id: `tab_${name}`,
                  name,
                  tabName: name,
                  selected: true,
                  rowCount: parsedRows.length,
                  columns,
                  sampleRows: parsedRows,
                  rows: parsedRows,
                  tab_description_note: '',
                  descriptionNote: '',
                };
              });
            }
          } catch (fetchErr) {
            console.warn(`[googleSheetResolver] Live buffer fetch failed for ${sheetUrl}:`, fetchErr.message);
          }
        }
      }

      const activeTabs = [];
      const excludedTabs = [];

      for (const tab of rawTabs) {
        const isSelected = tab.selected !== false;
        const tabName = tab.name || tab.tabName || 'Sheet1';
        const descriptionNote = tab.tab_description_note || tab.descriptionNote || tab.note || '';

        // Rows could be in `tab.rows` or `tab.sampleRows`
        const rawRows = Array.isArray(tab.rows) && tab.rows.length > 0
          ? tab.rows
          : Array.isArray(tab.sampleRows)
            ? tab.sampleRows
            : [];

        // Exact column headers preserved verbatim
        const columnHeaders = Array.isArray(tab.columns) && tab.columns.length > 0
          ? tab.columns
          : rawRows.length > 0
            ? Object.keys(rawRows[0])
            : [];

        // Process rows preserving exact columns and enriching with direct media and aliases
        const startRow = tab.start_row !== undefined && tab.start_row !== '' && !isNaN(Number(tab.start_row))
          ? Number(tab.start_row)
          : 2;
        const endRow = tab.end_row !== undefined && tab.end_row !== '' && !isNaN(Number(tab.end_row))
          ? Number(tab.end_row)
          : Infinity;
        const specifiedAdNameCol = tab.ad_name_column ? String(tab.ad_name_column).trim() : '';

        const processedRows = [];

        rawRows.forEach((r, rIdx) => {
          const actualRowNum = r._sheetRowNumber || r.sheet_row_number || (rIdx + 2);

          // Row-range filtering strictly based on actual 1-based Google Sheet row numbers
          if (actualRowNum < startRow || actualRowNum > endRow) {
            return;
          }

          const cleanRow = { ...r, _sheetRowNumber: actualRowNum, sheet_row_number: actualRowNum };
          const aliases = buildRowAliasMap(r);

          // If user specified an Ad Name column, resolve directly from that exact column
          if (specifiedAdNameCol) {
            const targetKey = Object.keys(cleanRow).find(
              (k) => k.toLowerCase().trim() === specifiedAdNameCol.toLowerCase()
            );
            if (targetKey && cleanRow[targetKey] !== undefined && cleanRow[targetKey] !== '') {
              aliases.ad_name = String(cleanRow[targetKey]).trim();
            }
          } else {
            // Default: Strictly prioritize "Nomenclature" or "Ad_Name" column header
            const nomenKey = Object.keys(cleanRow).find(
              (k) => k.toLowerCase().trim() === 'nomenclature' || k.toLowerCase().trim() === 'ad_name' || k.toLowerCase().trim() === 'final_nomenclature'
            );
            if (nomenKey && cleanRow[nomenKey] !== undefined && cleanRow[nomenKey] !== '') {
              aliases.ad_name = String(cleanRow[nomenKey]).trim();
            }
          }

          // Check for drive URLs and convert them
          for (const [col, val] of Object.entries(r)) {
            if (val && typeof val === 'string' && (val.includes('drive.google.com') || extractDriveFileId(val))) {
              const converted = convertDriveUrlForMetaAds(val, userId);
              if (converted.isDriveUrl) {
                cleanRow[`${col}_direct_download`] = converted.directDownloadUrl;
                cleanRow[`${col}_direct_image`] = converted.directImageUrl;
                cleanRow[`${col}_signed_proxy`] = converted.signedProxyUrl;
                cleanRow[`${col}_direct_video`] = converted.directVideoUrl || converted.signedProxyUrl;
                if (!aliases.creative_url || !aliases.creative_url.startsWith('http')) {
                  aliases.creative_url = converted.directVideoUrl || converted.signedProxyUrl || converted.directDownloadUrl || converted.directImageUrl;
                }
              }
            }
          }

          processedRows.push({
            rowIndex: actualRowNum,
            sheetRowNumber: actualRowNum,
            _sheetRowNumber: actualRowNum,
            verbatimData: cleanRow, // Exact columns preserved (e.g. "Nomenclature", "Headline")
            aliases,                // Normalized accessors
          });
        });

        const tabPayload = {
          tabName,
          title: tabName,
          gid: tab.gid || '',
          sheetId: tab.gid || tab.sheetId || '',
          descriptionNote,
          tab_description_note: descriptionNote,
          selected: isSelected,
          isActive: isSelected,
          is_selected: isSelected,
          start_row: startRow,
          end_row: endRow !== Infinity ? endRow : (rawRows.length > 0 ? (rawRows[rawRows.length - 1]._sheetRowNumber || rawRows.length + 1) : ''),
          ad_name_column: specifiedAdNameCol,
          columnHeaders,
          rowCount: processedRows.length,
          totalRawRows: rawRows.length,
          rows: processedRows,
        };

        if (isSelected) {
          activeTabs.push(tabPayload);
          totalActiveTabs++;
          totalActiveRows += processedRows.length;
        } else {
          excludedTabs.push(tabPayload);
        }
      }

      resolvedSheets.push({
        sheetName,
        sheetUrl,
        activeTabs,
        excludedTabs,
      });
    }
  }

  // Format a clean markdown summary block for LLM prompt
  const mdLines = [];
  if (resolvedSheets.length > 0) {
    mdLines.push(`### 📊 CONNECTED DATA WAREHOUSE SHEETS (LIVE RESOLVED):`);
    for (const s of resolvedSheets) {
      mdLines.push(`**Spreadsheet:** "${s.sheetName}"`);
      if (s.sheetUrl) mdLines.push(`URL: ${s.sheetUrl}`);

      if (s.activeTabs.length === 0) {
        mdLines.push(`  - No active tabs selected.`);
      }

      for (const t of s.activeTabs) {
        const noteText = t.tab_description_note || t.descriptionNote;
        const desc = noteText ? ` — Note: "${noteText}"` : '';
        const rangeText = `(Filtered Row Range: Row ${t.start_row} to ${t.end_row || 'End'})`;
        const adNameColText = t.ad_name_column ? ` | Configured Ad Name Column: "${t.ad_name_column}"` : '';
        mdLines.push(`  - **Active Tab: [${t.tabName}]** (${t.rowCount} rows) ${rangeText}${adNameColText}${desc}`);
        mdLines.push(`    Verbatim Columns: [${t.columnHeaders.join(', ')}]`);

        // Provide first 3 sample rows for context
        if (t.rows.length > 0) {
          mdLines.push(`    Sample Rows (First ${Math.min(3, t.rows.length)} of ${t.rows.length}):`);
          t.rows.slice(0, 3).forEach((r) => {
            const previewItems = [];
            for (const col of t.columnHeaders.slice(0, 6)) {
              if (r.verbatimData[col] !== undefined && r.verbatimData[col] !== '') {
                previewItems.push(`${col}: "${r.verbatimData[col]}"`);
              }
            }
            mdLines.push(`      • Row ${r.rowIndex}: ${previewItems.join(' | ')}`);
          });
        }
      }

      if (s.excludedTabs.length > 0) {
        mdLines.push(`  - Excluded Tabs: ${s.excludedTabs.map((t) => t.tabName).join(', ')}`);
      }
    }
  }

  return {
    sheets: resolvedSheets,
    totalActiveTabs,
    totalActiveRows,
    summaryMarkdown: mdLines.join('\n'),
  };
}
