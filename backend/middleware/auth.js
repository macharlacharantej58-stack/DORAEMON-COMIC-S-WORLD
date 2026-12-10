import jwt from "jsonwebtoken";
import { env } from "../config/env.js";
import { User } from "../models/index.js";

export function signToken(user) {
  return jwt.sign({ sub: user._id.toString(), role: user.role }, env.jwtSecret, {
    expiresIn: env.jwtExpiresIn,
    issuer: "doraemon-comic-world",
    audience: "doraemon-client",
  });
}

export async function requireAuth(req, res, next) {
  let payload;
  try {
    const header = req.headers.authorization;
    if (!header?.startsWith("Bearer ")) return res.status(401).json({ message: "Authentication required" });
    payload = jwt.verify(header.slice(7), env.jwtSecret, {
      issuer: "doraemon-comic-world",
      audience: "doraemon-client",
    });
  } catch {
    return res.status(401).json({ message: "Invalid or expired session" });
  }
  if (typeof payload?.sub !== "string") return res.status(401).json({ message: "Invalid or expired session" });
  try {
    const user = await User.findById(payload.sub);
    if (!user || !user.isActive) return res.status(401).json({ message: "Account is unavailable" });
    req.user = user;
    return next();
  } catch (error) {
    return next(error);
  }
}

export function requireRole(role) {
  return (req, res, next) => {
    if (req.user?.role !== role) return res.status(403).json({ message: "Insufficient permissions" });
    next();
  };
}

export function requireAccess(req, res, next) {
  if (!req.user.accessPaid) return res.status(402).json({ message: "Platform access payment required", code: "ACCESS_PAYMENT_REQUIRED" });
  next();
}

