import mongoose from 'mongoose';

const McpConnectionSchema = new mongoose.Schema(
  {
    workspaceId: {
      type: String,
      required: true,
      unique: true,
      default: 'default',
      index: true,
    },
    metaUserId: { type: String, default: '' },
    metaUserName: { type: String, default: '' },
    encryptedAccessToken: { type: String, default: '' },
    tokenExpiresAt: { type: Date, default: null },
    scopes: { type: [String], default: [] },
    mcpSessionId: { type: String, default: '' },
    handshakeStatus: {
      type: String,
      enum: ['disconnected', 'connecting', 'connected', 'error'],
      default: 'disconnected',
    },
    handshakeSteps: {
      initialize: {
        status: { type: String, default: 'pending' },
        protocolVersion: { type: String, default: '' },
        serverName: { type: String, default: '' },
        serverVersion: { type: String, default: '' },
        instructions: { type: String, default: '' },
        completedAt: { type: Date, default: null },
      },
      initializedNotification: {
        status: { type: String, default: 'pending' },
        httpStatus: { type: Number, default: null },
        completedAt: { type: Date, default: null },
      },
      toolsList: {
        status: { type: String, default: 'pending' },
        toolCount: { type: Number, default: 0 },
        completedAt: { type: Date, default: null },
      },
    },
    tools: {
      type: [
        {
          name: String,
          description: String,
          inputSchema: mongoose.Schema.Types.Mixed,
        },
      ],
      default: [],
    },
    adAccounts: {
      type: [
        {
          id: String,
          account_id: String,
          name: String,
          account_status: Number,
          currency: String,
          business_name: String,
        },
      ],
      default: [],
    },
    selectedAdAccountId: { type: String, default: '' },
    lastError: { type: String, default: '' },
    lastVerifiedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

export const McpConnection = mongoose.model('McpConnection', McpConnectionSchema);