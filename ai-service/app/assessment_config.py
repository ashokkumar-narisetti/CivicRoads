import os
from datetime import date
from decimal import Decimal
from pathlib import Path
from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field, model_validator

Severity = Literal["LOW", "MODERATE", "SEVERE"]
Money = Annotated[Decimal, Field(ge=0, max_digits=11, decimal_places=2)]
UnitRate = Annotated[Money, Field(gt=0)]


class Settings(BaseModel):
    model_config = ConfigDict(extra="forbid", frozen=True, allow_inf_nan=False)
    version: str = Field(default="visual-1", min_length=1, max_length=80)
    confidence: float = Field(default=0.25, gt=0, le=1)
    reviewConfidence: float = Field(default=0.5, ge=0, le=1)
    moderateFrom: float = Field(default=3, gt=0)
    severeFrom: float = Field(default=10, le=100)
    tinyBelow: float = Field(default=0.1, ge=0)
    closeupFrom: float = Field(default=60, le=100)
    manualReview: bool = False
    demonstration: bool = False
    rates: dict[Severity, tuple[Money, Money]] | None = None
    areaRate: UnitRate | None = None
    volumeRate: UnitRate | None = None
    mobilisation: Money = Decimal("0")
    rateSource: str | None = Field(default=None, min_length=1, max_length=200)
    rateVersion: str | None = Field(default=None, min_length=1, max_length=80)
    effectiveDate: date | None = None

    @model_validator(mode="after")
    def validate_rules(self):
        if not self.tinyBelow < self.moderateFrom < self.severeFrom <= self.closeupFrom:
            raise ValueError("Inconsistent coverage thresholds")
        if self.rates is not None:
            if len(self.rates) != 3 or any(lo > hi for lo, hi in self.rates.values()):
                raise ValueError("Provide three ordered rate ranges")
        if self.rates or self.areaRate or self.volumeRate or self.mobilisation:
            if not (self.rateVersion and self.rateSource and self.effectiveDate):
                raise ValueError("Rates require provenance")
        return self


def load_settings() -> Settings:
    path = os.getenv("AI_ASSESSMENT_CONFIG")
    config = Settings.model_validate_json((Path(__file__).resolve().parents[1] / path).read_bytes()) if path else Settings()
    if config.demonstration and os.getenv("AI_ENV") not in ("development", "academic-hosted"):
        raise ValueError("Sample rates require explicit development mode")
    return Settings.model_validate({**config.model_dump(), "confidence": os.getenv("AI_CONFIDENCE", config.confidence)})
