import { AI_PROVIDERS } from "@/shared/constants/providers";

export function usesAwsCredentialForm(provider) {
  return AI_PROVIDERS[provider]?.credentialForm === "aws";
}

export function toProviderConnectionResponse(connection) {
  const { apiKey, accessToken, refreshToken, idToken, ...safe } = connection;

  if (!connection.providerSpecificData) {
    return safe;
  }

  // Credentials that live inside providerSpecificData must never reach the client.
  const { sessionToken, opendesignControlKey, dpopJwk, ...providerSpecificData } = connection.providerSpecificData;
  if (!usesAwsCredentialForm(connection.provider) && opendesignControlKey === undefined && dpopJwk === undefined) {
    return safe;
  }

  return { ...safe, providerSpecificData };
}

// Only plain API keys may be revealed or partially shown. Web-session cookies
// (gemini-web __Secure-1PSID, chatgpt-web, ...), OAuth/access tokens and leases
// are account takeovers, not keys.
export const REVEALABLE_AUTH_TYPES = new Set(["apikey", "api_key"]);

export function maskConnectionApiKey(connection) {
  const key = connection?.apiKey;
  if (!key) return null;
  if (!REVEALABLE_AUTH_TYPES.has(connection.authType) || key.length < 16) return "****";
  return `${key.slice(0, 4)}${"*".repeat(Math.min(key.length - 8, 20))}${key.slice(-4)}`;
}
