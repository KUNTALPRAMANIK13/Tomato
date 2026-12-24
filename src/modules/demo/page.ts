export const DEMO_HTML = String.raw`<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <meta name="theme-color" content="#17251d" />
    <title>Tomato Live | Guided API test</title>
    <style>
      :root {
        color-scheme: light;
        font-family: Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
        color: #17251d;
        background: #f4f6f1;
        font-synthesis: none;
        text-rendering: optimizeLegibility;
      }
      * { box-sizing: border-box; }
      body { margin: 0; min-width: 320px; }
      a { color: inherit; }
      .hero {
        color: #f7f8f4;
        background:
          radial-gradient(ellipse at 87% 15%, rgba(244, 115, 74, .24), transparent 28rem),
          #17251d;
      }
      header, .hero-content, main, footer { width: min(1120px, calc(100% - 2.5rem)); margin: 0 auto; }
      header {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 1rem;
        min-height: 76px;
        border-bottom: 1px solid rgba(255, 255, 255, .13);
      }
      .brand { display: flex; align-items: center; gap: .7rem; font-weight: 760; letter-spacing: -.03em; }
      .brand-mark {
        display: grid;
        width: 2.3rem;
        height: 2.3rem;
        place-items: center;
        border-radius: .75rem;
        background: #f16a43;
        color: #fff;
        font-size: 1.15rem;
      }
      .header-links { display: flex; gap: .55rem; }
      .header-links a {
        padding: .55rem .8rem;
        border: 1px solid rgba(255, 255, 255, .22);
        border-radius: .65rem;
        color: #f7f8f4;
        font-size: .82rem;
        text-decoration: none;
      }
      .header-links a:hover { background: rgba(255, 255, 255, .1); }
      .hero-content { padding: clamp(2.5rem, 7vw, 5rem) 0 3rem; }
      .eyebrow {
        margin: 0 0 .85rem;
        color: #ffad8e;
        font-size: .75rem;
        font-weight: 800;
        letter-spacing: .14em;
        text-transform: uppercase;
      }
      h1 { max-width: 780px; margin: 0; font-size: clamp(2.4rem, 6vw, 4.5rem); line-height: .99; letter-spacing: -.065em; }
      .hero-copy { max-width: 680px; margin: 1.2rem 0 0; color: #c9d4cb; font-size: 1.02rem; line-height: 1.65; }
      .totals { display: flex; flex-wrap: wrap; gap: .75rem; margin-top: 1.8rem; }
      .total {
        display: flex;
        align-items: baseline;
        gap: .5rem;
        padding: .72rem .95rem;
        border: 1px solid rgba(255, 255, 255, .16);
        border-radius: .75rem;
        background: rgba(255, 255, 255, .06);
      }
      .total strong { color: #fff; font-size: 1.25rem; }
      .total span { color: #c9d4cb; font-size: .8rem; }
      main { padding: 2rem 0 3.5rem; }
      .section-heading {
        display: flex;
        align-items: end;
        justify-content: space-between;
        gap: 1rem;
        margin: 0 0 1rem;
      }
      h2 { margin: 0; font-size: 1.35rem; letter-spacing: -.035em; }
      .muted { color: #68766d; font-size: .84rem; }
      .rubric { display: grid; gap: .65rem; }
      details, .benchmark, .bonus {
        border: 1px solid #dfe5dc;
        border-radius: .9rem;
        background: #fff;
        box-shadow: 0 8px 26px rgba(20, 38, 27, .035);
      }
      details[open] { border-color: #c8d5c9; }
      summary {
        display: grid;
        grid-template-columns: minmax(0, 1fr) auto auto;
        align-items: center;
        gap: 1rem;
        min-height: 76px;
        padding: .9rem 1.1rem;
        list-style: none;
        cursor: pointer;
      }
      summary::-webkit-details-marker { display: none; }
      .item-title { display: flex; align-items: center; gap: .8rem; min-width: 0; }
      .number {
        display: grid;
        flex: 0 0 2rem;
        height: 2rem;
        place-items: center;
        border-radius: .65rem;
        background: #f2f5ef;
        color: #48604d;
        font-size: .72rem;
        font-weight: 800;
      }
      .item-title strong { display: block; font-size: .94rem; }
      .item-subtitle { display: block; margin-top: .2rem; color: #748077; font-size: .76rem; }
      .points { white-space: nowrap; color: #374c3d; font-size: .84rem; font-weight: 800; }
      .badge {
        white-space: nowrap;
        padding: .38rem .58rem;
        border-radius: 999px;
        background: #edf5ed;
        color: #286044;
        font-size: .7rem;
        font-weight: 800;
      }
      .badge.warn { background: #fff0e8; color: #a84325; }
      .badge.neutral { background: #eef1f3; color: #52616a; }
      .detail {
        padding: 0 1.1rem 1.1rem 3.9rem;
        color: #526158;
        font-size: .86rem;
        line-height: 1.6;
      }
      .detail p { margin: 0 0 .65rem; }
      .detail p:last-child { margin-bottom: 0; }
      code {
        padding: .12rem .32rem;
        border-radius: .3rem;
        background: #f0f3ef;
        color: #304337;
        font: .82em ui-monospace, SFMono-Regular, Consolas, monospace;
      }
      .evidence { display: flex; flex-wrap: wrap; gap: .4rem; margin-top: .55rem; }
      .evidence code { padding: .34rem .5rem; }
      .benchmark {
        margin-top: 1.6rem;
        padding: clamp(1.1rem, 3vw, 1.6rem);
        border-color: #f0cbb8;
        background: linear-gradient(115deg, #fff 15%, #fff8f4);
      }
      .benchmark-head { display: flex; align-items: start; justify-content: space-between; gap: 1rem; }
      .benchmark h2 { font-size: 1.15rem; }
      .benchmark-intro { margin: .45rem 0 1rem; color: #68766d; font-size: .84rem; line-height: 1.5; }
      .metrics { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: .6rem; }
      .metric { padding: .8rem; border: 1px solid #f0e2d9; border-radius: .7rem; background: rgba(255,255,255,.82); }
      .metric span { display: block; color: #7a8179; font-size: .7rem; }
      .metric strong { display: block; margin-top: .35rem; color: #27392e; font-size: 1.08rem; }
      .benchmark-note { margin: 1rem 0 0; color: #994123; font-size: .83rem; font-weight: 650; line-height: 1.5; }
      .commands { display: grid; grid-template-columns: 1fr 1fr; gap: .65rem; margin-top: 1rem; }
      .command { padding: .7rem .8rem; border-radius: .65rem; background: #f1f3ee; }
      .command span { display: block; margin-bottom: .35rem; color: #748077; font-size: .7rem; }
      .bonus {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 1rem;
        margin-top: 1rem;
        padding: 1.1rem 1.25rem;
        border-color: #d7d9f2;
        background: #f8f8ff;
      }
      .bonus h2 { font-size: 1rem; }
      .bonus p { margin: .35rem 0 0; color: #687084; font-size: .82rem; line-height: 1.5; }
      .bonus-value { color: #5549a5; font-size: 1.2rem; font-weight: 850; white-space: nowrap; }
      .runner {
        margin: 0 0 2.25rem;
        padding: clamp(1.1rem, 3vw, 1.6rem);
        border: 1px solid #dfe5dc;
        border-radius: .95rem;
        background: #fff;
        box-shadow: 0 8px 26px rgba(20, 38, 27, .035);
      }
      .runner-top { display: flex; align-items: start; justify-content: space-between; gap: 1rem; }
      .runner h2 { font-size: 1.2rem; }
      .runner-copy { max-width: 760px; margin: .5rem 0 1rem; color: #68766d; font-size: .86rem; line-height: 1.55; }
      .warning {
        margin: 0 0 1rem;
        padding: .8rem .9rem;
        border: 1px solid #f0d7b6;
        border-radius: .65rem;
        background: #fff8ec;
        color: #74532a;
        font-size: .8rem;
        line-height: 1.5;
      }
      .runner-grid { display: grid; grid-template-columns: minmax(0, .9fr) minmax(0, 1.1fr); gap: 1rem; }
      .runner-side { min-width: 0; }
      .consent { display: flex; align-items: start; gap: .6rem; color: #405147; font-size: .8rem; line-height: 1.5; cursor: pointer; }
      .consent input { flex: 0 0 auto; width: 1rem; height: 1rem; margin: .12rem 0 0; accent-color: #da5638; }
      .runner-actions { display: flex; flex-wrap: wrap; gap: .55rem; margin-top: .9rem; }
      .runner-button {
        min-height: 2.55rem;
        padding: .6rem .9rem;
        border: 0;
        border-radius: .62rem;
        background: #da5638;
        color: #fff;
        font: inherit;
        font-size: .82rem;
        font-weight: 750;
        cursor: pointer;
      }
      .runner-button.secondary { border: 1px solid #cdd7cd; background: #fff; color: #34443a; }
      .runner-button:disabled { cursor: not-allowed; opacity: .48; }
      .runner-status { min-height: 1.4rem; margin: .75rem 0 0; color: #59685e; font-size: .78rem; }
      .runner-status[data-state="error"] { color: #a84325; }
      .runner-status[data-state="success"] { color: #286044; }
      .runner-result, .runner-answer {
        min-height: 2.5rem;
        margin-top: .65rem;
        padding: .7rem;
        border-radius: .6rem;
        background: #f3f5f0;
        color: #3d4d42;
        font-size: .76rem;
        line-height: 1.5;
        overflow-wrap: anywhere;
      }
      .runner-answer:empty { display: none; }
      .runner-steps { display: grid; gap: .38rem; margin: 0; padding: 0; list-style: none; }
      .runner-step {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: .75rem;
        min-height: 2.3rem;
        padding: .48rem .65rem;
        border: 1px solid #e6eae4;
        border-radius: .58rem;
        color: #5a685f;
        font-size: .75rem;
      }
      .runner-step strong { font-weight: 650; }
      .runner-step span { color: #879188; font-size: .68rem; }
      .runner-step[data-state="running"] { border-color: #e4bb85; background: #fff9ee; color: #71532c; }
      .runner-step[data-state="done"] { border-color: #c9dec9; background: #f2f8f1; color: #2f6344; }
      .runner-step[data-state="failed"] { border-color: #ecc8be; background: #fff4f1; color: #973f2a; }
      footer { padding: 0 0 2rem; color: #718076; font-size: .76rem; line-height: 1.5; }
      @media (max-width: 700px) {
        header, .hero-content, main, footer { width: min(100% - 1.25rem, 1120px); }
        header { min-height: 66px; }
        .header-links a { padding: .5rem .6rem; font-size: .75rem; }
        summary { grid-template-columns: minmax(0, 1fr) auto; gap: .6rem; padding: .8rem; }
        .badge { grid-column: 1 / -1; justify-self: start; margin-left: 2.8rem; }
        .detail { padding: 0 .85rem 1rem; }
        .metrics { grid-template-columns: 1fr 1fr; }
        .commands { grid-template-columns: 1fr; }
        .benchmark-head { flex-direction: column; }
        .bonus { align-items: start; }
        .runner-top { flex-direction: column; }
        .runner-grid { grid-template-columns: 1fr; }
      }
      @media (prefers-reduced-motion: no-preference) {
        details, .metric, .total { transition: border-color .15s ease, transform .15s ease; }
        details:hover { transform: translateY(-1px); }
      }
    </style>
  </head>
  <body>
    <div class="hero">
      <header>
        <div class="brand"><span class="brand-mark" aria-hidden="true">T</span><span>Tomato Live</span></div>
        <nav class="header-links" aria-label="Project links">
          <a href="/health">Health</a>
          <a href="https://github.com/KUNTALPRAMANIK13/Tomato" target="_blank" rel="noreferrer">Source</a>
        </nav>
      </header>
      <div class="hero-content">
        <p class="eyebrow">Live delivery platform · evaluation</p>
        <h1>Run the live API flow</h1>
        <p class="hero-copy">Create one evaluation order, exercise payment verification and QStash dispatch, then inspect tracking and grounded support. The rubric and latest benchmark evidence are below.</p>
        <div class="totals" aria-label="Maximum possible score">
          <div class="total"><strong>100</strong><span>core points</span></div>
          <div class="total"><strong>+30</strong><span>possible bonus</span></div>
          <div class="total"><strong>8</strong><span>scored categories</span></div>
        </div>
      </div>
    </div>
    <main>
      <section class="runner" aria-labelledby="runner-heading">
        <div class="runner-top">
          <div>
            <h2 id="runner-heading">Guided one-order test</h2>
            <p class="runner-copy">This runner uses the deployed API at this origin. It provisions one customer, restaurant, and rider, creates one order, sends a signed test payment, and follows the order through dispatch and tracking.</p>
          </div>
          <span class="badge warn">Writes persistent test data</span>
        </div>
        <p class="warning"><strong>Before running:</strong> this creates database rows that are not automatically deleted. It does not charge a real payment. The payment signature is generated server-side; the payment secret is never sent to this page. Requires <code>ENABLE_EVAL_HOOKS=true</code> and working QStash configuration.</p>
        <div class="runner-grid">
          <div class="runner-side">
            <label class="consent" for="confirm-write">
              <input id="confirm-write" type="checkbox" />
              <span>I understand this will create real evaluation actors, one order, a payment event, and dispatch records in the configured database.</span>
            </label>
            <div class="runner-actions">
              <button id="run-flow" class="runner-button" type="button" disabled>Run one-order flow</button>
              <button id="ask-support" class="runner-button secondary" type="button" disabled>Ask support</button>
            </div>
            <p id="runner-status" class="runner-status" data-state="idle" role="status" aria-live="polite">Waiting for confirmation.</p>
            <div id="runner-result" class="runner-result">Order details will appear here.</div>
            <div id="runner-answer" class="runner-answer" aria-live="polite"></div>
          </div>
          <ol id="runner-steps" class="runner-steps" aria-label="Test steps">
            <li class="runner-step" data-step="health"><strong>API health</strong><span>Waiting</span></li>
            <li class="runner-step" data-step="actors"><strong>Create test actors</strong><span>Waiting</span></li>
            <li class="runner-step" data-step="location"><strong>Rider location</strong><span>Waiting</span></li>
            <li class="runner-step" data-step="order"><strong>Idempotent order</strong><span>Waiting</span></li>
            <li class="runner-step" data-step="payment"><strong>Signed payment webhook</strong><span>Waiting</span></li>
            <li class="runner-step" data-step="accepted"><strong>Restaurant accepts</strong><span>Waiting</span></li>
            <li class="runner-step" data-step="ready"><strong>READY + QStash publish</strong><span>Waiting</span></li>
            <li class="runner-step" data-step="offer"><strong>Rider offer acceptance</strong><span>Waiting</span></li>
            <li class="runner-step" data-step="tracking"><strong>Tracking stream</strong><span>Waiting</span></li>
          </ol>
        </div>
      </section>
      <section aria-labelledby="rubric-heading">
        <div class="section-heading">
          <div>
            <h2 id="rubric-heading">Core rubric</h2>
            <span class="muted">Open a row to see implementation evidence.</span>
          </div>
          <span class="muted">100 points maximum</span>
        </div>
        <div class="rubric">
          <details>
            <summary>
              <span class="item-title"><span class="number">01</span><span><strong>API design and auth</strong><span class="item-subtitle">Roles, validation, error contract, and project docs</span></span></span>
              <span class="points">10 pts</span><span class="badge">Implemented</span>
            </summary>
            <div class="detail">
              <p>JWT-protected customer, restaurant, and rider routes; Zod request validation; and a consistent JSON error envelope. Setup, endpoint examples, and architecture are documented in the repository.</p>
              <div class="evidence"><code>GET /health</code><code>POST /api/auth/register</code><code>POST /api/auth/login</code><code>GET /api/auth/me</code></div>
            </div>
          </details>
          <details>
            <summary>
              <span class="item-title"><span class="number">02</span><span><strong>State machine and idempotency</strong><span class="item-subtitle">Illegal transitions rejected; duplicate create requests replay safely</span></span></span>
              <span class="points">15 pts</span><span class="badge">Implemented</span>
            </summary>
            <div class="detail">
              <p>Order transitions are checked under a row lock, payment must succeed before restaurant acceptance, and the customer-scoped idempotency key stores a request hash and original response.</p>
              <div class="evidence"><code>POST /api/orders</code><code>POST /api/orders/:id/status</code><code>GET /api/orders/:id</code></div>
            </div>
          </details>
          <details>
            <summary>
              <span class="item-title"><span class="number">03</span><span><strong>Location store</strong><span class="item-subtitle">Efficient location writes, nearby search, and rider liveness</span></span></span>
              <span class="points">10 pts</span><span class="badge">Implemented</span>
            </summary>
            <div class="detail">
              <p>Rider coordinates are written to Upstash Redis GEO and short-lived location/alive keys. Dispatch searches around the restaurant and excludes riders whose liveness key has expired.</p>
              <div class="evidence"><code>POST /api/riders/:id/location</code><code>UPSTASH Redis GEO</code><code>60-second TTL</code></div>
            </div>
          </details>
          <details open>
            <summary>
              <span class="item-title"><span class="number">04</span><span><strong>Dispatch under concurrency</strong><span class="item-subtitle">100 riders, 300 orders, under two minutes, zero double assignment</span></span></span>
              <span class="points">20 pts</span><span class="badge warn">Benchmark needs retest</span>
            </summary>
            <div class="detail">
              <p>Rider/order locking and the accepted-offer audit reported zero double assignments in the latest shared run. That run did not meet the throughput target: it placed 277/300 orders, accepted 9/10 dispatched offers, and took 160.8 seconds for order processing.</p>
              <div class="evidence"><code>GET /api/riders/:id/offers</code><code>POST /api/riders/:id/offers/:offerId/accept</code><code>QStash dispatch + expiry</code></div>
            </div>
          </details>
          <details>
            <summary>
              <span class="item-title"><span class="number">05</span><span><strong>Realtime tracking and ETA</strong><span class="item-subtitle">Polling-backed stream and Haversine estimate</span></span></span>
              <span class="points">15 pts</span><span class="badge">Implemented</span>
            </summary>
            <div class="detail">
              <p>The authenticated tracking endpoint streams order and rider updates, ETA, and reconnect events. The server closes each stream after 25 seconds so clients reconnect safely in serverless environments.</p>
              <div class="evidence"><code>GET /api/orders/:id/track</code><code>text/event-stream</code><code>Haversine ETA</code></div>
            </div>
          </details>
          <details>
            <summary>
              <span class="item-title"><span class="number">06</span><span><strong>Payment webhook</strong><span class="item-subtitle">Forged signatures rejected; event replays deduplicated</span></span></span>
              <span class="points">10 pts</span><span class="badge">Implemented</span>
            </summary>
            <div class="detail">
              <p>The handler verifies a timestamped HMAC against the raw request body using a timing-safe comparison. A unique event ID makes concurrent replays idempotent.</p>
              <div class="evidence"><code>POST /api/payments/webhook</code><code>X-Signature</code><code>processed_webhook_events</code></div>
            </div>
          </details>
          <details>
            <summary>
              <span class="item-title"><span class="number">07</span><span><strong>AI support</strong><span class="item-subtitle">Grounded order answers with deterministic fallback</span></span></span>
              <span class="points">10 pts</span><span class="badge">Implemented</span>
            </summary>
            <div class="detail">
              <p>Support answers use order, timeline, rider ETA, and delay-classifier tools rather than inventing live order state. Gemini tool calling is optional; deterministic <code>tool_fallback</code> handles unavailable AI.</p>
              <div class="evidence"><code>POST /api/support/ask</code><code>gemini-3.8-flash</code><code>tool_fallback</code></div>
            </div>
          </details>
          <details>
            <summary>
              <span class="item-title"><span class="number">08</span><span><strong>Engineering</strong><span class="item-subtitle">Tests, deployment readiness, and maintainable docs</span></span></span>
              <span class="points">10 pts</span><span class="badge neutral">Verify on deployment</span>
            </summary>
            <div class="detail">
              <p>G1 is an opt-in integration suite for assignment, capacity, order-idempotency, and webhook races. G2 is the bounded load simulator. Local TypeScript/build checks pass; integration tests and live deployment behavior require explicit verification.</p>
              <div class="evidence"><code>npm run test:race</code><code>RUN_INTEGRATION_TESTS=true</code><code>npm run simulate</code></div>
            </div>
          </details>
        </div>
      </section>

      <section class="benchmark" aria-labelledby="benchmark-heading">
        <div class="benchmark-head">
          <div>
            <h2 id="benchmark-heading">Latest reported full-mode benchmark</h2>
            <p class="benchmark-intro">Snapshot from the run shared for this evaluation; not a live query. Re-run after deploying current changes.</p>
          </div>
          <span class="badge warn">Target not met</span>
        </div>
        <div class="metrics">
          <div class="metric"><span>Orders placed</span><strong>277 / 300</strong></div>
          <div class="metric"><span>Offers accepted</span><strong>9 / 10</strong></div>
          <div class="metric"><span>Order processing</span><strong>160.8 s</strong></div>
          <div class="metric"><span>Double assignments</span><strong>0 · PASS</strong></div>
        </div>
        <p class="benchmark-note">The zero-double-assignment invariant passed, but the run reported 23 order-creation HTTP 500s and timed out waiting for one offer. The two-minute throughput/acceptance goal remains unverified.</p>
        <div class="commands">
          <div class="command"><span>Race integration tests (opt in on a disposable DB)</span><code>RUN_INTEGRATION_TESTS=true npm run test:race</code></div>
          <div class="command"><span>Small dry-dispatch simulator run</span><code>npm run simulate -- --orders 5 --riders 5 --mode dry-dispatch</code></div>
        </div>
      </section>

      <section class="bonus" aria-labelledby="bonus-heading">
        <div>
          <h2 id="bonus-heading">Bonus feature</h2>
          <p>Up to 30 additional points are evaluator-awarded for a working extra feature. No bonus points are claimed automatically on this scorecard.</p>
        </div>
        <div class="bonus-value">+30 max</div>
      </section>
    </main>
    <footer>
      The guided runner creates persistent evaluation records and does not calculate an official grade. Evidence describes implemented contracts and the latest run shared in this session; deployment-specific behavior should be verified against the live environment.
    </footer>
    <script>
      (function () {
        var consent = document.getElementById("confirm-write");
        var runButton = document.getElementById("run-flow");
        var supportButton = document.getElementById("ask-support");
        var statusNode = document.getElementById("runner-status");
        var resultNode = document.getElementById("runner-result");
        var answerNode = document.getElementById("runner-answer");
        var customer = null;
        var orderId = null;
        var used = false;

        consent.addEventListener("change", function () {
          runButton.disabled = !consent.checked || used;
        });

        function setStatus(message, state) {
          statusNode.textContent = message;
          statusNode.dataset.state = state || "idle";
        }

        function setStep(name, state, message) {
          var row = document.querySelector('[data-step="' + name + '"]');
          if (!row) return;
          row.dataset.state = state;
          row.lastElementChild.textContent = message;
        }

        async function request(path, options) {
          options = options || {};
          var headers = Object.assign({}, options.headers || {});
          if (options.token) headers.Authorization = "Bearer " + options.token;
          if (options.body !== undefined) headers["Content-Type"] = "application/json";
          var response = await fetch(path, {
            method: options.method || "GET",
            headers: headers,
            body: options.body,
            cache: "no-store",
            signal: AbortSignal.timeout(options.timeout || 20000)
          });
          var text = await response.text();
          var payload = null;
          if (text) {
            try {
              payload = JSON.parse(text);
            } catch (_error) {
              payload = text;
            }
          }
          if (!response.ok) {
            var message = "HTTP " + response.status;
            if (payload && payload.error && payload.error.message) {
              message = payload.error.code + ": " + payload.error.message;
            } else if (typeof payload === "string" && payload) {
              message += " " + payload.slice(0, 180);
            }
            var error = new Error(message);
            error.status = response.status;
            throw error;
          }
          return payload;
        }

        function uniqueId() {
          if (window.crypto && typeof window.crypto.randomUUID === "function") {
            return window.crypto.randomUUID();
          }
          return Date.now().toString(36) + "-" + Math.random().toString(36).slice(2);
        }

        function wait(milliseconds) {
          return new Promise(function (resolve) {
            window.setTimeout(resolve, milliseconds);
          });
        }

        async function runStep(name, message, work) {
          setStep(name, "running", message);
          setStatus(message, "running");
          try {
            var value = await work();
            setStep(name, "done", "Passed");
            return value;
          } catch (error) {
            setStep(name, "failed", "Failed");
            throw error;
          }
        }

        async function acceptRiderOffer(rider) {
          var deadline = Date.now() + 45000;
          while (Date.now() < deadline) {
            var result = await request(
              "/api/riders/" + encodeURIComponent(rider.id) + "/offers",
              { token: rider.token }
            );
            var offer = (result.offers || []).find(function (candidate) {
              return candidate.order_id === orderId;
            });
            if (offer) {
              try {
                return await request(
                  "/api/riders/" + encodeURIComponent(rider.id) +
                    "/offers/" + encodeURIComponent(offer.offer_id) + "/accept",
                  { method: "POST", token: rider.token }
                );
              } catch (error) {
                if (error.status !== 409) throw error;
              }
            }
            setStep("offer", "running", "Waiting for QStash offer");
            await wait(1000);
          }
          throw new Error("No offer was accepted within 45 seconds. Check QStash delivery and Vercel logs.");
        }

        async function readTracking(order, token) {
          var response = await fetch(
            "/api/orders/" + encodeURIComponent(order) + "/track",
            {
              headers: {
                Authorization: "Bearer " + token,
                Accept: "text/event-stream"
              },
              cache: "no-store",
              signal: AbortSignal.timeout(15000)
            }
          );
          if (!response.ok) {
            var text = await response.text();
            throw new Error("Tracking stream HTTP " + response.status + ": " + text.slice(0, 180));
          }
          if (!response.body) {
            throw new Error("ReadableStream is unavailable in this browser");
          }
          var reader = response.body.getReader();
          var decoder = new TextDecoder();
          var buffer = "";
          try {
            while (true) {
              var chunk = await reader.read();
              if (chunk.done) break;
              buffer += decoder.decode(chunk.value, { stream: true });
              buffer = buffer.replace(/\r\n/g, "\n");
              var boundary = buffer.indexOf("\n\n");
              while (boundary !== -1) {
                var frame = buffer.slice(0, boundary);
                buffer = buffer.slice(boundary + 2);
                var eventName = "message";
                var dataLines = [];
                frame.split("\n").forEach(function (line) {
                  if (line.indexOf("event:") === 0) {
                    eventName = line.slice(6).trim();
                  } else if (line.indexOf("data:") === 0) {
                    dataLines.push(line.slice(5).replace(/^ /, ""));
                  }
                });
                if (eventName === "tracking" && dataLines.length) {
                  return JSON.parse(dataLines.join("\n"));
                }
                if (eventName === "error" && dataLines.length) {
                  var errorData = JSON.parse(dataLines.join("\n"));
                  throw new Error(
                    errorData.error && errorData.error.message
                      ? errorData.error.message
                      : "Tracking stream failed"
                  );
                }
                boundary = buffer.indexOf("\n\n");
              }
            }
          } finally {
            try {
              await reader.cancel();
            } catch (_error) {}
            reader.releaseLock();
          }
          throw new Error("Tracking stream closed before sending an update");
        }

        runButton.addEventListener("click", async function () {
          if (!consent.checked || used) return;
          used = true;
          runButton.disabled = true;
          consent.disabled = true;
          supportButton.disabled = true;
          answerNode.textContent = "";
          setStatus("Starting one-order evaluation flow…", "running");

          try {
            await runStep("health", "Checking API and dependencies", function () {
              return request("/health").then(function (health) {
                if (!health || typeof health !== "object" || health.status !== "ok") {
                  throw new Error("Expected the Express JSON health response. Serve /demo and /health from the same API deployment.");
                }
                return health;
              });
            });

            var actors = await runStep("actors", "Creating one evaluation actor per role", async function () {
              var result = await request("/api/eval/actors", {
                method: "POST",
                body: JSON.stringify({
                  riders: 1,
                  restaurants: 1,
                  customers: 1,
                  near: { lat: 22.5, lng: 88.3 },
                  rider_capacity: 1
                })
              });
              if (!result || typeof result !== "object" || typeof result.riders !== "object") {
                throw new Error("Expected JSON from /api/eval/actors. Check the API rewrite and ENABLE_EVAL_HOOKS=true.");
              }
              if (!result.riders || !result.restaurants || !result.customers) {
                throw new Error("Eval actor response is incomplete");
              }
              var rider = result.riders[0];
              var restaurant = result.restaurants[0];
              var evaluationCustomer = result.customers[0];
              if (
                !rider || !rider.id || !rider.token ||
                !restaurant || !restaurant.id || !restaurant.token ||
                !evaluationCustomer || !evaluationCustomer.id || !evaluationCustomer.token
              ) {
                throw new Error("Eval actor response is missing an ID or token");
              }
              return {
                rider: rider,
                restaurant: restaurant,
                customer: evaluationCustomer
              };
            });
            customer = actors.customer;

            await runStep("location", "Publishing rider location", function () {
              return request(
                "/api/riders/" + encodeURIComponent(actors.rider.id) + "/location",
                {
                  method: "POST",
                  token: actors.rider.token,
                  body: JSON.stringify({ lat: 22.5, lng: 88.3 })
                }
              );
            });

            var order = await runStep("order", "Creating idempotent test order", function () {
              return request("/api/orders", {
                method: "POST",
                token: actors.customer.token,
                headers: { "Idempotency-Key": "demo-" + uniqueId() },
                body: JSON.stringify({
                  restaurant_id: actors.restaurant.id,
                  total: 25.5
                })
              });
            });
            orderId = order.id;
            resultNode.textContent = "Created order " + orderId + " (test total 25.50; no real charge).";

            await runStep("payment", "Signing and posting test payment", async function () {
              var event = {
                id: "demo-payment-" + uniqueId(),
                type: "payment.succeeded",
                data: { order_id: orderId, amount: 25.5 }
              };
              var signed = await request("/api/eval/payment-signature", {
                method: "POST",
                token: actors.customer.token,
                body: JSON.stringify(event)
              });
              if (!signed.body || !signed.signature) {
                throw new Error("Server did not return a signed test event");
              }
              return request("/api/payments/webhook", {
                method: "POST",
                headers: { "X-Signature": signed.signature },
                body: signed.body
              });
            });

            await runStep("accepted", "Advancing order to ACCEPTED", function () {
              return request(
                "/api/orders/" + encodeURIComponent(orderId) + "/status",
                {
                  method: "POST",
                  token: actors.restaurant.token,
                  body: JSON.stringify({ status: "ACCEPTED" })
                }
              );
            });

            await runStep("ready", "Advancing to READY and publishing QStash job", function () {
              return request(
                "/api/orders/" + encodeURIComponent(orderId) + "/status",
                {
                  method: "POST",
                  token: actors.restaurant.token,
                  body: JSON.stringify({ status: "READY" })
                }
              );
            });

            var accepted = await runStep("offer", "Waiting for and accepting rider offer", function () {
              return acceptRiderOffer(actors.rider);
            });

            var tracking = await runStep("tracking", "Reading authenticated tracking stream", function () {
              return readTracking(orderId, actors.rider.token);
            });
            resultNode.textContent =
              "Order " + orderId + " · " + (accepted.status || "assigned") +
              " · " + (tracking.status || "tracking update") +
              " · rider " + (accepted.rider_id || actors.rider.id);
            setStatus("Order flow complete. Test records remain in the database.", "success");
            supportButton.disabled = false;
          } catch (error) {
            setStatus(
              (error && error.message ? error.message : "The flow failed") +
                ". Partial test records may remain; reload only if you intend to start another run.",
              "error"
            );
          }
        });

        supportButton.addEventListener("click", async function () {
          if (!customer || !orderId) return;
          supportButton.disabled = true;
          answerNode.textContent = "Asking grounded support tools…";
          try {
            var result = await request("/api/support/ask", {
              method: "POST",
              token: customer.token,
              body: JSON.stringify({
                order_id: orderId,
                question: "What is the current status of my order and is a rider assigned?"
              }),
              timeout: 30000
            });
            answerNode.textContent =
              (result.answer || "No answer returned") + "  [mode: " + result.mode + "]";
          } catch (error) {
            answerNode.textContent = error.message || "Support request failed";
          } finally {
            supportButton.disabled = false;
          }
        });
      })();
    </script>
  </body>
</html>`;
