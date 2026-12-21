import { describe, expect, it } from "vitest";
import { changes } from "@/lib/format";
import { safeNext } from "@/lib/next-path";

describe("where to go after signing in", () => {
  it.each(["/jobs/1?x=2", "/dashboard"])("keeps %s", (path) => expect(safeNext(path)).toBe(path));
  it.each([null, "", "https://bad.example", "//bad.example", "/\\bad.example", "\\/bad", "/\t/bad.example", "javascript:alert(1)", "/api/backend/me"])(
    "refuses %s", (path) => expect(safeNext(path)).toBe("/dashboard"));
});

describe("marking what changed", () => {
  it("shows only the changed words", () => {
    expect(changes("moved to K8s, fast", "moved to Kubernetes, fast")).toEqual([
      { text: "moved to ", kind: "same" }, { text: "K8s,", kind: "gone" }, { text: "Kubernetes,", kind: "new" }, { text: " fast", kind: "same" },
    ]);
  });
  it("always adds back up to both lines", () => {
    const [a, b] = ["Java, Python, SQL", "Python and SQL, then Java"];
    const parts = changes(a, b);
    expect(parts.filter((p) => p.kind !== "new").map((p) => p.text).join("")).toBe(a);
    expect(parts.filter((p) => p.kind !== "gone").map((p) => p.text).join("")).toBe(b);
  });
});
