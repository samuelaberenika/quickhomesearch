"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { COOKIE, issueToken, passcodeIsCorrect } from "../lib/auth";

export async function signIn(formData: FormData) {
  const supplied = String(formData.get("passcode") ?? "");
  if (!passcodeIsCorrect(supplied)) {
    redirect("/?wrong=1");
  }
  const jar = await cookies();
  jar.set(COOKIE, issueToken(), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 30,
  });
  redirect("/");
}
