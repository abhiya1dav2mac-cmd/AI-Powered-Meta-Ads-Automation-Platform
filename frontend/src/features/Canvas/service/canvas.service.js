import axios from 'axios';
import { extractSpreadsheetId } from '../utils/sheets.js';

export { extractSpreadsheetId };

const RAW_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:3000/api';
const API_BASE_URL = RAW_URL.replace(/\/+$/, '').endsWith('/api')
  ? RAW_URL.replace(/\/+$/, '')
  : `${RAW_URL.replace(/\/+$/, '')}/api`;

const canvasHttp = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
    'ngrok-skip-browser-warning': 'true',
  },
  withCredentials: true,
});

export const canvasService = {
  async getCanvasGraph(workspaceId = 'default') {
    const { data } = await canvasHttp.get('/canvas', { params: { workspaceId } });
    return data.graph;
  },

  async saveCanvasGraph(payload, workspaceId = 'default') {
    const { data } = await canvasHttp.post('/canvas', {
      workspaceId,
      ...payload,
    });
    return data.graph;
  },

  async classifyIntent(prompt) {
    const { data } = await canvasHttp.post('/canvas/classify-intent', { prompt });
    return data.classification;
  },

  async matchWorksheet({ dataWarehouses, prompt, stage }) {
    const { data } = await canvasHttp.post('/canvas/match-worksheet', {
      dataWarehouses,
      prompt,
      stage,
    });
    return data.match;
  },

  async generateVariations({ workspaceId = 'default', businessUnitId, targetNodeId, funnelPrompt, funnels }) {
    const { data } = await canvasHttp.post('/canvas/generate-variations', {
      workspaceId,
      businessUnitId,
      targetNodeId,
      funnelPrompt,
      funnels,
    });
    return data;
  },

  async deployToMeta({ workspaceId = 'default', adAccountId, funnelPayload, funnels }) {
    const { data } = await canvasHttp.post('/canvas/deploy', {
      workspaceId,
      adAccountId,
      funnelPayload,
      funnels,
    });
    return data;
  },

  async scrapeAndAutoFillProduct(url) {
    try {
      const { data } = await canvasHttp.post('/products/scrape-url', { url });
      return data.productData;
    } catch {
      const { data } = await canvasHttp.post('/canvas/scrape-product', { url });
      return data.productData;
    }
  },

  async parseSpreadsheet({ file, sheetUrl, userId = 'default' }) {
    if (file) {
      const formData = new FormData();
      formData.append('file', file);
      const { data } = await canvasHttp.post('/canvas/parse-sheet', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      return data;
    }
    const cleanId = extractSpreadsheetId(sheetUrl);
    const { data } = await canvasHttp.post('/canvas/parse-sheet', {
      sheetUrl: sheetUrl?.trim() || '',
      spreadsheetId: cleanId,
      userId,
    });
    return data;
  },

  async getWorksheetsMetadata(spreadsheetIdOrUrl, userId = 'default') {
    const cleanId = extractSpreadsheetId(spreadsheetIdOrUrl);
    try {
      const { data } = await canvasHttp.get(`/data-warehouse/sheets/${cleanId}/worksheets`, {
        params: { userId },
      });
      return data;
    } catch {
      const { data } = await canvasHttp.get(`/canvas/sheets/${cleanId}/worksheets`, {
        params: { userId },
      });
      return data;
    }
  },

  async autoFillMarketingBrief(productPayload) {
    const { data } = await canvasHttp.post('/canvas/auto-fill-brief', productPayload);
    return data.briefData;
  },

  async verifyMediaUrl(url) {
    const { data } = await canvasHttp.post('/canvas/verify-media', { url });
    return data;
  },

  async verifySpreadsheetLinks(tabs) {
    const { data } = await canvasHttp.post('/canvas/verify-links', { tabs });
    return data;
  },

  async getGoogleAuthUrl(userId = 'default') {
    const { data } = await canvasHttp.get('/channels/google/auth-url', { params: { userId } });
    return data;
  },

  async getGoogleStatus(userId = 'default') {
    const { data } = await canvasHttp.get('/channels/google/status', { params: { userId } });
    return data;
  },

  async disconnectGoogle(userId = 'default') {
    const { data } = await canvasHttp.post('/channels/google/disconnect', { userId });
    return data;
  },

  async parseGoogleSheet({ sheetUrl, userId = 'default' }) {
    const cleanId = extractSpreadsheetId(sheetUrl);
    const { data } = await canvasHttp.post('/canvas/parse-sheet', {
      sheetUrl: sheetUrl?.trim() || '',
      spreadsheetId: cleanId,
      userId,
    });
    return data;
  },
};

