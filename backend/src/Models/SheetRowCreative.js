import mongoose from 'mongoose';

const sheetRowCreativeSchema = new mongoose.Schema(
  {
    userId: {
      type: String,
      required: false,
      index: true,
      default: 'default',
    },
    accountId: {
      type: String,
      required: true,
      index: true,
      trim: true,
      set: (v) => String(v || '').trim().replace(/^act_/i, '').trim(),
    },
    spreadsheetId: {
      type: String,
      required: true,
      index: true,
      trim: true,
    },
    sheetName: {
      type: String,
      required: true,
      index: true,
      trim: true,
    },
    rowNumber: {
      type: Number,
      required: true,
    },
    adName: {
      type: String,
      trim: true,
      default: '',
    },
    sourceCreativeUrl: {
      type: String,
      required: true,
      trim: true,
    },
    driveFileId: {
      type: String,
      default: null,
      trim: true,
    },
    mediaType: {
      type: String,
      enum: ['video', 'image'],
      required: true,
      default: 'image',
    },
    mimeType: {
      type: String,
      default: null,
    },
    localFilePath: {
      type: String,
      default: null,
    },
    fileSizeBytes: {
      type: Number,
      default: 0,
    },
    metaVideoId: {
      type: String,
      default: null,
      trim: true,
    },
    metaImageHash: {
      type: String,
      default: null,
      trim: true,
    },
    metaCreativeId: {
      type: String,
      default: null,
      trim: true,
    },
    metaAdId: {
      type: String,
      default: null,
      trim: true,
    },
    status: {
      type: String,
      enum: ['pending', 'downloaded', 'uploaded', 'meta_media_uploaded', 'ad_created', 'failed'],
      default: 'pending',
      index: true,
    },
    errorMessage: {
      type: String,
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

// Compound unique index ensuring Row N's creative record is unique per account + sheet + row
sheetRowCreativeSchema.index(
  { accountId: 1, spreadsheetId: 1, sheetName: 1, rowNumber: 1 },
  { unique: true }
);

const SheetRowCreative =
  mongoose.models.SheetRowCreative ||
  mongoose.model('SheetRowCreative', sheetRowCreativeSchema);

export { SheetRowCreative };
export default SheetRowCreative;
