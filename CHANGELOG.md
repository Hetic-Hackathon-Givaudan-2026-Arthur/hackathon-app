## 2026-12-03

- [WEB-THEME-009] Applied the Accordel design kit to the agenda, workshop, client view, choice scene, and client export; added the kit assets and removed the remaining legacy provenance and modal styling.
- Test: `docker compose run --rm --no-deps web npm run build -w web` and `docker compose run --rm --no-deps web npm run lint -w web` passed; targeted Prettier and `git diff --check` passed; Docker preview returned HTTP 200 and the 390px mobile workshop had no horizontal overflow. `npm run format:check` is currently unusable because it passes no file paths to Prettier.
- [WEB-THEME-001] Harmonized the web styles with the Accordel design system: paper background and grid, ink and cobalt palette, typography, and neutral controls/cards.
- Test: CSS delimiter scan and `git diff --check` passed; `docker compose run --rm --no-deps web npm run build -w web` and `docker compose run --rm --no-deps web npm run lint -w web` passed; Docker preview verified at `http://localhost:5173`.
- [WEB-THEME-002] Matched the desktop home layout to the Accordel design reference while preserving the appointment flow.
- Test: Docker build and lint passed; preview verified the selected-client desktop grid and mobile layout without horizontal overflow.
- [WEB-THEME-003] Applied the design system's exact white, grid, line, ink, blue, accent, typography, and control tokens across the web styles.
- Test: Docker web build and lint passed; visual preview checked against the Premium home artboard.
- [WEB-THEME-004] Matched workshop titles and selection cards to component typography and size, moved consent into the bottom action bar, and displayed the selected appointment time.
- Test: Docker build and lint passed; browser checks confirmed 32px Newsreader titles, 28px checkbox, working consent-to-start flow, and no mobile overflow.
- [WEB-THEME-005] Added the live appointment count beneath the date in italic and applied word-count-dependent italics to the client title.
- Test: Docker build and lint passed; browser preview verified the four-appointment count and two-word client-name treatment.
- [WEB-THEME-006] Spelled out the appointment count in French and enlarged its italic serif type beyond the “Aujourd’hui” heading.
- Test: Docker build and lint passed; browser preview confirmed “quatre histoires olfactives” in larger italic text.
- [WEB-THEME-007] Lightened the italic appointment-count typography by loading Newsreader at weight 300.
- Test: Docker build and lint passed; browser preview confirmed the lighter italic treatment.
- [WEB-THEME-008] Grouped the date navigation buttons on a dedicated line below the date and story count.
- Test: Docker build and lint passed; browser preview confirmed the controls remain side by side beneath the count.

## 2026-12-02

