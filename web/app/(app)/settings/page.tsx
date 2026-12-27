import type { Metadata } from "next";
import { Settings } from "@/components/settings";
import { PageHeader } from "@/components/ui";
import { load } from "@/lib/api";
import type { Me } from "@/lib/types";

export const metadata: Metadata = { title: "Settings" };

export default async function SettingsPage() {
  return <div className="mx-auto max-w-3xl"><PageHeader title="Settings" /><Settings me={await load<Me>("/me")} /></div>;
}
