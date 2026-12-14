import { z } from "zod";
export const studentRows = z.array(
  z.object({
    history: z
      .array(
        z.object({
          id: z.int().positive(),
          title: z.string(),
          company: z.string(),
          status: z.enum(["pending", "accepted", "rejected", "withdrawn"]),
          date: z.string(),
          placement: z.int().positive().nullable(),
          stage: z.enum(["active", "completed", "terminated"]).nullable(),
        }),
      )
      .optional(),
    student_no: z.string().min(1),
    first_name: z.string(),
    last_name: z.string(),
    email: z.email(),
    program_code: z.string(),
    year_level: z.int(),
    section: z.string(),
    adviser_id: z.string().nullable(),
    account_status: z.enum(["active", "pending", "inactive", "suspended"]),
  }),
);
export const programRows = z.array(
  z.object({
    program_code: z.string().min(1).max(10),
    program_name: z.string().min(1),
  }),
);
