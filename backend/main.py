import logging
import os
from contextlib import asynccontextmanager
from typing import AsyncGenerator, Literal

from fastapi import Depends, FastAPI, HTTPException, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from httpx import HTTPError
from postgrest.exceptions import APIError
from pydantic import BaseModel

from backend.config import CORS_ORIGINS, create_supabase_client
from backend.auth import get_current_user
from backend.routers.ai import router as ai_router
from backend.routers.ml import router as ml_router
from services.ml_service import MLError, MLPredictionService
from backend.routers.operations import router as operations_router
from backend.routers.repairs import router as repairs_router

logger = logging.getLogger(__name__)


class HealthResponse(BaseModel):
    status: Literal["ok"]


class DeploymentStatusResponse(HealthResponse):
    revision: str | None = None
    gemini_model: str


@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncGenerator[None, None]:
    app.state.supabase = create_supabase_client()
    app.state.ml_service = MLPredictionService()
    logger.info(
        "Gemini configuration: model=%s key_configured=%s revision=%s",
        os.getenv("GEMINI_MODEL") or "gemini-3.5-flash-lite",
        bool(os.getenv("GEMINI_API_KEY", "").strip()),
        os.getenv("RENDER_GIT_COMMIT", "local")[:12],
    )
    yield


app = FastAPI(
    title="TechCare API",
    lifespan=lifespan,
)
auth_required = [Depends(get_current_user)]
app.include_router(ai_router, dependencies=auth_required)
app.include_router(ml_router, dependencies=auth_required)
app.include_router(repairs_router, dependencies=auth_required)
app.include_router(operations_router, dependencies=auth_required)

app.add_middleware(
    CORSMiddleware,
    allow_origins=list(CORS_ORIGINS),
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.exception_handler(MLError)
async def ml_exception_handler(request: Request, exc: MLError) -> JSONResponse:
    return JSONResponse(status_code=exc.status, content={"error": {"code": exc.code, "message": str(exc)}})


@app.exception_handler(RequestValidationError)
async def validation_exception_handler(
    request: Request, exc: RequestValidationError
) -> JSONResponse:
    logger.debug("Request validation failed for %s", request.url.path)
    details = [
        {
            "location": list(error["loc"]),
            "message": error["msg"],
            "type": error["type"],
        }
        for error in exc.errors()
    ]
    return JSONResponse(
        status_code=422,
        content={
            "error": {
                "code": "validation_error",
                "message": "Request validation failed.",
                "details": details,
            }
        },
    )


@app.exception_handler(APIError)
async def database_exception_handler(
    request: Request, exc: APIError
) -> JSONResponse:
    logger.error(
        "Supabase database operation failed for %s: %s",
        request.url.path,
        exc,
    )
    return JSONResponse(
        status_code=500,
        content={
            "error": {
                "code": "database_error",
                "message": "A database operation failed.",
            }
        },
    )


@app.exception_handler(HTTPError)
async def database_connection_exception_handler(
    request: Request, exc: HTTPError
) -> JSONResponse:
    logger.error("Supabase connection failed for %s: %s", request.url.path, exc)
    return JSONResponse(
        status_code=503,
        content={
            "error": {
                "code": "database_unavailable",
                "message": "The database service is unavailable.",
            }
        },
    )


@app.exception_handler(RuntimeError)
async def workflow_exception_handler(
    request: Request, exc: RuntimeError
) -> JSONResponse:
    logger.error(
        "Workflow operation failed for %s: %s",
        request.url.path,
        exc,
        exc_info=(type(exc), exc, exc.__traceback__),
    )
    return JSONResponse(
        status_code=500,
        content={
            "error": {
                "code": "operation_failed",
                "message": (
                    "The operation could not be completed. Refresh the records "
                    "before retrying; part of the change may already have been saved."
                ),
            }
        },
    )


@app.exception_handler(HTTPException)
async def http_exception_handler(
    request: Request, exc: HTTPException
) -> JSONResponse:
    logger.debug("HTTP error for %s: %s", request.url.path, exc.status_code)
    message = (
        exc.detail
        if isinstance(exc.detail, str)
        else "The request could not be completed."
    )
    return JSONResponse(
        status_code=exc.status_code,
        content={
            "error": {
                "code": "http_error",
                "message": message,
            }
        },
        headers=exc.headers,
    )


@app.get("/health", response_model=HealthResponse)
async def health() -> HealthResponse:
    return HealthResponse(status="ok")


@app.get("/status", response_model=DeploymentStatusResponse, include_in_schema=False)
async def status_check() -> DeploymentStatusResponse:
    return DeploymentStatusResponse(
        status="ok",
        revision=os.getenv("RENDER_GIT_COMMIT") or None,
        gemini_model=os.getenv("GEMINI_MODEL") or "gemini-3.5-flash-lite",
    )
