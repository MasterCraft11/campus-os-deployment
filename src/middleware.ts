import NextAuth from "next-auth";
import { NextResponse } from "next/server";
import { authConfig, type UserRole } from "@/auth.config";

const { auth } = NextAuth(authConfig);

const ROLE_HOME: Record<UserRole, string> = {
  STUDENT: "/dashboard/student",
  FACULTY: "/dashboard/faculty",
  ADMIN: "/dashboard/admin",
};

export default auth((req) => {
  const { pathname } = req.nextUrl;
  const user = req.auth?.user as { role?: UserRole } | undefined;

  if (pathname.startsWith("/dashboard")) {
    if (!user?.role) {
      const loginUrl = new URL("/login", req.nextUrl.origin);
      loginUrl.searchParams.set("callbackUrl", `${pathname}${req.nextUrl.search}`);
      return NextResponse.redirect(loginUrl);
    }

    const expectedHome = ROLE_HOME[user.role];
    if (pathname.startsWith("/dashboard/student") && user.role !== "STUDENT") {
      return NextResponse.redirect(new URL(expectedHome, req.nextUrl.origin));
    }
    if (
      pathname.startsWith("/dashboard/faculty/photo-attendance/demo") &&
      user.role !== "FACULTY" &&
      user.role !== "ADMIN"
    ) {
      return NextResponse.redirect(new URL(expectedHome, req.nextUrl.origin));
    }
    if (
      pathname.startsWith("/dashboard/faculty") &&
      !pathname.startsWith("/dashboard/faculty/photo-attendance/demo") &&
      user.role !== "FACULTY"
    ) {
      return NextResponse.redirect(new URL(expectedHome, req.nextUrl.origin));
    }
    if (pathname.startsWith("/dashboard/admin") && user.role !== "ADMIN") {
      return NextResponse.redirect(new URL(expectedHome, req.nextUrl.origin));
    }
  }

  return NextResponse.next();
});

export const config = {
  matcher: ["/dashboard/:path*"],
};
