import type { Metadata } from "next";
import { Shell } from "../components/pipeline/Shell";
import "./globals.css";
export const metadata: Metadata = {
  title: "Job Hunt Pipeline — Your next chapter",
  description:
    "Keep jobs, resumes and application progress together in one private workspace.",
  icons: { icon: "/favicon.svg" },
};
export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body>
        <Shell>{children}</Shell>
      </body>
    </html>
  );
}
