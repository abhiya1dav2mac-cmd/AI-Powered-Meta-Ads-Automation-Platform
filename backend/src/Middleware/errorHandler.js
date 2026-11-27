export function errorHandler(err, req, res, _next) {
  console.error('[Newton AI Error]:', err.message);
  res.status(err.status || 500).json({
    success: false,
    error: err.message || 'Internal Server Error',
  });
}