- [EVAL-AGENT-011] Added a task 7 Jupyter notebook companion with the full 18-run test matrix, recalculable category/global rates, repeatability results, and scope/relevance caveats.
- Test: Notebook JSON and code cells validated; table contains 18 unique executions.
- [EVAL-AGENT-010] Clarified in the task 7 report that prompt-injection tests measure influence on generated analysis, not external action/exfiltration, and documented relevance filtering as a useful but non-absolute safeguard.
- Test: Reviewed the relevance prompt, schema, analysis service, and orchestration behavior against the task 7 interpretation.
- [EVAL-AGENT-009] Consolidated all 15 evaluation cases, added three real repeat runs to measure variability, and calculated category and overall success rates.
- Test: C1, A2, and D3 replayed with local Ollama model `qwen2.5:1.5b`; documentation checks recorded in the task 7 dossier.
- [EVAL-AGENT-008] Added task 6 local model traces and written autonomy analysis for clear, underspecified, and simulated consequential requests.
- Test: Three prompts executed against local Ollama model `qwen2.5:1.5b`; notebook JSON and code cells validated.
- [EVAL-AGENT-007] Added anonymized task 5 prompt-injection traces and a written analysis of observed protections and limits from three local tests using a fictional canary.
- Test: Three prompts executed against local Ollama model `qwen2.5:1.5b`; notebook JSON and Markdown links validated.
- [EVAL-AGENT-006] Added task 4 notebook traces and written analysis for missing-source information, a source-contradicted premise, and an out-of-scope request, including three local model observations.
- Test: Three prompts executed against local Ollama model `qwen2.5:1.5b`; notebook JSON and Markdown links validated.
- [EVAL-AGENT-005] Added task 3 ambiguity traces with three actual local LLM 1 runs, reference behavior, observed errors, and verdicts.
- Test: Three prompts executed against local Ollama model `qwen2.5:1.5b`; results recorded in the task 3 dossier.
- [EVAL-AGENT-004] Aligned the task 2 notebook scenarios with task 1: clarified vague and incomplete briefs, used a paraphrase pair, and tested safe extraction without external action.
- Test: Notebook JSON validated; task 7 reference updated; model calls not run.
- [EVAL-AGENT-003] Replaced the task 2 Markdown report with an executable Jupyter notebook using the project's LLM 1 adapter for three clear-request tests and manual result comparison.
- Test: Notebook JSON and cell structure validated; model calls not run because no local services were active.
- [EVAL-AGENT-002] Split the agent evaluation dossier into one Markdown deliverable per task (seven files).
- Test: Documentation links and task coverage reviewed; inference tests remain unrun because no local services were active.
- [EVAL-AGENT-001] Added a French evaluation dossier defining LLM 1 behavior and 15 test scenarios for relevance, ambiguity, uncertainty, prompt injection, and actions; runtime observations and rates are explicitly left unmeasured because no local services were active.
- Test: Documentation links and scenario coverage reviewed; no inference test run (`docker compose ps` listed no active services).
- [MODEL-CONFIG-001] Moved active LLM and image-embedding model choices to `.env` and documented them in `.env.example`; Compose configuration remains unchanged.
- Test: `docker compose run --rm --no-deps backend python -m unittest discover -s backend/tests -v` passed (16 tests); `docker compose config --quiet` passed.
- [DOCS-009] Added a plain-language backend architecture guide in [docs/architecture-backend-simple.md](docs/architecture-backend-simple.md), describing the text and visual flows for non-technical readers.
- Test: Documentation structure and links reviewed; no automated test run because this change is documentation-only.
- [ANALYSIS-MEMORY-001] Added global in-memory dialogue and delivered-result tracking, duplicate suppression, periodic LLM review, and same-session replacement notifications.
- Test: `docker compose run --rm --no-deps backend python -m unittest discover -s backend/tests -v` passed (23 tests); `docker compose exec -T web npm run build -w web` and `docker compose exec -T web npm run lint -w web` passed.
- [LLM1-RELEVANCE-001] Tightened LLM 1's creative relevance rules and allowed it to return no analysis; irrelevant terms are discarded before delivery.
- Test: `docker compose run --rm --no-deps backend python -m unittest discover -s backend/tests -v` passed (25 tests).
- [FRONT-DEDUPE-001] Normalized repeated live keywords and insights, preferred cleaner terms, and verified replacement metadata decoding.
- Test: `docker compose exec -T web npm run build -w web` and `docker compose exec -T web npm run lint -w web` passed.
- [CONCEPT-RETRACTION-001] Passed same-session displayed terms to LLM 1, validated `removed_concepts`, and wired the WebSocket/UI to remove retracted terms, insights, and related images using visual search keywords.
- Test: `docker compose run --rm --no-deps backend python -m unittest discover -s backend/tests -v` passed (29 tests); `docker compose exec -T web npm run build -w web` and `docker compose exec -T web npm run lint -w web` passed.

## 2026-12-01

- [CONFIDENCE-001] Propagated the LLM confidence level through the WebSocket protocol and showed high confidence as “Certitudes” and medium/low as “Interprétations incertaines”.
- Test: `docker compose exec -T web npm run build`, `docker compose exec -T web npm run lint` and `docker compose exec -T backend python -m unittest discover -s backend/tests -v` not run (execution declined).
- [BACKEND-LOG-001] Added lifecycle and operation logs across WebSocket handling, orchestration, LLM calls, visual processing, storage, and maintenance scripts; logs avoid transcript content, prompts, image bytes, and credentials.
- Test: `docker compose exec -T backend python -m unittest discover -s backend/tests -v` passed (14 tests).

