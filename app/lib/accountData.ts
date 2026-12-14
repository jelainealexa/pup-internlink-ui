import { z } from "zod";
const version = z.string().regex(/^[0-9a-f]{64}$/);
const name = z
  .string()
  .trim()
  .min(1)
  .max(100)
  .refine(
    (n) =>
      !Array.from(n).some(
        (ch) => ch.charCodeAt(0) < 32 || ch.charCodeAt(0) === 127,
      ),
  );
const preferences = z.strictObject({
  documents: z.boolean(),
  progress: z.boolean(),
  evaluations: z.boolean(),
  partnerships: z.boolean(),
  applications: z.boolean(),
});
export const settingsCommand = z.strictObject({
  version,
  first: name,
  last: name,
  preferences,
  requestId: z.uuid(),
});
export const accountData = z.strictObject({
  version,
  first: z.string(),
  last: z.string(),
  email: z.string(),
  preferences,
  alerts: z.partialRecord(preferences.keyof(), z.int().nonnegative()),
  assignments: z.array(
    z.strictObject({
      id: z.int().positive(),
      title: z.string(),
      company: z.string(),
      status: z.string(),
      available: z.boolean(),
      slots: z.int(),
      deadline: z.iso.date().nullable(),
    }),
  ),
});
export type AccountData = z.infer<typeof accountData>;
export type AlertKey = keyof AccountData["preferences"];
