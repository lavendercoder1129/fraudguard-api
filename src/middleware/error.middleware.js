class ApiError extends Error {
  constructor(statusCode, message, details) {
    super(message);
    this.statusCode = statusCode;
    this.details = details;
  }
}

function notFoundHandler(req, res, next) {
  next(
    new ApiError(
      404,
      `Route ${req.method} ${req.originalUrl} not found`
    )
  );
}

function errorHandler(error, req, res, next) {
  if (res.headersSent) {
    return next(error);
  }

  let statusCode = error.statusCode || error.status || 500;
  let message = error.message || "Internal server error";
  let details = error.details;

  if (error.type === "entity.parse.failed") {
    statusCode = 400;
    message = "Malformed JSON request body";
    details = undefined;
  } else if (error.type === "entity.too.large") {
    statusCode = 413;
    message = "Request body is too large";
    details = undefined;
  } else if (
    error.name === "ValidationError" ||
    error.name === "CastError"
  ) {
    statusCode = 400;
    message = "Invalid transaction data";
    details = error.message;
  } else if (error.code === 11000) {
    statusCode = 409;
    message = "A record with this value already exists";
    details = undefined;
  }

  if (statusCode >= 500) {
    console.error("Unhandled API error:", error);
    statusCode = 500;
    message = "Internal server error";
    details = undefined;
  }

  const response = { success: false, message };

  if (details) {
    response.details = details;
  }

  return res.status(statusCode).json(response);
}

module.exports = { ApiError, notFoundHandler, errorHandler };
