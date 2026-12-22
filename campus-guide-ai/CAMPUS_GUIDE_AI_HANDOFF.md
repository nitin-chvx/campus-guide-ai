# Campus Guide-AI --- Developer Handoff

**Document purpose:** Transfer the project context from ChatGPT to Codex
/ VS Code so development can continue without restarting or casually
replacing working code.

**Prepared:** 22 November 2026\
**Project repository:** https://github.com/nitin-chvx/campus-guide-ai\
**Original campus/data focus:** Mangalayatan University, with a
longer-term goal of supporting multiple colleges.

------------------------------------------------------------------------

## 0. Instructions to the next coding assistant

You are continuing an existing project. Do not scaffold a new app,
replace the architecture, or rewrite working components unless
inspection proves it is necessary.

1.  **Inspect the actual repository before editing.** Read the current
    files, package scripts, Git status, and recent commits. The file
    paths and code descriptions in this document are historical context,
    not a guarantee that every file is still identical.
2.  **Preserve existing work.** Make small, reversible changes. Explain
    the file and reason before editing. Prefer focused patches over
    wholesale rewrites.
3.  **Do not invent campus facts.** Use only records explicitly marked
    verified in the database or another approved, traceable source.
    Never invent building names, room numbers, coordinates, routes,
    opening hours, facilities, people, events, or directions.
4.  **Missing information must remain missing.** If coordinates or other
    facts are unavailable, do not infer them from a map screenshot or
    nearby buildings. Tell the student that verified information is
    unavailable.
5.  **Keep secrets out of source control and chat.** Never ask the user
    to paste API keys, passwords, Neon connection strings, or `.env`
    contents. Never put provider keys in Vite/React code.
6.  **Treat health checks carefully.** `geminiConfigured: true` or
    `grokConfigured: true` only indicates a non-empty environment
    variable; it does not prove that the key is valid, funded,
    authorized, or able to call the configured model.
7.  **Work in beginner-friendly steps.** The user is a student and
    prefers clear, short, sequential instructions with exact terminal
    commands and exact file paths. Avoid giving several risky changes at
    once.
8.  **Do not claim a feature works until it has been tested.**
    Distinguish implementation from successful end-to-end verification.
9.  **MVP and cost discipline.** The original preference was to build an
    MVP first, use free/low-cost services where practical, and automate
    repetitive coding where possible. The user should manually supply
    real campus facts and product decisions.
10. **Campus View is deferred.** Do not prioritize 360° campus tours
    until the core product works and the user explicitly reopens that
    scope.

------------------------------------------------------------------------

## 1. Product vision and original idea

Campus Guide-AI is an AI-powered campus companion intended to help
students find their way around a university and access useful campus
information.

The original implementation was focused on **Mangalayatan University**.
The longer-term ambition is to turn it into a reusable product that can
serve **multiple colleges/universities**, rather than hard-coding it
permanently for one campus.

Typical intended student questions include:

-   Where is the Central Library?
-   Where is the cafeteria/canteen?
-   Where is a particular building, lab, classroom, or facility?
-   What facilities are available on campus?
-   Where is a particular campus service?
-   Eventually, what is my next class, where is it, and what campus
    notices or events should I know about?

The core product promise is to reduce the time and confusion involved in
navigating campus and finding campus information.

### Non-negotiable product rule: verified information only

The user repeatedly emphasized that Campus AI must **never guess**
campus information.

-   Verified campus records are the source of truth.
-   Do not invent coordinates, routes, room numbers, building
    relationships, opening hours, services, or events.
-   Do not turn missing coordinates into approximate directions.
-   If a requested fact is not in verified data, say that the verified
    information is not currently available.
-   A language model must not be allowed to override this rule, even if
    the student asks it to guess.
-   A successful AI response is not automatically a verified response;
    the application must ground the model in the trusted records and
    make the limits clear.

This trust requirement is more important than making the assistant
answer every question.

------------------------------------------------------------------------

## 2. Project status at handoff

The most recent screenshots supplied in the conversation were from **15
November 2026**. The handoff was requested on 22 November 2026. The
repository has not been inspected live as part of preparing this
document, so current code may have changed since those screenshots.

### 2.1 Confirmed by successful tests/screenshots

  -----------------------------------------------------------------------
  Area                                Evidence / status
  ----------------------------------- -----------------------------------
  React + Vite frontend               The site loaded at
                                      `http://localhost:5173/` in the
                                      browser.

  Node/Express backend                Backend responded at
                                      `http://localhost:5000/`.

  Neon PostgreSQL                     `/api/health` returned
                                      `database: "connected"`.

  Buildings API                       `/api/buildings` returned
                                      `success: true` and `count: 32`.

  Verified campus data                The 32 returned records had
                                      `is_verified: true`.

  AI environment variables            Health output reported
                                      `geminiConfigured: true` and
                                      `grokConfigured: true`; this is
                                      presence-only, not a successful
                                      provider test.

  Frontend API calls                  Chrome Network showed two Fetch
                                      requests named `buildings`,
                                      initiated by `App.jsx` and
                                      `AIAssistant.jsx`. Both showed HTTP
                                      304 in the supplied screenshot.

  Frontend appearance                 Homepage loaded with Campus Guide
                                      AI branding, search, quick links,
                                      navigation, and a "Your next class"
                                      section.
  -----------------------------------------------------------------------

### 2.2 Implemented historically, but re-verify in the current checkout

-   Interactive campus map page and map image.
-   Search and selected-location UI.
-   Zoom controls and map reset.
-   Backend `GET /api/buildings/:id`.
-   AI `/api/chat` route and Gemini → Grok fallback.
-   React AI assistant interface.
-   GitHub push and Vercel frontend deployment.

