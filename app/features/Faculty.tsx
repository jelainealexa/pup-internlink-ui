"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Back,
  Details,
  Field,
  Filters,
  Search,
  useFilters,
  Identity,
  Mono,
  RowLink,
  PageHeader,
  RecordState,
  SaveForm,
  Status,
  Table,
  text,
} from "../components/ui";
import { get, nameOf, sectionKey, sectionName } from "../lib/rules";
import { FeatureProps, searchMatches, useData } from "./shared";

export function Faculty({ id, action }: FeatureProps) {
  const { db, account, mutate, setNotice } = useData(),
    router = useRouter();
  const filters = useFilters();
  if (account.role !== "Coordinator")
    return <RecordState title="Access denied" />;
  const faculty = db.faculty.find((f) => f.id === id),
    person = faculty ? get(db.accounts, faculty.accountId) : undefined;
  if (action === "create" || action === "edit") {
    if (action === "edit" && !faculty) return <RecordState />;
    return (
      <>
        <Back href="/dashboard/faculty">Faculty records</Back>
        <PageHeader
          title={faculty ? "Edit Faculty Account" : "Register Faculty Account"}
        />
        <SaveForm
          revision={db.revision}
          submit="Save Faculty"
          cancel={
            faculty ? `/dashboard/faculty/${faculty.id}` : "/dashboard/faculty"
          }
          save={async (data, revision) => {
            const result = await mutate(
              {
                type: "faculty.save",
                id: faculty?.id,
                name: text(data, "name"),
                email: text(data, "email"),
                active: text(data, "active") === "true",
              },
              undefined,
              revision,
            );
            setNotice("Faculty account saved.");
            router.push(`/dashboard/faculty/${result}`);
          }}
        >
          <Field label="Faculty name" name="name" value={person?.name} />
          <Field
            label="Registered email"
            name="email"
            type="email"
            value={person?.email}
          />
          <Field
            label="Account status"
            name="active"
            value={String(person?.active ?? true)}
            options={[
              { value: "true", label: "Active" },
              { value: "false", label: "Deactivated" },
            ]}
          />
          <p className="faculty-form-note">
            New faculty can change their initial password in Settings.
            Deactivation requires resolving active assignments.
          </p>
        </SaveForm>
      </>
    );
  }
  if (id) {
    if (!faculty || !person) return <RecordState />;
    const assigned = db.students.filter((s) => s.adviserId === id);
    const sections = new Map(
      db.students.map((student) => [sectionKey(student), sectionName(student)]),
    );
    const assignedSections = [...sections].filter(
      ([key]) => db.sectionAssignments?.[key] === id,
    );
    return (
      <>
        <Back href="/dashboard/faculty">Faculty records</Back>
        <PageHeader
          title={person.name}
          description="Faculty Adviser account and student assignments"
        >
          <Link
            className="secondary-action"
            href={`/dashboard/faculty/${id}/edit`}
          >
            Edit Faculty Account
          </Link>
        </PageHeader>
        <nav className="record-links" aria-label="Faculty responsibilities">
          <a href="#faculty-students">Assigned students</a>
          <Link href={`/dashboard/placements?adviser=${id}`}>
            Assigned placements
          </Link>
          <Link href={`/dashboard/progress?adviser=${id}`}>
            Progress monitoring
          </Link>
          <a href="#faculty-assignment">Assign a student</a>
        </nav>
        <Details
          items={[
            ["Email", person.email],
            ["Status", person.active ? "Active" : "Deactivated"],
            ["Assigned students", assigned.length],
            [
              "Assigned sections",
              assignedSections.map(([, label]) => label).join("; ") || "None",
            ],
            [
              "Ongoing placements",
              db.placements.filter(
                (p) => p.adviserId === id && p.status === "Ongoing",
              ).length,
            ],
          ]}
        />
        <h2 id="faculty-assignment">Assign a Section</h2>
        <SaveForm
          revision={db.revision}
          submit="Assign Section"
          save={async (data, revision) => {
            await mutate(
              {
                type: "faculty.assign-section",
                section: text(data, "section"),
                adviserId: id,
              },
              undefined,
              revision,
            );
            setNotice("Section assignment saved.");
          }}
        >
          <Field
            label="Section"
            name="section"
            options={[...sections].map(([value, label]) => ({ value, label }))}
          />
          <p className="faculty-form-note">
            Ongoing placements retain their original adviser. Historical
            placements and evaluations are preserved.
          </p>
        </SaveForm>
        <h2 id="faculty-students">Assigned students</h2>
        <Table
          headers={[
            "Student number",
            "Student",
            "Program / Year / Section",
            "Actions",
          ]}
          hrefs={assigned.map((s) => `/dashboard/students/${s.id}`)}
          rows={assigned.map((s) => [
            <Mono key="n">{s.studentNumber}</Mono>,
            <Identity key="who" name={nameOf(s)} />,
            `${s.program} / ${s.yearLevel} / ${s.section}`,
            <RowLink key={s.id} href={`/dashboard/students/${s.id}`}>
              Open student
            </RowLink>,
          ])}
        />
      </>
    );
  }
  const rows = db.faculty.filter((record) => {
    const adviser = get(db.accounts, record.accountId);
    return searchMatches(filters.value("q"), adviser.name, adviser.email);
  });
  return (
    <>
      <PageHeader
        title="Faculty Management"
        description="Registered advisers and pre-placement student assignments"
      >
        <Link className="primary-action" href="/dashboard/faculty/create">
          Register Faculty Account
        </Link>
      </PageHeader>
      <Filters count={rows.length} className="search-toolbar">
        <Search placeholder="Faculty name or email" />
      </Filters>
      <Table
        headers={[
          "Faculty Adviser",
          "Email",
          "Status",
          "Assigned students",
          "Ongoing placements",
          "Actions",
        ]}
        hrefs={rows.map((f) => `/dashboard/faculty/${f.id}`)}
        numeric={[3, 4]}
        rows={rows.map((f) => {
          const a = get(db.accounts, f.accountId);
          return [
            <Identity key="who" name={a.name} />,
            a.email,
            <Status key="st">{a.active ? "Active" : "Deactivated"}</Status>,
            db.students.filter((s) => s.adviserId === f.id).length,
            db.placements.filter(
              (p) => p.adviserId === f.id && p.status === "Ongoing",
            ).length,
            <RowLink key={f.id} href={`/dashboard/faculty/${f.id}`}>
              Open faculty
            </RowLink>,
          ];
        })}
      />
    </>
  );
}
