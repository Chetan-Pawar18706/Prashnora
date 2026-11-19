export function notFoundHandler(req, res) {
  res.status(404).json({ message: `Route ${req.originalUrl} not found.` });
}

export function errorHandler(error, req, res, next) {
  console.error(error);
  const status =
    error.statusCode ||
    (error.type === 'entity.too.large'
      ? 413
      : error.name === 'ValidationError' || error.name === 'CastError'
        ? 400
        : error.code === 11000
          ? 409
          : 500);
  res.status(status).json({
    message:
      status === 413
        ? 'The request is too large. Use a smaller question image (under 3 MB).'
        : status === 500
          ? 'Server error.'
          : error.message || 'Invalid request.'
  });
}
