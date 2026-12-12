import { evaluationResult } from "../../app/lib/grades";
import { expect, it } from "vitest";
import { createSeed, DEMO_PASSWORD } from "../../app/lib/seed";
import { generateReport } from "../../app/lib/reporting";
import { sectionKey } from "../../app/lib/rules";
import { DemoService } from "../../app/lib/service";
import { IndexedDbStore } from "../../app/lib/storage";
import { fixture, MemorySession, now } from "../helpers";

const key = () => crypto.randomUUID();

it("blocks applications at creation and keeps application history after applying", async () => {
  const { store, service } = await fixture();
  const studentId = "2024-0005";
  const opportunityId = "revised-eligibility-posting";
  await store.update((db) => {
    const sample = db.opportunities.find((o) => o.id === "opp-1")!;
    db.opportunities.push({
      ...sample,
      id: opportunityId,
      title: "Revised eligibility posting",
    });
  });
  const apply = {
    type: "application.create" as const,
    studentId,
    opportunityId,
  };
  await service.signIn("student5@example.test", DEMO_PASSWORD);
  await expect(service.execute(apply, key())).rejects.toThrow(
    /before applying/,
  );
  await store.update((data) => {
    for (const submission of data.submissions.filter(
      (s) => s.studentId === studentId,
    )) {
      submission.status = "Approved";
      submission.reviewerId = "coord-1";
      submission.reviewedAt = submission.submittedAt;
    }
  });
  const id = await service.execute(apply, key());
  await expect(service.execute(apply, key())).rejects.toThrow(/already exists/);
  expect((await service.read()).applications.some((a) => a.id === id)).toBe(
    true,
  );
});

it("keeps ongoing grades out of student data and stores separate feedback", async () => {
  const { store, service } = await fixture();
  await store.update((db) => {
    const evaluation = db.evaluations.find((e) => e.placementId === "PL-001")!;
    evaluation.grade = 88;
    evaluation.comments = "Synthetic evaluator comments";
    evaluation.status = "Submitted";
    evaluation.submittedAt = db.placements[0].createdAt;
  });
  await service.signIn("student@example.test", DEMO_PASSWORD);
  const evaluation = (await service.read()).evaluations.find(
    (e) => e.placementId === "PL-001",
  );
  expect(evaluation?.grade).toBeUndefined();
  expect(evaluation?.comments).toBeUndefined();
  const feedback = {
    type: "evaluation.student" as const,
    placementId: "PL-001",
    target: "Host Training Establishment" as const,
    comments: "Clear supervision during training.",
  };
  await expect(
    service.execute({ ...feedback, placementId: "PL-002" }, key()),
  ).rejects.toMatchObject({ code: "FORBIDDEN" });
  await service.execute(feedback, key());
  await expect(service.execute(feedback, key())).rejects.toMatchObject({
    code: "CONFLICT",
  });
  expect((await service.read()).studentFeedback).toHaveLength(1);
  await service.signIn("supervisor@example.test", DEMO_PASSWORD);
  expect(
    (await service.read()).evaluations.find((e) => e.placementId === "PL-001")
      ?.grade,
  ).toBe(88);
  expect((await service.read()).studentFeedback).toHaveLength(0);
});

it("checks section adviser permissions when pre-registering later students", async () => {
  const { store, service } = await fixture();
  const db = await store.read();
  const sample = db.students.find((s) => s.id === "2024-0001")!;
  const input = {
    ...sample,
    studentNumber: "REV-2026",
    email: "revised-section@example.test",
  };
  await service.signIn("coordinator@example.test", DEMO_PASSWORD);
  await expect(
    service.execute({ type: "student.save", input }, key()),
  ).rejects.toMatchObject({ code: "FORBIDDEN" });
  await service.execute(
    {
      type: "faculty.assign-section",
      section: sectionKey(sample),
      adviserId: "fac-1",
    },
    key(),
  );
  await service.signIn("faculty2@example.test", DEMO_PASSWORD);
  await expect(
    service.execute({ type: "student.save", input }, key()),
  ).rejects.toThrow(/another adviser/);
  await service.signIn("faculty@example.test", DEMO_PASSWORD);
  const id = await service.execute({ type: "student.save", input }, key());
  expect(
    (await store.read()).students.find((s) => s.id === id)?.adviserId,
  ).toBe("fac-1");
});

it("normalizes a saved year-section label without losing the faculty assignment", async () => {
  const saved = await createSeed(now);
  const student = saved.students.find((record) => record.id === "2024-0002")!;
  student.section = "4-2";
  const legacyKey = JSON.stringify([
    student.academicYear,
    student.program.toLowerCase(),
    student.yearLevel.toLowerCase(),
    "4-2",
  ]);
  saved.sectionAssignments = { [legacyKey]: student.adviserId! };
  const store = new IndexedDbStore(`sections-${key()}`);
  await store.replace(saved);

  const read = await store.read();
  const normalized = read.students.find((record) => record.id === student.id)!;
  expect(normalized.section).toBe("2");
  expect(normalized.yearLevel).toBe(student.yearLevel);
  expect(read.sectionAssignments).toEqual({
    [sectionKey(normalized)]: student.adviserId,
  });
  const service = new DemoService(store, new MemorySession(), () => now);
  await service.signIn("faculty@example.test", DEMO_PASSWORD);
  await service.execute(
    { type: "student.save", id: student.id, input: student },
    key(),
  );
  expect(
    (await store.read()).students.find((record) => record.id === student.id)
      ?.section,
  ).toBe("2");
});

it.each([2.5, "INC", "W", "D"] as const)(
  "stores adviser mark %s separately from earlier percentage scores",
  async (mark) => {
    const { store, service } = await fixture();
    await service.signIn("faculty@example.test", DEMO_PASSWORD);
    const view = await service.read();
    const assigned = view.evaluations.find(
      (entry) =>
        entry.evaluatorId === "faculty-1" && entry.placementId === "PL-001",
    )!;
    const submission = {
      type: "evaluation.submit" as const,
      id: assigned.id,
      grade: mark,
      gradeScale: "PUP" as const,
      comments: "Synthetic grade evaluation",
    };
    await expect(
      service.execute({ ...submission, grade: 2.8 }, key()),
    ).rejects.toThrow(/grade from the list/);
    await service.execute(submission, key());
    const result = (await store.read()).evaluations.find(
      (entry) => entry.id === assigned.id,
    )!;
    expect(result).toMatchObject({
      grade: mark,
      gradeScale: "PUP",
      status: "Submitted",
    });
    expect(evaluationResult(result, true)).toBe(String(mark));
    const report = generateReport(await store.read(), {
      category: "Evaluations",
      academicYear: "",
      companyId: "",
      status: "",
    });
    const row = report.rows.find(([id]) => id === assigned.id)!;
    expect(row[report.headers.indexOf("Score")]).toBe("");
    expect(row[report.headers.indexOf("Grade")]).toBe(String(mark));
    expect(
      [100, 97, 96, 93, 90, 87, 84, 81, 78, 75, 74, 65, 64].map((grade) =>
        evaluationResult({ grade }, true),
      ),
    ).toEqual([
      "1.0",
      "1.0",
      "1.25",
      "1.5",
      "1.75",
      "2.0",
      "2.25",
      "2.5",
      "2.75",
      "3.0",
      "5.0",
      "5.0",
      undefined,
    ]);
    await service.signIn("student@example.test", DEMO_PASSWORD);
    const studentView = (await service.read()).evaluations.find(
      (entry) => entry.id === assigned.id,
    )!;
    expect(studentView.grade).toBeUndefined();
    expect(studentView.gradeScale).toBeUndefined();
  },
);
