import fs from 'fs';
import { google } from 'googleapis';

/**
 * Smart Spreadsheet ID Extractor (URL Cleaner)
 * Automatically extracts the clean Spreadsheet ID from any pasted Google Sheets URL or raw ID.
 *
 * Example inputs:
 *  - "https://docs.google.com/spreadsheets/d/1EJCyj3NqgSOkh.../edit#gid=0"
 *  - "https://docs.google.com/spreadsheets/d/1EJCyj3NqgSOkh.../edit?usp=sharing"
 *  - "1EJCyj3NqgSOkh..."
 * Returns: "1EJCyj3NqgSOkh..."
 */
export function extractSpreadsheetId(input) {
  if (!input || typeof input !== 'string') return '';
  const match = input.match(/\/d\/([a-zA-Z0-9-_]+)/);
  return match ? match[1] : input.trim();
}

/**
 * Robust Google Sheets Client Initializer
 *
 * Fallback Hierarchy:
 * 1. Option A (Service Account / OAuth):
 *    - If GOOGLE_APPLICATION_CREDENTIALS points to an existing file, use google.auth.GoogleAuth({ keyFilename }).
 *    - If GOOGLE_SERVICE_ACCOUNT_JSON or GOOGLE_CREDENTIALS is provided, use google.auth.GoogleAuth({ credentials }).
 *    - If an OAuth access token is provided (e.g. user authorized via Google OAuth), use OAuth2 client.
 * 2. Option B (API Key for Public/Shared Sheets):
 *    - If GOOGLE_API_KEY (or GEMINI_API_KEY) is present in .env, initialize using { auth: apiKey }.
 * 3. Graceful Error:
 *    - Catch authentication errors gracefully and throw a clear, descriptive backend error:
 *      "Google Sheets Auth Failed: Please check your GOOGLE_APPLICATION_CREDENTIALS or GOOGLE_API_KEY in .env"
 *      instead of crashing the server or throwing vague ETIMEDOUT warnings.
 */
export function getGoogleSheetsClient(options = {}) {
  const { accessToken } = options;

  // 1. If explicit OAuth access token provided (e.g. user Google Drive connection)
  if (accessToken && typeof accessToken === 'string' && accessToken.trim()) {
    try {
      const oauth2Client = new google.auth.OAuth2();
      oauth2Client.setCredentials({ access_token: accessToken.trim() });
      return google.sheets({ version: 'v4', auth: oauth2Client });
    } catch (err) {
      console.warn('[Google Sheets] OAuth access token initialization failed:', err.message);
    }
  }

  // 2. Option A: Service Account via GOOGLE_APPLICATION_CREDENTIALS file path
  const credPath = process.env.GOOGLE_APPLICATION_CREDENTIALS?.trim();
  if (credPath) {
    if (fs.existsSync(credPath)) {
      try {
        const auth = new google.auth.GoogleAuth({
          keyFilename: credPath,
          scopes: ['https://www.googleapis.com/auth/spreadsheets.readonly'],
        });
        return google.sheets({ version: 'v4', auth });
      } catch (authErr) {
        console.warn('[Google Sheets] GoogleAuth keyFilename init error:', authErr.message);
      }
    } else {
      console.warn(`[Google Sheets] Warning: GOOGLE_APPLICATION_CREDENTIALS path "${credPath}" does not exist on disk.`);
    }
  }

  // 2b. Option A (alt): Inline Service Account JSON via env
  const inlineCreds = process.env.GOOGLE_SERVICE_ACCOUNT_JSON || process.env.GOOGLE_CREDENTIALS;
  if (inlineCreds) {
    try {
      const parsedCreds = typeof inlineCreds === 'string' ? JSON.parse(inlineCreds) : inlineCreds;
      const auth = new google.auth.GoogleAuth({
        credentials: parsedCreds,
        scopes: ['https://www.googleapis.com/auth/spreadsheets.readonly'],
      });
      return google.sheets({ version: 'v4', auth });
    } catch (inlineErr) {
      console.warn('[Google Sheets] Inline service account parsing error:', inlineErr.message);
    }
  }

  // 3. Option B: API Key for Public/Shared Sheets
  const apiKey = process.env.GOOGLE_API_KEY?.trim() || process.env.GEMINI_API_KEY?.trim();
  if (apiKey) {
    try {
      return google.sheets({ version: 'v4', auth: apiKey });
    } catch (apiKeyErr) {
      console.warn('[Google Sheets] API Key sheets initialization error:', apiKeyErr.message);
    }
  }

  // 4. Graceful Catch & Throw Descriptive Error
  throw new Error(
    'Google Sheets Auth Failed: Please check your GOOGLE_APPLICATION_CREDENTIALS or GOOGLE_API_KEY in .env'
  );
}

/**
 * Fetches and parses spreadsheet tab titles and row data using Google Sheets API v4.
 *
 * @param {string} spreadsheetIdOrUrl - Clean ID or full Google Sheet URL
 * @param {object} options - { userId, accessToken }
 * @returns {Promise<{
 *   sheetName: string,
 *   tabCount: number,
 *   tabs: Array<object>
 * }>}
 */
