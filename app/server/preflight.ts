import { z } from "zod";
import type { Role } from "../lib/domain";
import { sectionLabel, validAcademicYear, validatePhone } from "../lib/rules";
import { isAdviserGrade, isEvaluationScore } from "../lib/grades";

const text = (max: number) =>
  z
    .string()
    .trim()
    .min(1)
    .max(max)
    .refine((s) => !s.includes("\0"), "Invalid text");
const id = text(128);
const year = text(9).refine((s) => {
  try {
    validAcademicYear(s);
    return true;
  } catch {
    return false;
  }
}, "Use consecutive years, e.g. 2026-2027");
const date = z.iso.date();
const email = z.string().trim().toLowerCase().pipe(z.email().max(150));
const count = z.int().positive().max(10000);
const phone = text(20).refine((s) => {
  try {
    validatePhone(s);
    return true;
  } catch {
    return false;
  }
}, "Invalid phone");
const phase = {
  "Before Internship": "before",
  "During Internship": "during",
  "After Internship": "after",
} as const;
const mode = {
  "On-site": "onsite",
  Remote: "remote",
  Hybrid: "hybrid",
} as const;
export const studentInput = z.strictObject({
  firstName: text(80),
  lastName: text(80),
  email,
  studentNumber: text(50),
  program: text(120),
  academicYear: year.optional(),
  contactNo: z
    .string()
    .trim()
    .regex(/^\d{11}$/, "Use 11 digits.")
    .optional(),
  section: text(40),
  yearLevel: text(40).regex(
    /^[1-4](?:st|nd|rd|th)?(?:\s+year(?:\s+level)?)?$/i,
  ),
});
const company = z
  .strictObject({
    name: text(120),
    industry: text(100),
    address: text(200),
    contactPerson: text(120),
    email: email.refine((v) => v.length <= 100),
    phone,
    approved: z.boolean(),
    academicYear: year,
    moaStart: date,
    moaEnd: date,
  })
  .refine((v) => v.moaStart < v.moaEnd, {
    path: ["moaEnd"],
    message: "MOA end must be after its start",
  });
const place = z
  .strictObject({
    applicationId: id,
    adviserId: id,
    supervisorId: id,
    startDate: date,
    endDate: date,
    requiredHours: count,
  })
  .refine((v) => v.startDate <= v.endDate, {
    path: ["endDate"],
    message: "Placement ends before start",
  });
const opportunity = z.strictObject({
  companyId: id,
  title: text(100),
  description: text(4000),
  capacity: count,
  academicYear: year,
  location: text(150),
  modality: z.enum(["On-site", "Remote", "Hybrid"]),
  requiredHours: count,
  qualifications: text(4000),
  skills: text(4000),
  responsibilities: text(4000),
  acceptedProgram: text(120).optional(),
});
const requirement = z.strictObject({
  requiredToApply: z.boolean().optional(),
  name: text(120),
  description: text(2000),
  classification: z.enum(["Mandatory", "Optional"]),
  phase: z
    .enum(["Before Internship", "During Internship", "After Internship"])
    .default("Before Internship"),
});
const hours = z.number().positive().max(12);
const reason = z.string().trim().max(2000);
const review = (v: { decision: string; reason: string }) =>
  v.decision !== "Rejected" || v.reason.length > 0;
