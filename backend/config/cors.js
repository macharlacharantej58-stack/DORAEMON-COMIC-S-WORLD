import cors from "cors";

export function createCorsMiddleware(clientUrl) {
  const origins = [...new Set(clientUrl.split(",").map((origin) => origin.trim()).filter(Boolean))];
  if (!origins.length) throw new Error("CLIENT_URL must contain at least one origin.");
  return cors({ origin: origins, credentials: true });
}
