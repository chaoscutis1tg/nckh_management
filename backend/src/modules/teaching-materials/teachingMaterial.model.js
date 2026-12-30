import mongoose from 'mongoose';
import {
  auditAndSoftDeletePlugin,
  councilEvaluationSchema,
  personSnapshotSchema,
} from '../../shared/base/subSchemas.js';
import { normalizeVietnamese } from '../../shared/utils/vietnamese.js';

export const MATERIAL_TYPES = [
  'giao_trinh',
  'bai_giang',
  'chuyen_khao',
  'tham_khao',
  'hoc_lieu_so',
  'de_cuong_hoc_phan',
];
export const MATERIAL_STATUSES = [
  'dang_bien_soan',
  'cho_nghiem_thu',
  'da_nghiem_thu',
  'da_xuat_ban',
  'tam_dung',
];
export const MATERIAL_LANGUAGES = ['tieng_viet', 'tieng_anh', 'song_ngu', 'khac'];
export const EDITION_TYPES = ['lan_dau', 'tai_ban'];
export const FORMAT_TYPES = ['ban_giay', 'ban_so', 'ca_hai'];

const teachingMaterialSchema = new mongoose.Schema(
  {
    code: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      uppercase: true,
    },
    materialType: {
      type: String,
      enum: MATERIAL_TYPES,
      required: true,
      index: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
    },
    titleNormalized: {
      type: String,
      index: true,
    },
    unitId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Unit',
      default: null,
      index: true, // Đơn vị biên soạn
    },
    // Thành viên biên soạn: chu_bien, dong_chu_bien, thanh_vien
    members: {
      type: [personSnapshotSchema],
      default: [],
    },
    editorNameNormalized: {
      type: String,
      index: true,
      default: '',
    },
    publishYear: {
      type: Number,
      default: () => new Date().getFullYear(),
      index: true,
    },
    startDate: { type: Date, default: null },
    endDate: { type: Date, default: null },
    pageCount: { type: Number, min: 0, default: 0 },
    budget: { type: Number, min: 0, default: 0 },
    status: {
      type: String,
      enum: MATERIAL_STATUSES,
      default: 'dang_bien_soan',
      index: true,
    },

    // Nhánh 1: Giáo trình & Bài giảng (giao_trinh, bai_giang)
    language: { type: String, enum: MATERIAL_LANGUAGES, default: 'tieng_viet' },
    editionType: { type: String, enum: EDITION_TYPES, default: 'lan_dau' },
    courseCode: { type: String, trim: true, default: '' },
    courseName: { type: String, trim: true, default: '' },
    credits: { type: Number, min: 0, default: null },
    majorName: { type: String, trim: true, default: '' },
    managingFaculty: { type: String, trim: true, default: '' },
    councilEvaluation: {
      type: councilEvaluationSchema,
      default: () => ({}),
    },

    // Nhánh 2: Sách chuyên khảo & Sách tham khảo (chuyen_khao, tham_khao)
    isbn: { type: String, trim: true, default: '' },
    publisher: { type: String, trim: true, default: '' },
    editionNumber: { type: Number, min: 1, default: 1 },
    formatType: { type: String, enum: FORMAT_TYPES, default: 'ban_giay' },
    field: { type: String, trim: true, default: '' },
    appliedSpecialty: { type: String, trim: true, default: '' },
    summary: { type: String, trim: true, default: '' },
  },
  {
    timestamps: true,
  }
);

teachingMaterialSchema.plugin(auditAndSoftDeletePlugin);
teachingMaterialSchema.index({ deletedAt: 1, materialType: 1, status: 1, createdAt: -1 });
teachingMaterialSchema.index({ deletedAt: 1, unitId: 1, publishYear: -1 });

teachingMaterialSchema.pre('save', function preSave() {
  if (this.isModified('title')) {
    this.titleNormalized = normalizeVietnamese(this.title);
  }
  this.editorNameNormalized = (this.members || [])
    .map((m) => normalizeVietnamese(m.fullName))
    .filter(Boolean)
    .join(' ');
});

export const TeachingMaterial = mongoose.model('TeachingMaterial', teachingMaterialSchema);
