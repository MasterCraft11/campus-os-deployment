import { PrismaClient, Role, AttendanceStatus, SubmissionStatus } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

async function main() {
  console.log("Seeding CampusOS database...");

  // Clear existing data in dependency order for idempotent re-seeding
  await prisma.attendanceCandidate.deleteMany();
  await prisma.attendanceCapture.deleteMany();
  await prisma.attendanceAuditLog.deleteMany();
  await prisma.attendanceSession.deleteMany();
  await prisma.faceProfile.deleteMany();
  await prisma.codingSubmission.deleteMany();
  await prisma.codingAssignmentConfig.deleteMany();
  await prisma.courseNote.deleteMany();
  await prisma.announcement.deleteMany();
  await prisma.exam.deleteMany();
  await prisma.assignmentSubmission.deleteMany();
  await prisma.assignment.deleteMany();
  await prisma.attendanceRecord.deleteMany();
  await prisma.enrollment.deleteMany();
  await prisma.course.deleteMany();
  await prisma.user.deleteMany();

  const demoPasswordHash = await bcrypt.hash("Campus@2026", 10);

  // 1. Seed 1 Admin
  const admin = await prisma.user.create({
    data: {
      name: "Dr. R. Nair",
      email: "admin@campusos.edu",
      passwordHash: demoPasswordHash,
      role: Role.ADMIN,
      identifier: "ADM001",
    },
  });

  // 2. Seed 2 Faculty
  const faculty1 = await prisma.user.create({
    data: {
      name: "Prof. Ananya Sharma",
      email: "faculty1@campusos.edu",
      passwordHash: demoPasswordHash,
      role: Role.FACULTY,
      identifier: "FAC001",
    },
  });

  const faculty2 = await prisma.user.create({
    data: {
      name: "Prof. Vikram Rao",
      email: "faculty2@campusos.edu",
      passwordHash: demoPasswordHash,
      role: Role.FACULTY,
      identifier: "FAC002",
    },
  });

  // 3. Seed 10 Students
  const studentNames = [
    "Aarav Kulkarni",
    "Diya Menon",
    "Rohan Deshmukh",
    "Meera Krishnan",
    "Kabir Verma",
    "Sneha Iyer",
    "Arjun Patel",
    "Nisha Gupta",
    "Siddharth Joshi",
    "Tanvi Hegde",
  ];

  const students = await Promise.all(
    studentNames.map((name, idx) => {
      const num = String(idx + 1).padStart(2, "0");
      return prisma.user.create({
        data: {
          name,
          email: `student${idx + 1}@campusos.edu`,
          passwordHash: demoPasswordHash,
          role: Role.STUDENT,
          identifier: `1CS240${num}`,
        },
      });
    })
  );

  // 4. Seed 4 5th-Semester CSE Courses
  const courses = await Promise.all([
    prisma.course.create({
      data: { code: "CS501", name: "Operating Systems", semester: 5, facultyId: faculty1.id },
    }),
    prisma.course.create({
      data: { code: "CS502", name: "Computer Networks", semester: 5, facultyId: faculty1.id },
    }),
    prisma.course.create({
      data: { code: "CS503", name: "Database Management Systems", semester: 5, facultyId: faculty2.id },
    }),
    prisma.course.create({
      data: { code: "CS504", name: "Theory of Computation", semester: 5, facultyId: faculty2.id },
    }),
  ]);

  // 5. Enrol all 10 students in all 4 courses
  for (const student of students) {
    for (const course of courses) {
      await prisma.enrollment.create({
        data: { studentId: student.id, courseId: course.id },
      });
    }
  }

  // 6. Seed 10 days of Attendance per course
  // Student 1 gets intentional <75% attendance in CS501 (6/10 = 60%) & CS503 (7/10 = 70%)
  const now = new Date();
  for (const course of courses) {
    for (let day = 1; day <= 10; day++) {
      const date = new Date(now.getTime() - day * 24 * 60 * 60 * 1000);
      date.setHours(9, 0, 0, 0);

      for (let sIdx = 0; sIdx < students.length; sIdx++) {
        const student = students[sIdx];
        let isPresent = true;

        if (sIdx === 0 && course.code === "CS501") {
          isPresent = day <= 6; // 60% -> triggers Attention
        } else if (sIdx === 0 && course.code === "CS503") {
          isPresent = day <= 7; // 70% -> triggers Attention
        } else if ((sIdx + day) % 5 === 0) {
          isPresent = false; // 80% for others
        }

        await prisma.attendanceRecord.create({
          data: {
            studentId: student.id,
            courseId: course.id,
            date,
            status: isPresent ? AttendanceStatus.PRESENT : AttendanceStatus.ABSENT,
            markedById: course.facultyId,
          },
        });
      }
    }
  }

  // 7. Seed Assignments (due within 48h = High, and later = Upcoming)
  const in18Hours = new Date(now.getTime() + 18 * 60 * 60 * 1000);
  const in36Hours = new Date(now.getTime() + 36 * 60 * 60 * 1000);
  const in5Days = new Date(now.getTime() + 5 * 24 * 60 * 60 * 1000);
  const in10Days = new Date(now.getTime() + 10 * 24 * 60 * 60 * 1000);

  const assignments = await Promise.all([
    prisma.assignment.create({
      data: {
        courseId: courses[0].id,
        title: "CPU Scheduling Simulator (Lab 4)",
        description: "Implement Round Robin & SJF preemptive scheduler in C.",
        dueDate: in18Hours,
        createdById: faculty1.id,
      },
    }),
    prisma.assignment.create({
      data: {
        courseId: courses[1].id,
        title: "TCP Congestion Window Trace",
        description: "Analyze Wireshark capture for AIMD cwnd recovery.",
        dueDate: in36Hours,
        createdById: faculty1.id,
      },
    }),
    prisma.assignment.create({
      data: {
        courseId: courses[2].id,
        title: "BCNF Normalization & Indexing",
        description: "Decompose schema and benchmark B+Tree query plans.",
        dueDate: in5Days,
        createdById: faculty2.id,
      },
    }),
    prisma.assignment.create({
      data: {
        courseId: courses[3].id,
        title: "CFG to CNF Conversion Set",
        description: "Convert 5 context-free grammars into Chomsky Normal Form.",
        dueDate: in10Days,
        createdById: faculty2.id,
      },
    }),
  ]);

  for (const assignment of assignments) {
    for (const student of students) {
      await prisma.assignmentSubmission.create({
        data: {
          assignmentId: assignment.id,
          studentId: student.id,
          status: SubmissionStatus.PENDING,
        },
      });
    }
  }

  // 8. Seed Exams (within 7 days triggers Upcoming in Priority Engine)
  await Promise.all([
    prisma.exam.create({
      data: {
        courseId: courses[2].id,
        title: "DBMS Internal Assessment II",
        examDate: new Date(now.getTime() + 4 * 24 * 60 * 60 * 1000),
        venue: "CS Block — Hall 302",
      },
    }),
    prisma.exam.create({
      data: {
        courseId: courses[0].id,
        title: "OS Mid-Semester Practical",
        examDate: new Date(now.getTime() + 6 * 24 * 60 * 60 * 1000),
        venue: "Systems Lab 1",
      },
    }),
    prisma.exam.create({
      data: {
        courseId: courses[3].id,
        title: "TOC End-Sem Prep Quiz",
        examDate: new Date(now.getTime() + 14 * 24 * 60 * 60 * 1000),
        venue: "Room 204",
      },
    }),
  ]);

  // 9. Seed Announcements
  await Promise.all([
    prisma.announcement.create({
      data: {
        title: "5th Semester Internal Assessment Schedule",
        body: "All IA-II exams begin next week. Verify attendance eligibility (>=75%) before Friday.",
        authorId: admin.id,
      },
    }),
    prisma.announcement.create({
      data: {
        title: "OS Lab 4 Viva Slot Booking",
        body: "Submit your CPU scheduling simulator code prior to tomorrow's viva session.",
        courseId: courses[0].id,
        authorId: faculty1.id,
      },
    }),
    prisma.announcement.create({
      data: {
        title: "DBMS Reference Notes Uploaded",
        body: "Transaction isolation levels & 2PL slide deck added to unit 4 folder.",
        courseId: courses[2].id,
        authorId: faculty2.id,
      },
    }),
  ]);

  console.log("Seed complete: 1 Admin, 2 Faculty, 10 Students, 4 Courses.");
}

main()
  .catch((err) => {
    console.error("Seed error:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
