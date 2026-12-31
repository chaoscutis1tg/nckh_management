import mongoose from 'mongoose';
import { auditAndSoftDeletePlugin } from '../../shared/base/subSchemas.js';
import { normalizeVietnamese } from '../../shared/utils/vietnamese.js';

export const PERSON_TYPES = ['lecturer', 'expert', 'student'];

const personSchema = new mongoose.Schema(
  {
    personType: {
      type: String,
      enum: PERSON_TYPES,
      required: true,
      index: true,
    },
    code: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      uppercase: true,
    },
    fullName: {
      type: String,
      required: true,
      trim: true,
    },
    fullNameNormalized: {
      type: String,
      index: true,
    },
    gender: {
      type: String,
      enum: ['nam', 'nu', 'khac', ''],
      default: '',
    },
    dateOfBirth: {
      type: Date,
      default: null,
    },
    email: {
      type: String,
      trim: true,
      lowercase: true,
      default: '',
    },
    phone: {
      type: String,
      trim: true,
      default: '',
    },
    unitId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Unit',
      default: null,
      index: true,
    },
    academicDegree: {
      type: String,
      trim: true,
      default: '',
    },
    // Trường dành cho Sinh viên (phục vụ F02 - NCKH Sinh viên & Quản lý thông tin học thuật)
    major: {
      type: String,
      trim: true,
      default: '',
      index: true,
    },
    studentClass: {
      type: String,
      trim: true,
      default: '',
      index: true,
    },
    cohort: {
      type: String,
      trim: true,
      default: '',
      index: true,
    },
    // Trường chuyên biệt cho Chuyên gia (Form F07)
    isInternal: {
      type: Boolean,
      default: true, // true: trong trường, false: chuyên gia ngoài trường
    },
    externalOrganization: {
      type: String,
      trim: true,
      default: '',
    },
    orcid: {
      type: String,
      trim: true,
      default: '',
    },
    scopusId: {
      type: String,
      trim: true,
      default: '',
    },
    wosId: {
      type: String,
      trim: true,
      default: '',
    },
    googleScholarUrl: {
      type: String,
      trim: true,
      default: '',
    },
    hIndex: {
      type: Number,
      min: 0,
      default: null,
    },
    contractInfo: {
      type: String,
      trim: true,
      default: '',
    },
    conflictOfInterestNote: {
      type: String,
      trim: true,
      default: '',
    },
    isActive: {
      type: Boolean,
      default: true,
    },
  },
  {
    timestamps: true,
  }
);

personSchema.plugin(auditAndSoftDeletePlugin);
personSchema.index({ deletedAt: 1, personType: 1, unitId: 1, createdAt: -1 });
personSchema.index({ deletedAt: 1, personType: 1, updatedAt: -1 });
personSchema.index({ deletedAt: 1, personType: 1, fullNameNormalized: 1 });

personSchema.pre('save', function preSave() {
  if (this.isModified('fullName')) {
    this.fullNameNormalized = normalizeVietnamese(this.fullName);
  }
});

export const Person = mongoose.model('Person', personSchema);
