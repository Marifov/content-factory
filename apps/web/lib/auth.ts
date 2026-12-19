/** Session token derived from the admin password (works in Edge and Node). */
export async function sessionToken(password: string) {
  const data = new TextEncoder().encode(`cf-session:${password}`);
  const hash = await crypto.subtle.digest("SHA-256", data);
  return Array.from(new Uint8Array(hash)).map((b) => b.toString(16).padStart(2, "0")).join("");
}
