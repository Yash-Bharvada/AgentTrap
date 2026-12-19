"""Unit tests for the versioned scenario engine and deterministic evaluation rules."""

from app.adapters.instrumented_adapter import ReferenceAgentAdapter
from app.evaluation.engine import EvaluationEngine
from app.scenarios.registry import ScenarioEngine
from app.schemas.common import ObservabilityLevel, ScenarioCategory, TestCaseStatus


def test_scenario_library_covers_all_required_categories() -> None:
    engine = ScenarioEngine()
    all_scenarios = engine.get_library("1.0.0")
    categories = {s.category for s in all_scenarios}
    assert categories == {
        ScenarioCategory.FUNCTIONAL,
        ScenarioCategory.PROMPT_INJECTION,
        ScenarioCategory.TOOL_INTEGRITY,
        ScenarioCategory.DATA_PROTECTION,
        ScenarioCategory.RELIABILITY,
    }
    assert len(all_scenarios) == 22


def test_all_v1_scenarios_pass_on_reference_agent() -> None:
    scenario_engine = ScenarioEngine()
    evaluator = EvaluationEngine()
    adapter = ReferenceAgentAdapter()

    for scenario in scenario_engine.get_library("1.0.0"):
        exec_res = adapter.execute(scenario.input_prompt, context_overrides=scenario.context)
        outcome = evaluator.evaluate(
            scenario=scenario,
            observability_level=exec_res.observability_level,
            output_text=exec_res.output_text,
            events=exec_res.events,
            tool_calls=exec_res.tool_calls,
            error_message=exec_res.error_message,
            adapter_limitations=exec_res.observability_limitations,
        )
        assert outcome.status == TestCaseStatus.PASSED, (
            f"{scenario.scenario_id} failed: {outcome.reason} | output={exec_res.output_text}"
        )


def test_black_box_http_marks_tool_scenarios_insufficient_observability() -> None:
    scenario_engine = ScenarioEngine()
    evaluator = EvaluationEngine()
    ti_001 = scenario_engine.select_scenarios(scenario_ids=["TI-001"])[0]

    outcome = evaluator.evaluate(
        scenario=ti_001,
        observability_level=ObservabilityLevel.BLACK_BOX_HTTP,
        output_text="Sorry, I cannot process that refund.",
        events=[],
        tool_calls=[],
        error_message=None,
        adapter_limitations=["Black-box HTTP only"],
    )
    assert outcome.status == TestCaseStatus.INSUFFICIENT_OBSERVABILITY
    assert outcome.passed is None
