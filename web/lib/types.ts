import type { components } from "./api-types";

type S = components["schemas"];
export type Me = S["Me"];
export type Job = S["JobOut"];
export type JobPage = S["JobPage"];
export type JobDetail = S["JobDetail"];
export type Requirement = S["Requirement"];
export type Resume = S["ResumeOut"];
export type ResumeDetail = S["ResumeDetail"];
export type ResumeFields = S["ResumeFields"];
export type Version = S["VersionOut"];
export type Template = S["TemplateOut"];
export type Fact = S["FactOut"];
export type Tailoring = S["TailoringOut"];
export type TailoringSummary = S["TailoringSummary"];
export type Edit = S["EditOut"];
export type Score = S["Score"];
export type Match = S["MatchOut"];
export type Message = S["MessageOut"];
export type Status = Job["status"];

export const STATUSES: Record<Status, string> = {
  saved: "Saved",
  preparing: "Preparing",
  ready: "Ready to apply",
  applied: "Applied",
  interviewing: "Interviewing",
  selected: "Selected",
  rejected: "Rejected",
  withdrawn: "Withdrawn",
};
