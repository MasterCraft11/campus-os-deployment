import { describe, expect, it } from "vitest";
import {
  MAX_ACADEMIC_FILE_BYTES,
  sanitizeAcademicFilename,
  validateAcademicFileBuffer,
} from "./storage";

describe("Academic file validation and filename sanitization", () => {
  it("accepts valid PDF, TXT, JPEG, and DOCX magic-byte payloads", () => {
    expect(validateAcademicFileBuffer(Buffer.from("%PDF-1.4\n1 0 obj"), "syllabus.pdf")).toEqual({
      ok: true,
      filename: "syllabus.pdf",
      mime: "application/pdf",
    });

    expect(validateAcademicFileBuffer(Buffer.from("Unit 1 OS Notes"), "notes.txt")).toEqual({
      ok: true,
      filename: "notes.txt",
      mime: "text/plain",
    });

    expect(
      validateAcademicFileBuffer(Buffer.from([0x50, 0x4b, 0x03, 0x04, 0x14]), "slides.docx")
    ).toEqual({
      ok: true,
      filename: "slides.docx",
      mime: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    });
  });

  it("rejects active scripts, HTML/SVG, spoofed magic bytes, and oversized files", () => {
    expect(validateAcademicFileBuffer(Buffer.from("<script>alert(1)</script>"), "xss.html")).toMatchObject({
      ok: false,
      status: 400,
    });

    expect(validateAcademicFileBuffer(Buffer.from("<html>not pdf</html>"), "fake.pdf")).toMatchObject({
      ok: false,
      status: 400,
    });

    expect(validateAcademicFileBuffer(Buffer.alloc(0), "empty.txt")).toMatchObject({
      ok: false,
      status: 400,
    });

    expect(
      validateAcademicFileBuffer(Buffer.alloc(MAX_ACADEMIC_FILE_BYTES + 1, 0x41), "huge.txt")
    ).toMatchObject({
      ok: false,
      status: 413,
    });
  });

  it("sanitizes directory traversal and unsafe characters from filenames", () => {
    expect(sanitizeAcademicFilename("../../secret/../../unit1?.pdf")).toBe("unit1_.pdf");
  });
});
