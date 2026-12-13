import type { z } from 'zod';
import type {
  AdmissionStatsSchema,
  ConfidenceSchema,
  DegreeTypeSchema,
  ExamTypeSchema,
  LineTypeSchema,
  ManifestFileEntrySchema,
  ManifestSchema,
  RegionSchema,
  SchoolLabelSchema,
  SchoolSchema,
  SchoolTagSchema,
  SchoolTypeSchema,
  ScoreLineSchema,
  SourceHealthSchema,
  SourceStatusSchema,
  TiaojiNoticeSchema,
  TimelineEventSchema,
} from './schema.js';

export type Region = z.infer<typeof RegionSchema>;
export type SchoolTag = z.infer<typeof SchoolTagSchema>;
export type SchoolType = z.infer<typeof SchoolTypeSchema>;
export type SchoolLabel = z.infer<typeof SchoolLabelSchema>;
export type DegreeType = z.infer<typeof DegreeTypeSchema>;
export type LineType = z.infer<typeof LineTypeSchema>;
export type ExamType = z.infer<typeof ExamTypeSchema>;
export type Confidence = z.infer<typeof ConfidenceSchema>;
export type SourceStatus = z.infer<typeof SourceStatusSchema>;
export type School = z.infer<typeof SchoolSchema>;
export type AdmissionStats = z.infer<typeof AdmissionStatsSchema>;
export type ScoreLine = z.infer<typeof ScoreLineSchema>;
export type TiaojiNotice = z.infer<typeof TiaojiNoticeSchema>;
export type TimelineEvent = z.infer<typeof TimelineEventSchema>;
export type SourceHealth = z.infer<typeof SourceHealthSchema>;
export type ManifestFileEntry = z.infer<typeof ManifestFileEntrySchema>;
export type Manifest = z.infer<typeof ManifestSchema>;
