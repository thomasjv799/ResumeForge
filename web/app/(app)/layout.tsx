import { Shell } from "@/components/shell";
import { load } from "@/lib/api";
import type { Me } from "@/lib/types";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  return <Shell me={await load<Me>("/me")}>{children}</Shell>;
}
