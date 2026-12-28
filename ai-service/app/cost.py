from decimal import Decimal, ROUND_HALF_UP, localcontext
from typing import Annotated, Literal

from pydantic import BaseModel, ConfigDict, Field

from .assessment_config import Settings
from .schemas import Detection, RepairCost

Positive = Annotated[Decimal, Field(gt=0, max_digits=12, decimal_places=6)]


class Measurements(BaseModel):
    model_config = ConfigDict(extra="forbid", allow_inf_nan=False)


class Area(Measurements):
    areaSqM: Positive
    multiplier: Positive


class Volume(Measurements):
    lengthM: Positive
    widthM: Positive
    averageDepthM: Positive


def estimate(config: Settings, method: Literal["CATEGORY_BASED", "MEASUREMENT_BASED"],
             assumptions: str, bounds: tuple[Decimal, Decimal] | None,
             rate: Decimal | None = None, empty: bool = False) -> RepairCost:
    status = "NO_DETECTIONS" if empty else ("ESTIMATED" if bounds else "AWAITING_RATE_CONFIGURATION")
    # Charge mobilisation once per job and round only the final INR totals.
    def total(value):
        return (value + config.mobilisation).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
    return RepairCost(
        method=method, costStatus=status, unitRate=rate,
        minimum=total(bounds[0]) if bounds else None, maximum=total(bounds[1]) if bounds else None,
        fixedCharges=config.mobilisation if bounds else Decimal(0),
        rateSource=config.rateSource, effectiveDate=config.effectiveDate,
        rateVersion=config.rateVersion, configVersion=config.version,
        assumptions=("Demonstration estimate using sample rates. " if config.demonstration else "") + assumptions, isDemonstration=config.demonstration,
    )


def category_cost(rows: list[Detection], config: Settings) -> RepairCost:
    bounds = None
    if rows and config.rates:
        for d in rows:
            d.estimatedCostMin, d.estimatedCostMax = config.rates[d.severity]
        bounds = (sum(d.estimatedCostMin for d in rows), sum(d.estimatedCostMax for d in rows))
    return estimate(config, "CATEGORY_BASED", "One range per detection plus one job mobilisation charge. "
                    "No physical measurements inferred.", bounds, empty=not rows)


def measurement_cost(measurement: Area | Volume, config: Settings) -> RepairCost:
    with localcontext() as context:
        context.prec = 60
        return _measured_total(measurement, config)


def _measured_total(measurement: Area | Volume, config: Settings) -> RepairCost:
    if isinstance(measurement, Area):
        rate = config.areaRate
        amount = measurement.areaSqM * measurement.multiplier
        basis = f"{measurement.areaSqM} m2 x multiplier {measurement.multiplier} x INR per m2"
    elif isinstance(measurement, Volume):
        rate = config.volumeRate
        amount = measurement.lengthM * measurement.widthM * measurement.averageDepthM
        basis = f"{measurement.lengthM} x {measurement.widthM} x {measurement.averageDepthM} m, INR per m3"
    else:
        raise ValueError("Officer measurements required")
    bounds = (amount*rate, amount*rate) if rate is not None else None
    return estimate(config, "MEASUREMENT_BASED", basis + " plus one fixed charge.", bounds, rate)
