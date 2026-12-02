export function normalizeGoogleProfile(result) {
  const user = result?.user;
  if (!result?.credential?.idToken || !user?.uid) throw new Error("Google identity is incomplete.");
  return {
    id: String(user.uid).slice(0, 256),
    name: typeof user.displayName === "string" ? user.displayName.slice(0, 160) : "",
    email: typeof user.email === "string" ? user.email.slice(0, 254) : "",
    imageUrl: typeof user.photoURL === "string" && /^https:\/\//i.test(user.photoURL) ? user.photoURL : null,
    connectedAt: new Date().toISOString()
  };
}
