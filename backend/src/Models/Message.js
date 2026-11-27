import mongoose from 'mongoose';

const MessageSchema = new mongoose.Schema(
  {
    chatId: {
      type: mongoose.Schema.Types.Mixed,
      required: true,
      index: true,
    },
    role: {
      type: String,
      enum: ['user', 'assistant', 'system'],
      default: 'user',
    },
    senderRole: {
      type: String,
      enum: ['user', 'assistant', 'system'],
      default: 'user',
    },
    content: {
      type: String,
      default: '',
    },
    status: {
      type: String,
      enum: ['completed', 'stopped', 'error'],
      default: 'completed',
    },
    toolCalls: {
      type: Array,
      default: [],
    },
    createdAt: {
      type: Date,
      default: Date.now,
      index: true,
    },
  },
  {
    timestamps: false,
    toJSON: { virtuals: true },
    toObject: { virtuals: true },
  }
);

MessageSchema.virtual('id').get(function () {
  return this._id?.toHexString ? this._id.toHexString() : String(this._id);
});

// Pre-save hook to ensure role and senderRole are always synchronized
MessageSchema.pre('save', function (next) {
  if (this.role && !this.senderRole) {
    this.senderRole = this.role;
  } else if (this.senderRole && !this.role) {
    this.role = this.senderRole;
  }
  next();
});

MessageSchema.index({ chatId: 1, createdAt: 1 });

export const Message = mongoose.models.Message || mongoose.model('Message', MessageSchema);
export default Message;
