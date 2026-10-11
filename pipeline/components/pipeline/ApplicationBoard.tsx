import { ArrowUpRight, MapPin } from "lucide-react";
import {
  statuses,
  statusLabels,
  type ApplicationStatus,
  type PipelineItem,
} from "../../lib/pipeline/contracts";
export function StatusBadge({ status }: { status: ApplicationStatus }) {
  return (
    <span
      className={`inline-flex rounded-full px-2.5 py-1 text-[11px] font-medium ${status === "selected" ? "bg-[#e7f4ed] text-[#256748]" : status === "rejected" ? "bg-[#fbebeb] text-[#9d3e3e]" : status === "interviewing" ? "bg-[#fff2d9] text-[#835616]" : status === "applied" ? "bg-[#e9effb] text-[#345a94]" : "bg-accent-soft text-accent"}`}
    >
      {statusLabels[status]}
    </span>
  );
}
export function ApplicationBoard({ items }: { items: PipelineItem[] }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      {statuses.map((status) => (
        <section
          key={status}
          className="min-w-0 rounded-xl border border-line bg-[#efeff4] p-3"
        >
          <div className="mb-4 flex justify-between gap-2 px-1 text-xs font-semibold">
            <h2>{statusLabels[status]}</h2>
            <span className="text-muted">
              {
                items.filter((item) => item.application.status === status)
                  .length
              }
            </span>
          </div>
          <div className="space-y-3">
            {items
              .filter((item) => item.application.status === status)
              .map(({ job, application }) => (
                <a
                  href={`/jobs/${job.id}`}
                  key={job.id}
                  className="block rounded-lg border border-line bg-white p-4 shadow-xs hover:border-[#bcb0ea]"
                >
                  <p className="text-[11px] text-muted">{job.company}</p>
                  <h3 className="mt-2 text-sm font-semibold leading-5">
                    {job.title}
                  </h3>
                  <p className="mt-3 flex items-center gap-1 text-[11px] text-muted">
                    <MapPin size={11} />
                    {job.location || "Location not specified"}
                  </p>
                  <div className="mt-4 flex justify-between border-t border-line pt-3 text-[10px] text-muted">
                    <span>
                      {application.appliedOn
                        ? `Applied ${application.appliedOn}`
                        : "Open to update"}
                    </span>
                    <ArrowUpRight size={12} />
                  </div>
                </a>
              ))}
            {!items.some((item) => item.application.status === status) && (
              <p className="rounded-lg border border-dashed border-[#d4d4df] px-3 py-6 text-center text-[11px] text-muted">
                No applications here yet
              </p>
            )}
          </div>
        </section>
      ))}
    </div>
  );
}