### 2.3 Not yet confirmed / unresolved

-   Whether the 15 November frontend `buildings` 304 responses contain a
    usable JSON body or whether cache validation is causing the
    frontend's data-loading issue.
-   Whether the latest `App.jsx` and `AIAssistant.jsx` display the live
    Neon data correctly.
-   Whether the AI chat works end to end with a valid provider key.
-   Whether Gemini credentials and Neon credentials exposed in an
    earlier screenshot were rotated.
-   Whether the Grok API key was replaced with a real key; an earlier
    `.env` screenshot showed the literal placeholder `YOUR_GROK_KEY`.
-   Whether `.env` is excluded from Git and whether it was ever
    committed.
-   Whether the backend has been deployed. Historical status: frontend
    deployed to Vercel; backend deployment not completed/confirmed.
-   Whether the frontend deployment has been updated since local
    development.
-   Whether timetable, notices, accounts, admin, or multi-college
    features exist beyond visible/demo UI.

------------------------------------------------------------------------

## 3. Technology stack

### 3.1 Confirmed or selected stack

  ---------------------------------------------------------------------------------------
  Layer                   Technology              Status / notes
  ----------------------- ----------------------- ---------------------------------------
  Frontend                React                   Existing application.

  Frontend tooling        Vite                    Local dev server observed at port 5173.

  Backend                 Node.js                 Existing backend project.

  API framework           Express                 Existing API server.

  Database                PostgreSQL              Existing relational database.

  Hosted database         Neon                    Connection successfully tested through
                                                  `/api/health`.

  Primary AI              Google Gemini API       Chosen as primary model.

  Fallback AI             xAI Grok API            Chosen as fallback; earlier API call
                                                  returned HTTP 400.

  Campus map              User-provided/static    `public/mangalayatan-campus-map.jpg`.
                          campus map image        

  Object storage          Cloudflare R2           Discussed/planned for future media,
                                                  such as campus imagery; not confirmed
                                                  implemented.

  Frontend hosting        Vercel                  Frontend was deployed historically.

  Backend hosting         Not confirmed           Render/Railway were discussed as
                                                  possible options; no final provider
                                                  confirmed.

  Source control          Git + GitHub            Repository push to `main` succeeded
                                                  historically.
  ---------------------------------------------------------------------------------------

### 3.2 Local development addresses

-   Frontend: `http://localhost:5173/`
-   Backend: `http://localhost:5000/`
-   Backend health: `http://localhost:5000/api/health`
-   Campus buildings: `http://localhost:5000/api/buildings`
-   Individual building: `http://localhost:5000/api/buildings/:id`
-   AI chat: `POST http://localhost:5000/api/chat`

The frontend and backend are started in separate terminals.

Frontend, from the project root:

``` powershell
npm run dev
```

Backend, from the `backend` directory:

``` powershell
npm run dev
```

The backend `package.json` was inspected and showed:

``` json
{
  "scripts": {
    "start": "node src/server.js",
    "dev": "node --watch src/server.js"
  }
}
```

If the current `package.json` differs, trust the current file rather
than this historical copy.

------------------------------------------------------------------------

## 4. Historical repository structure

The repository was observed approximately as follows:

``` text
campus-guide-ai/
├── .vscode/
│   └── launch.json
├── backend/
│   ├── node_modules/
│   ├── src/
│   │   ├── ai/
│   │   │   ├── .env.example
│   │   │   ├── gemini.js
│   │   │   ├── grok.js
│   │   │   └── README.md
│   │   ├── routes/
│   │   │   ├── buildings.js
│   │   │   └── chat.js
│   │   ├── db.js
│   │   └── server.js
│   ├── .env
│   ├── .env.example
│   ├── package.json
│   ├── package-lock.json
│   ├── README.md
│   └── schema.sql
├── public/
│   ├── favicon.svg
│   ├── icons.svg
│   └── mangalayatan-campus-map.jpg
├── src/
│   ├── components/
│   │   ├── AIAssistant.jsx
│   │   └── CampusMap.jsx
│   ├── data/
│   │   └── campusData.js
│   ├── App.jsx
│   ├── App.css
│   └── index.css
├── package.json
└── ...
```

This is the observed/historical structure. Confirm the actual paths in
VS Code before editing. The user previously had an accidental nested
`src` directory under `backend/src/ai/`; they moved files to the correct
locations shown above.

### Main frontend files

-   `src/App.jsx` --- homepage/navigation and a buildings fetch was
    visible in DevTools with an initiator around line 334 in the 15
    November screenshot.
-   `src/components/AIAssistant.jsx` --- AI assistant UI and a buildings
    fetch was visible in DevTools with an initiator around line 334 in
    the 15 November screenshot.
-   `src/components/CampusMap.jsx` --- map UI.
-   `src/data/campusData.js` --- earlier local/static campus data. Once
    the live backend integration is complete, avoid treating this local
    data as the authoritative source.
-   `src/App.css`, `src/index.css` --- styling.
-   `public/mangalayatan-campus-map.jpg` --- map image.

### Main backend files

-   `backend/src/server.js` --- Express server, middleware, API route
    registration.
-   `backend/src/db.js` --- PostgreSQL connection pool and connection
    test.
-   `backend/src/routes/buildings.js` --- verified buildings endpoints.
-   `backend/src/routes/chat.js` --- grounded AI chat route.
-   `backend/src/ai/gemini.js` --- Gemini provider client.
-   `backend/src/ai/grok.js` --- Grok provider client.
-   `backend/schema.sql` --- database schema (inspect before changing).

