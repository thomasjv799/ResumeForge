import {
  ArrowRight,
  Check,
  CloudUpload,
  Mail,
  Search,
  Sparkles,
} from "lucide-react";
export function Upcoming({ page }: { page: "outreach" | "configuration" }) {
  const outreach = page === "outreach";
  return (
    <div>
      <p className="eyebrow mb-3 text-accent">
        {outreach ? "The right introduction" : "Your connections"}
      </p>
      <h1 className="text-3xl font-semibold tracking-tight">
        {outreach
          ? "A conversation can change everything."
          : "Everything connected. Clearly."}
      </h1>
      <p className="mt-3 max-w-2xl text-sm leading-7 text-muted">
        {outreach
          ? "Recruiter lists, personal drafts and scheduled outreach will live here. This stage keeps the focus on your jobs, resumes and application progress."
          : "Your workspace storage is active. External integrations will be added in the next stages, with connection checks and clear controls."}
      </p>
      <div className="mt-8 grid gap-5 md:grid-cols-2">
        {(outreach
          ? [
              [
                Mail,
                "Recruiter outreach",
                "Import contacts, review unique drafts and enable a campaign when you’re ready.",
              ],
            ]
          : [
              [
                Search,
                "Fresh job discovery",
                "Choose your search and job count. Future searches will filter verified postings from the last 48 hours.",
              ],
              [
                Sparkles,
                "Resume tailoring",
                "Generate factual suggestions for each job, then approve the changes you want.",
              ],
              [
                CloudUpload,
                "Google Drive",
                "Choose a folder for approved resume versions, with visible sync and retry status.",
              ],
              [
                Mail,
                "Email connection",
                "Connect your sending account and configure campaign limits before enabling outreach.",
              ],
            ]
        ).map(([Icon, title, copy]) => {
          const Symbol = Icon as typeof Mail;
          return (
            <section className="panel p-6" key={String(title)}>
              <div className="flex justify-between">
                <span className="grid size-11 place-items-center rounded-xl bg-accent-soft text-accent">
                  <Symbol size={21} />
                </span>
                <span className="h-fit rounded-full bg-canvas px-3 py-1 text-[10px] font-medium text-muted">
                  Upcoming · not connected
                </span>
              </div>
              <h2 className="mt-5 font-semibold">{String(title)}</h2>
              <p className="mt-3 text-sm leading-6 text-muted">
                {String(copy)}
              </p>
            </section>
          );
        })}
      </div>
      <div className="mt-7 flex items-start gap-3 rounded-xl border border-line bg-white p-5">
        <Check size={18} className="mt-0.5 shrink-0 text-[#246847]" />
        <p className="text-sm leading-6 text-muted">
          You can save jobs, edit resume text and track applications now. No
          external API keys are needed for those features.
        </p>
      </div>
      <a href="/jobs" className="btn mt-6">
        Back to opportunities
        <ArrowRight size={15} />
      </a>
    </div>
  );
}
