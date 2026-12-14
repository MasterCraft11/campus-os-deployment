import type { NextAuthConfig } from "next-auth";

export type UserRole = "STUDENT" | "FACULTY" | "ADMIN";

declare module "next-auth" {
  interface User {
    role: UserRole;
    identifier: string;
  }

  interface Session {
    user: {
      id: string;
      name: string;
      email: string;
      role: UserRole;
      identifier: string;
    };
  }
}

/**
 * Edge-safe Auth.js config used by middleware (no Prisma/Node-only imports).
 */
export const authConfig = {
  pages: {
    signIn: "/login",
  },
  session: {
    strategy: "jwt",
  },
  callbacks: {
    async jwt({ token, user }) {
      if (user) {
        token.id = user.id;
        token.role = user.role;
        token.identifier = user.identifier;
      }
      return token;
    },
    async session({ session, token }) {
      if (session.user) {
        session.user.id = String(token.id ?? "");
        session.user.role = (token.role as UserRole) ?? "STUDENT";
        session.user.identifier = String(token.identifier ?? "");
      }
      return session;
    },
  },
  providers: [],
} satisfies NextAuthConfig;
