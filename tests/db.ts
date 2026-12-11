import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { PGlite } from "@electric-sql/pglite";
import { SqlBillingStore } from "@/lib/billing/store";

/** Minimal stand-in for the parts of Supabase the migration depends on. */
const SUPABASE_SHIM = `
create role anon nologin;
create role authenticated nologin;
create role service_role nologin bypassrls;
create schema auth;
create table auth.users (id uuid primary key, email text);
create function auth.uid() returns uuid language sql stable as
  $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
grant usage on schema auth to anon, authenticated, service_role;
grant execute on function auth.uid() to anon, authenticated, service_role;
grant usage on schema public to anon, authenticated, service_role;
`;

export async function createTestDb() {
  const db = new PGlite();
  await db.exec(SUPABASE_SHIM);
  // Apply every migration in order, like `supabase db push`.
  const dir = path.join(process.cwd(), "supabase/migrations");
  for (const file of readdirSync(dir).filter((f) => f.endsWith(".sql")).sort()) {
    await db.exec(readFileSync(path.join(dir, file), "utf8"));
  }
  const store = new SqlBillingStore((sql, params) => db.query(sql, params) as Promise<{ rows: Record<string, unknown>[] }>);
  return { db, store };
}

export async function createUser(db: PGlite, id: string, email = `${id.slice(0, 4)}@example.com`) {
  await db.query("insert into auth.users (id, email) values ($1, $2)", [id, email]);
}

/** Run a callback as a signed-in `authenticated` user, like PostgREST does. */
export async function asUser<T>(db: PGlite, userId: string, fn: () => Promise<T>): Promise<T> {
  await db.exec(`set role authenticated; select set_config('request.jwt.claim.sub', '${userId}', false);`);
  try {
    return await fn();
  } finally {
    await db.exec("reset role; select set_config('request.jwt.claim.sub', '', false);");
  }
}
