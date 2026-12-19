/**
 * AgentTrap Cloudflare Worker Gateway
 *
 * Responsibilities:
 * - Public API gateway & request validation for /api/v1/*
 * - Client API key authentication & sliding-window rate limiting
 * - D1 persistence & controlled /internal/d1/sync endpoint
 * - Workers AI evidence explanation bridge (/internal/ai/explain)
 * - Durable Object (RunCoordinatorDO) test-run coordination
 * - Authenticated forwarding to Python FastAPI execution backend
 */

const RATE_BUCKETS = new Map();
const RATE_LIMIT_PER_MIN = 60;
const PLACEHOLDER_BACKEND = "https://your-python-backend.example.com";

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "Accept, Content-Type, Authorization, X-API-Key",
  "Access-Control-Allow-Methods": "GET, POST, DELETE, OPTIONS",
};

function jsonResponse(data, status = 200) {
  if (status === 204) {
    return new Response(null, { status: 204, headers: CORS_HEADERS });
  }
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json",
      ...CORS_HEADERS,
    },
  });
}

function checkRateLimit(clientKey) {
  const now = Date.now();
  const cutoff = now - 60_000;
  const list = (RATE_BUCKETS.get(clientKey) || []).filter((ts) => ts > cutoff);
  if (list.length >= RATE_LIMIT_PER_MIN) {
    return false;
  }
  list.push(now);
  RATE_BUCKETS.set(clientKey, list);
  return true;
}

