import "@fontsource-variable/sora";
import "@fontsource-variable/geist";
import "./styles/tokens.css";
import "./styles/shell.css";
import "./styles/components.css";
import "./styles/pages.css";
import "./styles/intrack-phase1.css";
import { Suspense } from "react";
import { AppProvider } from "./components/AppProvider";

export const metadata = {
  title: "INtrack",
  description:
    "Academic internship management — browser-local demonstration",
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
          <AppProvider>{children}</AppProvider>
        </Suspense>
      </body>
    </html>
  );
}