const rejection = { path: ["reason"], message: "Rejection requires a reason" };
const save = { id: id.optional() };
const schema = z.discriminatedUnion("type", [
  z.strictObject({
    type: z.literal("faculty.save"),
    ...save,
    name: text(120),
    email,
    active: z.boolean(),
  }),
  z.strictObject({
    type: z.literal("faculty.assign"),
    studentId: id,
    adviserId: id,
  }),
  z.strictObject({
    type: z.literal("faculty.assign-section"),
    section: text(300),
    adviserId: id,
  }),
  z
    .strictObject({
      type: z.literal("opportunity.decide"),
      id,
      stage: z.enum(["Company", "Coordinator"]),
      decision: z.enum(["Approved", "Rejected"]),
      remarks: reason,
    })
    .refine((v) => v.decision !== "Rejected" || v.remarks.length > 0, {
      path: ["remarks"],
      message: "Rejection requires remarks",
    }),
  z.strictObject({
    type: z.literal("opportunity.activate"),
    id,
    active: z.boolean(),
  }),
  z.strictObject({
    type: z.literal("student.save"),
    ...save,
    input: studentInput,
  }),
  z.strictObject({ type: z.literal("company.save"), ...save, input: company }),
  z.strictObject({
    type: z.literal("requirement.save"),
    ...save,
    input: requirement,
  }),
  z.strictObject({
    type: z.literal("opportunity.save"),
    ...save,
    input: opportunity,
  }),
  z.strictObject({
    type: z.literal("application.create"),
    studentId: id,
    opportunityId: id,
  }),
  z
    .strictObject({
      type: z.literal("application.decide"),
      id,
      decision: z.enum(["Accepted", "Rejected"]),
      reason,
    })
    .refine(review, rejection),
  z
    .strictObject({
      type: z.literal("submission.review"),
      id,
      decision: z.enum(["Approved", "Rejected"]),
      reason,
    })
    .refine(review, rejection),
  z.strictObject({ type: z.literal("placement.create"), input: place }),
  z.strictObject({
    type: z.literal("placement.terminate"),
    id,
    reason: text(2000),
  }),
  z.strictObject({ type: z.literal("placement.complete"), id }),
  z.strictObject({
    type: z.literal("attendance.create"),
    placementId: id,
    date,
    hours,
    activity: text(4000),
  }),
  z.strictObject({
    type: z.literal("report.create"),
    placementId: id,
    workDate: date,
    hours,
    tasks: text(4000),
    replacesId: id.optional(),
  }),
  z
    .strictObject({
      type: z.literal("report.weekly"),
      placementId: id,
      fromDate: date,
      toDate: date,
      attendanceIds: z
        .array(id)
        .min(1)
        .max(7)
        .refine((a) => new Set(a).size === a.length, "Duplicate attendance"),
      tasks: text(4000),
    })
    .refine(
      (v) => {
        const days = (Date.parse(v.toDate) - Date.parse(v.fromDate)) / 86400000;
        return days >= 0 && days < 7 && v.attendanceIds.length <= days + 1;
      },
      {
        path: ["toDate"],
        message: "Select one to seven days with distinct attendance dates",
      },
    ),
  z.strictObject({
    type: z.literal("report.monitor"),
    id,
    remarks: text(2000),
  }),
  z.strictObject({
    type: z.literal("report.decide"),
    id,
    decision: z.enum(["Approved", "Rejected"]),
    remarks: text(2000),
  }),
  z
    .strictObject({
      type: z.literal("evaluation.submit"),
      id,
      gradeScale: z.literal("PUP").optional(),
      grade: z.union([z.number(), z.enum(["INC", "W", "D"])]),
      evaluationDate: date.optional(),
      comments: text(2000),
    })
    .refine(
      (v) =>
        v.gradeScale
          ? isAdviserGrade(v.grade)
          : isEvaluationScore(v.grade) &&
            typeof v.grade === "number" &&
            Number.isInteger(v.grade) &&
            v.grade >= 1 &&
            v.grade <= 100,
      { path: ["grade"], message: "Invalid grade for scale" },
    ),
]);
type Input = z.infer<typeof schema>;
const roles: Record<Input["type"], Role[]> = {
  "faculty.save": ["Coordinator"],
  "faculty.assign": ["Coordinator"],
  "faculty.assign-section": ["Coordinator"],
  "opportunity.decide": ["Coordinator", "Company Supervisor"],
  "opportunity.activate": ["Coordinator", "Company Supervisor"],
  "student.save": ["Faculty Adviser"],
  "company.save": ["Coordinator", "Company Supervisor"],
  "requirement.save": ["Coordinator"],
  "opportunity.save": ["Company Supervisor"],
  "application.create": ["Student"],
  "application.decide": ["Company Supervisor"],
  "submission.review": ["Faculty Adviser"],
  "placement.create": ["Coordinator"],
  "placement.complete": ["Faculty Adviser"],
  "placement.terminate": ["Coordinator"],
  "attendance.create": ["Student"],
  "report.create": ["Student"],
  "report.weekly": ["Student"],
  "report.monitor": ["Faculty Adviser"],
  "report.decide": ["Intern Supervisor"],
  "evaluation.submit": ["Intern Supervisor", "Faculty Adviser"],
};

