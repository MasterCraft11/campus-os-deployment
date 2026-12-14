import { NextRequest, NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/modules/auth/rbac";

const CreateUserSchema = z.object({
  name: z.string().min(2).max(100),
  email: z.string().email(),
  password: z.string().min(6).max(100),
  role: z.enum(["STUDENT", "FACULTY", "ADMIN"]),
  identifier: z.string().min(2).max(40),
});

const DeleteUserSchema = z.object({
  id: z.string().min(1),
});

export async function GET() {
  const guard = await requireRole(["ADMIN"]);
  if (!guard.ok) return guard.response;

  const users = await prisma.user.findMany({
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      identifier: true,
      createdAt: true,
    },
    orderBy: [{ role: "asc" }, { identifier: "asc" }],
  });

  return NextResponse.json({ users });
}

export async function POST(req: NextRequest) {
  const guard = await requireRole(["ADMIN"]);
  if (!guard.ok) return guard.response;

  const body = await req.json().catch(() => null);
  const parsed = CreateUserSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid user payload", issues: parsed.error.issues },
      { status: 400 }
    );
  }

  const email = parsed.data.email.trim().toLowerCase();
  const identifier = parsed.data.identifier.trim().toUpperCase();

  const existing = await prisma.user.findFirst({
    where: { OR: [{ email }, { identifier }] },
  });
  if (existing) {
    return NextResponse.json(
      { error: "User with this email or identifier already exists" },
      { status: 409 }
    );
  }

  const passwordHash = await bcrypt.hash(parsed.data.password, 10);

  const created = await prisma.user.create({
    data: {
      name: parsed.data.name.trim(),
      email,
      passwordHash,
      role: parsed.data.role,
      identifier,
    },
    select: {
      id: true,
      name: true,
      email: true,
      role: true,
      identifier: true,
      createdAt: true,
    },
  });

  return NextResponse.json({ user: created }, { status: 201 });
}

export async function DELETE(req: NextRequest) {
  const guard = await requireRole(["ADMIN"]);
  if (!guard.ok) return guard.response;

  const body = await req.json().catch(() => null);
  const parsed = DeleteUserSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid user id" }, { status: 400 });
  }

  if (parsed.data.id === guard.user.id) {
    return NextResponse.json(
      { error: "Cannot delete your own admin account" },
      { status: 400 }
    );
  }

  await prisma.user.delete({ where: { id: parsed.data.id } });
  return NextResponse.json({ deleted: true });
}
