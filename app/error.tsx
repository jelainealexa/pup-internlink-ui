"use client";
import Link from "next/link";
export default function ErrorPage({ retry }: { retry: () => void }) {
  return (
    <main className="page state-page">
      <div className="state-card">
        <h1>Application unavailable</h1>
        <p role="alert">
          The page could not load. Try loading it again or return to sign in.
        </p>
        <div className="action-bar">
          <button className="primary-action" onClick={retry}>
            Retry page
          </button>
          <Link className="secondary-action" href="/">
            Return to sign in
          </Link>
        </div>
      </div>
    </main>
  );
}
