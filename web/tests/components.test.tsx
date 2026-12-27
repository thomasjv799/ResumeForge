import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, expect, it, vi } from "vitest";
import { EditCard } from "@/components/edit-card";
import { ImportCheck } from "@/components/import-check";
import { JobForm } from "@/components/job-form";
import type { Edit, ResumeDetail } from "@/lib/types";

const push = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push, refresh: vi.fn() }) }));
const send = vi.fn();
beforeEach(() => { push.mockReset(); send.mockReset(); vi.stubGlobal("fetch", send); });

const edit = (values: Partial<Edit>): Edit => ({
  id: "1", piece_id: "p1", old_text: "Helped move reports", new_text: "Led moving reports", reason: "Stronger", requirement: null,
  author: "ai", check_status: "passed", claims: [], decision: "pending", ...values,
});
const actions = () => ({ decide: vi.fn(async () => {}), confirm: vi.fn(async () => {}), rewrite: vi.fn(async () => {}) });

it("offers no plain accept for an edit that adds a claim", async () => {
  const given = actions();
  render(<EditCard edit={edit({ check_status: "flagged", claims: ["led"] })} locked={false} actions={given} />);
  expect(screen.queryByRole("button", { name: "Accept" })).toBeNull();
  expect(screen.getByText("led")).toBeVisible();
  await userEvent.click(screen.getByRole("button", { name: "This is true, use it" }));
  expect(given.confirm).toHaveBeenCalled();
});

it("accepts and un-accepts a checked edit", async () => {
  const given = actions();
  const { rerender } = render(<EditCard edit={edit({})} locked={false} actions={given} />);
  await userEvent.click(screen.getByRole("button", { name: "Accept" }));
  expect(given.decide).toHaveBeenLastCalledWith(expect.anything(), "accepted");
  rerender(<EditCard edit={edit({ decision: "accepted" })} locked={false} actions={given} />);
  await userEvent.click(screen.getByRole("button", { name: "Accepted" }));
  expect(given.decide).toHaveBeenLastCalledWith(expect.anything(), "pending");
});

it("says when the check didn't run, and shows a failed action", async () => {
  const given = { ...actions(), decide: vi.fn(async () => { throw new Error(); }) };
  render(<EditCard edit={edit({ check_status: "unverified" })} locked={false} actions={given} />);
  expect(screen.getByText("Not fully checked")).toBeVisible();
  await userEvent.click(screen.getByRole("button", { name: "Accept" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("Something went wrong");
});

it("fills the job form from a link, then saves it", async () => {
  send.mockResolvedValueOnce(Response.json({ title: "Engineer", company: "Acme", location: "", description: "Python", apply_url: "https://a.example/1" }))
    .mockResolvedValueOnce(Response.json({ id: "j1" }, { status: 201 }));
  render(<JobForm />);
  await userEvent.type(screen.getByLabelText("Link to the posting"), "https://a.example/1");
  await userEvent.click(screen.getByRole("button", { name: "Fill in from link" }));
  await waitFor(() => expect(screen.getByLabelText("Job title")).toHaveValue("Engineer"));
  await userEvent.click(screen.getByRole("button", { name: "Save job" }));
  await waitFor(() => expect(push).toHaveBeenCalledWith("/jobs/j1"));
  expect(JSON.parse(send.mock.calls[1][1].body)).toMatchObject({ title: "Engineer", description: "Python" });
});

it("keeps what was typed when a link can't be read", async () => {
  send.mockResolvedValueOnce(Response.json({ detail: "We couldn't read that page. Paste the job text instead." }, { status: 422 }));
  render(<JobForm />);
  await userEvent.type(screen.getByLabelText("Job title"), "Designer");
  await userEvent.type(screen.getByLabelText("Link to the posting"), "https://www.linkedin.com/jobs/1");
  await userEvent.click(screen.getByRole("button", { name: "Fill in from link" }));
  expect(await screen.findByRole("alert")).toHaveTextContent("Paste the job text instead");
  expect(screen.getByLabelText("Job title")).toHaveValue("Designer");
});

it("sends the corrected import, one bullet per line", async () => {
  const detail = {
    resume: { id: "r1", name: "cv" }, versions: [], pieces: [],
    check: { lines: ["Alex"], left_out: ["Lost line"], sorted_by: "rules", fields: {
      name: "Alex", headline: "", contact: [], sections: [{ title: "Work", lines: [], entries: [{ heading: "Acme", subheading: "", location: "", dates: "", bullets: ["One"] }] }] } },
  } as unknown as ResumeDetail;
  const done = vi.fn();
  send.mockResolvedValueOnce(Response.json({ id: "r1" }));
  render(<ImportCheck detail={detail} onDone={done} />);
  expect(screen.getByText("Lost line")).toBeVisible();
  await userEvent.type(screen.getByLabelText("Bullets, one per line"), "{Enter}{Enter}Two ");
  await userEvent.click(screen.getByRole("button", { name: "This is right, save it" }));
  await waitFor(() => expect(done).toHaveBeenCalled());
  const [section] = JSON.parse(send.mock.calls[0][1].body).sections;
  expect(section).toEqual({ title: "Work", lines: [], entries: [{ heading: "Acme", subheading: "", location: "", dates: "", bullets: ["One", "Two"] }] });
});
