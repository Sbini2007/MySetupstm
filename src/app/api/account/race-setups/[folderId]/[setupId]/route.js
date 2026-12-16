import { NextResponse } from "next/server";
import {
  getRaceSetupAccountEmail,
  raceSetupApiError,
  raceSetupUnauthorizedResponse,
  readRaceSetupJsonBody,
} from "@/lib/account-race-setups-http";
import { deleteSavedRaceSetup, updateSavedRaceSetup } from "@/lib/server-race-setups";

export const dynamic = "force-dynamic";

export async function PATCH(request, { params }) {
  const email = await getRaceSetupAccountEmail();
  if (!email) return raceSetupUnauthorizedResponse();
  const { folderId, setupId } = await params;

  try {
    const body = await readRaceSetupJsonBody(request);
    const setup = await updateSavedRaceSetup(email, folderId, setupId, body);
    return NextResponse.json({ setup }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return raceSetupApiError(error);
  }
}

export async function DELETE(_request, { params }) {
  const email = await getRaceSetupAccountEmail();
  if (!email) return raceSetupUnauthorizedResponse();
  const { folderId, setupId } = await params;

  try {
    await deleteSavedRaceSetup(email, folderId, setupId);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return raceSetupApiError(error);
  }
}