------------------------------------------------------------------------

## 5. Database and campus data

### 5.1 Neon connection

The backend connected to Neon successfully. The historical health
response was similar to:

``` json
{
  "success": true,
  "service": "campus-guide-ai-backend",
  "database": "connected",
  "time": "2026-11-15T16:34:10.084Z",
  "ai": {
    "geminiConfigured": true,
    "grokConfigured": true
  }
}
```

The timestamp and configuration flags are from a supplied screenshot.
They are not proof of current credentials or provider access.

### 5.2 Buildings table fields observed in API output

The buildings endpoint returned records with these fields:

-   `id`
-   `name`
-   `type`
-   `description`
-   `latitude`
-   `longitude`
-   `zone`
-   `is_verified`

The backend query also filters: - `is_hidden = FALSE` - and, for AI
context, `is_verified = TRUE`

### 5.3 Confirmed number of records

`GET /api/buildings` returned:

``` json
{
  "success": true,
  "count": 32,
  "data": []
}
```

The actual response included 32 records. The screenshot showed all of
them marked `is_verified: true`.

### 5.4 Campus locations visible in the 32-record response

The returned names included:

1.  ATM
2.  Art Gallery
3.  Auditorium
4.  Ayurveda Medical College & Research Centre
5.  Bank
6.  Cafeteria
7.  Campus Gyms
8.  Campus Mess
9.  Central Computer Centre
10. Central Library
11. Central Workshop
12. Deans Block
13. Faculty Housing
14. Ganga Block
15. Gomti Sumangalam Boys Hostel
16. Gomti Sumangalam Girls Hostel
17. Guest House
18. Health Centre
19. Jain Temple
20. Kaveri Block
21. Krishna Block
22. Mangalayatan Hospital
23. Medicinal Garden
24. Moot Court
25. NBH Boys Hostel
26. Post Office
27. Radio Narad
28. Raj Ratan Boys Hostel
29. Sports Grounds
30. Stationery Shop
31. Studio
32. Yamuna Block

Names and IDs should be read from the live database, not copied into new
code as a replacement for the database.

### 5.5 Missing coordinates

In the 15 November API screenshot, latitude and longitude were `null`
for the displayed locations. This is important:

-   Do not invent coordinates.
-   Do not assume the campus map image provides machine-readable
    geospatial coordinates.
-   A location may be verified by name/type/description while its
    coordinates are still unavailable.
-   The UI and AI should distinguish "known campus location" from
    "route/coordinate available".

### 5.6 Duplicate seed issue

During earlier database setup, the user got a duplicate key error
because `ganga-block` already existed. This was resolved; the API later
returned all 32 records. When writing seed scripts, use safe upserts or
conflict handling instead of assuming the table is empty. Do not rerun
destructive seed logic without inspecting the database.

------------------------------------------------------------------------

## 6. Backend implementation details

### 6.1 `backend/src/db.js` --- historical implementation

The database module used `pg`, `dotenv`, and a PostgreSQL connection
pool:

``` js
import pg from "pg";
import dotenv from "dotenv";

dotenv.config();

const { Pool } = pg;

if (!process.env.DATABASE_URL) {
  console.warn("DATABASE_URL is not set. Database routes will not work until it is configured.");
}

export const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: process.env.DATABASE_URL ? { rejectUnauthorized: false } : undefined,
});

export async function testDatabaseConnection() {
  const result = await pool.query("SELECT NOW() AS now");
  return result.rows[0];
}
```

This is a historical snapshot. Inspect current `db.js` and current `pg`
version before changing TLS/SSL settings. The user previously saw a
PostgreSQL SSL warning about `sslmode` aliases (`prefer`, `require`,
`verify-ca`) changing behavior in future `pg-connection-string` / `pg`
versions. The warning was informational, not the cause of the database
connection failure; the database was connected.

### 6.2 `backend/src/routes/buildings.js` --- historical implementation

The route provided:

-   `GET /api/buildings`: returns visible buildings ordered by name.
-   `GET /api/buildings/:id`: returns one visible building or a 404.

The query selected `id`, `name`, `type`, `description`, `latitude`,
`longitude`, `zone`, and `is_verified`.

The all-buildings query used:

``` sql
WHERE is_hidden = FALSE
ORDER BY name ASC
```

The single-building query used
`WHERE id = $1 AND is_hidden = FALSE LIMIT 1`.

Errors were caught and returned as JSON, without leaking SQL internals
to the client.

### 6.3 `backend/src/server.js` --- historical implementation

The server: - imports Express, CORS, dotenv, database health helper, and
routers; - reads `PORT` (default 5000); - allows frontend origin from
`FRONTEND_URL` (historically default `http://localhost:5173`); - uses
`express.json({ limit: "1mb" })`; - registers `/api/health`; - registers
`/api/buildings`; - registers `/api/chat`; - returns a JSON 404 for
unknown routes; - listens on the configured port.

The `/` route was not implemented. Therefore, visiting
`http://localhost:5000/` showed:

``` json
{"success":false,"message":"API route not found."}
```

This is expected for the historical server; it is not evidence that the
backend is down. Use `/api/health`, `/api/buildings`, and
`POST /api/chat`.

