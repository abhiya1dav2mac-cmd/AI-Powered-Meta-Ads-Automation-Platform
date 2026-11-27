import mongoose from 'mongoose';

const ToolCallLogSchema = new mongoose.Schema(
  {
    id: { type: String },
    name: { type: String },
    input: { type: mongoose.Schema.Types.Mixed },
    output: { type: mongoose.Schema.Types.Mixed },
    status: { type: String, enum: ['running', 'completed', 'error'], default: 'completed' },
    durationMs: { type: Number, default: 0 },
  },
  { _id: false }
);

const ChatMessageSchema = new mongoose.Schema(
  {
    id: { type: String, required: true },
    role: { type: String, enum: ['user', 'assistant', 'system'], required: true },
    content: { type: String, required: true },
    toolCalls: { type: [ToolCallLogSchema], default: [] },
    engine: { type: String, default: 'claude-agent-sdk' },
    createdAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const ChatSessionSchema = new mongoose.Schema(
  {
    workspaceId: {
      type: String,
      required: true,
      unique: true,
      default: 'default',
      index: true,
    },
    claudeSessionId: { type: String, default: '' },
    messages: { type: [ChatMessageSchema], default: [] },
  },
  { timestamps: true }
);

export const ChatSession = mongoose.model('ChatSession', ChatSessionSchema);