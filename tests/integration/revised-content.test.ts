import { expect, it } from "vitest";
import { DEMO_PASSWORD } from "../../app/lib/seed";
import { sectionKey } from "../../app/lib/rules";
import { fixture } from "../helpers";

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