export async function fetchSpreadsheetViaApi(spreadsheetIdOrUrl, options = {}) {
  const spreadsheetId = extractSpreadsheetId(spreadsheetIdOrUrl);
  if (!spreadsheetId) {
    throw new Error('Invalid Google Spreadsheet ID or URL provided.');
  }

  const sheetsClient = getGoogleSheetsClient(options);

  try {
    // 1. Fetch metadata (sheet title and list of worksheets)
    const metaResponse = await sheetsClient.spreadsheets.get({
      spreadsheetId,
      fields: 'properties.title,sheets.properties(sheetId,title,index,gridProperties)',
    });

    const sheetName = metaResponse.data.properties?.title || `Google Sheet (${spreadsheetId.slice(0, 8)}...)`;
    const rawSheets = metaResponse.data.sheets || [];

    if (rawSheets.length === 0) {
      return {
        sheetName,
        tabCount: 0,
        tabs: [],
      };
    }

    // 2. Fetch cell values across all tabs in batch
    const tabTitles = rawSheets.map((s) => s.properties?.title || 'Sheet1');
    const ranges = tabTitles.map((title) => `'${title.replace(/'/g, "''")}'!A1:ZZ`);

    let valueRanges = [];
    try {
      const batchValues = await sheetsClient.spreadsheets.values.batchGet({
        spreadsheetId,
        ranges,
      });
      valueRanges = batchValues.data.valueRanges || [];
    } catch (batchErr) {
      // Fallback: fetch tabs individually if batch range query fails
      for (const range of ranges) {
        try {
          const singleVal = await sheetsClient.spreadsheets.values.get({ spreadsheetId, range });
          valueRanges.push(singleVal.data);
        } catch {
          valueRanges.push({ values: [] });
        }
      }
    }

    // 3. Map tabs and rows
    const tabs = [];
    for (let i = 0; i < rawSheets.length; i++) {
      const prop = rawSheets[i].properties || {};
      const tabTitle = prop.title || `Sheet${i + 1}`;
      const gid = String(prop.sheetId || '');
      const rawValues = valueRanges[i]?.values || [];

      let columns = [];
      const rows = [];

      if (rawValues.length > 0) {
        const headerRow = rawValues[0];
        columns = headerRow.map((h, colIdx) =>
          h !== undefined && h !== null && String(h).trim() ? String(h).trim() : `Column_${colIdx + 1}`
        );

        for (let r = 1; r < rawValues.length; r++) {
          const rowData = rawValues[r];
          if (!rowData || rowData.length === 0 || rowData.every((c) => c === '' || c === undefined || c === null)) {
            continue;
          }
          const actualSheetRowNum = r + 1; // 1-based Google Sheet row number (Row 1 is header)
          const rowObj = {
            _sheetRowNumber: actualSheetRowNum,
            sheet_row_number: actualSheetRowNum,
          };
          columns.forEach((colName, cIdx) => {
            rowObj[colName] = rowData[cIdx] !== undefined && rowData[cIdx] !== null ? String(rowData[cIdx]).trim() : '';
          });
          rows.push(rowObj);
        }
      }

      const firstDataRow = rows.length > 0 ? rows[0]._sheetRowNumber : 2;
      const lastDataRow = rows.length > 0 ? rows[rows.length - 1]._sheetRowNumber : '';

      tabs.push({
        id: `tab_${Date.now()}_${i}_${Math.random().toString(36).slice(2, 6)}`,
        name: tabTitle,
        tabName: tabTitle,
        title: tabTitle,
        gid,
        sheetId: prop.sheetId,
        selected: true,
        isActive: true,
        is_selected: true,
        start_row: firstDataRow,
        end_row: lastDataRow,
        ad_name_column: '',
        column_mapping: {},
        rowCount: rows.length,
        columns,
        columnHeaders: columns,
        sampleRows: rows.slice(0, 50),
        rows,
        tab_description_note: '',
        descriptionNote: '',
      });
    }

    return {
      sheetName,
      tabCount: tabs.length,
      tabs,
      worksheets: tabs.map((t) => ({
        gid: t.gid,
        sheetId: t.sheetId,
        title: t.title || t.name,
        name: t.name,
        rowCount: t.rowCount,
        columnHeaders: t.columnHeaders || t.columns || [],
        columns: t.columns || t.columnHeaders || [],
        selected: t.selected !== false,
        isActive: t.isActive !== false,
        is_selected: t.is_selected !== false,
        start_row: t.start_row || 2,
        end_row: t.end_row || '',
        ad_name_column: t.ad_name_column || '',
        column_mapping: t.column_mapping || {},
        sampleRows: t.sampleRows || (t.rows || []).slice(0, 5),
        rows: t.rows || [],
      })),
    };
  } catch (apiErr) {
    if (
      apiErr.code === 401 ||
      apiErr.code === 403 ||
      apiErr.status === 401 ||
      apiErr.status === 403 ||
      apiErr.message?.includes('credentials') ||
      apiErr.message?.includes('API key') ||
      apiErr.message?.includes('permission') ||
      apiErr.message?.includes('not authenticated')
    ) {
      throw new Error(
        'Google Sheets Auth Failed: Please check your GOOGLE_APPLICATION_CREDENTIALS or GOOGLE_API_KEY in .env'
      );
    }
    throw apiErr;
  }
}

/**
 * Discovers all worksheets and Row 1 column headers for a given Google Sheet.
 */
export async function discoverWorksheetsViaApi(spreadsheetIdOrUrl, options = {}) {
  const result = await fetchSpreadsheetViaApi(spreadsheetIdOrUrl, options);
  return {
    success: true,
    spreadsheetId: extractSpreadsheetId(spreadsheetIdOrUrl),
    sheetName: result.sheetName,
    tabCount: result.tabCount,
    worksheets: result.worksheets || result.tabs || [],
    tabs: result.tabs || [],
  };
}