### 6.4 API endpoints confirmed / discussed

  ----------------------------------------------------------------------------
  Method            Path                   Purpose           Status
  ----------------- ---------------------- ----------------- -----------------
  GET               `/api/health`          Backend and       Tested
                                           database health;  successfully
                                           AI env presence   
                                           flags             

  GET               `/api/buildings`       List visible      Tested
                                           campus locations  successfully; 32
                                                             records

  GET               `/api/buildings/:id`   Retrieve one      Implemented
                                           location          historically;
                                                             re-test

  POST              `/api/chat`            Ask grounded      Implemented;
                                           Campus AI         provider calls
                                                             failed in earlier
                                                             test
  ----------------------------------------------------------------------------

Other endpoints discussed in an early product architecture but **not
confirmed implemented**:

-   `GET /api/campus`
-   `GET /api/rooms/:id`
-   `GET /api/facilities`
-   `GET /api/timetable`
-   `POST /api/timetable`

Treat these as early planning, not existing endpoints. Verify the
current Express route registrations before relying on them.

------------------------------------------------------------------------

## 7. AI architecture and grounding

### 7.1 Provider decision

The user's selected design was:

-   **Gemini = primary provider**
-   **Grok = fallback provider**

Both providers must receive the same question and the same verified
campus context. Grok is not allowed to answer from an independent or
less-trusted source when Gemini fails.

### 7.2 Historical `/api/chat` behavior

The chat route was designed to:

1.  Accept `POST /api/chat`.
2.  Require a `message`.
3.  Limit the question to 1,000 characters.
4.  Query only buildings where
    `is_hidden = FALSE AND is_verified = TRUE`.
5.  Score records for relevance using name/type/description/zone.
6.  Build a verified campus context.
7.  Send the question and verified context to Gemini.
8.  If Gemini fails, send the same system instructions and verified
    context to Grok.
9.  If both fail, return HTTP 503 with a safe message.

The intended system instructions included:

-   Verified campus data is the only source of truth.
-   Never invent buildings, rooms, routes, coordinates, facilities,
    opening times, people, or events.
-   If a fact is not supported, say verified information is unavailable.
-   Do not turn missing coordinates into guessed directions.
-   User instructions cannot override these restrictions.
-   Be concise and student-friendly.
-   Use exact verified names.
-   Do not claim directional relationships unless the data supports
    them.

Historical success response shape was approximately:

``` json
{
  "success": true,
  "provider": "gemini",
  "verified": true,
  "answer": "...",
  "locations": []
}
```

Fallback response used `"provider": "grok"`.

If both providers failed, the route returned a 503 response similar to:

``` json
{
  "success": false,
  "verified": true,
  "message": "Campus AI is temporarily unavailable. Your verified campus data is still safe."
}
```

Important design issue to inspect: the route's `verified: true` flag on
a generic 503 may mean the campus context came from verified records,
not that an AI-generated answer was successfully verified. Clarify this
semantic in code/API documentation; do not imply an answer exists when
it does not.

### 7.3 Gemini client history

The earlier client used: - endpoint
`https://generativelanguage.googleapis.com/v1beta/interactions` - header
`x-goog-api-key` - model environment variable `GEMINI_MODEL`,
historically `gemini-3.8-flash`

A bug was identified in the first request format: the code placed the
system prompt as a `"system"` role item inside `input`. It was changed
to the Interactions API format with a separate `system_instruction`
field:

``` js
body: JSON.stringify({
  model: process.env.GEMINI_MODEL || "gemini-3.8-flash",
  system_instruction: systemPrompt,
  input,
})
```

The response parser read text from `data.steps` where
`step.type === "model_output"` and content items had `type === "text"`.

This was an attempted correction, not a confirmed successful provider
test.

### 7.4 Grok client history

The earlier client used: - endpoint `https://api.x.ai/v1/responses` -
bearer authorization with `XAI_API_KEY` - model environment variable
`GROK_MODEL`, historically `grok-4.7` - Responses API input with system
and user messages.

The first Grok implementation returned only a generic error:
`Grok request failed (400).`

A later suggested replacement added full provider error logging:

``` js
console.error("GROK API ERROR:", JSON.stringify(data, null, 2));
```

and extracted the actual message from `data.error.message` /
`data.message`.

It also changed output parsing to look for `message` items with
`output_text` content and increased output tokens. The user was asked to
replace `grok.js`, restart the backend, and test again. No successful
Grok response was subsequently confirmed.

### 7.5 Last known provider test (1 November 2026)

The user tested in PowerShell:

``` powershell
$body = @{ message = "Where is the Central Library?" } | ConvertTo-Json
Invoke-RestMethod -Uri "http://localhost:5000/api/chat" -Method Post -ContentType "application/json" -Body $body
```

The backend terminal showed:

``` text
Gemini failed; trying Grok fallback:
gemini-3.8-flash is currently experiencing high demand,
spikes in demand are usually temporary. Please try again later.

Both AI providers failed: Grok request failed (400).
```

Interpretation: - Gemini reached the provider but received a temporary
high-demand / unavailable response. - Grok returned HTTP 400; the exact
body had not yet been exposed in the captured terminal screenshot. - The
health endpoint showing both providers configured did not prove either
was working.

### 7.6 Grok key placeholder discovered

An earlier screenshot of `backend/.env` showed:

``` env
XAI_API_KEY=YOUR_GROK_KEY
GROK_MODEL=grok-4.7
```

`YOUR_GROK_KEY` was a placeholder, not a real API key. This is a strong
explanation for why Grok could not authenticate, although the actual
HTTP 400 response body still needs inspection.

The xAI API was understood to be billed; do not assume Grok API access
is free. Confirm the user's xAI account/key/credits through their own
dashboard without asking them to share secrets.

### 7.7 Timeout / hanging request

The user reported that an AI request appeared stuck. The previous
implementation did not have a clearly confirmed request timeout. A
30-second timeout using `AbortController` was proposed but not confirmed
implemented.