function timingSafeEqual(a, b) {
  if (!a || !b || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

function isBackendConfigured(env) {
  const baseUrl = (env.PYTHON_BACKEND_URL || "").trim().replace(/\/+$/, "");
  return Boolean(baseUrl && baseUrl !== PLACEHOLDER_BACKEND);
}

async function forwardToBackend(env, path, method, bodyText) {
  const baseUrl = (env.PYTHON_BACKEND_URL || "").trim().replace(/\/+$/, "");
  if (!isBackendConfigured(env)) {
    return jsonResponse(
      {
        error: "PYTHON_BACKEND_URL is not configured with a live Python backend URL yet",
        code: "backend_unconfigured",
      },
      502
    );
  }

  const headers = { "Content-Type": "application/json" };
  if (env.SERVICE_SECRET) {
    headers["X-AgentTrap-Service-Secret"] = env.SERVICE_SECRET;
  }

  try {
    const resp = await fetch(`${baseUrl}${path}`, {
      method,
      headers,
      body: method === "GET" || method === "DELETE" ? undefined : bodyText,
    });
    const text = await resp.text();
    if (resp.status === 204) {
      return new Response(null, { status: 204, headers: CORS_HEADERS });
    }
    return new Response(text, {
      status: resp.status,
      headers: {
        "Content-Type": resp.headers.get("Content-Type") || "application/json",
        ...CORS_HEADERS,
      },
    });
  } catch (err) {
    console.log(
      JSON.stringify({ level: "error", event: "backend_forward_failed", path, message: String(err) })
    );
    return jsonResponse(
      { error: "Python backend unreachable from Worker gateway", code: "backend_unreachable" },
      502
    );
  }
}

async function syncProjectToD1(db, proj) {
  if (!db || !proj || !proj.id) return;
  await db
    .prepare(
      `INSERT INTO projects (
        id, name, description, integration_type, observability_level, target_url,
        endpoint_authorized, authorization_note, request_timeout_seconds, metadata_json,
        created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        name=excluded.name,
        description=excluded.description,
        updated_at=excluded.updated_at`
    )
    .bind(
      proj.id,
      proj.name,
      proj.description || "",
      proj.integration_type,
      proj.observability_level,
      proj.target_url || null,
      proj.endpoint_authorized ? 1 : 0,
      proj.authorization_note || null,
      proj.request_timeout_seconds ?? null,
      JSON.stringify(proj.metadata || {}),
      proj.created_at,
      proj.updated_at
    )
    .run();
}

async function syncTestRunToD1(db, run) {
  if (!db || !run || !run.id) return;
  await db
    .prepare(
      `INSERT OR IGNORE INTO scoring_versions (version, name, description, weights_json, severity_penalties_json, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`
    )
    .bind(
      run.scoring_version || "1.0.0",
      `AgentTrap Deterministic Scoring v${run.scoring_version || "1.0.0"}`,
      "Deterministic versioned scoring formula",
      "{}",
      "{}",
      run.created_at
    )
    .run();

  await db
    .prepare(
      `INSERT INTO test_runs (
        id, project_id, status, integration_type, observability_level,
        scenario_library_version, scoring_version, total_tests, completed_tests,
        passed_tests, failed_tests, skipped_tests, errored_tests,
        insufficient_observability_tests, include_ai_explanations,
        scoring_result_json, metadata_json, error_message, created_at, started_at, completed_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET
        status=excluded.status,
        completed_tests=excluded.completed_tests,
        passed_tests=excluded.passed_tests,
        failed_tests=excluded.failed_tests,
        scoring_result_json=excluded.scoring_result_json,
        completed_at=excluded.completed_at`
    )
    .bind(
      run.id,
      run.project_id,
      run.status,
      run.integration_type,
      run.observability_level,
      run.scenario_library_version,
      run.scoring_version,
      run.total_tests ?? 0,
      run.completed_tests ?? 0,
      run.passed_tests ?? 0,
      run.failed_tests ?? 0,
      run.skipped_tests ?? 0,
      run.errored_tests ?? 0,
      run.insufficient_observability_tests ?? 0,
      run.include_ai_explanations ? 1 : 0,
      run.scoring_result_json ? JSON.stringify(run.scoring_result_json) : null,
      "{}",
      run.error_message || null,
      run.created_at,
      run.started_at || null,
      run.completed_at || null
    )
    .run();
}

async function syncReportToD1(db, rep) {
  if (!db || !rep || !rep.report_id) return;
  await db
    .prepare(
      `INSERT INTO reports (
        id, test_run_id, project_id, scoring_version, overall_score,
        ai_explanation_status, report_json, report_html, generated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(test_run_id) DO UPDATE SET
        overall_score=excluded.overall_score,
        ai_explanation_status=excluded.ai_explanation_status,
        report_json=excluded.report_json,
        report_html=excluded.report_html,
        generated_at=excluded.generated_at`
    )
    .bind(
      rep.report_id,
      rep.test_run_id,
      rep.project_id,
      rep.scoring_version,
      rep.overall_score ?? null,
      rep.ai_explanation_status,
      JSON.stringify(rep),
      rep.html_report || "",
      rep.generated_at
    )
    .run();
}

export class RunCoordinatorDO {
  constructor(state) {
    this.state = state;
  }

  async fetch(request) {
    const url = new URL(request.url);
    if (request.method === "POST" && url.pathname === "/register") {
      const payload = await request.json();
      const record = {
        run_id: payload.run_id,
        project_id: payload.project_id,
        status: payload.status || "queued",
        updated_at: new Date().toISOString(),
      };
      await this.state.storage.put("run", record);
      return jsonResponse(record, 200);
    }
    if (request.method === "GET" && url.pathname === "/status") {
      const record = (await this.state.storage.get("run")) || { status: "unknown" };
      return jsonResponse(record, 200);
    }
    return jsonResponse({ error: "Not found" }, 404);
  }
}

export default {
  async fetch(request, env) {
    if (request.method === "OPTIONS") {
      return jsonResponse(null, 204);
    }

    const url = new URL(request.url);
    const path = url.pathname;

    // Controlled Worker D1 sync endpoint (authenticated with SERVICE_SECRET)
    if (path === "/internal/d1/sync" && request.method === "POST") {
      const provided = request.headers.get("X-AgentTrap-Service-Secret");
      if (!env.SERVICE_SECRET || !timingSafeEqual(provided, env.SERVICE_SECRET)) {
        return jsonResponse({ error: "Unauthorized service sync", code: "unauthorized" }, 401);
      }
      try {
        const body = await request.json();
        if (body.entity_type === "project") {
          await syncProjectToD1(env.DB, body.record);
        } else if (body.entity_type === "test_run") {
          await syncTestRunToD1(env.DB, body.record);
        } else if (body.entity_type === "report") {
          await syncReportToD1(env.DB, body.record);
        }
        return jsonResponse({ ok: true, entity_type: body.entity_type }, 200);
      } catch (err) {
        return jsonResponse({ error: String(err), code: "d1_sync_error" }, 500);
      }
    }

    // Controlled Workers AI explanation bridge (authenticated with SERVICE_SECRET)
    if (path === "/internal/ai/explain" && request.method === "POST") {
      const provided = request.headers.get("X-AgentTrap-Service-Secret");
      if (!env.SERVICE_SECRET || !timingSafeEqual(provided, env.SERVICE_SECRET)) {
        return jsonResponse({ error: "Unauthorized AI request", code: "unauthorized" }, 401);
      }
      if (!env.AI) {
        return jsonResponse({ error: "Workers AI binding is not available", code: "ai_unavailable" }, 503);
      }
      try {
        const body = await request.json();
        const model = env.WORKERS_AI_MODEL || "@cf/meta/llama-3.3-70b-instruct-fp8-fast";
        const aiResult = await env.AI.run(model, { messages: body.messages || [] });
        return jsonResponse({ success: true, result: aiResult }, 200);
      } catch (err) {
        return jsonResponse({ error: String(err), code: "workers_ai_error" }, 500);
      }
    }

    // Public Gateway Auth (enforced when GATEWAY_API_KEY secret is configured)
    if (env.GATEWAY_API_KEY && path !== "/api/v1/health") {
      const apiKey = request.headers.get("X-API-Key");
      if (!timingSafeEqual(apiKey, env.GATEWAY_API_KEY)) {
        return jsonResponse({ error: "Invalid API key", code: "unauthorized" }, 401);
      }
    }

    const clientIp = request.headers.get("CF-Connecting-IP") || "local";
    if (!checkRateLimit(clientIp)) {
      return jsonResponse({ error: "Rate limit exceeded", code: "rate_limit_exceeded" }, 429);
    }

    // Health checks Worker D1 + optional Python backend
    if (path === "/api/v1/health" && request.method === "GET") {
      let d1Status = "not_bound";
      if (env.DB) {
        try {
          await env.DB.prepare("SELECT 1").first();
          d1Status = "connected";
        } catch {
          d1Status = "error";
        }
      }

      if (!isBackendConfigured(env)) {
        return jsonResponse(
          {
            status: d1Status === "connected" ? "ok" : "degraded",
            service: "AgentTrap",
            gateway: "cloudflare_worker",
            d1_status: d1Status,
            backend_status: "unconfigured",
            workers_ai_bound: Boolean(env.AI),
            durable_objects_bound: Boolean(env.RUN_COORDINATOR),
            timestamp: new Date().toISOString(),
          },
          200
        );
      }

      const backendResp = await forwardToBackend(env, path, "GET");
      const backendData = await backendResp.json().catch(() => ({}));
      return jsonResponse(
        {
          ...backendData,
          gateway: "cloudflare_worker",
          d1_status: d1Status,
          backend_status: backendResp.ok ? "connected" : "unreachable",
          workers_ai_bound: Boolean(env.AI),
          durable_objects_bound: Boolean(env.RUN_COORDINATOR),
        },
        backendResp.ok ? backendResp.status : 200
      );
    }

    // Exact frontend API contract routing
    const bodyText =
      request.method === "GET" || request.method === "DELETE" ? undefined : await request.text();

    if (path === "/api/v1/projects" && request.method === "GET" && !isBackendConfigured(env) && env.DB) {
      const { results } = await env.DB.prepare(
        "SELECT id, name, description, integration_type, observability_level, target_url, endpoint_authorized, authorization_note, request_timeout_seconds, metadata_json, created_at, updated_at FROM projects ORDER BY created_at DESC"
      ).all();
      return jsonResponse({
        projects: (results || []).map((row) => ({
          ...row,
          endpoint_authorized: Boolean(row.endpoint_authorized),
          has_auth_headers: false,
          metadata: JSON.parse(row.metadata_json || "{}"),
        })),
        total: (results || []).length,
      });
    }

    if (path === "/api/v1/projects" && request.method === "POST") {
      const resp = await forwardToBackend(env, path, "POST", bodyText);
      if (resp.status === 201 && env.DB) {
        const cloned = await resp.clone().json().catch(() => null);
        if (cloned) await syncProjectToD1(env.DB, cloned);
      }
      return resp;
    }

    const testRunMatch = path.match(/^\/api\/v1\/projects\/([^/]+)\/test-runs$/);
    if (testRunMatch && request.method === "POST") {
      const resp = await forwardToBackend(env, path, "POST", bodyText);
      if (resp.status === 202 && env.RUN_COORDINATOR) {
        const created = await resp.clone().json().catch(() => null);
        if (created?.run_id) {
          const doId = env.RUN_COORDINATOR.idFromName(created.run_id);
          const stub = env.RUN_COORDINATOR.get(doId);
          await stub.fetch("https://coordinator/register", {
            method: "POST",
            body: JSON.stringify({
              run_id: created.run_id,
              project_id: testRunMatch[1],
              status: created.status,
            }),
          });
        }
      }
      return resp;
    }

    const allowedPrefixes = [
      "/api/v1/projects",
      "/api/v1/test-runs/",
      "/api/v1/reports/",
    ];
    if (allowedPrefixes.some((p) => path === p || path.startsWith(p))) {
      return forwardToBackend(env, path, request.method, bodyText);
    }

    return jsonResponse({ error: "Route not found", code: "not_found" }, 404);
  },
};
