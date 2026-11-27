import mongoose from 'mongoose';

const CanvasNodeSchema = new mongoose.Schema(
  {
    id: { type: String, required: true },
    type: {
      type: String,
      required: true,
      enum: ['start_context', 'business_unit', 'product', 'data_warehouse', 'marketing_brief', 'ad_channel'],
    },
    position: {
      x: { type: Number, default: 100 },
      y: { type: Number, default: 100 },
    },
    businessUnitId: { type: String, default: '' },
    isCollapsed: { type: Boolean, default: false },
    data: { type: mongoose.Schema.Types.Mixed, default: {} },
  },
  { _id: false }
);

const CanvasEdgeSchema = new mongoose.Schema(
  {
    id: { type: String, required: true },
    source: { type: String, required: true },
    target: { type: String, required: true },
    sourceHandle: { type: String, default: 'right' },
    targetHandle: { type: String, default: 'left' },
    businessUnitId: { type: String, default: '' },
  },
  { _id: false }
);

const CanvasGraphSchema = new mongoose.Schema(
  {
    workspaceId: {
      type: String,
      required: true,
      unique: true,
      default: 'default',
      index: true,
    },
    nodes: { type: [CanvasNodeSchema], default: [] },
    edges: { type: [CanvasEdgeSchema], default: [] },
    businessUnitsMeta: { type: mongoose.Schema.Types.Mixed, default: {} },
    lastExecutedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

// Indexes for fast Business Unit & node traversal lookups
CanvasGraphSchema.index({ workspaceId: 1, 'nodes.businessUnitId': 1 });
CanvasGraphSchema.index({ workspaceId: 1, 'nodes.type': 1, 'nodes.data.unitName': 1 });
CanvasGraphSchema.index({ workspaceId: 1, 'nodes.data.title': 1 });

export const CanvasGraph =
  mongoose.models.CanvasGraph || mongoose.model('CanvasGraph', CanvasGraphSchema);

