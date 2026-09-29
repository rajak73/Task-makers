import { getAccount, requireApiUser } from "@/lib/auth/session";
import { errorResponse } from "@/lib/http";

/** Current user's balance, used by the UI to refresh the credit display. */
export async function GET() {
  try {
    const user = await requireApiUser();
    const account = await getAccount(user);
    return Response.json({ email: user.email, credits: account.credits });
  } catch (err) {
    return errorResponse(err);
  }
}
