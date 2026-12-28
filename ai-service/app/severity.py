from datetime import datetime, timezone
from .assessment_config import Settings, Severity
from .geometry import union_percentage
from .schemas import Assessment, Detection, Geometry


def classify(percent: float, config: Settings) -> Severity:
    if not 0 <= percent <= 100:
        raise ValueError("Invalid relative area")
    if percent < config.moderateFrom:
        return "LOW"
    return "MODERATE" if percent < config.severeFrom else "SEVERE"


def assess(boxes: list[Geometry], config: Settings) -> tuple[list[Detection], Assessment]:
    rows = []
    lo, hi = config.moderateFrom, config.severeFrom
    rules = {"LOW": f"below {lo:g}%", "MODERATE": f"at least {lo:g}% and below {hi:g}%",
             "SEVERE": f"at least {hi:g}%"}
    for box in boxes:
        if box.confidence < config.confidence:
            continue
        pct = box.relativeAreaPercentage
        level = classify(pct, config)
        reasons = []
        if config.manualReview:
            reasons.append("Manual verification required by policy.")
        if box.confidence < config.reviewConfidence:
            reasons.append("Uncertain detection")
        if pct < config.tinyBelow:
            reasons.append("Very small visible region")
        if pct >= config.closeupFrom:
            reasons.append("Possible close-up")
        explanation = f"Box coverage {pct:.6g}%. Experimental {level} rule: {rules[level]}."
        rows.append(Detection(**box.model_dump(), severity=level, severityExplanation=explanation,
                              reviewReasons=reasons, estimatedCostMin=None, estimatedCostMax=None))
    # A shared region can indicate two detections of the same physical defect.
    for row in rows:
        b = row.boundingBox
        if any(other is not row and other.boundingBox.x1 < b.x2 and b.x1 < other.boundingBox.x2
               and other.boundingBox.y1 < b.y2 and b.y1 < other.boundingBox.y2 for other in rows):
            row.reviewReasons.append("Overlapping detections. Verify separate repairs.")
    levels = [r.severity for r in rows]
    largest = max((r.relativeAreaPercentage for r in rows), default=None)
    summary = Assessment(
        configVersion=config.version, assessedAt=datetime.now(timezone.utc),
        thresholds=config.model_dump(include={"confidence", "reviewConfidence", "moderateFrom",
                                               "severeFrom", "tinyBelow", "closeupFrom"}),
        overallSeverity=classify(largest, config) if largest is not None else None,
        lowCount=levels.count("LOW"), moderateCount=levels.count("MODERATE"),
        severeCount=levels.count("SEVERE"), largestRelativeAreaPercentage=largest,
        combinedCoveragePercentage=union_percentage([r.boundingBox for r in rows]),
        averageConfidence=sum(r.confidence for r in rows)/len(rows) if rows else None,
        requiresManualReview=not rows or any(r.reviewReasons for r in rows),
    )
    return rows, summary
