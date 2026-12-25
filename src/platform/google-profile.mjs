export function normalizeGoogleProfile(result) {
  const user = result?.user;
  if (!result?.credential?.idToken || !user?.uid) {
    const error = new Error("Google identity is incomplete. Check the Android OAuth client and signing certificate.");
    error.code = "GOOGLE_IDENTITY_INCOMPLETE";
    throw error;
  }
  return {
    id: String(user.uid).slice(0, 256),
    name: typeof user.displayName === "string" ? user.displayName.slice(0, 160) : "",
    email: typeof user.email === "string" ? user.email.slice(0, 254) : "",
    imageUrl: typeof user.photoURL === "string" && /^https:\/\//i.test(user.photoURL) ? user.photoURL : null,
    connectedAt: new Date().toISOString()
  };
}
