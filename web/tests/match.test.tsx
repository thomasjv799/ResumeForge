import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, it, vi } from "vitest";
import { JobMatch, MatchCheck } from "@/components/match";
import type { JobDetail } from "@/lib/types";

const send = vi.fn();
beforeEach(() => { send.mockReset(); vi.stubGlobal("fetch", send); });

const found = (value: number | null, estimate = true, evidence = [
  { requirement: { id: "1", text: "Python", keywords: ["Python"], required: true }, status: "met", quote: "Built Python APIs" },
  { requirement: { id: "2", text: "Terraform", keywords: ["Terraform"], required: false }, status: "missing", quote: null },
]) => Response.json({ version: { id: "v", number: 3 }, estimate, score: { value, evidence: value === null ? [] : evidence } });
const job = (values = {}) => ({ id: "j1", revision: 0, description: "Python and Terraform", ...values }) as JobDetail["job"];
const versions = [
  { id: "v2", resume_id: "r1", resume_name: "Main" }, { id: "v1", resume_id: "r1", resume_name: "Main" },
  { id: "v3", resume_id: "r2", resume_name: "Short" }] as JobDetail["versions"];

it("shows the score, what is missing, and that it's an estimate", async () => {
  send.mockResolvedValueOnce(found(67));
  render(<MatchCheck resumeId="r1" jobId="j1" />);
  expect(await screen.findByText("67%")).toBeVisible();
  expect(send.mock.calls[0][0]).toBe("/api/backend/jobs/j1/match?resume_id=r1");
  expect(screen.getByText("Terraform").closest("li")).toHaveTextContent("Not found");
  expect(screen.getByText(/quick estimate/i)).toBeVisible();
});

it("doesn't call a full reading an estimate", async () => {
  send.mockResolvedValueOnce(found(80, false));
  render(<MatchCheck resumeId="r1" jobId="j1" />);
  expect(await screen.findByText("80%")).toBeVisible();
  expect(screen.queryByText(/quick estimate/i)).toBeNull();
});

it("says what to do instead of showing 0% when there's nothing to score", async () => {
  send.mockResolvedValueOnce(found(null));
  render(<MatchCheck resumeId="r1" jobId="j1" />);
  expect(await screen.findByText(/add what the job asks for/i)).toBeVisible();
  expect(screen.queryByText(/%/)).toBeNull();
});

it("points to the list below when already on the job page", async () => {
  send.mockResolvedValueOnce(found(null));
  render(<JobMatch job={job()} versions={versions} />);
  expect(await screen.findByText(/under “What the job asks for”/)).toBeVisible();
  expect(screen.queryByRole("link", { name: "job page" })).toBeNull();
});

it("shows why a match can't be checked", async () => {
  send.mockResolvedValueOnce(Response.json({ detail: "The job description is too short. Paste the whole posting." }, { status: 422 }));
  render(<MatchCheck resumeId="r1" jobId="j1" />);
  expect(await screen.findByRole("alert")).toHaveTextContent("Paste the whole posting");
});

it("ignores a slow answer for a resume that's no longer chosen", async () => {
  let answer!: (response: Response) => void;
  send.mockReturnValueOnce(new Promise<Response>((resolve) => { answer = resolve; })).mockResolvedValueOnce(found(20));
  const { rerender } = render(<MatchCheck resumeId="r1" jobId="j1" />);
  rerender(<MatchCheck resumeId="r2" jobId="j1" />);
  expect(await screen.findByText("20%")).toBeVisible();
  answer(found(99));
  await new Promise((resolve) => setTimeout(resolve, 20));
  expect(screen.getByText("20%")).toBeVisible();
});

it("lists each resume once on the job page and checks the chosen one", async () => {
  send.mockResolvedValueOnce(found(67)).mockResolvedValueOnce(found(20));
  render(<JobMatch job={job()} versions={versions} />);
  expect(await screen.findByText("67%")).toBeVisible();
  expect(screen.getAllByRole("option").map((o) => o.textContent)).toEqual(["Main", "Short"]);
  await userEvent.selectOptions(screen.getByLabelText("Resume to check"), "Short");
  expect(await screen.findByText("20%")).toBeVisible();
});

it("checks again after the job changes", async () => {
  send.mockResolvedValueOnce(found(67)).mockResolvedValueOnce(found(100));
  const { rerender } = render(<JobMatch job={job()} versions={versions} />);
  expect(await screen.findByText("67%")).toBeVisible();
  rerender(<JobMatch job={job({ revision: 1 })} versions={versions} />);
  expect(await screen.findByText("100%")).toBeVisible();
});

it("asks for a description or a resume before checking", async () => {
  const { rerender } = render(<JobMatch job={job({ description: " " })} versions={versions} />);
  expect(screen.getByText(/paste the posting/i)).toBeVisible();
  rerender(<JobMatch job={job()} versions={[]} />);
  expect(screen.getByRole("link", { name: "Go to resumes" })).toHaveAttribute("href", "/resumes");
  await waitFor(() => expect(send).not.toHaveBeenCalled());
});
