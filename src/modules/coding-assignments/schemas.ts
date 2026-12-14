import { z } from "zod";

export const MAX_CODING_CODE_BYTES = 50 * 1024; // 50 KB
export const MAX_CODING_TESTS = 30;

export const CodingLanguageSchema = z.enum(["PYTHON"]);
export type CodingLanguage = z.infer<typeof CodingLanguageSchema>;

export const CodingTestCaseSchema = z.object({
  name: z.string().trim().min(1).max(120),
  stdin: z.string().max(16_384).default(""),
  expectedStdout: z.string().max(65_536),
});
export type CodingTestCase = z.infer<typeof CodingTestCaseSchema>;

export const UpsertCodingConfigSchema = z.object({
  assignmentId: z.string().min(1),
  language: CodingLanguageSchema.default("PYTHON"),
  starterCode: z.string().max(MAX_CODING_CODE_BYTES),
  sampleTests: z.array(CodingTestCaseSchema).min(1).max(MAX_CODING_TESTS),
  hiddenTests: z.array(CodingTestCaseSchema).max(MAX_CODING_TESTS).default([]),
  timeLimitMs: z.number().int().min(500).max(30_000).default(5000),
});
export type UpsertCodingConfigInput = z.infer<typeof UpsertCodingConfigSchema>;

export const CodingCaseResultSchema = z.object({
  name: z.string().trim().min(1).max(120),
  passed: z.boolean(),
  actualStdout: z.string().max(65_536),
  expectedStdout: z.string().max(65_536).optional(),
  stderr: z.string().max(65_536).optional(),
  timedOut: z.boolean().default(false),
  durationMs: z.number().min(0),
});
export type CodingCaseResult = z.infer<typeof CodingCaseResultSchema>;

export const CodingResultsPayloadSchema = z.object({
  passedCount: z.number().int().min(0),
  totalCount: z.number().int().min(0),
  timedOut: z.boolean().default(false),
  cases: z.array(CodingCaseResultSchema).max(MAX_CODING_TESTS * 2),
});
export type CodingResultsPayload = z.infer<typeof CodingResultsPayloadSchema>;

export const CodingCodeStringSchema = z
  .string()
  .min(1, "Source code cannot be empty.")
  .refine(
    (code) => Buffer.byteLength(code, "utf8") <= MAX_CODING_CODE_BYTES,
    "Source code exceeds the 50 KB maximum size limit."
  );

export const SubmitCodingCodeSchema = z.object({
  code: CodingCodeStringSchema,
  language: CodingLanguageSchema,
  clientResults: CodingResultsPayloadSchema.nullable().optional(),
});
export type SubmitCodingCodeInput = z.infer<typeof SubmitCodingCodeSchema>;

export const SaveTeacherResultsSchema = z.object({
  teacherResults: CodingResultsPayloadSchema,
});
export type SaveTeacherResultsInput = z.infer<typeof SaveTeacherResultsSchema>;
