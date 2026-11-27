import { createSlice, createAsyncThunk } from '@reduxjs/toolkit';
import { mcpService } from '../features/McpChannel/service/mcp.service.js';

export const fetchMcpStatus = createAsyncThunk(
  'mcp/fetchStatus',
  async (workspaceId = 'default', { rejectWithValue }) => {
    try {
      const data = await mcpService.getStatus(workspaceId);
      return data;
    } catch (err) {
      return rejectWithValue(err.response?.data?.error || err.message);
    }
  }
);

export const verifyHandshakeThunk = createAsyncThunk(
  'mcp/verifyHandshake',
  async (workspaceId = 'default', { rejectWithValue }) => {
    try {
      const data = await mcpService.verifyHandshake(workspaceId);
      return data.connection;
    } catch (err) {
      return rejectWithValue(err.response?.data?.error || err.message);
    }
  }
);

export const selectAccountThunk = createAsyncThunk(
  'mcp/selectAccount',
  async ({ adAccountId, workspaceId = 'default' }, { rejectWithValue }) => {
    try {
      const data = await mcpService.selectAdAccount(adAccountId, workspaceId);
      return data.connection;
    } catch (err) {
      return rejectWithValue(err.response?.data?.error || err.message);
    }
  }
);

export const disconnectMcpThunk = createAsyncThunk(
  'mcp/disconnect',
  async (workspaceId = 'default', { rejectWithValue }) => {
    try {
      const data = await mcpService.disconnect(workspaceId);
      return data.connection;
    } catch (err) {
      return rejectWithValue(err.response?.data?.error || err.message);
    }
  }
);

const initialState = {
  mcpServerUrl: 'https://mcp.facebook.com/ads',
  ngrokHttpsUrl: '',
  redirectUri: '',
  connection: {
    workspaceId: 'default',
    metaUserName: '',
    hasAccessToken: false,
    handshakeStatus: 'disconnected',
    handshakeSteps: {
      initialize: { status: 'pending' },
      initializedNotification: { status: 'pending' },
      toolsList: { status: 'pending', toolCount: 0 },
    },
    tools: [],
    adAccounts: [],
    selectedAdAccountId: '',
    lastError: '',
  },
  loading: false,
  error: '',
};

const mcpSlice = createSlice({
  name: 'mcp',
  initialState,
  reducers: {
    setConnectionFromSocket(state, action) {
      if (action.payload) {
        state.connection = action.payload;
        state.error = action.payload.lastError || '';
      }
    },
  },
  extraReducers: (builder) => {
    builder
      .addCase(fetchMcpStatus.fulfilled, (state, action) => {
        if (action.payload?.connection) {
          state.connection = action.payload.connection;
        }
        if (action.payload?.mcpServerUrl) {
          state.mcpServerUrl = action.payload.mcpServerUrl;
        }
        if (action.payload?.ngrokHttpsUrl) {
          state.ngrokHttpsUrl = action.payload.ngrokHttpsUrl;
        }
        if (action.payload?.redirectUri) {
          state.redirectUri = action.payload.redirectUri;
        }
      })
      .addCase(verifyHandshakeThunk.pending, (state) => {
        state.loading = true;
        state.error = '';
      })
      .addCase(verifyHandshakeThunk.fulfilled, (state, action) => {
        state.loading = false;
        if (action.payload) state.connection = action.payload;
      })
      .addCase(verifyHandshakeThunk.rejected, (state, action) => {
        state.loading = false;
        state.error = action.payload || 'Handshake verification failed';
      })
      .addCase(selectAccountThunk.fulfilled, (state, action) => {
        if (action.payload) state.connection = action.payload;
      })
      .addCase(disconnectMcpThunk.fulfilled, (state, action) => {
        if (action.payload) state.connection = action.payload;
      });
  },
});

export const { setConnectionFromSocket } = mcpSlice.actions;
export default mcpSlice.reducer;