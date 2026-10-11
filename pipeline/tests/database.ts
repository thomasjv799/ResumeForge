import { createRequire } from "node:module";
// Node 22 supports node:sqlite but omits it from builtinModules, which
// Vitest uses for jsdom externalization. Load the native module directly.
const { DatabaseSync } = createRequire(import.meta.url)(
  "node:sqlite",
) as typeof import("node:sqlite");
import { readFileSync, readdirSync } from "node:fs";
import { resolve } from "node:path";

export function openDatabase(path = ":memory:") {
  const sqlite = new DatabaseSync(path);
  sqlite.exec("PRAGMA foreign_keys = ON");
  const prepare = (sql: string) => {
    let values: unknown[] = [];
    const statement = {
      bind(...input: unknown[]) {
        values = input;
        return statement;
      },
      async first<T>() {
        return (sqlite.prepare(sql).get(...(values as never[])) ??
          null) as T | null;
      },
      async all<T>() {
        return {
          results: sqlite.prepare(sql).all(...(values as never[])) as T[],
        };
      },
      run() {
        const info = sqlite.prepare(sql).run(...(values as never[]));
        return Promise.resolve({ meta: { changes: Number(info.changes) } });
      },
    };
    return statement;
  };
  const db = {
    prepare,
    async batch(statements: ReturnType<typeof prepare>[]) {
      sqlite.exec("BEGIN IMMEDIATE");
      try {
        const results = statements.map((statement) => statement.run());
        sqlite.exec("COMMIT");
        return Promise.all(results);
      } catch (error) {
        sqlite.exec("ROLLBACK");
        throw error;
      }
    },
  };
  return {
    db,
    close: () => sqlite.close(),
    migrate() {
      for (const file of readdirSync(resolve("drizzle"))
        .filter((f) => f.endsWith(".sql"))
        .sort())
        sqlite.exec(readFileSync(resolve("drizzle", file), "utf8"));
    },
  };
}