// Partial projections only. Reference lookups and server-owned fields belong to the eventual transaction.
function weekMonday(day: string) {
  const date = new Date(day + "T00:00:00Z");
  date.setUTCDate(date.getUTCDate() - ((date.getUTCDay() + 6) % 7));
  return date.toISOString().slice(0, 10);
}
function project(c: Input) {
  const gaps: string[] = [];
  function result(columns: Record<string, unknown>, ...remaining: string[]) {
    return { columns, gaps: [...gaps, ...remaining] };
  }
  switch (c.type) {
    case "faculty.save":
      return result(
        { users: { email: c.email } },
        "Resolve faculty number, names, department, activation and assignment conflicts",
      );
    case "faculty.assign":
      return result({}, "Resolve student, adviser and assignment history");
    case "faculty.assign-section":
      return result(
        {},
        "Resolve academic year, program, level, section and faculty number",
      );
    case "opportunity.decide":
      return result(
        {
          internship_opportunities: {
            opp_status:
              c.decision === "Rejected"
                ? "rejected"
                : c.stage === "Company"
                  ? "pending_coordinator"
                  : "approved",
            review_remarks: c.remarks,
          },
        },
        "Verify company scope and current stage, retain both decisions",
      );
    case "opportunity.activate":
      return result(
        {
          internship_opportunities: {
            opp_status: c.active ? "active" : "deactivated",
          },
        },
        "Verify both approvals, active supervisor and agreement",
      );
    case "student.save": {
      const v = c.input;
      const section = sectionLabel(v.section, v.yearLevel);
      if (v.studentNumber.length > 12)
        gaps.push("students.student_no exceeds 12 characters");
      if (section.length > 10)
        gaps.push("students.section exceeds 10 characters");
      return result(
        {
          users: {
            first_name: v.firstName,
            last_name: v.lastName,
            email: v.email,
          },
          students: {
            student_no: v.studentNumber,
            program_code: v.program,
            contact_no: v.contactNo ?? null,
            year_level: parseInt(v.yearLevel, 10),
            section,
          },
        },
        "Verify program, assigned section and registering adviser",
      );
    }
    case "company.save": {
      const v = c.input;
      return result(
        {
          companies: {
            company_name: v.name,
            address: v.address,
            contact_email: v.email,
            contact_no: v.phone,
            moa_start: v.moaStart,
            moa_end: v.moaEnd,
          },
        },
        "Industry, contact person, approval and academic year need storage mapping",
      );
    }
    case "requirement.save": {
      const v = c.input;
      return result(
        {
          requirements: {
            requirement_name: v.name,
            req_description: v.description,
            is_mandatory: v.classification === "Mandatory",
            phase: phase[v.phase],
            required_to_apply: v.requiredToApply,
          },
        },
        ...(v.requiredToApply === undefined
          ? ["Confirm required_to_apply independently"]
          : []),
      );
    }
    case "opportunity.save": {
      const v = c.input;
      return result(
        {
          internship_opportunities: {
            title: v.title,
            opp_description: v.description,
            slots: v.capacity,
            required_hours: v.requiredHours,
            work_mode: mode[v.modality],
            location: v.location,
            skills: v.skills,
            responsibilities: v.responsibilities,
            qualifications: v.qualifications,
          },
        },
        "Resolve company, program eligibility, year and supervisor assignments",
      );
    }
    case "application.create":
      return result(
        { applications: { application_status: "pending" } },
        "Resolve student and opportunity",
      );
    case "application.decide":
      return result({
        applications: {
          application_status:
            c.decision === "Accepted" ? "accepted" : "rejected",
          decision_remarks: c.reason,
        },
      });
    case "submission.review":
      return result({
        student_submissions: {
          submission_status:
            c.decision === "Approved" ? "accepted" : "rejected",
          remarks: c.reason,
        },
      });
    case "placement.create":
      return result(
        {
          internship_placements: {
            start_date: c.input.startDate,
            end_date: c.input.endDate,
            required_hours: c.input.requiredHours,
            placement_status: "active",
          },
        },
        "Resolve application, adviser, supervisor and frozen obligations",
      );
    case "placement.complete":
    case "placement.terminate":
      return result(
        {
          internship_placements: {
            placement_status:
              c.type === "placement.complete" ? "completed" : "terminated",
          },
        },
        "Preserve transition history",
      );
    case "attendance.create":
      return result(
        {
          progress_reports: {
            report_type: "daily",
            report_date: c.date,
            hours_rendered: c.hours,
            activities: c.activity,
            report_status: "pending",
          },
        },
        "Resolve placement and prevent duplicate daily entries",
      );
    case "report.weekly":
      return result(
        {
          progress_reports: {
            report_type: "weekly",
            report_date: weekMonday(c.fromDate),
            hours_rendered: null,
            activities: c.tasks,
            report_status: "pending",
          },
        },
        "Verify covered daily reports without duplicating hours",
      );
    case "report.create":
      return result(
        {
          progress_reports: {
            report_type: "daily",
            report_date: c.workDate,
            hours_rendered: c.hours,
            activities: c.tasks,
            report_status: "pending",
          },
        },
        "Resolve placement and attempt history",
      );
    case "report.monitor":
      return result({}, "Independent faculty remarks required");
    case "report.decide":
      return result({
        progress_reports: {
          report_status: c.decision === "Approved" ? "approved" : "rejected",
          supervisor_remarks: c.remarks,
        },
      });
    case "evaluation.submit":
      if (c.gradeScale || !Number.isInteger(c.grade))
        return result({}, "Integer score cannot preserve scale or mark");
      return result(
        {
          evaluations: {
            score: c.grade,
            comments: c.comments,
            date_evaluated: c.evaluationDate,
          },
        },
        "Resolve evaluator and date",
      );
  }
}

