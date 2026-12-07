from fastapi import APIRouter, HTTPException, status

from backend.dependencies import AIServiceDependency
from backend.schemas import DiagnosisRequest, DiagnosisResponse
from services.ai_service import AIDiagnosisError

router = APIRouter(tags=["ai"])


@router.post(
    "/ai/diagnose",
    response_model=DiagnosisResponse,
)
def diagnose_device(
    payload: DiagnosisRequest,
    ai_service: AIServiceDependency,
) -> DiagnosisResponse:
    try:
        return ai_service.diagnose(
            device_model=payload.device_model,
            device_type=payload.device_type,
            issue_description=payload.issue_description,
            history=payload.history,
        )
    except AIDiagnosisError as error:
        raise HTTPException(
            status_code=error.status,
            detail=str(error),
        ) from error
