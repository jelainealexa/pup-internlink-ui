import { z } from "zod";
const id = z.int().positive().max(2147483647);
const version = z.string().regex(/^[a-f0-9]{64}$/);
const kind = z.enum(["requirement", "application"]);
export const fileQuery = z.strictObject({
  id: z.coerce.number().pipe(id),
  version,
});
export const reviewCommand = z
  .strictObject({
    kind,
    id,
    version,
    requestId: z.uuid(),
    decision: z.enum(["accepted", "rejected"]),
    reason: z.string().trim().max(2000),
  })
  .refine((v) => v.decision !== "rejected" || v.reason.length > 0);
export const reviewRows = z.array(
  z.object({
    kind,
    id,
    version,
    student: z.string(),
    number: z.string().nullable(),
    program: z.string(),
    title: z.string(),
    context: z.string(),
    submitted: z.string(),
    status: z.enum(["pending", "accepted", "rejected", "withdrawn"]),
    remarks: z.string().nullable(),
    decided: z.string().nullable(),
  }),
);
export type ReviewRow = z.infer<typeof reviewRows>[number];
