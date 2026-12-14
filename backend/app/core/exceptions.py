"""Domain exceptions and the handlers that render them as the response envelope."""

from typing import Any

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from sqlalchemy.exc import OperationalError as SQLAlchemyOperationalError
from sqlalchemy.exc import TimeoutError as SQLAlchemyTimeoutError
from starlette.exceptions import HTTPException as StarletteHTTPException

from app.core.logging import get_logger
from app.core.responses import error, fail
from app.core.status_codes import StatusCode

logger = get_logger(__name__)


class AppError(Exception):
    """Base class for expected, user-facing failures."""

    status_code: int = StatusCode.BAD_REQUEST
    message: str = "Request could not be processed."

    def __init__(
        self,
        message: str | None = None,
        data: Any = None,
        status_code: int | None = None,
    ):
        self.message = message or self.message
        self.data = data
        if status_code is not None:
            self.status_code = status_code
        super().__init__(self.message)


class NotFoundError(AppError):
    status_code = StatusCode.NOT_FOUND
    message = "Record not found."


class ValidationError(AppError):
    status_code = StatusCode.BAD_REQUEST
    message = "Validation failed."


class UnauthorizedError(AppError):
    status_code = StatusCode.UNAUTHORIZED
    message = "Unauthorized."


class ForbiddenError(AppError):
    status_code = StatusCode.FORBIDDEN
    message = "You do not have permission to perform this action."


class ConflictError(AppError):
    status_code = StatusCode.CONFLICT
    message = "Record already exists."


class UpstreamError(AppError):
    status_code = StatusCode.BAD_GATEWAY
    message = "Upstream service is unavailable."


#: Prefixes pydantic puts before a validator's own message ("Value error, Trade licence
#: number format is not valid."); the user sees only the message.
_PYDANTIC_PREFIXES = ("Value error, ", "Assertion failed, ")


def _readable(message: str) -> str:
    for prefix in _PYDANTIC_PREFIXES:
        if message.startswith(prefix):
            return message[len(prefix):]
    return message


#: Field names whose screen label differs from the plain field name.
_LABELS = {
    "endpoint_url": "End-point path",
    "rate_limit_per_minute": "Calls per minute",
    "quota_per_day": "Calls per day",
}


def _label(loc: tuple | list) -> str:
    """``("body", "role_name")`` -> ``"Role name"``."""
    names = [p for p in loc if isinstance(p, str) and p != "body"]
    if not names:
        return "This field"
    if names[-1] in _LABELS:
        return _LABELS[names[-1]]
    text = names[-1].replace("_", " ").strip()
    for suffix in (" id", " no"):
        if text.endswith(suffix) and text != suffix.strip():
            text = text[: -len(suffix)] + {" id": "", " no": " number"}[suffix]
    return text[:1].upper() + text[1:]


def _friendly(err: dict) -> str:
    """Pydantic's built-in messages ("String should have at least 2 characters")
    name no field; say which field and what to enter instead."""
    kind = err.get("type", "")
    ctx = err.get("ctx") or {}
    label = _label(err.get("loc", ()))
    blank = isinstance(err.get("input"), str) and not err["input"].strip()
    if kind == "missing" or (kind == "string_too_short" and blank):
        return f"{label} is required."
    if kind == "string_too_short":
        return f"{label} must be at least {ctx.get('min_length')} characters."
    if kind == "string_too_long":
        return f"{label} must be at most {ctx.get('max_length')} characters."
    if kind == "greater_than_equal":
        return f"{label} must be {ctx.get('ge')} or more."
    if kind == "greater_than":
        return f"{label} must be more than {ctx.get('gt')}."
    if kind == "less_than_equal":
        return f"{label} must be {ctx.get('le')} or less."
    if kind in ("int_parsing", "int_type", "int_from_float"):
        return f"{label} must be a whole number."
    return _readable(err.get("msg", ""))


def register_exception_handlers(app: FastAPI) -> None:
    @app.exception_handler(AppError)
    async def _app_error(_: Request, exc: AppError):
        return fail(exc.message, code=exc.status_code, data=exc.data)

    @app.exception_handler(RequestValidationError)
    async def _validation(_: Request, exc: RequestValidationError):
        details = [
            {
                "field": ".".join(str(p) for p in err.get("loc", []) if p != "body"),
                "message": _friendly(err),
            }
            for err in exc.errors()
        ]
        first = details[0]["message"] if details else "Invalid request payload."
        return error(first, errors=details, code=StatusCode.BAD_REQUEST)

    @app.exception_handler(StarletteHTTPException)
    async def _http(_: Request, exc: StarletteHTTPException):
        return fail(str(exc.detail), code=exc.status_code)

    @app.exception_handler(SQLAlchemyOperationalError)
    @app.exception_handler(SQLAlchemyTimeoutError)
    async def _database_unavailable(request: Request, exc: Exception):
        # Connection refused, pool exhausted, server restarting: tell the
        # client to retry rather than reporting a bug.
        logger.error(
            "Database unavailable on %s %s: %s",
            request.method,
            request.url.path,
            exc.__class__.__name__,
        )
        return error(
            "The service is temporarily unavailable, please try again shortly.",
            code=StatusCode.SERVICE_UNAVAILABLE,
        )

    @app.exception_handler(Exception)
    async def _unhandled(request: Request, exc: Exception):
        logger.exception("Unhandled error on %s %s", request.method, request.url.path)
        return error("Internal server error.", code=StatusCode.INTERNAL_SERVER_ERROR)
