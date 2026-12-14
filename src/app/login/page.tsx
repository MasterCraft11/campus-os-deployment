"use client";

import React, { useState } from "react";
import { signIn } from "next-auth/react";
import type { UserRole } from "@/auth.config";
import { resolvePostLoginRedirect } from "@/modules/navigation/dashboard-links";
import { Navbar } from "@/components/layout/Navbar";
import { Footer } from "@/components/layout/Footer";
import { SectionSurface } from "@/components/brand/SectionSurface";
import { BracketLabel } from "@/components/brand/BracketLabel";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

const DEMO_ACCOUNTS = [
  { role: "STUDENT", email: "student1@campusos.edu", label: "Student (Low Attendance + Deadlines)" },
  { role: "FACULTY", email: "faculty1@campusos.edu", label: "Faculty (CS501 / CS502)" },
  { role: "ADMIN", email: "admin@campusos.edu", label: "Admin (Users & Courses)" },
];

export default function LoginPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const res = await signIn("credentials", {
        email,
        password,
        redirect: false,
      });

      if (!res || res.error || res.ok === false) {
        setError("Invalid email or password.");
        setLoading(false);
        return;
      }

      // Fetch session to route to role home with full navigation so middleware & RSC receive the fresh cookie
      const sessionRes = await fetch("/api/auth/session", { cache: "no-store" });
      if (!sessionRes.ok) {
        setError("Unable to verify session. Please try again.");
        setLoading(false);
        return;
      }
      const session = await sessionRes.json();
      const role = session?.user?.role as UserRole | undefined;

      if (role === "FACULTY" || role === "ADMIN" || role === "STUDENT") {
        const rawCallback = new URLSearchParams(window.location.search).get("callbackUrl");
        window.location.assign(resolvePostLoginRedirect(rawCallback, role));
      } else {
        setError("Session could not be established. Please try again.");
        setLoading(false);
      }
    } catch {
      setError("Authentication request failed. Please check the server and try again.");
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col">
      <Navbar variant="light" />

      <SectionSurface theme="light" className="flex flex-1 items-center justify-center px-6 py-16">
        <div className="grid w-full max-w-4xl grid-cols-1 gap-8 md:grid-cols-12">
          <Card className="bg-white md:col-span-7">
            <CardHeader>
              <BracketLabel variant="bracket" className="text-[#3051A1]">
                CREDENTIALS AUTHENTICATION
              </BracketLabel>
              <CardTitle className="mt-1 text-3xl">SIGN IN TO CAMPUSOS</CardTitle>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleSubmit} className="flex flex-col gap-4">
                <div className="flex flex-col gap-1.5">
                  <label htmlFor="email" className="font-mono text-xs uppercase">
                    EMAIL
                  </label>
                  <Input
                    id="email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="student1@campusos.edu"
                  />
                </div>

                <div className="flex flex-col gap-1.5">
                  <label htmlFor="password" className="font-mono text-xs uppercase">
                    PASSWORD
                  </label>
                  <Input
                    id="password"
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                  />
                </div>

                {error && (
                  <div
                    role="alert"
                    className="border border-[#EE3834] bg-[#EE3834]/10 px-3 py-2 font-mono text-xs text-[#EE3834]"
                  >
                    {error}
                  </div>
                )}

                <Button type="submit" disabled={loading} className="mt-2 w-full">
                  {loading ? "AUTHENTICATING..." : "SIGN IN"}
                </Button>
              </form>
            </CardContent>
          </Card>

          <Card className="bg-[#0D0D0D] text-white border-[#242424] md:col-span-5">
            <CardHeader>
              <BracketLabel variant="comment" className="text-[#6795FF]">
                DEMO ACCOUNTS
              </BracketLabel>
              <CardTitle className="text-xl">SEEDED ROLES</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-3">
              <p className="font-mono text-[11px] text-white/65">
                Password for all seeded accounts: <span className="text-white">Campus@2026</span>
              </p>
              {DEMO_ACCOUNTS.map((acc) => (
                <button
                  key={acc.email}
                  type="button"
                  onClick={() => {
                    setEmail(acc.email);
                    setPassword("Campus@2026");
                  }}
                  className="flex flex-col items-start border border-white/15 bg-white/5 p-3 text-left transition-colors hover:border-[#EE3834]"
                >
                  <span className="font-mono text-[10px] font-bold text-[#EE3834]">
                    [{acc.role}]
                  </span>
                  <span className="font-mono text-xs text-white">{acc.email}</span>
                  <span className="mt-0.5 text-[11px] text-white/60">{acc.label}</span>
                </button>
              ))}
            </CardContent>
          </Card>
        </div>
      </SectionSurface>

      <Footer />
    </div>
  );
}