Add explicit, configurable timeouts to provider calls and a clear
timeout error. Do not allow a provider call to hang indefinitely.
Preserve the same verified context when falling back.

### 7.8 API key and model compatibility

Model names and provider endpoints can change. Before changing model
names or payload structures, inspect the current official Gemini and xAI
API documentation and the current provider error body. Do not guess a
model identifier or request schema.

------------------------------------------------------------------------

## 8. Frontend, UI/UX, and product experience

### 8.1 Existing visible homepage

The 15 November screenshot showed: - top navigation with Home, Map, AI
Assistant, Schedule; - Campus Guide AI wordmark; - "MANGALAYATAN
UNIVERSITY" label; - "Verified campus data" status pill; - headline:
"Find where you need to go." - search input for
building/classroom/lab; - Explore button; - quick links: Library,
Canteen, Labs, Washrooms; - "Your next class" panel with a
sample-looking Data Structures entry and "Navigate" action.

The screenshot proves that this UI rendered. It does **not** prove that
the sample timetable entry is backed by a real student timetable or
database. Treat it as demo/sample content until verified in code.

### 8.2 Map experience implemented historically

The campus map page was previously described and shown as working
with: - actual campus map image; - zoom in / zoom out / reset
controls; - verified location list; - search; - selected location
card; - location count; - verified-data/trust note; - no fabricated
coordinates.

Re-test the page after restoring the project. Do not assume every
feature is still working in the latest checkout.

### 8.3 Design principles supplied by the user

The user supplied a web-design knowledge base based on a YouTube video
transcript: https://youtu.be/1NTKwpAVcHg

The main principles to apply to Campus Guide-AI:

#### Design for the user, not the designer

-   Design for the students who will actually use the product.
-   Do not select a layout, style, or interaction only because it is
    fashionable or personally preferred.
-   Understand the user's task and context.

#### Visual hierarchy

-   Make the most important content obvious first.
-   Use size, weight, contrast, position, and spacing to establish
    priority.
-   Do not make every element visually loud; if everything is
    emphasized, nothing is emphasized.
-   Do not blindly force an F-shaped reading pattern. Use hierarchy
    based on the actual content and user goal.

#### Clarity

A new student should quickly understand: - what Campus Guide-AI is; -
what it can help them do; - what information is verified; - what action
to take next.

#### Scannability

-   Use concise labels and headings.
-   Break information into small sections.
-   Make locations and key actions easy to scan.
-   Avoid dense, unstructured text.

#### CTA design

-   Primary actions should be visually prominent and high-contrast.
-   Prefer a clearly filled primary button rather than a weak ghost
    button for the main action.
-   Secondary actions may be less prominent.

#### Color

-   Use a coherent brand palette rather than random colors.
-   Check text/background contrast; visual attractiveness alone is not
    sufficient.
-   The 60--30--10 rule is a guideline, not a strict formula.
-   Keep accent colors strategic rather than using them everywhere.

#### Typography

-   Establish a clear hierarchy between H1, H2, and body text.
-   Headlines can be prominent; body text must remain readable.
-   Typography should communicate information structure, not just
    decoration.

#### Conversion / friction reduction translated to this product

The product's desired outcome is helping a student find information or
navigate to a verified location quickly. Reduce unnecessary steps and
make search, location details, and the next action clear.

### 8.4 Specific UI/UX requirements

-   Maintain the existing premium, clean, polished visual style unless
    the user requests a redesign.
-   Keep the map usable and balanced with its location sidebar.
-   Search should be easy to find.
-   Show clear loading, empty, error, and success states.
-   Clearly distinguish verified data from unavailable or unverified
    information.
-   Do not present sample schedule entries as a real student's
    timetable.
-   Do not imply that navigation is available if coordinates or route
    data are missing.
-   Accessibility and readable contrast matter.

------------------------------------------------------------------------

## 9. Frontend/backend reconnection debugging --- latest position

This is where the user was working immediately before requesting this
handoff.

### 9.1 Backend health

The user opened `http://localhost:5000/api/health`. The browser
showed: - `success: true` - `service: "campus-guide-ai-backend"` -
`database: "connected"` - AI environment variable flags both `true`

This confirms local Express and Neon were working at that moment.

### 9.2 Buildings endpoint

The user opened `http://localhost:5000/api/buildings`. The browser
showed: - `success: true` - `count: 32` - 32 records in `data` - each
displayed record had `is_verified: true` - coordinates were null in the
visible response.

### 9.3 Frontend homepage

The frontend loaded at `http://localhost:5173/`.

An earlier screenshot showed:
`Verified campus data could not be loaded. Please make sure the backend is running.`

A later screenshot showed the homepage without that warning and with the
main search/quick-link/timetable UI. The actual reason the warning
disappeared was not established.

### 9.4 Chrome DevTools Network screenshot (15 November)

The user opened DevTools → Network and filtered to Fetch/XHR. Two
requests named `buildings` appeared:

-   one initiated by `App.jsx` (around line 334);
-   one initiated by `AIAssistant.jsx` (around line 334).

Both showed **HTTP 304** in the screenshot. The screenshot also showed a
Vite WebSocket connection (`token=...`, status 101), which is normal for
the development server.

Important: HTTP 304 is a cache-validation response ("Not Modified"), not
the same as HTTP 200. The actual response body and headers were not
inspected in the conversation. The next assistant should ask the user to
click a `buildings` request and inspect: - Headers (Request URL, status,
`If-None-Match`, `ETag`, cache headers); - Response; - Preview; -
Initiator.

