import mongoose from 'mongoose';

const GoogleConnectionSchema = new mongoose.Schema(
  {
    userId: {
      type: String,
      required: true,
      default: 'default',
      index: true,
    },
    workspaceId: {
      type: String,
      required: true,
      default: 'default',
      index: true,
    },
    googleEmail: { type: String, default: '' },
    googleName: { type: String, default: '' },
    encryptedAccessToken: { type: String, default: '' },
    encryptedRefreshToken: { type: String, default: '' },
    expiryDate: { type: Date, default: null },
    scopes: { type: [String], default: [] },
    status: {
      type: String,
      enum: ['connected', 'disconnected', 'expired'],
      default: 'disconnected',
    },
  },
  { timestamps: true }
);

export const GoogleConnection =
  mongoose.models.GoogleConnection ||
  mongoose.model('GoogleConnection', GoogleConnectionSchema);
