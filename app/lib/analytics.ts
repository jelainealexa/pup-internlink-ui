import { z } from "zod";
export const categories = [
  "Students",
  "Industry Partners",
  "Opportunities",
  "Applications",
  "Placements",
  "Progress",
  "Evaluations",
] as const;
export const categorySchema = z.enum(categories);
export type Category = (typeof categories)[number];
const placement = [
  "Placement",
  "Student number",
  "Student",
  "Program",
  "Company ID",
  "Company",
  "Opportunity",
  "Status",
  "Start",
  "End",
  "Required hours",
  "Rendered hours",
  "Approved hours",
  "Remaining hours",
  "Completion percent",
  "Final hours approved",
  "Completed",
  "Certificate",
  "Issued",
];
export const columns: Record<Category, string[]> = {
  Students: [
    "Student number",
    "Student",
    "Email",
    "Program",
    "Year level",
    "Section",
    "Status",
    "Registered",
    "Completed placements",
  ],
  "Industry Partners": [
    "Company ID",
    "Company",
    "Status",
    "MOA start",
    "MOA end",
    "MOA status",
    "Active placements",
    "Completed placements",
    "Terminated placements",
  ],
  Opportunities: [
    "Posting",
    "Company ID",
    "Company",
    "Opportunity",
    "Status",
    "Created",
    "Deadline",
    "Slots",
    "Accepted",
    "Remaining slots",
    "Available",
    "Posting stage",
  ],
  Applications: [
    "Application",
    "Student number",
    "Student",
    "Company ID",
    "Company",
    "Opportunity",
    "Status",
    "Applied",
    "Decided",
  ],
  Placements: placement,
  Progress: [...placement, "Pending reports", "Submitted evaluations"],
  Evaluations: [
    "Placement",
    "Student number",
    "Student",
    "Company ID",
    "Company",
    "Start",
    "Evaluator",
    "Status",
    "Score",
    "Comments",
    "Evaluated",
    "Placement status",
  ],
};
export const dates: Record<Category, string> = {
  Students: "Registered",
  "Industry Partners": "MOA start",
  Opportunities: "Created",
  Applications: "Applied",
  Placements: "Start",
  Progress: "Start",
  Evaluations: "Start",
};
export const reportSchema = z
  .strictObject({
    category: categorySchema,
    generatedAt: z.iso.datetime({ offset: true }),
    rows: z.array(z.array(z.union([z.number(), z.string(), z.null()]))),
  })
  .refine((r) =>
    r.rows.every(
      (row) =>
        row.length === columns[r.category].length &&
        typeof row[columns[r.category].indexOf("Status")] === "string",
    ),
  );
export type Report = z.infer<typeof reportSchema>;
const count = z.int().nonnegative();
const hours = z.number().nonnegative();
export const metricsSchema = z.strictObject({
  companies: count.optional(),
  expiring: count.optional(),
  awaitingSchool: count.optional(),
  totalJobs: count.optional(),
  pendingJobs: count.optional(),
  approvedJobs: count.optional(),
  slots: count.optional(),
  assignedJobs: count.optional(),
  supervisors: count.optional(),
  received: count.optional(),
  accepted: count.optional(),
  rejected: count.optional(),
  assigned: count.optional(),
  approvedReports: count.optional(),
  evaluated: count.optional(),
  agreement: z
    .strictObject({
      company: z.string(),
      active: z.boolean(),
      end: z.iso.date(),
      days: z.int(),
    })
    .nullish(),
  placement: z
    .strictObject({
      id: z.int().positive(),
      company: z.string(),
      title: z.string(),
      supervisor: z.string(),
      start: z.iso.date(),
      end: z.iso.date(),
      status: z.enum(["active", "terminated", "completed"]),
      hours: z.int().positive(),
      rendered: hours,
      approved: hours,
      remaining: hours,
    })
    .nullish(),
  active: count,
  completed: count,
  students: count.optional(),
  documents: count.optional(),
  pending: count.optional(),
  evaluations: count.optional(),
  postings: count.optional(),
  available: count.optional(),
  applications: count.optional(),
  approved: hours.optional(),
  rendered: hours.optional(),
  remaining: hours.optional(),
});
export type Metrics = z.infer<typeof metricsSchema>;
export function projectReport(
  report: Report,
  year = "",
  company = "",
  status = "",
) {
  const { category, rows } = report,
    headers = columns[category];
  const index = (label: string) => headers.indexOf(label);
  const yearOf = (row: Report["rows"][number]) =>
    String(row[index(dates[category])] ?? "").slice(0, 4);
  const years = new Set<string>(),
    companies = new Map<string, string>(),
    statuses = new Set<string>();
  const selected = rows.filter((row) => {
    const y = yearOf(row),
      id = String(row[index("Company ID")] ?? ""),
      s = String(row[index("Status")]);
    if (y) years.add(y);
    if (id) companies.set(id, String(row[index("Company")]));
    statuses.add(s);
    return (
      (!year || year === y) &&
      (!company || company === id) &&
      (!status || status === s)
    );
  });
  const totals: Record<string, number> = { Records: selected.length };
  for (const label of [
    "Active placements",
    "Completed placements",
    "Terminated placements",
    "Rendered hours",
    "Approved hours",
    "Remaining hours",
    "Pending reports",
    "Submitted evaluations",
  ]) {
    const i = index(label);
    if (i >= 0)
      totals[label] =
        selected.reduce(
          (sum, row) => sum + Math.round(Number(row[i]) * 100),
          0,
        ) / 100;
  }
  if (category === "Evaluations") {
    const scores = selected.flatMap((row) => {
      const score = row[index("Score")];
      return typeof score === "number" ? [score] : [];
    });
    totals["Submitted evaluations"] = scores.length;
    if (scores.length)
      totals["Mean score"] =
        Math.round((100 * scores.reduce((a, b) => a + b, 0)) / scores.length) /
        100;
  }
  if (category === "Opportunities") {
    totals["Active postings"] = selected.filter(
      (row) => row[index("Posting stage")] === "active",
    ).length;
    totals["Available postings"] = selected.filter(
      (row) => row[index("Available")] === "Yes",
    ).length;
  }
  const distribution = new Map<string, number>();
  for (const row of selected) {
    const s = String(row[index("Status")]);
    distribution.set(s, (distribution.get(s) ?? 0) + 1);
  }
  return {
    headers,
    rows: selected.map((row) => row.map((v) => v ?? "")),
    totals,
    distribution,
    years: [...years].sort().reverse(),
    companies: [...companies],
    statuses: [...statuses].sort(),
  };
}
