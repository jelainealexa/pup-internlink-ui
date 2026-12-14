import { z } from "zod";
const id = z.int().positive().max(2147483647);
const monday = z.iso
  .date()
  .refine((v) => new Date(v + "T00:00:00Z").getUTCDay() === 1);
const version = z.string().regex(/^[a-f0-9]{64}$/);
const base = {
  placement: id,
  week: monday,
  version,
  requestId: z.uuid(),
  text: z.string().trim().min(1).max(2000),
};
const decision = z.enum(["approved", "rejected"]);
export const weeklyCommand = z.discriminatedUnion("type", [
  z.strictObject({ ...base, type: z.literal("submit") }),
  z.strictObject({ ...base, type: z.literal("remark") }),
  z.strictObject({ ...base, type: z.literal("review"), decision }),
]);
const entries = z
  .array(
    z.object({
      id,
      date: z.iso.date(),
      hours: z.number().positive(),
      activity: z.string(),
      status: z.enum(["pending", "approved"]),
    }),
  )
  .max(7);
const weekly = z
  .object({
    placement: id,
    week: monday,
    version,
    id: id.nullable(),
    tasks: z.string().nullable(),
    remarks: z.string().nullable(),
    status: z.enum(["pending", "approved", "rejected"]).nullable(),
    hours: z.number().nonnegative(),
    entries,
    student: z.string(),
    company: z.string(),
    title: z.string(),
    start: z.iso.date(),
    end: z.iso.date(),
    active: z.boolean(),
    inDates: z.boolean(),
    events: z.array(
      z.object({
        type: z.enum(["submit", "review", "remark"]),
        text: z.string(),
        at: z.string(),
        decision: decision.nullable(),
        snapshot: entries,
      }),
    ),
  })
  .refine(
    (w) =>
      w.entries.reduce((sum, d) => sum + Math.round(d.hours * 100), 0) ===
        Math.round(w.hours * 100) &&
      w.entries.every((d) => d.date >= w.start && d.date <= w.end),
  );
export const weeklyData = z.object({
  today: z.iso.date(),
  weeks: z.array(weekly),
});
export type WeeklyData = z.infer<typeof weeklyData>;
