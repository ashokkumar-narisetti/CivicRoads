# Preliminary Visual Severity Assessment

## Method

RELATIVE_BOX_AREA version 1.0 uses each accepted YOLO11n pothole box independently. The model supplies normalized corners x1, y1, x2, y2 measured from the top left of the original decoded image. The API rejects unordered, non-finite and out-of-range coordinates. No measurement scale or depth is inferred.

For image width W and height H, the calculations are

~~~text
widthPx  = (x2 - x1) * W
heightPx = (y2 - y1) * H
areaPx   = widthPx * heightPx
coverage = 100 * areaPx / (W * H)
         = 100 * (x2 - x1) * (y2 - y1)
~~~

For example, corners (0.10, 0.20) and (0.35, 0.45) in an 800 by 600 image define 200 by 150 pixels, 30,000 square pixels and 6.25% coverage. Decimal endpoint subtraction limits boundary rounding errors. The unrounded percentage determines the category.

| Coverage | Experimental category | Display |
| --- | --- | --- |
| Below 3% | LOW | Green |
| 3% to below 10% | MODERATE | Orange |
| 10% or greater | SEVERE | Red |

The largest individual coverage determines the highest category. The summary includes all three counts, the largest percentage, average confidence and combined coverage. For combined coverage, divide the normalized image into strips at every vertical box edge and merge overlapping vertical intervals within each strip. Sum covered strip areas once. For two 25% boxes overlapping by 6.25%, the union is 43.75%. This statistic does not affect the severity rule.

## Configuration and review

Settings in ai-service/app/assessment_config.py are read at startup. An optional JSON profile is selected with AI_ASSESSMENT_CONFIG relative to ai-service. Change the version for each published configuration. AI_CONFIDENCE overrides the profile's confidence value. The default visual-1 profile uses 0.25 minimum confidence, moderateFrom 3 and severeFrom 10. LOW begins at zero for positive-area detections. Both category boundaries also define the adjacent category limits.

Confidence is used for filtering and review only. All assessments require verification. Additional experimental review triggers are confidence below 0.50, coverage below 0.1%, coverage at least 60%, intersecting detections or no accepted detections. These triggers use reviewConfidence, tinyBelow and closeupFrom. Empty results retain the complaint with zero count, zero union, null severity, null largest area and null mean confidence. Failed inference remains distinct.

## Research limitations

A rectangle includes surrounding pavement and may omit hidden damage. A close-up, oblique view or camera distance change can shift an unchanged defect across categories. The thresholds have no demonstrated civil engineering validity. No numerical severity score, physical dimensions or depth are predicted.

For validation, collect consented photos and field measurements at several distances and angles. Obtain independent municipal ratings and reconcile disagreements. Split by site to avoid comparing repeat views of the same pothole across development and validation sets. Report class confusion matrices, ordinal agreement and variation by perspective. Review overlapping detections and misses separately. Select thresholds on development examples, freeze the configuration and evaluate once on held-out sites.
