/**
 * Smart Spreadsheet ID Extractor (URL Cleaner)
 * Automatically extracts the clean Spreadsheet ID from any pasted Google Sheets URL or raw ID.
 *
 * Example:
 *   "https://docs.google.com/spreadsheets/d/1EJCyj3NqgSOkh.../edit#gid=0" -> "1EJCyj3NqgSOkh..."
 *   "1EJCyj3NqgSOkh..." -> "1EJCyj3NqgSOkh..."
 */
export function extractSpreadsheetId(input) {
  if (!input || typeof input !== 'string') return '';
  const match = input.match(/\/d\/([a-zA-Z0-9-_]+)/);
  return match ? match[1] : input.trim();
}
