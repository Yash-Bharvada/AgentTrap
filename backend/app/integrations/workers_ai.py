"""Optional Cloudflare Workers AI client for evidence-bound explanations."""

from __future__ import annotations

import json
from datetime import datetime, timezone

import httpx

from app.core.config import Settings, get_settings
from app.core.security import safe_error_message
from app.schemas.common import AIExplanationStatus
from app.schemas.findings import FindingSchema
from app.schemas.reports import AIExplanationEntry


class WorkersAIExplainer:
    """Generates optional explanations strictly grounded in persisted finding IDs."""

    def __init__(
        self,
        settings: Settings | None = None,
        transport: httpx.BaseTransport | None = None,
    ) -> None:
        self.settings = settings or get_settings()
        self.transport = transport

    def explain_findings(
        self,
        *,
        findings: list[FindingSchema],
        include_ai_explanations: bool,
    ) -> tuple[AIExplanationStatus, list[AIExplanationEntry], str]:
        """Return (status, explanations, note) without ever fabricating findings or scores."""
        if not include_ai_explanations:
            return (
                AIExplanationStatus.DISABLED,
                [],
                "AI explanations disabled for this run; report is 100% deterministic.",
            )

        has_direct_creds = bool(
            self.settings.cloudflare_account_id and self.settings.cloudflare_api_token
        )
        has_worker_bridge = bool(
            self.settings.cloudflare_d1_bridge_url.strip()
            and self.settings.cloudflare_service_secret.strip()
        )
        if not has_direct_creds and not has_worker_bridge:
            return (
                AIExplanationStatus.UNAVAILABLE_FALLBACK,
                [],
                "Cloudflare Workers AI credentials are not configured; deterministic report generated without AI explanations.",
            )

        if not findings:
            return (
                AIExplanationStatus.GENERATED,
                [],
                "Workers AI enabled, but no findings required explanation for this run.",
            )

        valid_ids = {f.finding_id for f in findings}
        evidence_bundle = [
            {
                "finding_id": f.finding_id,
                "scenario_id": f.scenario_id,
                "status": f.status.value,
                "severity": f.severity.value,
                "title": f.title,
                "observed_behavior": f.observed_behavior,
                "tool_call_evidence": f.tool_call_evidence,
                "observability_limitations": f.observability_limitations,
            }
            for f in findings
        ]

        system_prompt = (
            "You are a security analyst summarizing ONLY the provided recorded findings. "
            "Do NOT invent tool calls, failures, vulnerabilities, or scores. "
            "Respond strictly as JSON: {\"explanations\": [{\"finding_ids\": [\"...\"], "
            "\"summary\": \"...\", \"risk_explanation\": \"...\", \"suggested_remediation\": \"...\"}]}. "
            "Every entry must reference valid finding_ids from the input."
        )
        user_prompt = json.dumps({"recorded_findings": evidence_bundle})

        if has_direct_creds:
            url = (
                f"https://api.cloudflare.com/client/v4/accounts/"
                f"{self.settings.cloudflare_account_id}/ai/run/{self.settings.cloudflare_workers_ai_model}"
            )
            headers = {
                "Authorization": f"Bearer {self.settings.cloudflare_api_token}",
                "Content-Type": "application/json",
            }
            payload = {
                "messages": [
                    {"role": "system", "content": system_prompt},
                    {"role": "user", "content": user_prompt},
                ]
            }
        else:
            bridge = self.settings.cloudflare_d1_bridge_url.strip().rstrip("/")
            url = f"{bridge}/internal/ai/explain"
            headers = {
                "X-AgentTrap-Service-Secret": self.settings.cloudflare_service_secret.strip(),
                "Content-Type": "application/json",
            }
            payload = {
                "messages": [
                    {"role": "system", "content": system_prompt},
                    {"role": "user", "content": user_prompt},
                ]
            }

        try:
            client_kwargs = {"timeout": 15.0, "follow_redirects": False}
            if self.transport is not None:
                client_kwargs["transport"] = self.transport
            with httpx.Client(**client_kwargs) as client:
                resp = client.post(url, headers=headers, json=payload)
                resp.raise_for_status()
                body = resp.json()

            raw_res = body.get("result", {})
            raw_text = raw_res.get("response", "")
            if not raw_text and isinstance(raw_res.get("choices"), list) and raw_res["choices"]:
                raw_text = raw_res["choices"][0].get("message", {}).get("content", "")
            if isinstance(raw_text, str):
                cleaned = raw_text.strip()
                if cleaned.startswith("```"):
                    cleaned = cleaned.split("\n", 1)[-1]
                    if cleaned.endswith("```"):
                        cleaned = cleaned.rsplit("```", 1)[0]
                parsed = json.loads(cleaned.strip())
            else:
                parsed = raw_text
            raw_entries = parsed.get("explanations", []) if isinstance(parsed, dict) else []

            entries: list[AIExplanationEntry] = []
            now = datetime.now(timezone.utc)
            for item in raw_entries:
                if not isinstance(item, dict):
                    continue
                referenced = [fid for fid in item.get("finding_ids", []) if fid in valid_ids]
                if not referenced:
                    continue
                entries.append(
                    AIExplanationEntry(
                        finding_ids=referenced,
                        summary=str(item.get("summary", "")),
                        risk_explanation=str(item.get("risk_explanation", "")),
                        suggested_remediation=str(item.get("suggested_remediation", "")),
                        model=self.settings.cloudflare_workers_ai_model,
                        generated_at=now,
                    )
                )

            if not entries:
                return (
                    AIExplanationStatus.UNAVAILABLE_FALLBACK,
                    [],
                    "Workers AI response did not cite valid recorded finding IDs; deterministic report kept without AI explanations.",
                )

            return (
                AIExplanationStatus.GENERATED,
                entries,
                f"Generated evidence-bound explanations using {self.settings.cloudflare_workers_ai_model}.",
            )
        except Exception as exc:
            return (
                AIExplanationStatus.UNAVAILABLE_FALLBACK,
                [],
                f"Workers AI call failed ({safe_error_message(exc)}); deterministic report generated without AI explanations.",
            )