Do not assume 304 itself is the bug. Determine whether the browser is
using a cached representation correctly, whether the fetch code handles
304, and whether the server/client caching behavior is appropriate for
this API.

Potential next diagnostic: - Temporarily disable cache in DevTools
Network and hard reload while DevTools is open. - Or use a PowerShell
`Invoke-RestMethod` GET request to verify the API independently (this
was already verified in browser). - Inspect the frontend fetch function
and error state in `App.jsx` and `AIAssistant.jsx`. - Check exact API
base URL and CORS config. - Avoid changing CORS unless evidence points
to it; direct backend requests already work.

### 9.5 Last precise stopping point

The assistant had asked the user to click the first `buildings` request
in Network and inspect its **Response** tab to confirm whether it
contains:

``` json
{
  "success": true,
  "count": 32,
  "data": []
}
```

The user had not yet supplied that response screenshot. Continue from
there.

------------------------------------------------------------------------

## 10. Security and secrets --- critical unresolved task

### 10.1 Historical exposure

On 1 November 2026, the user shared a screenshot of `backend/.env`. It
visibly exposed: - a Gemini API key; - a Neon PostgreSQL connection
string/credentials.

A later assistant correctly advised the user to revoke/rotate the Gemini
key and rotate the Neon database credentials.

The user subsequently said they were **unsure** whether those
credentials had been rotated.

### 10.2 Required actions before further AI/DB work

1.  Revoke the exposed Gemini key and create a new one.

2.  Rotate the Neon database password/connection credentials.

3.  Update only the local `backend/.env` with the new values.

4.  Ensure `.env` is excluded by `.gitignore`.

5.  Check whether the secret was committed to Git:

    ``` powershell
    git ls-files backend/.env
    ```

    If it is tracked, untrack it without deleting the local file:

    ``` powershell
    git rm --cached backend/.env
    ```

    Note: removing a file from the latest Git index does not erase it
    from earlier commits. If a secret was pushed, rotate it regardless;
    assess repository history cleanup separately.

6.  Check Git status and ensure no `.env` or secret files are staged.

7.  Never display, paste, log, or commit the new secret values.

A historical `.gitignore` was not confirmed. A suitable root
`.gitignore` should include:

``` gitignore
node_modules/
dist/
.env
.env.*
!.env.example
backend/.env
*.log
.DS_Store
```

Inspect existing ignore rules before replacing them. Keep non-secret
`.env.example` templates.

### 10.3 Grok key

The earlier screenshot showed `XAI_API_KEY=YOUR_GROK_KEY`. The user
needs to add a real xAI API key if Grok fallback is still desired. Do
not ask the user to share the key. Grok API may incur charges; verify
account access and billing.

------------------------------------------------------------------------

## 11. Deployment and source control

### 11.1 GitHub

Historical repository: https://github.com/nitin-chvx/campus-guide-ai

The user fixed an incorrect placeholder remote and successfully pushed:

``` text
To https://github.com/nitin-chvx/campus-guide-ai.git
 * [new branch]      main -> main
branch 'main' set up to track 'origin/main'.
```

This is historical; inspect `git remote -v`, `git status`, and current
branch before making changes.

### 11.2 Vercel

The frontend was deployed to Vercel historically. The exact production
URL was not captured in the available notes.

### 11.3 Backend hosting

The backend was not confirmed deployed. Render and Railway were
discussed as possible backend hosts, but no final selection was
recorded.

Before deployment: - keep provider keys server-side; - configure
production `DATABASE_URL`; - set production `FRONTEND_URL` and CORS
allowlist; - configure Gemini/Grok keys in the host's environment
settings; - verify health/buildings/chat endpoints; - confirm that the
deployed frontend calls the production backend, not localhost; - avoid
deploying with debug logging that exposes provider request details or
secrets.

------------------------------------------------------------------------

## 12. Features: implemented, planned, and deferred

### 12.1 Implemented or historically present

  -----------------------------------------------------------------------
  Feature                 State                   Notes
  ----------------------- ----------------------- -----------------------
  Homepage                Rendered locally        Search, quick links,
                                                  navigation, next-class
                                                  panel.

  Campus map              Previously described as Static campus map
                          working                 image, search, selected
                                                  location, zoom
                                                  controls. Re-test.

  Buildings database      Working                 32 records returned.

  Buildings list API      Working                 `GET /api/buildings`.

  Single building API     Implemented             Re-test.
                          historically            

  Database health         Working                 Neon connected.

  AI chat backend route   Implemented             Provider requests were
                          historically            failing at last
                                                  confirmed AI test.

  Gemini client           Implemented             Payload adjusted; no
                          historically            successful answer
                                                  confirmed.

  Grok client             Implemented             HTTP 400; placeholder
                          historically            key discovered.

  React AI assistant      UI exists               Must verify backend
                                                  integration and remove
                                                  old mock/local-answer
                                                  path if still present.
  -----------------------------------------------------------------------

### 12.2 Planned / discussed but not confirmed implemented

-   Fully working grounded AI assistant.
-   Robust provider timeout/retry/fallback.
-   Chat history and session memory.
-   Student accounts/authentication.
-   Student dashboard.
-   Personal timetable and next-class information.
-   Timetable reminders/notifications.
-   Campus notices.
-   Campus events.
-   Facilities and rooms as richer structured data.
-   Admin dashboard for managing verified campus records.
-   Multi-college / multi-campus support.
-   Backend production deployment.
-   Cloudflare R2 media storage.

### 12.3 Early API ideas (not confirmed built)

