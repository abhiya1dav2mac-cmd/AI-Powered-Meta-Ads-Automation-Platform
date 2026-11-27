import mongoose from 'mongoose';

const ChatSchema = new mongoose.Schema(
  {
    userId: {
      type: String,
      default: 'default_user',
      index: true,
    },
    workspaceId: {
      type: String,
      default: 'default',
      index: true,
    },
    title: {
      type: String,
      required: true,
      default: 'New Chat',
      trim: true,
    },
  },
  {
    timestamps: true,
    toJSON: { virtuals: true },
    toObject: { virtuals: true },
  }
);

ChatSchema.virtual('id').get(function () {
  return this._id?.toHexString ? this._id.toHexString() : String(this._id);
});

ChatSchema.index({ updatedAt: -1 });
ChatSchema.index({ userId: 1, updatedAt: -1 });
ChatSchema.index({ workspaceId: 1, updatedAt: -1 });

export const Chat = mongoose.models.Chat || mongoose.model('Chat', ChatSchema);
export default Chat;
