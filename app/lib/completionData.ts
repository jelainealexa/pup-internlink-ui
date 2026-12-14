import { z } from "zod";
const id = z.int().positive().max(2147483647);
const version = z.string().regex(/^[0-9a-f]{64}$/);
const score = z.int().min(1).max(100);
const date = z.iso.date();
const base = { placement: id, version, requestId: z.uuid() };
export const completionCommand = z.discriminatedUnion("type", [
  z.strictObject({
    ...base,
    type: z.literal("evaluate"),
    score,
    date,
    comments: z.string().trim().min(1).max(2000),
  }),
  z.strictObject({ ...base, type: z.literal("approve") }),
  z.strictObject({ ...base, type: z.literal("complete") }),
  z.strictObject({
    ...base,
    type: z.literal("certificate"),
    number: z.string().trim().min(1).max(100),
    date,
  }),
]);
const placement = z.object({
  id,
  student: z.string(),
  title: z.string(),
  company: z.string(),
  adviser: z.string(),
  supervisor: z.string(),
  status: z.enum(["active", "completed", "terminated"]),
  start: date,
  completed: date.nullable(),
  version,
  required: z.number().positive(),
  approved: z.number().nonnegative(),
  locked: z.boolean(),
  open: z.boolean(),
  pending: z.int().nonnegative(),
  captured: z.boolean(),
  missing: z.int().nonnegative(),
  company_done: z.boolean(),
  adviser_done: z.boolean(),
  certificate: z.object({ number: z.string(), date }).nullable(),
  results: z
    .array(
      z.object({
        kind: z.enum(["adviser", "company"]),
        score,
        date,
        comments: z.string().nullable(),
      }),
    )
    .max(2),
});
export const completionData = z.object({
  today: date,
  placements: z.array(placement),
});
export type CompletionData = z.infer<typeof completionData>;
