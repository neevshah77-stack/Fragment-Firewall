import { NextResponse } from "next/server";
import { listRecipientsWithStats } from "@/lib/firewall/repository";

export async function GET() {
  try {
    const recipients = await listRecipientsWithStats();
    return NextResponse.json({ recipients });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to load recipients" },
      { status: 500 }
    );
  }
}
