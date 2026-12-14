import "@fontsource-variable/sora";
import "@fontsource-variable/geist";
import "./styles/tokens.css";
import "./styles/shell.css";
import "./styles/components.css";
import "./styles/pages.css";
import "./styles/intrack-phase1.css";
import "./styles/connected-dashboard.css";
import { Suspense } from "react";
import { SupabasePortal } from "./features/SupabasePortal";
import { AppProvider } from "./components/AppProvider";

export const metadata = {
  title: "INtrack",
  description: "Academic internship management",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body>
        <Suspense
          fallback={
            <main className="page">
              <p role="status">Loading INtrack…</p>
            </main>
          }
        >
          {process.env.NEXT_PUBLIC_DATA_MODE === "supabase-auth" ? (
            <SupabasePortal>{children}</SupabasePortal>
          ) : (
            <AppProvider>{children}</AppProvider>
          )}
        </Suspense>
      </body>
    </html>
  );
}
