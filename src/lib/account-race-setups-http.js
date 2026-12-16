import { getServerSession } from "next-auth/next";
import { NextResponse } from "next/server";
import { authOptions } from "@/lib/auth-options";

export async function getRaceSetupAccountEmail() {
  const session = await getServerSession(authOptions);
  const email = session?.user?.email;
  return typeof email === "string" && email.trim() ? email.trim().toLowerCase() : null;
}

export function raceSetupUnauthorizedResponse() {
  return NextResponse.json({ error: "Accedi per usare i tuoi setup gara." }, { status: 401 });
}

export function raceSetupApiError(error) {
  const status = Number(error?.status) || 500;
  const isExpected = status < 500;
  if (!isExpected) console.error("Saved race setup request failed", error);
  return NextResponse.json(
    {
      error: isExpected ? error.message : "Impossibile completare l'operazione sul setup gara.",
      code: error?.code,
    },
    { status }
  );
}

export async function readRaceSetupJsonBody(request) {
  try {
    return await request.json();
  } catch {
    throw Object.assign(new Error("Richiesta non valida."), { status: 400, code: "RACE_SETUP_INVALID_JSON" });
  }
}