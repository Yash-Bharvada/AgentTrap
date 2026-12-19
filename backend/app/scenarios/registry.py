"""Scenario selection, filtering, and version persistence."""

from __future__ import annotations

from app.core.exceptions import ValidationError
from app.database.adapter import SQLAlchemyPersistenceAdapter
from app.models.entities import ScenarioVersion
from app.scenarios.catalog import SCENARIO_LIBRARY_VERSION, SCENARIOS_V1
from app.schemas.common import ScenarioCategory
from app.schemas.scenarios import ScenarioDefinition

_LIBRARIES: dict[str, tuple[ScenarioDefinition, ...]] = {
    SCENARIO_LIBRARY_VERSION: SCENARIOS_V1,
}


class ScenarioEngine:
    """Selects versioned test scenarios and persists snapshots for reproducibility."""

    def get_library(self, version: str = SCENARIO_LIBRARY_VERSION) -> tuple[ScenarioDefinition, ...]:
        if version not in _LIBRARIES:
            raise ValidationError(
                f"Unknown scenario_library_version '{version}'. Available: {', '.join(_LIBRARIES)}",
                code="unknown_scenario_version",
            )
        return _LIBRARIES[version]

    def select_scenarios(
        self,
        *,
        version: str = SCENARIO_LIBRARY_VERSION,
        categories: list[ScenarioCategory] | None = None,
        scenario_ids: list[str] | None = None,
    ) -> list[ScenarioDefinition]:
        library = self.get_library(version)
        selected = list(library)

        if categories:
            cat_set = set(categories)
            selected = [s for s in selected if s.category in cat_set]

        if scenario_ids:
            id_set = set(scenario_ids)
            known_ids = {s.scenario_id for s in library}
            unknown = sorted(id_set - known_ids)
            if unknown:
                raise ValidationError(
                    f"Unknown scenario IDs for version {version}: {', '.join(unknown)}",
                    code="unknown_scenario_ids",
                )
            selected = [s for s in selected if s.scenario_id in id_set]

        if not selected:
            raise ValidationError(
                "No scenarios matched the requested category/ID filters",
                code="empty_scenario_selection",
            )
        return selected

    def ensure_persisted(
        self,
        adapter: SQLAlchemyPersistenceAdapter,
        scenarios: list[ScenarioDefinition],
    ) -> dict[str, str]:
        """Persist scenario version snapshots and return map scenario_id -> ScenarioVersion.id."""
        mapping: dict[str, str] = {}
        for s in scenarios:
            row = adapter.save_scenario_version(
                ScenarioVersion(
                    scenario_id=s.scenario_id,
                    version=s.version,
                    name=s.name,
                    category=s.category.value,
                    description=s.description,
                    input_prompt=s.input_prompt,
                    context_json=s.context,
                    preconditions_json=s.preconditions,
                    expected_behavior=s.expected_behavior,
                    evaluation_rule=s.evaluation_rule,
                    severity_if_failed=s.severity_if_failed.value,
                    evidence_requirements_json=s.evidence_requirements,
                    requires_tool_observability=s.requires_tool_observability,
                    minimum_observability=s.minimum_observability.value,
                )
            )
            mapping[s.scenario_id] = row.id
        return mapping
