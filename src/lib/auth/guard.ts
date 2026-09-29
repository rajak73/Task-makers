import { HttpError } from "@/lib/http";

export type AuthUser = { id: string; email?: string | null; email_confirmed_at?: string | null };

/**
 * Pure guard used by every API route: rejects unauthenticated callers and
 * accounts whose email has not been verified yet.
 */
export function assertApiUser(user: AuthUser | null | undefined): AuthUser {
  if (!user) throw new HttpError(401, "Please sign in to continue.", "unauthenticated");
  if (!user.email_confirmed_at) {
    throw new HttpError(403, "Please verify your email address before using the workspace.", "email_unverified");
  }
  return user;
}
