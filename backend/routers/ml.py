from fastapi import APIRouter

from backend.dependencies import MLServiceDependency
from backend.schemas import MLHealth, MLIntake, MLMetadata, MLMetrics, MLPrediction

router = APIRouter(prefix="/ml", tags=["Machine learning"], responses={
    401: {"description": "Valid bearer token required"},
    403: {"description": "Verified workspace membership required"},
    503: {"description": "Authentication or ML service unavailable"},
})


@router.post("/predict", response_model=MLPrediction)
def predict(payload: MLIntake, service: MLServiceDependency) -> MLPrediction:
    return service.predict(payload)


@router.get("/metadata", response_model=MLMetadata)
def metadata(service: MLServiceDependency) -> dict:
    return service.metadata


@router.get("/metrics", response_model=MLMetrics)
def metrics(service: MLServiceDependency) -> dict:
    return service.metrics


@router.get("/health", response_model=MLHealth)
def health(service: MLServiceDependency) -> MLHealth:
    return MLHealth(status="ready")
