import { z } from "zod";
const id = z.int().positive().max(2147483647);
const version = z.string().regex(/^[0-9a-f]{64}$/);
const timestamp = z.iso.datetime({ offset: true });
const shared = {
  id,
  student: z.string(),
  program: z.string(),
  title: z.string(),
  company: z.string(),
};
const candidate = z.object({
  ...shared,
  number: z.string(),
  hours: id.nullable(),
  adviser: z.string().nullable(),
  supervisor: z.string().nullable(),
  placement: id.nullable(),
  blocker: z.string().nullable(),
  version,
});
const placement = z.object({
  ...shared,
  application: id,
  hours: id,
  adviser: z.string(),
  supervisor: z.string(),
  start: z.iso.date(),
  end: z.iso.date(),
  status: z.enum(["active", "completed", "terminated"]),
  rendered: z.number().nonnegative(),
  approved: z.number().nonnegative(),
  remaining: z.number().nonnegative(),
  facultyEvaluated: z.boolean(),
  companyEvaluated: z.boolean(),
  reason: z.string().nullable(),
  version: timestamp,
});
export const placementList = z.object({
  coordinator: z.boolean(),
  candidates: z.array(candidate),
  placements: z.array(placement),
});
export type PlacementList = z.infer<typeof placementList>;
export const placementCommand = z.discriminatedUnion("type", [
  z
    .strictObject({
      type: z.literal("create"),
      id,
      version,
      requestId: z.uuid(),
      start: z.iso.date(),
      end: z.iso.date(),
      hours: z.int().positive().max(10000),
    })
    .refine((v) => v.start <= v.end),
  z.strictObject({
    type: z.literal("terminate"),
    id,
    version: timestamp,
    requestId: z.uuid(),
    reason: z.string().trim().min(1).max(2000),
  }),
]);