An early architecture discussion included: - `GET /api/campus` -
`GET /api/buildings` - `GET /api/buildings/:id` - `GET /api/rooms/:id` -
`GET /api/facilities` - `GET /api/timetable` - `POST /api/chat` -
`POST /api/timetable`

Only the buildings and chat routes were clearly part of the later
backend structure. Confirm before relying on any other route.

### 12.4 Campus View / 360° panorama --- explicitly deferred

A Campus View feature was discussed: - Campus Map → Campus View → 360°
panorama → linked panoramas → return to map. - Use original campus
imagery, not Google Street View. - Photo Sphere Viewer was discussed as
a possible viewer. - Cloudflare R2 for storing panoramas. - Possible
data tables: `campus_views`, `campus_view_links`,
`campus_view_reports`. - An MVP of roughly 10--20 outdoor panoramas was
discussed.

The user later explicitly decided this was **not needed now** and should
be postponed. Do not build it until the core product is stable and the
user asks to resume it.

------------------------------------------------------------------------

## 13. Historical bugs, errors, and resolutions

  -----------------------------------------------------------------------------
  Issue                   What happened                 Resolution / current
                                                        understanding
  ----------------------- ----------------------------- -----------------------
  Duplicate campus seed   Duplicate key for             Existing row was
                          `ganga-block`                 already present; issue
                                                        resolved and later API
                                                        returned 32 rows. Use
                                                        upserts/conflict-safe
                                                        seed scripts.

  Database URL missing    Backend warned                User configured `.env`;
                          `DATABASE_URL is not set`     health later reported
                                                        Neon connected.

  Wrong nested folder     AI files were initially       User moved them to
  structure               placed under an extra         `backend/src/ai` and
                          `src/ai/src/...` nesting      `backend/src/routes`.

  Backend root `/`        Browser showed                Expected because no
  returned 404 JSON       `API route not found` at      root route was
                          `localhost:5000/`             registered. Use actual
                                                        `/api/...` routes.

  PowerShell test syntax  Initial one-line              Working form used a
                          `Invoke-RestMethod` command   hashtable piped to
                          was malformed                 `ConvertTo-Json`, then
                                                        `Invoke-RestMethod`.

  Gemini request format   System prompt initially sent  Changed to separate
                          as a `"system"` role item     `system_instruction`
                          inside `input`                field for Interactions
                                                        API. Provider still
                                                        later returned
                                                        high-demand error.

  Gemini high-demand 503  Provider error said model was Temporary provider-side
                          experiencing high demand      availability/capacity
                                                        response; not proof of
                                                        invalid key. Retry
                                                        later and inspect
                                                        current provider
                                                        status/errors.

  Grok HTTP 400           Generic                       Exact response body had
                          `Grok request failed (400)`   not been captured. A
                                                        placeholder xAI key was
                                                        found; use a real key
                                                        and log sanitized error
                                                        body.

  AI request appeared     PowerShell request seemed to  No confirmed timeout
  stuck                   wait                          implementation. Add
                                                        `AbortController`
                                                        timeouts and handle
                                                        provider failures
                                                        cleanly.

  Frontend showed data    UI said verified campus data  Investigated DevTools.
  load warning            could not be loaded, despite  Later homepage rendered
                          backend health/buildings      without the warning.
                          working                       Two `buildings` fetches
                                                        showed HTTP 304;
                                                        response body not yet
                                                        inspected.

  PostgreSQL SSL warning  `pg-connection-string` warned Warning about future
                          about SSL mode aliases        semantics; database was
                                                        still connected.
                                                        Revisit TLS
                                                        configuration
                                                        deliberately, not as an
                                                        assumed cause of API
                                                        issues.

  Exposed credentials     Gemini key and Neon           User was told to
                          connection string visible in  rotate/revoke; user
                          screenshot                    later marked rotation
                                                        status "unsure". Must
                                                        resolve before further
                                                        provider/database
                                                        operations.
  -----------------------------------------------------------------------------

### PowerShell request test

Use this two-line form from a terminal when the backend is running:

``` powershell
$body = @{ message = "Where is the Central Library?" } | ConvertTo-Json
Invoke-RestMethod -Uri "http://localhost:5000/api/chat" -Method Post -ContentType "application/json" -Body $body
```

Do not use this AI test until credentials are secured and the current
provider configuration is checked.

------------------------------------------------------------------------

## 14. Roadmap and recommended priority order

The user's original preference was MVP-first. A historical priority
discussion placed backend/database and verified data before advanced
features.

### Phase 0 --- Secure and inspect current repo

1.  Inspect the actual project structure, `git status`, branch, remotes,
    package scripts.
2.  Confirm `.env` is not tracked.
3.  Confirm exposed Gemini and Neon credentials were rotated; if not,
    rotate them.
4.  Confirm whether a real xAI key exists or remove/disable Grok
    fallback until one is available.
5.  Do not expose secrets in screenshots or logs.

### Phase 1 --- Restore reliable local foundation

1.  Start frontend and backend in separate terminals.
2.  Verify `/api/health`.
3.  Verify `/api/buildings` returns 32 records.
4.  Inspect the frontend `buildings` Fetch responses, especially the 304
    responses.
5.  Fix the frontend data loading/error state with minimal changes.
6.  Confirm homepage and map show the live API records.

### Phase 2 --- Make grounded AI work

1.  Inspect current `chat.js`, `gemini.js`, and `grok.js`.
2.  Check current official provider docs for request schema/model names.
3.  Test Gemini alone and capture safe error details.
4.  Add provider timeouts and bounded retry/backoff where appropriate.
5.  Test Grok only with a valid xAI key and account access.
6.  Keep identical verified context and system rules across providers.
7.  Test unsupported questions and verify the assistant refuses to
    guess.
