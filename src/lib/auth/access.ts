import { cache } from "react";
import { notFound } from "next/navigation";
import { getCurrentProfile } from "@/lib/auth/session";
import { accessOf, menuKeysOf, type Permission } from "@/lib/permissions";

// Server-only: the signed-in user's profile + what they may see, fetched
// once per request (React cache) however many pages/layouts ask.
export const getAccess = cache(async () => {
  const profile = await getCurrentProfile();
  return { profile, access: accessOf(profile), menuKeys: menuKeysOf(profile) };
});

// 404s a page the user has none of `perms` for — the backend would refuse
// its data anyway; this just shows the normal not-found screen instead of
// an error.
export async function requireAnyPermission(...perms: Permission[]) {
  const ctx = await getAccess();
  if (!perms.some((p) => ctx.access.can(p))) notFound();
  return ctx;
}
