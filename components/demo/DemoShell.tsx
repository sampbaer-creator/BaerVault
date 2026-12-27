import { Frame } from "@/features/planner/Frame";
export function DemoShell({ children }: { children: React.ReactNode }) {
  return <Frame demo>{children}</Frame>;
}
