/** Resolve only relative, same-origin app destinations. */
export function oauthCallbackDestination(
  next: string | null,
  origin: string
): URL {
  const fallback = new URL("/", origin);
  if (next === null || !next.startsWith("/") || next.startsWith("//")) {
    return fallback;
  }

  try {
    const destination = new URL(next, origin);
    return destination.origin === fallback.origin ? destination : fallback;
  } catch {
    return fallback;
  }
}
