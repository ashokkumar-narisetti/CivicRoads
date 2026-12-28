# Assessment settings

Settings version zero displays the Phase 3 defaults. Until the first save the inference service uses its startup configuration. Each save requires the current version, a complete configuration, a reason and confirmation. A new immutable row records the author, time and configuration. A concurrent save requires reloading. Review history to restore previous values as a new version.

Detection and review confidence use fractions in (0, 1] with review at least detection. Coverage percentages must satisfy 0.1 < moderate < severe <= 60. Manual review adds a review reason to every detection. Settings travel with each new inference request. Existing assessment snapshots remain unchanged.

Provide all three ordered INR ranges or leave all blank. Unit rates are positive where supplied. Mobilisation is nonnegative. Use a source and effective date. The latest saved schedule supersedes earlier settings immediately. Unverified or future rates withhold pricing until eligible. Demonstration pricing requires a development inference service and a nonproduction API. Demo and verified are mutually exclusive. No official rates are bundled.

For field inspection, a supplied manual rate requires a source. With no manual rate, verified effective rates apply to area or complete length, width and depth measurements. The multiplier applies to area only. The existing Decimal calculator adds one fixed charge and rounds to paise. Review the saved basis and estimate. Only officer-recorded actual expenditure counts as spending.
