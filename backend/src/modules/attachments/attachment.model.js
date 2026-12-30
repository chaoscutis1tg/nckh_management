import mongoose from 'mongoose';
import { EVIDENCE_TYPES } from '../../config/constants.js';
import { auditAndSoftDeletePlugin } from '../../shared/base/subSchemas.js';

export const ATTACHMENT_STORAGE_TYPES = ['local', 'link'];

const attachmentSchema = new mongoose.Schema(
  {
    refModule: {
      type: String,
      required: true,
      trim: true,
      index: true,
    },
    refId: {
      type: mongoose.Schema.Types.ObjectId,
      required: true,
      index: true,
    },
    storageType: {
      type: String,
      enum: ATTACHMENT_STORAGE_TYPES,
      default: 'local',
    },
    evidenceType: {
      type: String,
      enum: EVIDENCE_TYPES,
      default: 'quyet_dinh',
    },
    originalName: {
      type: String,
      required: true,
      trim: true,
    },
    storedName: {
      type: String,
      trim: true,
      default: '',
    },
    externalUrl: {
      type: String,
      trim: true,
      default: '',
    },
    provider: {
      type: String,
      trim: true,
      default: '',
    },
    mimeType: {
      type: String,
      default: 'application/octet-stream',
    },
    sizeBytes: {
      type: Number,
      default: 0,
    },
    note: {
      type: String,
      trim: true,
      default: '',
    },
  },
  {
    timestamps: true,
  }
);

attachmentSchema.plugin(auditAndSoftDeletePlugin);
attachmentSchema.index({ deletedAt: 1, refModule: 1, refId: 1, createdAt: -1 });

export const Attachment = mongoose.model('Attachment', attachmentSchema);
