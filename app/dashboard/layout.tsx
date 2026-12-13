import { ReactNode } from "react";
import { ConnectedWorkspace } from "../features/ConnectedWorkspace";
import { Workspace } from "../components/Workspace";
export default function DashboardLayout({ children }: { children: ReactNode }) {
  if (process.env.NEXT_PUBLIC_DATA_MODE === "supabase-auth")
    return <ConnectedWorkspace />;
  return <Workspace>{children}</Workspace>;
}
