import logging
import os
from threading import Thread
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
from services.ai_service import AIConfigurationError, AIDiagnosisError, AIService
from backend.routers.operations import router as operations_router
from backend.routers.repairs import router as repairs_router

logger = logging.getLogger(__name__)


class HealthResponse(BaseModel):
    status: Literal["ok"]


class DeploymentStatusResponse(HealthResponse):
    revision: str | None = None
    gemini_model: str
    gemini_probe: Literal["checking", "ready", "failed", "not_run"]
    gemini_probe_error: str | None = None


class _SyntheticInventory:
    def list_all(self) -> list[dict[str, object]]:
        return []


def _probe_gemini(app: FastAPI) -> None:
    try:
        diagnosis = AIService(_SyntheticInventory()).diagnose(
            device_model="Synthetic smartphone",
            device_type="Smartphone",
            issue_description="Battery drains quickly while charging.",
        )
        if not diagnosis.likely_cause or not diagnosis.diagnostic_steps:
            raise ValueError("The structured diagnosis was incomplete")
        app.state.gemini_probe = "ready"
        app.state.gemini_probe_error = None
        logger.info("Gemini structured startup probe succeeded")
    except AIDiagnosisError as error:
        app.state.gemini_probe = "failed"
        app.state.gemini_probe_error = (
            f"provider_{error.provider_status}_{error.provider_reason or 'unspecified'}"
            if error.provider_status else f"diagnosis_{error.status}"
        )
        logger.warning("Gemini structured startup probe failed: %s", app.state.gemini_probe_error)
    except AIConfigurationError:
        app.state.gemini_probe = "failed"
        app.state.gemini_probe_error = "missing_key"
        logger.warning("Gemini structured startup probe failed: missing_key")
    except Exception as error:
        app.state.gemini_probe = "failed"
        app.state.gemini_probe_error = type(error).__name__
        logger.warning("Gemini structured startup probe failed: category=%s", type(error).__name__)


@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncGenerator[None, None]:
    app.state.supabase = create_supabase_client()
    app.state.ml_service = MLPredictionService()
    app.state.gemini_probe = "checking" if os.getenv("RENDER") == "true" else "not_run"
    app.state.gemini_probe_error = None
    logger.info(
        "Gemini configuration: model=%s key_configured=%s revision=%s",
        os.getenv("GEMINI_MODEL") or "gemini-3.5-flash-lite",
        bool(os.getenv("GEMINI_API_KEY", "").strip()),
        os.getenv("RENDER_GIT_COMMIT", "local")[:12],
    )
    if app.state.gemini_probe == "checking":
        Thread(target=_probe_gemini, args=(app,), daemon=True).start()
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
async def status_check(request: Request) -> DeploymentStatusResponse:
    return DeploymentStatusResponse(
        status="ok",
        revision=os.getenv("RENDER_GIT_COMMIT") or None,
        gemini_model=os.getenv("GEMINI_MODEL") or "gemini-3.5-flash-lite",
        gemini_probe=getattr(request.app.state, "gemini_probe", "not_run"),
        gemini_probe_error=getattr(request.app.state, "gemini_probe_error", None),
    )
