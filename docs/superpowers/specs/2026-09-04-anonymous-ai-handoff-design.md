# Anonymous AI Consultation Handoff Design

## Product intent

After a guest chooses a treatment, the iPad must finish the journey with an anonymous consultation number and a concise staff-facing summary. The feature demonstrates a complete handoff without collecting or storing a name, phone number, birth date, gender, or any other direct patient identifier.

The summary is generated in the deployed environment through the existing `agy-api` OpenAI-compatible gateway. The application must remain usable when that service is slow or unavailable, and changing to another OpenAI-compatible model must not require client changes.

## Scope

This increment includes:

- an anonymous consultation receipt returned after treatment selection;
- a multilingual handoff screen telling the guest to pass the iPad to a staff member;
- an LLM provider interface and an OpenAI-compatible implementation configured for `agy-api`;
- deterministic fallback summaries for all four supported locales;
- deployment networking and environment validation;
- automated provider, API, UI, privacy-boundary, and live-gateway smoke tests.

It does not include patient information, consent forms, CRM or EMR integration, marketing consent, diagnosis, treatment suitability decisions, persistence of LLM prompts or responses, an admin consultation inbox, or changes to the ranking algorithm and statistics UI.

## User journey

1. The guest completes the existing two survey steps and reviews recommendations.
2. The guest opens a treatment and selects **Choose this treatment**.
3. The existing anonymous selection is validated and upserted.
4. The API derives a stable display number such as `EC-7K4M2Q` from the submission UUID using a server-side HMAC. The UUID is never displayed.
5. The API asks the configured summary provider for a short summary in the selected locale.
6. The modal closes and a full handoff screen shows the consultation number, chosen treatment, selected concerns and goals, and the summary.
7. The primary instruction asks the guest to pass the iPad to a staff member. **Next guest** clears local progress, creates a new anonymous UUID, and returns to Welcome.

The handoff screen is terminal for that guest. **Next guest** resets the UUID and begins a new journey. Treatment replacement remains possible only before reaching handoff through the existing detail-modal flow; this increment does not add a route from handoff back to the catalog.

## Architecture

### Provider boundary

The server owns this interface:

```ts
export type ConsultationSummaryInput = {
  consultationNumber: string
  locale: Locale
  concerns: string[]
  goals: string[]
  treatment: {
    name: string
    subtitle: string
    duration: string
    downtime: string
    pain: string
  }
}

export type ConsultationSummary = {
  headline: string
  body: string
  staffNote: string
}

export interface ConsultationSummaryProvider {
  generate(input: ConsultationSummaryInput): Promise<ConsultationSummary>
}
```

`OpenAICompatibleSummaryProvider` resolves `chat/completions` relative to a normalized `OPENAI_BASE_URL` with one trailing slash, then calls it with `OPENAI_API_KEY` and `OPENAI_MODEL`. In the current container deployment the exact base URL is `http://agy-api:8000/v1/`, reached over Docker networking. A future OpenAI-compatible API is selected by changing these environment variables; a provider with a different protocol can implement the same interface.

`FallbackSummaryProvider` produces fixed, localized copy from the validated input. `ResilientSummaryProvider` wraps the configured remote provider and uses the fallback on timeout, transport error, non-2xx response, malformed JSON, or schema violation.

### API contract

The existing `POST /api/public/selections` request remains strict and unchanged, so it cannot accept accidental personal-information fields. Its successful response becomes:

```json
{
  "id": "internal-selection-id",
  "consultationNumber": "EC-7K4M2Q",
  "summary": {
    "headline": "상담 준비가 완료되었습니다",
    "body": "탄력과 리프팅 개선에 관심이 있으며 Ultherapy Prime을 선택했습니다.",
    "staffNote": "시술 적합성과 최종 계획은 의료진 상담에서 확인해 주세요."
  },
  "summarySource": "remote"
}
```

`summarySource` is `remote` or `fallback`, keeping the public contract provider-neutral. It is available for tests and operational diagnostics but is not emphasized in the guest UI. Existing `201 created` and `200 updated` semantics remain. The client `submitSelection` return type intentionally changes from a status string to this parsed receipt, superseding the modal-only completion behavior in the anonymous-selection design dated 2026-09-02.

The API validates the selection against the exact published configuration version before creating the provider input. Version `0` retains the existing special meaning of the bundled `defaultAppConfig`, preserving the current default-data and end-to-end flows. It resolves IDs to localized, hospital-published labels on the server; the browser cannot inject arbitrary prompt text.

### Consultation number

The number is derived as `EC-` plus the first six characters of a Crockford Base32-encoded HMAC-SHA-256 digest of the submission UUID. The HMAC uses a dedicated `CONSULTATION_NUMBER_SECRET`, separate from administrator sessions. This makes the display number stable without a schema migration, avoids exposing UUIDs, and makes it impractical to reverse or enumerate source identifiers. Rotating this secret intentionally changes derived display numbers and must therefore happen only between demo sessions.

The existing UUID remains the database idempotency key. No additional patient table is introduced.

