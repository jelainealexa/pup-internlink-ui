"use client";

import { useState } from "react";
import type { Account } from "../lib/domain";
import { roleLabel } from "../lib/rules";
import { createSeed, DEMO_PASSWORD } from "../lib/seed";

export function DemoAccounts({
  selectAccount,
}: {
  selectAccount: (email: string, password: string) => void;
}) {
  const [accounts, setAccounts] = useState<Account[]>();
  const [loadError, setLoadError] = useState(false);
  return (
    <details
      className="demo-accounts"
      onToggle={async (event) => {
        if (!event.currentTarget.open || accounts) return;
        try {
          setAccounts((await createSeed()).accounts);
        } catch {
          setLoadError(true);
        }
      }}
    >
      <summary>Demo accounts</summary>
      {loadError && <p role="alert">Could not load the demo accounts.</p>}
      {accounts && (
        <>
          <p className="demo-account-password">
            Shared password <code>{DEMO_PASSWORD}</code>
          </p>
          <ul className="demo-account-list">
            {accounts.map((account) => (
              <li key={account.id} className="demo-account">
                <strong>
                  {roleLabel(account.role)}
                  {!account.active && " (inactive)"}
                </strong>
                <span className="demo-account-email">{account.email}</span>
                <button
                  type="button"
                  className="secondary-action btn-sm"
                  aria-label={`Use account ${account.email}`}
                  onClick={() => selectAccount(account.email, DEMO_PASSWORD)}
                >
                  Use account
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </details>
  );
}
