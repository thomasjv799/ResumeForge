class AppError(Exception):
    """A failure we expected. The message is written for the person using the app."""

    status = 400

    def __init__(self, message: str, **extra):
        super().__init__(message)
        self.message, self.extra = message, extra


class NotFound(AppError):
    status = 404


class Conflict(AppError):
    status = 409


class Invalid(AppError):
    status = 422


class LimitReached(AppError):
    status = 429


class Unavailable(AppError):
    status = 503
