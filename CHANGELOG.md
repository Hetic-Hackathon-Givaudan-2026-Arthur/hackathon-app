## 2026-12-02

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