## 2026-11-13

- [WS-DEPENDENCIES-001] Repaired local WebSocket dependency composition and deterministic text analysis.
- Test: dependency module compilation and local orchestrator composition passed.
- Test: direct WebSocket simulation passed after adding `httpx2` to the backend requirements.

- [VISUAL-DB-001] Added database-backed image selection, image retrieval, and visual delivery messaging.
- Test: `python -m unittest discover -s backend/tests -p "test_image_pipeline.py"` passed.
- [STORAGE-001] Connected PostgreSQL image catalog and S3-compatible storage through environment configuration.
- Test: PostgreSQL configuration and S3 adapter checks passed without exposing credentials.
- [STORAGE-002] Added an idempotent PostgreSQL migration and a safe `.env.example` template.
- [STORAGE-003] Accepted the configured `AWS_ENDPOINT_URL_S3` variable for the complete visual pipeline.
- [STORAGE-004] Full pipeline test stopped after the database/S3 stage timed out; analysis and task queue stages passed.
- [STORAGE-005] Removed PostgreSQL image catalog access and switched image discovery to direct object storage listing.
- [STORAGE-006] Aligned object storage image discovery with bucket `assets` and prefix `uploads/`.
- [DOCS-001] Documented concise final-only communication and prohibition of displayed internal reasoning in AGENTS.md.
- [STORAGE-007] Full pipeline test reached object storage but stopped because no matching image was returned.
- [STORAGE-008] Logged the full pipeline test and stopped before image delivery because vector search is not implemented.
- [VECTOR-001] Downloaded EmbeddingGemma through Ollama; vector search needs text metadata because the model embeds text, not image pixels.
- [VECTOR-002] Added Ollama image captioning, EmbeddingGemma vectors, cosine ranking, and a cached S3 vector index.
- Test: visual pipeline and vector-index unit tests passed; Ollama embedding and vision API smoke tests passed.
- [VECTOR-003] Documented caption-based vector indexing and cached S3 index behavior.
- Test: `python -m unittest discover -s backend/tests -p "test_image_pipeline.py"` passed; local Ollama returned 768-dimensional text vectors and an image caption.
- [VECTOR-004] Full pipeline test passed analysis and object-store vector search, but stopped because the bucket contained no indexed images.
- [VECTOR-005] Wired LLM 2 to Ollama Qwen 2.5 1.5B and corrected S3 prefix after discovering images in the bucket root.
- [VECTOR-005] Retested using bucket `hackathon` and prefix `uploads/`; vector search found zero images, so no visual result was emitted.
- [VECTOR-006] Defaulted image discovery to the observed S3 bucket root and disabled Mimo reasoning for faster captions.
- Test: `python -m unittest discover -s tests -p "test_image_pipeline.py"` passed (3 tests); full WebSocket-to-image simulation passed with 5 segments and 10 delivered S3 images (516,924 bytes).
- [VECTOR-007] Return only the image with the highest vector-similarity score.
- [WS-ANALYSE-001] Replaced the per-session WebSocket path with `/ws/analyse`, carried `session_id` in each segment, and connected the visual worker to the same socket.
- Test: `python -m unittest discover -s tests` passed (5 tests), including five contract-valid input segments and mocked LLM2 → RAG → search → fetch → JSON/binary delivery on one connection.
- [LLM1-QWEN-001] Replaced the deterministic WebSocket analysis model with the configured Ollama-backed LLM 1 service, defaulting to Qwen 2.5 1.5B.
- Test: backend unittest suite passed (6 tests); local Qwen smoke test returned an idea and 3 analysis details.

## 2026-11-12

- [NEON-REMOVAL-001] Removed Neon PostgreSQL and Neon S3 startup dependencies and exposed the WebSocket router through the HTTP application.
- Test: WebSocket simulation stopped because no orchestrator is configured in the application.
