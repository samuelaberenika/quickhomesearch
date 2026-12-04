import { createHmac, timingSafeEqual } from "node:crypto";

export const COOKIE = "qhs_session";

function secret(): string {
  return process.env.AUTH_SECRET || process.env.APP_PASSCODE || "dev-only";
}

export function issueToken(): string {
  const payload = "ok";
  return `${payload}.${createHmac("sha256", secret()).update(payload).digest("hex")}`;
}

export function tokenIsValid(value?: string): boolean {
  if (!process.env.APP_PASSCODE) return true; // open when unset — README says to set it
  if (!value) return false;
  const expected = Buffer.from(issueToken());
  const actual = Buffer.from(value);
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

export function passcodeIsCorrect(input: string): boolean {
  const expected = process.env.APP_PASSCODE;
  if (!expected) return true;
  const a = Buffer.from(input);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}
