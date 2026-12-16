import { NextResponse } from "next/server";
import {
  getRaceSetupAccountEmail,
  raceSetupApiError,
  raceSetupUnauthorizedResponse,
  readRaceSetupJsonBody,
} from "@/lib/account-race-setups-http";
import {
  createSavedRaceSetup,
  deleteRaceSetupFolder,
  listSavedRaceSetups,
} from "@/lib/server-race-setups";

export const dynamic = "force-dynamic";

export async function GET(_request, { params }) {
  const email = await getRaceSetupAccountEmail();
  if (!email) return raceSetupUnauthorizedResponse();
  const { folderId } = await params;

  try {
    return NextResponse.json({ setups: await listSavedRaceSetups(email, folderId) }, {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    return raceSetupApiError(error);
  }
}

export async function POST(request, { params }) {
  const email = await getRaceSetupAccountEmail();
  if (!email) return raceSetupUnauthorizedResponse();
  const { folderId } = await params;

  try {
    const body = await readRaceSetupJsonBody(request);
    const setup = await createSavedRaceSetup(email, folderId, body);
    return NextResponse.json({ setup }, { status: 201 });
  } catch (error) {
    return raceSetupApiError(error);
  }
}

export async function DELETE(_request, { params }) {
  const email = await getRaceSetupAccountEmail();
  if (!email) return raceSetupUnauthorizedResponse();
  const { folderId } = await params;

  try {
    await deleteRaceSetupFolder(email, folderId);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return raceSetupApiError(error);
  }
}