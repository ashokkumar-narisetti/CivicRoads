from datetime import date, datetime
from decimal import Decimal
from .assessment_config import Severity
from typing import Literal
from pydantic import BaseModel, Field, model_validator, field_serializer


class Health(BaseModel):
    demonstrationAllowed: bool = False
    success: bool
    service: str = "CivicRoads AI Service"
    modelLoaded: bool
    device: str | None
    classes: list[str]


class Box(BaseModel):
    x1: float = Field(ge=0, le=1)
    y1: float = Field(ge=0, le=1)
    x2: float = Field(ge=0, le=1)
    y2: float = Field(ge=0, le=1)


    @model_validator(mode="after")
    def ordered(self):
        if self.x1 >= self.x2 or self.y1 >= self.y2:
            raise ValueError("Box must have positive area")
        return self


class Geometry(BaseModel):
    id: int
    label: Literal["pothole"] = "pothole"
    confidence: float = Field(ge=0, le=1)
    boundingBox: Box
    widthPx: float
    heightPx: float
    areaPx: float
    relativeAreaPercentage: float


class Detection(Geometry):
    severity: Severity
    severityExplanation: str
    reviewReasons: list[str]
    estimatedCostMin: Decimal | None
    estimatedCostMax: Decimal | None

    @field_serializer("estimatedCostMin", "estimatedCostMax", when_used="json")
    def money(self, value: Decimal | None) -> float | None:
        return float(value) if value is not None else None


class Assessment(BaseModel):
    label: str = "Preliminary Visual Severity Assessment"
    assessmentMethod: Literal["RELATIVE_BOX_AREA"] = "RELATIVE_BOX_AREA"
    methodVersion: str = "1.0"
    configVersion: str
    assessedAt: datetime
    overallSeverity: Severity | None
    lowCount: int
    moderateCount: int
    severeCount: int
    largestRelativeAreaPercentage: float | None
    combinedCoveragePercentage: float
    averageConfidence: float | None
    requiresVerification: bool = True
    requiresManualReview: bool
    thresholds: dict[str, float]


class RepairCost(BaseModel):
    method: Literal["CATEGORY_BASED", "MEASUREMENT_BASED"]
    currency: Literal["INR"] = "INR"
    costStatus: Literal["ESTIMATED", "AWAITING_RATE_CONFIGURATION", "NO_DETECTIONS"]
    minimum: Decimal | None
    maximum: Decimal | None
    unitRate: Decimal | None = None
    rateSource: str | None
    rateVersion: str | None
    effectiveDate: date | None
    configVersion: str
    fixedCharges: Decimal
    assumptions: str
    isDemonstration: bool
    verificationStatus: Literal["PENDING"] = "PENDING"

    @field_serializer("minimum", "maximum", "unitRate", "fixedCharges", when_used="json")
    def money(self, value: Decimal | None) -> float | None:
        return float(value) if value is not None else None


class Prediction(BaseModel):
    assessment: Assessment
    repairCost: RepairCost
    success: Literal[True] = True
    model: Literal["YOLO11"] = "YOLO11"
    modelVersion: str
    potholeDetected: bool
    potholeCount: int
    imageWidth: int
    imageHeight: int
    detections: list[Detection]
    inferenceTimeMs: float
    processingTimeMs: float
