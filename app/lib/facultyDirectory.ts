import { z } from "zod";
export const facultyDirectory = z.array(
  z.object({
    faculty_no: z.string().min(1).max(12),
    department_code: z.string().min(1).max(10),
    is_coordinator: z.literal(false),
    users: z.object({
      updated_at: z.iso.datetime({ offset: true }).optional(),
      first_name: z.string(),
      last_name: z.string(),
      email: z.email(),
      account_status: z.enum(["active", "pending", "inactive", "suspended"]),
      user_role: z.literal("faculty"),
    }),
  }),
);
export type Adviser = z.infer<typeof facultyDirectory>[number];

export const sectionKey = z.strictObject({
  program: z.string().min(1).max(10),
  year: z.int().min(1).max(4),
  section: z.string().min(1).max(10),
  revision: z.string().regex(/^[0-9a-f]{64}$/),
});
export const sectionList = z.array(
  z.object({
    program_code: sectionKey.shape.program,
    year_level: sectionKey.shape.year,
    section: sectionKey.shape.section,
    revision: sectionKey.shape.revision,
    adviser: z.string().max(12).nullable(),
    students: z.int().nonnegative(),
  }),
);
export type SectionRow = z.infer<typeof sectionList>[number];
export const departments = z.array(
  z.object({
    department_code: z.string().min(1).max(10),
    department_name: z.string().min(1).max(150),
  }),
);
