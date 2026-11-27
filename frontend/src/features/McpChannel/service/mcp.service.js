import axios from 'axios';

const RAW_URL = import.meta.env.VITE_API_BASE_URL || 'http://localhost:3000/api';
const API_BASE_URL = RAW_URL.replace(/\/+$/, '').endsWith('/api')
  ? RAW_URL.replace(/\/+$/, '')
  : `${RAW_URL.replace(/\/+$/, '')}/api`;

const mcpHttp = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
    'ngrok-skip-browser-warning': 'true',
  },
  withCredentials: true,
});

export const mcpService = {
  async getStatus(workspaceId = 'default') {
    const { data } = await mcpHttp.get('/mcp/status', { params: { workspaceId } });
    return data;
  },
  async getOAuthUrl(workspaceId = 'default') {
    const { data } = await mcpHttp.get('/mcp/oauth-url', { params: { workspaceId } });
    return data;
  },
  async verifyHandshake(workspaceId = 'default') {
    const { data } = await mcpHttp.post('/mcp/verify-handshake', { workspaceId });
    return data;
  },
  async selectAdAccount(adAccountId, workspaceId = 'default') {
    const { data } = await mcpHttp.post('/mcp/select-account', {
      adAccountId,
      workspaceId,
    });
    return data;
  },
  async disconnect(workspaceId = 'default') {
    const { data } = await mcpHttp.post('/mcp/disconnect', { workspaceId });
    return data;
  },
};