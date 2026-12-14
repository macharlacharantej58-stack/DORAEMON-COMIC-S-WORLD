export function notFound(req, res) {
  res.status(404).json({ message: `Route ${req.method} ${req.originalUrl} was not found` });
}

export function errorHandler(error, req, res, next) {
  if (res.headersSent) return next(error);
  const status = error.status || (error.name === "ValidationError" ? 400 : 500);
  if (status >= 500) console.error(error);
  res.status(status).json({
    message: error.expose ? error.message : status >= 500 ? "An unexpected server error occurred" : error.message,
    ...(process.env.NODE_ENV !== "production" && status >= 500 ? { detail: error.message } : {}),
  });
}