## Prompt and response safety

The system instruction requires the model to:

- use only supplied hospital-published facts;
- summarize choices rather than diagnose or determine suitability;
- avoid promises, contraindication claims, invented prices, and new medical facts;
- produce the requested locale;
- return only the three-field JSON object.

The request contains only the fields in `ConsultationSummaryInput`. IP addresses, request headers, UUIDs, credentials, database IDs, free-form patient text, and admin data are excluded. The consultation number is included only so the model can format the handoff consistently; it is not a personal identifier. The deployment treats `agy-api` as a separate processing boundary: tests inspect the outbound JSON and prove that only this allowlisted, non-directly-identifying payload crosses from the beauty-demo API to that gateway.

The response schema rejects unknown fields and enforces non-empty JavaScript code-point maximum lengths: headline 80, body 320, and staff note 200. User-visible output is rendered as text, never HTML.

## Reliability and operations

- Remote generation defaults to a 15-second `AbortSignal.timeout` limit, configurable from 1 to 60 seconds with `OPENAI_TIMEOUT_MS`. The deployed agy gateway was observed completing just after 10 seconds, so 15 seconds preserves remote generation without removing a bounded fallback.
- At most two remote generations run concurrently in one API process; excess requests use the fallback immediately rather than queueing. The current deployment has one API replica, so this is also the deployment-wide limit; a future multi-replica deployment requires a shared limiter.
- The response body has a bounded read size before JSON parsing.
- Provider failures are logged as an error category and duration only. Prompts, model output, API keys, survey answers, UUIDs, and consultation numbers are not logged.
- The selection remains saved when summary generation fails.
- The API health endpoint remains independent of agy availability.
- `compose.yaml` declares external network `agy` with `name: agy_default` and attaches only the API service; the public web container is not attached.
- Startup validates `OPENAI_BASE_URL=http://agy-api:8000/v1/`, `OPENAI_API_KEY`, and `OPENAI_MODEL`. `.env.example` also documents the preferred dedicated `CONSULTATION_NUMBER_SECRET`; existing deployments fall back to the separately domain-prefixed `ADMIN_SESSION_SECRET` until it is configured. Secrets remain in `.env`, which is not copied into images or exposed to Vite.

## UI design

The new handoff view is a calm, full-screen conclusion rather than another modal. It retains the established treatment imagery and typography, but reduces choices to the information staff need:

- large consultation number;
- selected treatment name and thumbnail;
- selected concern and goal chips;
- AI-generated summary with a fixed medical-review notice;
- prominent “Please pass the iPad to a staff member” instruction;
- secondary **Next guest** reset action.

While the request is running, the selection button shows the existing saving state. A fallback result follows the same transition, so an agy outage never strands a guest in the treatment modal. Four-language copy is supplied for all fixed interface text.

`Screen` gains `handoff`, and a version-2 kiosk progress record stores the anonymous receipt in `sessionStorage` so a same-tab refresh restores the handoff. It contains no direct patient identifiers and is removed by **Next guest**, by the wordmark reset action, and when the browser tab closes. Version-1 progress continues to load through migration. The fixed copy uses one consistent **Next guest** meaning in all four locales rather than reusing the older ambiguous “Start over” label.

## Data retention and privacy boundary

The database continues to contain only the current anonymous selection fields: internal row ID, random submission UUID, configuration version, locale, survey choice IDs, treatment ID, and timestamps. The consultation number is derived on demand rather than stored. LLM prompts and responses are not persisted. The browser keeps the anonymous receipt only in same-tab `sessionStorage` for refresh recovery and clears it on **Next guest**.

Because the form contains no direct identifiers and has no free-text input, this increment does not present a personal-information consent checkbox. If names, contact details, photographs, or marketing use are later introduced, they require a separate privacy design and storage policy rather than extension of this payload.

## Testing and acceptance

Automated tests must prove:

- the display number is stable for one UUID, differs for another UUID, and never contains the UUID;
- the remote provider sends only the documented fields and parses valid structured output;
- timeouts, transport failures, concurrency saturation, non-2xx responses, oversized bodies, and malformed output use the localized fallback;
- unknown request fields such as `name`, `phone`, and `birthDate` are rejected by the selection schema;
- a valid selection is upserted before summary generation and returns the receipt contract;
- the same submission updates rather than duplicates the database row and keeps its display number;
- all four locales render the handoff screen, a same-tab refresh restores its anonymous receipt, and **Next guest** resets the journey and number;
- a successful database upsert followed by any remote-provider failure still returns 2xx with `summarySource: "fallback"`, and neither consultation number nor summary is added to the database schema;
- existing version-0 bundled configuration submissions remain valid while the client intentionally adopts the receipt response contract;
- no secret is present in the browser bundle;
- the deployed API container can call `agy-api` through `agy_default` with a synthetic, non-personal test payload.

Acceptance is a complete iPad flow in which choosing a treatment reaches the handoff screen, shows a stable anonymous number and localized summary, continues to work with agy deliberately unavailable, and creates no patient-information fields in storage or network payloads.
