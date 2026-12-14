import { z } from "zod";
const id = z.int().positive().max(2147483647);
const clock = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
const version = z.string().regex(/^[0-9a-f]{64}$/);
const text = z.string().trim().min(1).max(2000);
const base = { placement: id, requestId: z.uuid() };
const details = { pause: z.int().min(0).max(1439), activity: text };
const interval = {
  ...base,
  ...details,
  date: z.iso.date(),
  start: clock,
  finish: clock,
};
export function workedMinutes(start: string, finish: string, pause: number) {
  const minutes = (value: string) =>
    Number(value.slice(0, 2)) * 60 + Number(value.slice(3));
  return minutes(finish) - minutes(start) - pause;
}
export const attendanceCommand = z
  .discriminatedUnion("type", [
    z.strictObject({ ...base, type: z.literal("in") }),
    z.strictObject({ ...base, type: z.literal("cancel"), revision: z.uuid() }),
    z.strictObject({
      ...base,
      ...details,
      type: z.literal("out"),
      revision: z.uuid(),
      finish: clock.optional(),
    }),
    z.strictObject({ ...interval, type: z.literal("log") }),
    z.strictObject({ ...interval, type: z.literal("correct"), id, version }),
    z.strictObject({
      ...base,
      type: z.literal("review"),
      id,
      version,
      decision: z.enum(["approved", "rejected"]),
      remarks: text,
    }),
  ])
  .refine((v) => {
    if (v.type !== "log" && v.type !== "correct") return true;
    const minutes = workedMinutes(v.start, v.finish, v.pause);
    return minutes >= 1 && minutes <= 720;
  });
const hours = z.number().nonnegative();
const record = z.object({
  id,
  placement: id,
  date: z.iso.date(),
  start: clock.nullable(),
  finish: clock.nullable(),
  pause: z.int().nullable(),
  hours,
  activity: z.string(),
  status: z.enum(["pending", "approved", "rejected"]),
  remarks: z.string().nullable(),
  reviewed: z.string().nullable(),
  version,
});
export const attendanceData = z
  .object({
    today: z.iso.date(),
    placements: z.array(
      z.object({
        id,
        student: z.string(),
        title: z.string(),
        company: z.string(),
        status: z.enum(["active", "completed", "terminated"]),
        start: z.iso.date(),
        end: z.iso.date(),
        hours,
        approved: hours,
        rendered: hours,
        remaining: hours,
        locked: z.boolean(),
        clock: z
          .object({ date: z.iso.date(), start: clock, revision: z.uuid() })
          .nullable(),
      }),
    ),
    records: z.array(record),
  })
  .refine((data) =>
    data.records.every((r) =>
      data.placements.some((p) => p.id === r.placement),
    ),
  );
export type DailyRecord = z.infer<typeof record>;
export type AttendanceData = z.infer<typeof attendanceData>;
