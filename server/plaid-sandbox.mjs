// SERVER ONLY. Do not import in the React Native client or expose secrets in EXPO_PUBLIC variables.
// Sandbox-only transport; not an authenticated HTTP handler or a complete banking integration.
// Caller must verify the owner, store access tokens server-side, and atomically apply sync pages
// (including modifications/removals and pagination-restart handling) before advancing the cursor.
export function createPlaidSandboxClient({clientId, secret, fetchImpl = globalThis.fetch}) {
  if (!clientId || !secret || typeof fetchImpl !== "function") throw new Error("Sandbox configuration required");
  const base = "https://sandbox.plaid.com";
  async function request(path, payload) {
    const response = await fetchImpl(base + path, {
      method: "POST",
      headers: {"Content-Type":"application/json", "Plaid-Version":"2020-09-14"},
      body: JSON.stringify({...payload, client_id:clientId, secret})
    });
    if (!response.ok) throw new Error("Plaid sandbox request failed: " + response.status);
    return response.json();
  }
  return {
    async createLinkToken(userId) {
      if (typeof userId !== "string" || !userId.trim()) throw new Error("Authenticated owner required");
      return request("/link/token/create", {user:{client_user_id:userId},client_name:"Forsyth Business",products:["transactions"],country_codes:["CA"],language:"en",transactions:{days_requested:90}});
    },
    async exchangePublicToken(publicToken) {
      if (typeof publicToken !== "string" || !publicToken) throw new Error("Public token required");
      return request("/item/public_token/exchange", {public_token:publicToken});
    },
    async syncPage(accessToken, cursor) {
      if (typeof accessToken !== "string" || !accessToken) throw new Error("Access token required");
      return request("/transactions/sync", {access_token:accessToken,...(cursor ? {cursor}:{}),count:100});
    }
  };
}
