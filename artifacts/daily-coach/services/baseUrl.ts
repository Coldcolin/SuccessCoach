function stripTrailingSlash(url: string): string {
  return url.endsWith("/") ? url.slice(0, -1) : url;
}

export function getBaseUrl(): string {
  const explicit = process.env.EXPO_PUBLIC_API_URL;
  if (explicit && explicit.length > 0) {
    return stripTrailingSlash(explicit);
  }

  const domain = process.env.EXPO_PUBLIC_DOMAIN;
  if (domain && domain.length > 0 && domain !== "undefined") {
    return `https://${domain}`;
  }

  throw new Error(
    "API base URL is not configured. Set EXPO_PUBLIC_API_URL (e.g. http://192.168.1.10:8080) or EXPO_PUBLIC_DOMAIN before starting Expo.",
  );
}
