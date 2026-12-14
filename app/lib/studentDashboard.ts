import { z } from "zod";
const text = z.string().nullable();
const id = z.int().positive().max(2147483647);
const version = z.iso.datetime({ offset: true });
export const dashboard = z.object({
  profile: z.object({
    number: z.string(),
    first: z.string(),
    last: z.string(),
    email: z.string(),
    program: z.string(),
    year: z.int(),
    section: z.string(),
    contact: text,
    adviser: text,
  }),
  requirements: z.array(
    z.object({
      id,
      name: z.string(),
      description: text,
      phase: z.enum(["before", "during", "after"]),
      mandatory: z.boolean(),
      gate: z.boolean(),
      status: z.enum(["accepted", "pending", "rejected"]).nullable(),
      date: text,
      remarks: text,
      version: version.nullable(),
    }),
  ),
  opportunities: z.array(
    z.object({
      id,
      title: z.string(),
      company: z.string(),
      description: text,
      skills: text,
      qualifications: text,
      responsibilities: text,
      location: text,
      address: text.optional(),
      agreementEnd: z.iso.date().optional(),
      programs: z.array(z.string()).optional(),
      mode: text,
      hours: z.int().nullable(),
      slots: z.int().positive(),
      deadline: text,
      version,
    }),
  ),
  applications: z.array(
    z.object({
      id,
      posting: id,
      title: z.string(),
      company: z.string(),
      date: z.string(),
      status: z.enum(["pending", "accepted", "rejected", "withdrawn"]),
      remarks: text,
    }),
  ),
});
export type StudentDashboard = z.infer<typeof dashboard>;
export const studentAction = z.discriminatedUnion("type", [
  z.strictObject({
    type: z.literal("apply"),
    id,
    version,
    requestId: z.uuid(),
  }),
  z.strictObject({
    type: z.literal("submit"),
    id,
    version: version.nullable(),
    requestId: z.uuid(),
  }),
]);
export const maxUpload = 5 * 1024 * 1024;
