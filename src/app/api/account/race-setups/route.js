import { NextResponse } from "next/server";
import {
  getRaceSetupAccountEmail,
  raceSetupApiError,
  raceSetupUnauthorizedResponse,
  readRaceSetupJsonBody,
} from "@/lib/account-race-setups-http";
import { createRaceSetupFolder, listRaceSetupFolders } from "@/lib/server-race-setups";

export const dynamic = "force-dynamic";

export async function GET() {
  const email = await getRaceSetupAccountEmail();
  if (!email) return raceSetupUnauthorizedResponse();

  try {
    return NextResponse.json({ folders: await listRaceSetupFolders(email) }, {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    return raceSetupApiError(error);
  }
}

export async function POST(request) {
  const email = await getRaceSetupAccountEmail();
  if (!email) return raceSetupUnauthorizedResponse();

  try {
    const body = await readRaceSetupJsonBody(request);
    const folder = await createRaceSetupFolder(email, body.name);
    return NextResponse.json({ folder }, { status: 201 });
  } catch (error) {
    return raceSetupApiError(error);
  }
}