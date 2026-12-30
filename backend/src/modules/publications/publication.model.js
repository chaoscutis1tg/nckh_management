import mongoose from 'mongoose';
import { auditAndSoftDeletePlugin } from '../../shared/base/subSchemas.js';
import { normalizeVietnamese } from '../../shared/utils/vietnamese.js';

export const PUBLICATION_TYPES = ['journal', 'proceeding'];
export const AUTHOR_ROLES = ['tac_gia_chinh', 'tac_gia_lien_he', 'dong_tac_gia'];
export const JOURNAL_CLASSIFICATIONS = [
  'hdcdgs',
  'tt27_2025',
  'quoc_te_thuong',
  'scopus_q1',
  'scopus_q2',
  'scopus_q3',
  'scopus_q4',
  'wos_scie',
  'wos_ssci',
  'wos_ahci',
  'wos_esci',
];
export const PROCEEDING_LEVELS = [
  'cap_khoa',
  'cap_truong',
  'quoc_gia_khong_isbn',
  'quoc_gia_co_isbn',
  'quoc_te_khong_isbn',
  'quoc_te_co_isbn',
];

const publicationAuthorSchema = new mongoose.Schema(
  {
    personId: { type: mongoose.Schema.Types.ObjectId, ref: 'Person', default: null },
    code: { type: String, trim: true, default: '' },
    fullName: { type: String, required: true, trim: true },
    academicDegree: { type: String, trim: true, default: '' },
    unitName: { type: String, trim: true, default: '' },
    email: { type: String, trim: true, lowercase: true, default: '' },
    roles: {
      type: [{ type: String, enum: AUTHOR_ROLES }],
      default: ['dong_tac_gia'],
    },
  },
  { _id: false }
);

const basePublicationSchema = new mongoose.Schema(
  {
    code: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      uppercase: true,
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
    authors: {
      type: [publicationAuthorSchema],
      default: [],
    },
    authorsNormalized: {
      type: String,
      index: true,
      default: '',
    },
    venueNormalized: {
      type: String,
      index: true,
      default: '',
    },
    publishYear: {
      type: Number,
      required: true,
      index: true,
    },
    unitId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Unit',
      default: null,
      index: true,
    },
    doi: {
      type: String,
      trim: true,
      lowercase: true,
      default: '',
    },
    url: {
      type: String,
      trim: true,
      default: '',
    },
    fundingSource: {
      type: String,
      trim: true,
      default: '',
    },
  },
  {
    discriminatorKey: 'publicationType',
    timestamps: true,
  }
);

basePublicationSchema.plugin(auditAndSoftDeletePlugin);
basePublicationSchema.index({ deletedAt: 1, publicationType: 1, publishYear: -1, createdAt: -1 });
basePublicationSchema.index({ deletedAt: 1, unitId: 1, publishYear: -1 });

basePublicationSchema.index(
  { doi: 1 },
  {
    unique: true,
    partialFilterExpression: { doi: { $type: 'string', $gt: '' } },
  }
);

basePublicationSchema.pre('save', function preSave() {
  if (this.isModified('title')) {
    this.titleNormalized = normalizeVietnamese(this.title);
  }
  this.authorsNormalized = (this.authors || [])
    .map((a) => normalizeVietnamese(a.fullName))
    .filter(Boolean)
    .join(' ');
  const venue = this.journalName || this.conferenceName || '';
  this.venueNormalized = normalizeVietnamese(venue);
});

export const Publication = mongoose.model('Publication', basePublicationSchema);

export const JournalPublication = Publication.discriminator(
  'journal',
  new mongoose.Schema({
    journalName: { type: String, required: true, trim: true },
    issn: { type: String, trim: true, default: '' },
    volume: { type: String, trim: true, default: '' },
    issue: { type: String, trim: true, default: '' },
    pages: { type: String, trim: true, default: '' },
    acceptedDate: { type: Date, default: null },
    publishedDate: { type: Date, default: null },
    hdcdgsScore: { type: Number, min: 0, default: null },
    journalClassifications: {
      type: [{ type: String, enum: JOURNAL_CLASSIFICATIONS }],
      default: [],
    },
  })
);

export const ProceedingPublication = Publication.discriminator(
  'proceeding',
  new mongoose.Schema({
    conferenceName: { type: String, required: true, trim: true },
    isbn: { type: String, trim: true, default: '' },
    proceedingLevel: {
      type: String,
      enum: PROCEEDING_LEVELS,
      default: 'quoc_gia_co_isbn',
    },
    hasIsbn: { type: Boolean, default: true },
    pages: { type: String, trim: true, default: '' },
    publisher: { type: String, trim: true, default: '' },
  })
);

