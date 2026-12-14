"use client";

import React from "react";
import Link from "next/link";
import { signOut } from "next-auth/react";
import { LogOut } from "lucide-react";
import { CampusCrest } from "@/components/brand/CampusCrest";
import { BracketLabel } from "@/components/brand/BracketLabel";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

interface DashboardShellProps {
  role: "STUDENT" | "FACULTY" | "ADMIN";
  userName: string;
  identifier: string;
  children: React.ReactNode;
}

export function DashboardShell({
  role,
  userName,
  identifier,
  children,
}: DashboardShellProps) {
  return (
    <div className="min-h-screen bg-dot-grid-light text-[#0D0D0D]">
      <header className="sticky top-0 z-30 border-b border-black/15 bg-[#FDFDFD]/95 px-6 py-4 backdrop-blur-sm md:px-10">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <Link href="/" className="focus-visible:outline-none">
              <CampusCrest variant="light" />
            </Link>
            <div className="flex flex-col">
              <BracketLabel variant="bracket" className="text-[#3051A1]">
                {role} PORTAL // {identifier}
              </BracketLabel>
              <span className="font-display text-lg font-bold uppercase tracking-wide">
                {userName}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <Badge variant={role === "ADMIN" ? "red" : role === "FACULTY" ? "blue" : "default"}>
              {role}
            </Badge>
            <Button
              variant="outline"
              size="sm"
              onClick={() => signOut({ callbackUrl: "/login" })}
            >
              <LogOut className="size-3.5" />
              SIGN OUT
            </Button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-6 py-8 md:px-10">{children}</main>
    </div>
  );
}
