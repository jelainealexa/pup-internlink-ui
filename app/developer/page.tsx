"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { useApp } from "../components/AppProvider";
import { Field, SaveForm, text } from "../components/ui";
import { DEMO_PASSWORD } from "../lib/seed";

export default function DeveloperTools() {
  const { account, service, refresh } = useApp();
  const router = useRouter();
  const [recover, setRecover] = useState(false);
  if (
    process.env.NEXT_PUBLIC_ENABLE_DEVELOPER_TOOLS !== "true" ||
    service.mode !== "demo"
  ) {
    return (
      <main className="page login-page">
        <h1>Page unavailable</h1>
        <Link href="/">Sign in</Link>
      </main>
    );
  }

  return (
    <main className="page login-page">
      <h1>Developer tools</h1>
      <p>
        Authentication, permissions, and persistence are simulated. Records and
        files are stored in this browser.
      </p>
      <Link href="/">Sign in</Link>
      <details className="demo-accounts">
        <summary>Demonstration accounts</summary>
        <p>
          Seeded accounts use public demo password: <code>{DEMO_PASSWORD}</code>
          . New students activate an invitation with a chosen demonstration
          password. Faculty and supervisor accounts start with this public
          password. It is not a secret or a production password.
        </p>
        <ul>
          <li>OJT Coordinator: coordinator@example.test</li>
          <li>Company Supervisor (administrator): company@example.test</li>
          <li>Student: student@example.test</li>
          <li>
            Other students: student2@example.test through student5@example.test
          </li>
          <li>
            Faculty adviser: faculty@example.test (second adviser:
            faculty2@example.test)
          </li>
          <li>
            Intern Supervisor: supervisor@example.test (second company:
            supervisor2@example.test)
          </li>
          <li>Inactive account: student6@example.test</li>
        </ul>
        <p>
          Data persists in IndexedDB for this browser profile and origin.
          Independent profiles/devices do not share data. Sessions expire after
          eight hours.
        </p>
      </details>
      {
        <section>
          <button
            className="secondary-action"
            aria-expanded={recover}
            onClick={() => setRecover(!recover)}
          >
            Storage recovery and seed reset
          </button>
          {recover && (
            <>
              <h2>Reset stored demonstration data</h2>
              <p>
                Valid data can be reset only by a signed-in coordinator. Damaged
                data can be recovered here while signed out. Reset discards
                records and files and restores the seed.
              </p>
              <SaveForm
                destructive
                submit="Reset demonstration data"
                save={async (data) => {
                  await service.reset(text(data, "confirmation"));
                  await refresh();
                  router.replace("/");
                }}
              >
                <Field label="Type RESET DEMO" name="confirmation" />
              </SaveForm>
            </>
          )}
        </section>
      }

      {account && <p>Signed in as {account.name}</p>}
    </main>
  );
}