export function preflight(raw: unknown, role: Role, today: string) {
  const parsed = schema.safeParse(raw);
  if (!parsed.success)
    return {
      status: 422 as const,
      issues: parsed.error.issues.map((i) => ({
        field: i.path.join(".") || "command",
        message: i.message,
      })),
    };
  const c = parsed.data;
  if (
    !roles[c.type].includes(role) ||
    (c.type === "opportunity.decide" &&
      (c.stage === "Coordinator") !== (role === "Coordinator")) ||
    (c.type === "evaluation.submit" &&
      c.gradeScale &&
      role !== "Faculty Adviser") ||
    (c.type === "company.save" && !c.id && role !== "Coordinator")
  )
    return { status: 403 as const };
  for (const field of [
    "date",
    "workDate",
    "toDate",
    "evaluationDate",
  ] as const) {
    const value = Reflect.get(c, field);
    if (typeof value === "string" && value > today)
      return {
        status: 422 as const,
        issues: [{ field, message: "Future date" }],
      };
  }
  const projection = project(c);
  if (c.type === "evaluation.submit" && projection.columns.evaluations)
    Object.assign(projection.columns.evaluations, {
      evaluation_type: role === "Faculty Adviser" ? "adviser" : "company",
    });
  return {
    status: 200 as const,
    ...projection,
    application:
      c.type === "application.create" || c.type === "application.decide"
        ? c
        : undefined,
  };
}
