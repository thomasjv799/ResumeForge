import "server-only";
import { notFound, redirect } from "next/navigation";
import { env } from "./env";
import { accessToken } from "./session";

/** Loads data for a page. */
export async function load<T>(path: string): Promise<T> {
  const token = await accessToken();
  if (!token) redirect("/login");
  const response = await fetch(`${env.backend}/api/v1${path}`, { headers: { Authorization: `Bearer ${token}` }, cache: "no-store" });
  if (response.status === 401) redirect("/login");
  if (response.status === 404 || response.status === 422) notFound();
  if (!response.ok) throw new Error(`The backend answered ${response.status}`);
  return response.json();
}
