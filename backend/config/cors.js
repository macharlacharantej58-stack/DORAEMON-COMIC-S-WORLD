import cors from "cors";

export function createCorsMiddleware(clientUrl) {
  const origins = [...new Set(clientUrl.split(",").map((origin) => origin.trim()).filter(Boolean))];
  if (!origins.length) throw new Error("CLIENT_URL must contain at least one origin.");
  const vercelDeploymentOrigin = /^https:\/\/doraemon-comic-world-[a-z0-9]+-macharlacharantej58-3041\.vercel\.app$/;
  return cors({ origin: [...origins, vercelDeploymentOrigin], credentials: true });
}