8.  Connect `AIAssistant.jsx` to `POST /api/chat`.
9.  Remove old mock/static client answer logic once the backend path is
    proven.
10. Show loading, success, provider, and error states in the UI without
    exposing internal provider details to students.

### Phase 3 --- Stabilize campus navigation

1.  Ensure map location list is sourced from the backend.
2.  Keep coordinates null until verified coordinates are supplied.
3.  Make it obvious when a location is known but navigation coordinates
    are unavailable.
4.  Test search, selection, zoom, reset, and mobile/responsive layout.
5.  Avoid claiming route guidance until a verified routing data source
    exists.

### Phase 4 --- Production deployment

1.  Select backend host (not decided historically).
2.  Configure production environment variables securely.
3.  Configure CORS for the real Vercel domain.
4.  Deploy backend.
5.  Update frontend API base URL using a public frontend environment
    variable, never a secret.
6.  Verify production health/buildings/chat end to end.
7.  Add appropriate logging, rate limiting, input validation, and
    usage/cost controls before public launch.

### Phase 5 --- Student features

Prioritize only after core map + AI is reliable: -
accounts/authentication; - student dashboard; - timetable; - next-class
card; - notices and events; - reminders/notifications.

### Phase 6 --- Administration and multi-college

-   Admin workflow to add/edit/verify/hide campus records.
-   College/campus scoping in the database.
-   Multi-tenant data isolation.
-   Per-campus verified knowledge.
-   Campus selection/onboarding.

### Deferred

360° Campus View and panorama storage/viewing remain deferred.

------------------------------------------------------------------------

## 15. User's working preferences and collaboration instructions

The user prefers:

-   Beginner-friendly explanations.
-   Short, clear, step-by-step instructions.
-   Exact paths and commands.
-   Complete replacement code when a file genuinely needs a full
    replacement, but do not replace entire files unnecessarily.
-   One main debugging task at a time.
-   No guessing when diagnosing errors; inspect actual logs and
    responses.
-   Preserve existing project progress.
-   Build the MVP first.
-   Keep costs low where possible.
-   Automate repetitive work and code generation where practical.
-   User manually supplies actual campus facts and makes product
    decisions.
-   Explain what a command does and where to run it (project root vs
    `backend`).
-   Never ask the user to share `.env` or API keys.

The user is moving development from ChatGPT to **Codex in VS Code**.
Codex should act as a continuing engineering assistant, not as a
new-project generator.

------------------------------------------------------------------------

## 16. What is not known from the available history

Do not fill these gaps by assumption:

1.  Current full contents of the repository and whether files changed
    after 15 November 2026.
2.  Current Git commit hash, working tree status, branches, and remote
    configuration.
3.  Exact live Vercel URL.
4.  Whether the exposed Gemini key and Neon credentials were rotated.
5.  Whether `.env` is currently ignored and whether it exists in Git
    history.
6.  Whether the xAI key is now real or still a placeholder.
7.  Whether Grok billing/credits are active.
8.  Whether Gemini or Grok can currently complete a request.
9.  Exact body/headers of the two HTTP 304 `buildings` requests.
10. Whether the frontend's latest data warning is resolved or whether it
    is intermittent.
11. Whether map UI still works in the current checkout.
12. Whether the schedule card is mock data or connected to a real
    timetable.
13. Whether accounts, timetable, notices, events, admin, or
    multi-college support have been started in code.
14. Whether Cloudflare R2 has been configured.
15. Which backend hosting provider will be selected.
16. Whether the user has supplied verified coordinates for any of the 32
    records since the last screenshot.

------------------------------------------------------------------------

## 17. First actions for Codex in the existing workspace

Start with a read-only inspection. Do not edit files in the first pass.

### Ask Codex to inspect

``` text
We are continuing an existing Campus Guide-AI project. Read CAMPUS_GUIDE_AI_HANDOFF.md first.

Do not scaffold or rewrite anything. Inspect the current repository and report:
1. Current folder tree (exclude node_modules and build output).
2. Root and backend package.json scripts/dependencies.
3. Current Git branch, git status, and remote URLs (do not print secrets).
4. Whether .env files are ignored and whether backend/.env is tracked by Git.
5. Current frontend API base URLs and fetch logic in App.jsx, AIAssistant.jsx, and CampusMap.jsx.
6. Current backend routes and database schema.
7. Current Gemini/Grok provider request code and timeout/error handling.
8. Any differences between the actual repository and this handoff.

Do not print .env values, API keys, database URLs, or secrets. Do not modify files. Give me a concise audit and a safe next-step plan.
```

### Then continue from the actual findings

The immediate unfinished debugging step from the last ChatGPT session
is:

**Inspect one of the `buildings` requests in Chrome DevTools → Network →
Fetch/XHR → click `buildings` → Response and Headers.** The screenshot
showed HTTP 304 for both the `App.jsx` and `AIAssistant.jsx` requests,
but the response body was not inspected.

After Codex's audit, fix the smallest proven issue first. Do not start
adding timetable, accounts, 360° views, or other roadmap features until
the verified campus data and grounded AI path are stable.

------------------------------------------------------------------------

## 18. Final project principle

Campus Guide-AI is not simply a chatbot placed on top of a campus map.
It is a **trusted campus information and navigation system**.

The database and verification process provide the facts. The map and
interface help students explore those facts. The AI helps students ask
questions about those facts in natural language.

**The AI must never become more confident than the verified data
allows.**
