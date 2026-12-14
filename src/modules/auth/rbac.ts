import { NextResponse } from "next/server";
import { auth } from "@/auth";
import type { UserRole } from "@/auth.config";

export interface AuthenticatedActor {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  identifier: string;
}

type GuardResult =
  | { ok: true; user: AuthenticatedActor }
  | { ok: false; response: NextResponse };

/**
 * Enforces authentication and role-based access control on every API route.
 */
export async function requireRole(allowedRoles: UserRole[]): Promise<GuardResult> {
  const session = await auth();
  const user = session?.user as Partial<AuthenticatedActor> | undefined;

  if (!user?.id || !user.role) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "Unauthorized: authentication required" },
        { status: 401 }
      ),
    };
  }

  if (!allowedRoles.includes(user.role)) {
    return {
      ok: false,
      response: NextResponse.json(
        { error: `Forbidden: requires role ${allowedRoles.join(" or ")}` },
        { status: 403 }
      ),
    };
  }

  return {
    ok: true,
    user: {
      id: user.id,
      name: user.name ?? "",
      email: user.email ?? "",
      role: user.role,
      identifier: user.identifier ?? "",
    },
  };
}
