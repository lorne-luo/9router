import { NextResponse } from "next/server";
import { getProviderConnectionById } from "@/models";
import { verifyDashboardPassword } from "@/lib/auth/dashboardSession";

const PASSWORD_HEADER = "x-9r-password";
// Only plain API keys may be revealed. Web-session cookies (gemini-web __Secure-1PSID,
// chatgpt-web, ...), OAuth/access tokens and leases are account takeovers, not keys.
const REVEALABLE_AUTH_TYPES = new Set(["apikey", "api_key"]);

function respond(body, status = 200) {
  return NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });
}

// GET /api/providers/[id]/key - Get the full API key for a connection.
// Requires the dashboard password on every call (a stolen session cookie alone is not enough);
// unlike /api/settings/database, the CLI token header is not accepted as a bypass.
export async function GET(request, { params }) {
  try {
    if (!(await verifyDashboardPassword(request.headers.get(PASSWORD_HEADER)))) {
      return respond({ error: "Invalid password" }, 401);
    }

    const { id } = await params;
    const connection = await getProviderConnectionById(id);

    if (!connection) {
      return respond({ error: "Connection not found" }, 404);
    }

    if (!REVEALABLE_AUTH_TYPES.has(connection.authType)) {
      return respond({ error: "Only API key connections can reveal their key" }, 400);
    }

    console.log(`[provider-key] revealed API key for connection ${id}`);
    return respond({ apiKey: connection.apiKey || "" });
  } catch (error) {
    console.log("Error fetching connection key:", error);
    return respond({ error: "Failed to fetch connection key" }, 500);
  }
}
