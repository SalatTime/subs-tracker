export function normalizeGoogleProfile(result) {
  const profile = result?.profile;
  if (!result?.idToken || !profile?.id) {
    throw new Error("Google identity is incomplete.");
  }
  return {
    id: String(profile.id).slice(0, 256),
    name: typeof profile.name === "string" ? profile.name.slice(0, 160) : "",
    email: typeof profile.email === "string" ? profile.email.slice(0, 254) : "",
    imageUrl: typeof profile.imageUrl === "string" && /^https:\/\//i.test(profile.imageUrl)
      ? profile.imageUrl
      : null,
    connectedAt: new Date().toISOString()
  };
}
