import { z } from 'zod';

export const RegionSchema = z.enum(['A', 'B']);
export const SchoolTagSchema = z.enum(['985', '211', '双一流']);
export const SchoolTypeSchema = z.enum([
  '综合',
  '理工',
  '师范',
  '财经',
  '医药',
  '农林',
  '政法',
  '语言',
  '民族',
  '其他',
]);
export const SchoolLabelSchema = z.enum(['省重点', '行业特色', '部属', '部省共建']);
export const DegreeTypeSchema = z.enum(['academic', 'professional']);
export const LineTypeSchema = z.enum(['national', 'retest']);
export const ExamTypeSchema = z.enum(['408', '自命题', 'unknown']);
export const ConfidenceSchema = z.enum(['official-parsed', 'official-manual', 'unverified']);
export const SourceStatusSchema = z.enum(['ok', 'stale', 'failed', 'disabled']);

export const SchoolSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  province: z.string().min(1),
  city: z.string().min(1),
  region: RegionSchema,
  tags: z.array(SchoolTagSchema),
  csRating: z.string().nullable().optional(),
  selfLine: z.boolean(),
  website: z.string().url(),
  gradSchoolUrl: z.string().url(),
  schoolType: SchoolTypeSchema.optional(),
  labels: z.array(SchoolLabelSchema).optional(),
  exam408: z.boolean().nullable().optional(),
  examNote: z.string().optional(),
  examConfidence: ConfidenceSchema.optional(),
});

export const AdmissionStatsSchema = z.object({
  planned: z.number().int().nonnegative().nullable().optional(),
  applicants: z.number().int().nonnegative().nullable().optional(),
  admitted: z.number().int().nonnegative().nullable().optional(),
  exempted: z.number().int().nonnegative().nullable().optional(),
  minScore: z.number().min(200).max(500).nullable().optional(),
  maxScore: z.number().min(200).max(500).nullable().optional(),
  avgScore: z.number().min(200).max(500).nullable().optional(),
});

const singleSubjectScore = z.number().min(30).max(150).nullable();

export const ScoreLineSchema = z.object({
  schoolId: z.string().min(1),
  year: z.number().int().min(2018).max(2035),
  majorCode: z.string().min(2),
  majorName: z.string().min(1),
  degreeType: DegreeTypeSchema,
  lineType: LineTypeSchema,
  region: RegionSchema.optional(),
  total: z.number().min(200).max(500),
  politics: singleSubjectScore,
  foreign: singleSubjectScore,
  subject1: singleSubjectScore,
  subject2: singleSubjectScore,
  examType: ExamTypeSchema,
  admission: AdmissionStatsSchema.optional(),
  sourceUrl: z.string().url(),
  fetchedAt: z.string().datetime({ offset: true }).or(z.string().min(10)),
  confidence: ConfidenceSchema,
});

export const TiaojiNoticeSchema = z.object({
  schoolId: z.string().min(1),
  title: z.string().min(1),
  url: z.string().url(),
  publishedAt: z.string().nullable(),
  fetchedAt: z.string().min(10),
});

export const TimelineEventSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  estimated: z.boolean(),
  note: z.string(),
});

export const SourceHealthSchema = z.object({
  sourceId: z.string().min(1),
  schoolId: z.string().optional(),
  status: SourceStatusSchema,
  lastSuccessAt: z.string().nullable(),
  message: z.string(),
});

export const ManifestFileEntrySchema = z.object({
  sha256: z.string().regex(/^[a-f0-9]{64}$/),
  size: z.number().int().nonnegative(),
});

export const ManifestSchema = z.object({
  schemaVersion: z.literal(1),
  datasetVersion: z.string().regex(/^\d{4}\.\d{2}\.\d{2}-\d+$/),
  generatedAt: z.string().min(10),
  files: z.record(z.string(), ManifestFileEntrySchema),
  stats: z.object({
    schoolCount: z.number().int().nonnegative(),
    scoreLineCount: z.number().int().nonnegative(),
    tiaojiCount: z.number().int().nonnegative(),
    years: z.array(z.number().int()),
  }),
  sourceHealth: z.array(SourceHealthSchema),
});
