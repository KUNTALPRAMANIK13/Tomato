export const DEMO_HTML = String.raw`<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <meta name="theme-color" content="#111a24" />
    <title>Tomato Live | Backend simulator</title>
    <style>
      :root {
        color-scheme: dark;
        font-family: Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
        color: #eaf0f3;
        background: #101820;
        font-synthesis: none;
        text-rendering: optimizeLegibility;
        --panel: #18232d;
        --line: #2b3945;
        --muted: #9cabb7;
        --tomato: #ff765e;
        --green: #63d6a1;
        --yellow: #f2c46d;
        --red: #ff837b;
      }
      * { box-sizing: border-box; }
      body { margin: 0; min-width: 320px; background: radial-gradient(ellipse at 75% -5%, #243440 0, transparent 38rem), #101820; }
      button, input { font: inherit; }
      a { color: #b6d6ef; }
      .shell { width: min(1440px, calc(100% - 2rem)); margin: 0 auto; }
      header { height: 70px; display: flex; align-items: center; justify-content: space-between; border-bottom: 1px solid var(--line); }
      .brand { display: flex; align-items: center; gap: .75rem; font-size: .94rem; font-weight: 800; letter-spacing: -.02em; }
      .brand-icon { display: grid; width: 2rem; height: 2rem; place-items: center; border-radius: .65rem; background: var(--tomato); color: #211814; font-size: 1rem; }
      .nav { display: flex; align-items: center; gap: .55rem; }
      .nav a, .origin { padding: .48rem .7rem; border: 1px solid var(--line); border-radius: .55rem; color: #c9d5dc; font-size: .75rem; text-decoration: none; }
      .origin { color: var(--muted); }
      .hero { display: flex; align-items: end; justify-content: space-between; gap: 1.5rem; padding: 2rem 0 1.35rem; }
      .eyebrow { margin: 0 0 .55rem; color: var(--tomato); font-size: .69rem; font-weight: 850; letter-spacing: .15em; text-transform: uppercase; }
      h1 { margin: 0; font-size: clamp(1.8rem, 4vw, 3rem); line-height: 1.05; letter-spacing: -.055em; }
      .intro { max-width: 760px; margin: .7rem 0 0; color: #aab8c2; font-size: .89rem; line-height: 1.55; }
      .live-pill { display: inline-flex; align-items: center; gap: .45rem; flex: 0 0 auto; padding: .47rem .68rem; border: 1px solid #295d4b; border-radius: 999px; background: #15362c; color: #9de5c1; font-size: .72rem; font-weight: 800; }
      .live-pill::before { width: .43rem; height: .43rem; border-radius: 100%; background: var(--green); content: ""; box-shadow: 0 0 12px #63d6a1aa; }
      .warning { margin: 0 0 1rem; padding: .8rem .9rem; border: 1px solid #67502f; border-radius: .7rem; background: #302719; color: #f0d7a1; font-size: .77rem; line-height: 1.5; }
      .warning strong { color: #ffe4a8; }
      .layout { display: grid; grid-template-columns: minmax(0, 1fr) 330px; gap: 1rem; align-items: start; padding-bottom: 2rem; }
      .main-column, .side-column { display: grid; gap: 1rem; min-width: 0; }
      .panel { border: 1px solid var(--line); border-radius: .85rem; background: linear-gradient(145deg, #1a2631, #17222c); box-shadow: 0 12px 35px #07101855; }
      .panel-head { display: flex; align-items: center; justify-content: space-between; gap: 1rem; padding: .95rem 1rem; border-bottom: 1px solid var(--line); }
      .panel-head h2 { margin: 0; font-size: .91rem; letter-spacing: -.02em; }
      .subtle { color: var(--muted); font-size: .72rem; }
      .settings { padding: 1rem; }
      .fields { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: .65rem; }
      .field label { display: block; margin: 0 0 .35rem; color: #aebbc4; font-size: .69rem; font-weight: 700; }
      .field input { width: 100%; min-height: 2.45rem; padding: .45rem .62rem; border: 1px solid #3a4b58; border-radius: .55rem; outline: none; background: #111b24; color: #f0f4f6; }
      .field input:focus { border-color: #ff907a; box-shadow: 0 0 0 2px #ff765e2b; }
      .hint { margin: .45rem 0 0; color: #81919d; font-size: .67rem; line-height: 1.45; }
      .admin-token { max-width: 520px; margin-top: .75rem; }
      .consent { display: flex; align-items: start; gap: .58rem; margin-top: 1rem; color: #c5d0d6; font-size: .74rem; line-height: 1.5; cursor: pointer; }
      .consent input { flex: 0 0 auto; width: 1rem; height: 1rem; margin: .1rem 0 0; accent-color: var(--tomato); }
      .actions { display: flex; flex-wrap: wrap; align-items: center; gap: .6rem; margin-top: .9rem; }
      .button { min-height: 2.45rem; padding: .58rem .85rem; border: 1px solid transparent; border-radius: .58rem; background: var(--tomato); color: #241610; font-size: .75rem; font-weight: 850; cursor: pointer; }
      .button.secondary { border-color: #3a4a56; background: #202e39; color: #d7e1e6; }
      .button.danger { border-color: #75423f; background: #3b2628; color: #ffaaa1; }
      .button:disabled { cursor: not-allowed; opacity: .43; }
      .run-status { min-height: 1.3rem; margin: .8rem 0 0; color: #adbbc3; font-size: .74rem; }
      .progress-wrap { display: flex; align-items: center; gap: .65rem; margin-top: .5rem; }
      progress { width: 100%; height: .45rem; overflow: hidden; border: 0; border-radius: 999px; background: #293843; accent-color: var(--tomato); }
      progress::-webkit-progress-bar { border-radius: 999px; background: #293843; }
      progress::-webkit-progress-value { border-radius: 999px; background: linear-gradient(90deg, #ff765e, #f8b86e); }
      progress::-moz-progress-bar { border-radius: 999px; background: linear-gradient(90deg, #ff765e, #f8b86e); }
      .progress-label { flex: 0 0 auto; color: var(--muted); font-size: .67rem; font-variant-numeric: tabular-nums; }
      .metrics { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: .6rem; padding: .85rem; }
      .metric { min-width: 0; padding: .72rem; border: 1px solid #2d3b46; border-radius: .65rem; background: #131e27; }
      .metric span { display: block; overflow: hidden; color: #94a4af; font-size: .65rem; text-overflow: ellipsis; white-space: nowrap; }
      .metric strong { display: block; margin-top: .35rem; color: #f2f5f6; font-size: 1.15rem; font-variant-numeric: tabular-nums; }
      .metric.good strong { color: var(--green); }
      .metric.warn strong { color: var(--yellow); }
      .map-wrap { padding: .85rem; }
      .map { position: relative; min-height: 290px; overflow: hidden; border: 1px solid #334650; border-radius: .75rem; background-color: #14232b; background-image: linear-gradient(30deg, transparent 47%, #294047 48%, #294047 50%, transparent 51%), linear-gradient(150deg, transparent 47%, #294047 48%, #294047 50%, transparent 51%), linear-gradient(#1b3038 1px, transparent 1px), linear-gradient(90deg, #1b3038 1px, transparent 1px); background-size: 180px 145px, 220px 170px, 38px 38px, 38px 38px; }
      .map::before, .map::after { position: absolute; z-index: 0; border: 1px solid #32504c; border-radius: 50%; content: ""; }
      .map::before { inset: 14% 21%; }
      .map::after { inset: 29% 35%; }
      .map-label { position: absolute; z-index: 1; padding: .3rem .48rem; border: 1px solid #41545d; border-radius: .45rem; background: #14212bdc; color: #b7c5cc; font-size: .63rem; }
      .map-label.north { top: .65rem; left: .65rem; }
      .map-label.center { right: .65rem; bottom: .65rem; }
      .map-center { position: absolute; top: 50%; left: 50%; z-index: 2; width: .72rem; height: .72rem; border: 2px solid #f7c58c; border-radius: 50%; background: #ff765e; box-shadow: 0 0 0 .4rem #ff765e2a; transform: translate(-50%, -50%); }
      .rider-dot { position: absolute; z-index: 3; width: .45rem; height: .45rem; border: 1px solid #b5f6d5; border-radius: 50%; background: #63d6a1; box-shadow: 0 0 7px #63d6a188; transform: translate(-50%, -50%); transition: left 1.5s ease, top 1.5s ease; }
      .rider-dot.assigned { border-color: #ffcf95; background: #ffb95c; box-shadow: 0 0 8px #ffb95caa; }
      .legend { display: flex; flex-wrap: wrap; gap: .85rem; margin-top: .7rem; color: #99aab5; font-size: .67rem; }
      .legend span { display: inline-flex; align-items: center; gap: .35rem; }
      .dot-key { width: .48rem; height: .48rem; border-radius: 50%; background: var(--green); }
      .dot-key.orange { background: #ffb95c; }
      .checks { display: grid; gap: .42rem; padding: .75rem; }
      .check { display: grid; grid-template-columns: 2.6rem minmax(0, 1fr) auto; align-items: center; gap: .55rem; min-height: 2.4rem; padding: .4rem .55rem; border: 1px solid #2c3944; border-radius: .52rem; background: #141f28; }
      .check-id { color: #ff957e; font-size: .65rem; font-weight: 850; }
      .check-title { color: #d4dde2; font-size: .69rem; }
      .check-state { color: #8d9da8; font-size: .62rem; text-align: right; }
      .check[data-state="pass"] { border-color: #2c6550; background: #172a26; }
      .check[data-state="pass"] .check-state { color: var(--green); }
      .check[data-state="partial"] { border-color: #66542f; background: #29261e; }
      .check[data-state="partial"] .check-state { color: var(--yellow); }
      .check[data-state="fail"] { border-color: #78403f; background: #302224; }
      .check[data-state="fail"] .check-state { color: var(--red); }
      .check[data-state="running"] .check-state { color: var(--yellow); }
      .activity { max-height: 310px; overflow: auto; padding: .5rem .75rem .75rem; }
      .log-row { display: grid; grid-template-columns: 4.4rem 1fr; gap: .55rem; padding: .45rem .15rem; border-bottom: 1px solid #283640; color: #aebbc3; font-size: .67rem; line-height: 1.4; overflow-wrap: anywhere; }
      .log-row:last-child { border-bottom: 0; }
      .log-time { color: #748690; font-variant-numeric: tabular-nums; }
      .log-row[data-kind="error"] { color: #ff9a91; }
      .log-row[data-kind="success"] { color: #93dfb9; }
      .support-body { padding: .9rem; }
      .support-question { width: 100%; min-height: 2.4rem; margin-bottom: .6rem; padding: .55rem .65rem; border: 1px solid #394a56; border-radius: .55rem; background: #111b24; color: #edf2f4; font-size: .72rem; }
      .answer { min-height: 2rem; margin-top: .65rem; color: #b8c5cc; font-size: .72rem; line-height: 1.55; overflow-wrap: anywhere; }
      .footer { padding: .15rem 0 1.6rem; color: #7e8f99; font-size: .68rem; line-height: 1.55; }
      @media (max-width: 920px) {
        .layout { grid-template-columns: 1fr; }
        .side-column { grid-template-columns: 1fr 1fr; }
      }
      @media (max-width: 620px) {
        .shell { width: min(100% - 1rem, 1440px); }
        header { height: 60px; }
        .origin { display: none; }
        .hero { align-items: start; flex-direction: column; padding-top: 1.5rem; }
        .fields { grid-template-columns: 1fr 1fr; }
        .metrics { grid-template-columns: 1fr 1fr; }
        .side-column { grid-template-columns: 1fr; }
        .map { min-height: 230px; }
      }
      @media (prefers-reduced-motion: reduce) {
        *, *::before, *::after { scroll-behavior: auto !important; transition-duration: .01ms !important; }
      }
    </style>
  </head>
  <body>
    <div class="shell">
      <header>
        <div class="brand"><span class="brand-icon" aria-hidden="true">T</span><span>TOMATO <span style="color:#93a5b0;font-weight:600">/ BACKEND LAB</span></span></div>
        <nav class="nav" aria-label="Project navigation">
          <span class="origin" id="origin-label"></span>
          <a href="/health">Health</a>
          <a href="https://github.com/KUNTALPRAMANIK13/Tomato" target="_blank" rel="noreferrer">Source</a>
        </nav>
      </header>

      <section class="hero">
        <div>
          <p class="eyebrow">Live backend simulator</p>
          <h1>Put the delivery flow to work.</h1>
          <p class="intro">Provision a test fleet, move riders around the city, and exercise order creation, signed payments, dispatch, tracking, and AI support against this deployment.</p>
        </div>
        <span class="live-pill">LIVE API · <span id="host-label"></span></span>
      </section>

      <p class="warning"><strong>Real backend writes:</strong> this creates persistent evaluation actors, orders, payment events, locations, and dispatch records. No real payment is charged. Full mode sends READY orders through QStash; the default cap is 10 READY orders, and each may schedule dispatch plus expiry messages. Use a test deployment/database and confirm before starting.</p>

      <div class="layout">
        <main class="main-column">
          <section class="panel" aria-labelledby="config-heading">
            <div class="panel-head"><h2 id="config-heading">Run configuration</h2><span class="subtle">Full backend flow · test actors only</span></div>
            <div class="settings">
              <div class="fields">
                <div class="field"><label for="order-count">Orders</label><input id="order-count" type="number" min="1" max="300" value="200" /></div>
                <div class="field"><label for="rider-count">Moving riders</label><input id="rider-count" type="number" min="1" max="100" value="100" /></div>
                <div class="field"><label for="concurrency">Request concurrency</label><input id="concurrency" type="number" min="1" max="40" value="25" /></div>
                <div class="field"><label for="dispatch-cap">QStash READY cap</label><input id="dispatch-cap" type="number" min="0" max="10" value="10" /></div>
              </div>
              <p class="hint">The QStash cap is intentionally limited to 10 from this page. Riders ping every 20 seconds while the run is active; a 60-second silence expires their online key.</p>
              <div class="field admin-token"><label for="admin-token">Optional admin JWT · not saved</label><input id="admin-token" type="password" autocomplete="off" placeholder="Paste an admin bearer token to include its role check" /></div>
              <label class="consent" for="confirm-write"><input id="confirm-write" type="checkbox" /><span>I understand this will write real test records to the database and may use QStash messages. These records are not automatically deleted.</span></label>
              <div class="actions">
                <button class="button" id="start-button" type="button" disabled>Start 200-order simulation</button>
                <button class="button danger" id="stop-button" type="button" disabled>Stop after in-flight requests</button>
                <span class="subtle" id="run-state">Idle · no test data created</span>
              </div>
              <p class="run-status" id="run-status" role="status" aria-live="polite">Enable the write confirmation to start.</p>
              <div class="progress-wrap"><progress id="progress" max="100" value="0"></progress><span class="progress-label" id="progress-label">0%</span></div>
            </div>
          </section>

          <section class="panel" aria-label="Live run metrics">
            <div class="panel-head"><h2>Run metrics</h2><span class="subtle" id="elapsed-label">Elapsed 0.0s</span></div>
            <div class="metrics">
              <div class="metric" id="metric-orders"><span>Orders created</span><strong id="value-orders">0 / 0</strong></div>
              <div class="metric" id="metric-payments"><span>Payments succeeded</span><strong id="value-payments">0</strong></div>
              <div class="metric"><span>Restaurant accepted</span><strong id="value-accepted">0</strong></div>
              <div class="metric"><span>Advanced to READY</span><strong id="value-ready">0</strong></div>
              <div class="metric"><span>Offers accepted</span><strong id="value-offers">0</strong></div>
              <div class="metric"><span>409 conflicts</span><strong id="value-conflicts">0</strong></div>
              <div class="metric" id="metric-double"><span>Double assignments</span><strong id="value-double">—</strong></div>
              <div class="metric"><span>Average API latency</span><strong id="value-latency">—</strong></div>
              <div class="metric"><span>Rider location pings</span><strong id="value-pings">0</strong></div>
              <div class="metric"><span>Requests completed</span><strong id="value-requests">0</strong></div>
              <div class="metric"><span>Riders with repeat accepts</span><strong id="value-rider-reuse">—</strong></div>
              <div class="metric"><span>Errors</span><strong id="value-errors">0</strong></div>
            </div>
          </section>

          <section class="panel" aria-labelledby="city-heading">
            <div class="panel-head"><h2 id="city-heading">Rider fleet · simulated city view</h2><span class="subtle" id="fleet-label">No riders online yet</span></div>
            <div class="map-wrap">
              <div class="map" id="city-map" role="img" aria-label="Live schematic map showing simulated rider locations">
                <span class="map-label north">NORTH MARKET</span>
                <span class="map-label center">TOMATO CITY · 22.5°N 88.3°E</span>
                <span class="map-center" title="City center"></span>
              </div>
              <div class="legend"><span><i class="dot-key"></i>Online rider</span><span><i class="dot-key orange"></i>Rider accepted an offer</span><span>Markers move with location pings · not a navigational map</span></div>
            </div>
          </section>
        </main>

        <aside class="side-column">
          <section class="panel" aria-labelledby="checks-heading">
            <div class="panel-head"><h2 id="checks-heading">Backend checks</h2><span class="subtle">Observed this run</span></div>
            <div class="checks">
              <div class="check" id="check-m1" data-state="idle"><span class="check-id">M1</span><span class="check-title">JWT roles · validation · errors</span><span class="check-state">Waiting</span></div>
              <div class="check" id="check-m2" data-state="idle"><span class="check-id">M2</span><span class="check-title">Idempotency · payment gate</span><span class="check-state">Waiting</span></div>
              <div class="check" id="check-m3" data-state="idle"><span class="check-id">M3</span><span class="check-title">Redis GEO · moving · 60s TTL</span><span class="check-state">Waiting</span></div>
              <div class="check" id="check-m4" data-state="idle"><span class="check-id">M4</span><span class="check-title">QStash dispatch · capacity safety</span><span class="check-state">Waiting</span></div>
              <div class="check" id="check-m5" data-state="idle"><span class="check-id">M5</span><span class="check-title">Tracking stream · live ETA data</span><span class="check-state">Waiting</span></div>
              <div class="check" id="check-m6" data-state="idle"><span class="check-id">M6</span><span class="check-title">Forged signature · webhook replay</span><span class="check-state">Waiting</span></div>
              <div class="check" id="check-m7" data-state="idle"><span class="check-id">M7</span><span class="check-title">Grounded AI support</span><span class="check-state">Optional</span></div>
            </div>
          </section>

          <section class="panel" aria-labelledby="support-heading">
            <div class="panel-head"><h2 id="support-heading">Ask grounded support</h2><span class="subtle">Uses the first test order</span></div>
            <div class="support-body">
              <input class="support-question" id="support-question" value="Where is my order? Why is it late?" aria-label="Question for AI support" />
              <button class="button secondary" id="support-button" type="button" disabled>Test POST /api/support/ask</button>
              <div class="answer" id="support-answer" aria-live="polite">Support is available after orders are created.</div>
            </div>
          </section>

          <section class="panel" aria-labelledby="activity-heading">
            <div class="panel-head"><h2 id="activity-heading">Activity</h2><button class="button secondary" id="clear-log" type="button" style="min-height:1.8rem;padding:.3rem .5rem;font-size:.64rem">Clear</button></div>
            <div class="activity" id="activity-log" aria-live="polite"><div class="log-row"><span class="log-time">READY</span><span>Waiting for a simulator run.</span></div></div>
          </section>
        </aside>
      </div>
      <footer class="footer">This page calls the current origin only. Evaluation JWTs remain in memory and are not displayed or saved to local storage. Reloading does not remove database records. Use a disposable test deployment for repeated runs.</footer>
    </div>

    <script>
      (function () {
        "use strict";
        var $ = function (id) { return document.getElementById(id); };
        var startButton = $("start-button");
        var stopButton = $("stop-button");
        var consent = $("confirm-write");
        var supportButton = $("support-button");
        var statusNode = $("run-status");
        var runState = $("run-state");
        var logNode = $("activity-log");
        var checks = ["m1", "m2", "m3", "m4", "m5", "m6", "m7"];
        var runActive = false;
        var stopRequested = false;
        var pingTimer = 0;
        var pingBusy = false;
        var pingRound = 0;
        var riderDots = [];
        var actorSet = null;
        var orderRecords = [];
        var firstCustomer = null;
        var runStartedAt = 0;
        var orderStartedAt = 0;
        var stats = freshStats();

        $("origin-label").textContent = window.location.origin;
        $("host-label").textContent = window.location.host;

        function freshStats() {
          return {
            ordersCreated: 0,
            paymentsSucceeded: 0,
            ordersAccepted: 0,
            ordersReady: 0,
            offersAccepted: 0,
            conflicts: 0,
            orderRetries: 0,
            paymentRetries: 0,
            acceptRetries: 0,
            doubleAssignments: null,
            riderReuse: null,
            pings: 0,
            requests: 0,
            latencies: [],
            errors: [],
            orderIds: [],
            assignments: Object.create(null)
          };
        }

        function uniqueId() {
          if (window.crypto && typeof window.crypto.randomUUID === "function") return window.crypto.randomUUID();
          return Date.now().toString(36) + "-" + Math.random().toString(36).slice(2);
        }

        function delay(ms) {
          return new Promise(function (resolve) { window.setTimeout(resolve, ms); });
        }

        function addLog(message, kind) {
          var row = document.createElement("div");
          var time = document.createElement("span");
          var text = document.createElement("span");
          row.className = "log-row";
          row.dataset.kind = kind || "info";
          time.className = "log-time";
          time.textContent = new Date().toLocaleTimeString();
          text.textContent = message;
          row.append(time, text);
          logNode.prepend(row);
          while (logNode.children.length > 100) logNode.lastElementChild.remove();
        }

        function setCheck(id, state, message) {
          var row = $("check-" + id);
          if (!row) return;
          row.dataset.state = state;
          row.lastElementChild.textContent = message;
        }

        function updateMetrics() {
          $("value-orders").textContent = stats.ordersCreated + " / " + $("order-count").value;
          $("value-payments").textContent = String(stats.paymentsSucceeded);
          $("value-accepted").textContent = String(stats.ordersAccepted);
          $("value-ready").textContent = String(stats.ordersReady);
          $("value-offers").textContent = String(stats.offersAccepted);
          $("value-conflicts").textContent = String(stats.conflicts);
          $("value-double").textContent = stats.doubleAssignments === null ? "—" : (stats.doubleAssignments === 0 ? "0 · PASS" : stats.doubleAssignments + " · FAIL");
          $("value-rider-reuse").textContent = stats.riderReuse === null ? "—" : String(stats.riderReuse);
          $("value-pings").textContent = String(stats.pings);
          $("value-requests").textContent = String(stats.requests);
          $("value-errors").textContent = String(stats.errors.length);
          var average = stats.latencies.length ? stats.latencies.reduce(function (a, b) { return a + b; }, 0) / stats.latencies.length : 0;
          $("value-latency").textContent = stats.latencies.length ? average.toFixed(0) + " ms" : "—";
          $("metric-double").classList.toggle("good", stats.doubleAssignments === 0);
          $("metric-double").classList.toggle("warn", stats.doubleAssignments !== null && stats.doubleAssignments > 0);
          $("metric-orders").classList.toggle("good", stats.ordersCreated > 0);
          $("metric-payments").classList.toggle("good", stats.paymentsSucceeded > 0);
          if (runStartedAt) $("elapsed-label").textContent = "Elapsed " + ((performance.now() - runStartedAt) / 1000).toFixed(1) + "s";
          var orderCount = Number($("order-count").value) || 0;
          var progress = orderCount ? Math.min(100, Math.round(stats.ordersCreated / orderCount * 100)) : 0;
          $("progress").value = progress;
          $("progress-label").textContent = progress + "%";
        }

        function showStatus(message, state) {
          statusNode.textContent = message;
          statusNode.dataset.state = state || "idle";
        }

        function describeFailure(result) {
          var payload = result && result.data;
          if (payload && payload.error) {
            return (payload.error.code || "API_ERROR") + ": " + (payload.error.message || "Request failed");
          }
          if (result && result.networkError) return result.networkError;
          return "HTTP " + (result ? result.status : "unknown");
        }

        async function request(path, options) {
          options = options || {};
          var headers = Object.assign({}, options.headers || {});
          if (options.token) headers.Authorization = "Bearer " + options.token;
          if (options.body !== undefined) headers["Content-Type"] = "application/json";
          var controller = new AbortController();
          var timeout = window.setTimeout(function () { controller.abort(); }, options.timeout || 20000);
          var started = performance.now();
          try {
            var response = await fetch(path, {
              method: options.method || "GET",
              headers: headers,
              body: options.body,
              cache: "no-store",
              credentials: "same-origin",
              signal: controller.signal
            });
            var text = await response.text();
            var data = null;
            if (text) {
              try { data = JSON.parse(text); } catch (_error) { data = text; }
            }
            var latency = performance.now() - started;
            stats.requests += 1;
            stats.latencies.push(latency);
            updateMetrics();
            return { ok: response.ok, status: response.status, data: data, latency: latency };
          } catch (error) {
            var elapsed = performance.now() - started;
            stats.requests += 1;
            stats.latencies.push(elapsed);
            updateMetrics();
            return { ok: false, status: 0, data: null, latency: elapsed, networkError: error && error.message ? error.message : "Network request failed" };
          } finally {
            window.clearTimeout(timeout);
          }
        }

        function requireOk(result, label) {
          if (!result.ok) throw new Error(label + ": " + describeFailure(result));
          return result.data;
        }

        async function retryRequest(path, options, retryCounter) {
          var result;
          for (var attempt = 0; attempt <= 2; attempt += 1) {
            result = await request(path, options);
            if (attempt === 2 || (result.status < 500 && result.status !== 0)) return result;
            stats[retryCounter] += 1;
            addLog("Transient HTTP " + result.status + " for " + path + "; retry " + (attempt + 1) + "/2 with same request.", "warn");
            await delay(250 * Math.pow(2, attempt));
          }
          return result;
        }

        async function parallel(items, limit, worker) {
          var cursor = 0;
          var count = Math.min(items.length, Math.max(1, limit));
          var workers = Array.from({ length: count }, async function () {
            while (!stopRequested) {
              var index = cursor;
              cursor += 1;
              if (index >= items.length) return;
              try {
                await worker(items[index], index);
              } catch (error) {
                var message = error && error.message ? error.message : String(error);
                stats.errors.push(message);
                addLog(message, "error");
                updateMetrics();
              }
            }
          });
          await Promise.all(workers);
        }

        function checkExpected(result, status, code) {
          if (result.status !== status) return false;
          if (!code) return true;
          return Boolean(result.data && result.data.error && result.data.error.code === code);
        }

        function recordConflict(result) {
          if (result.status === 409) {
            stats.conflicts += 1;
            var code = result.data && result.data.error && result.data.error.code;
            addLog("409 safely handled" + (code ? " · " + code : "") + ".", "warn");
            updateMetrics();
          }
        }

        function makeRiderDots(riders) {
          var map = $("city-map");
          riderDots = [];
          Array.from(map.querySelectorAll(".rider-dot")).forEach(function (dot) { dot.remove(); });
          riders.forEach(function (rider, index) {
            var dot = document.createElement("span");
            dot.className = "rider-dot";
            dot.title = "Rider " + (index + 1);
            dot.dataset.riderId = rider.id;
            map.appendChild(dot);
            riderDots.push(dot);
            moveDot(index, 0);
          });
          $("fleet-label").textContent = riders.length + " riders · online pings active";
        }

        function moveDot(index, round) {
          var dot = riderDots[index];
          if (!dot) return;
          var phase = round * 0.58 + index * 0.73;
          var x = 50 + Math.cos(phase) * (12 + index % 8 * 2.2);
          var y = 50 + Math.sin(phase * 1.17) * (10 + index % 7 * 2.1);
          dot.style.left = Math.max(5, Math.min(95, x)) + "%";
          dot.style.top = Math.max(8, Math.min(92, y)) + "%";
        }

        async function pingOne(rider, index, round) {
          var phase = round * 0.52 + index * 0.19;
          var lat = 22.5 + Math.cos(phase) * 0.002 + (index % 10) * 0.00006;
          var lng = 88.3 + Math.sin(phase) * 0.002 + (Math.floor(index / 10) % 10) * 0.00006;
          var result = await request("/api/riders/" + encodeURIComponent(rider.id) + "/location", {
            method: "POST",
            token: rider.token,
            body: JSON.stringify({ lat: lat, lng: lng })
          });
          if (!result.ok) throw new Error("Rider location ping: " + describeFailure(result));
          stats.pings += 1;
          moveDot(index, round);
        }

        async function refreshRiderFleet() {
          if (!actorSet || pingBusy || !runActive || stopRequested) return;
          pingBusy = true;
          pingRound += 1;
          var before = stats.pings;
          try {
            await parallel(actorSet.riders, Math.min(actorSet.concurrency, 10), function (rider, index) {
              return pingOne(rider, index, pingRound);
            });
            if (stats.pings - before === actorSet.riders.length) {
              addLog("Rider location round " + pingRound + " completed · " + stats.pings + " total pings.", "success");
              setCheck("m3", "pass", "Moving · 60s TTL");
            } else {
              setCheck("m3", "fail", "A location ping failed");
            }
          } finally {
            pingBusy = false;
          }
        }

        function assertNotStopped() {
          if (stopRequested) throw new Error("Stopped by user; in-flight work may still have committed.");
        }

        async function createOrders(orderCount, concurrency, restaurants, customer) {
          var indexes = Array.from({ length: orderCount }, function (_unused, index) { return index; });
          await parallel(indexes, concurrency, async function (index) {
            assertNotStopped();
            var restaurant = restaurants[index % restaurants.length];
            var key = "sim-" + uniqueId() + "-" + index;
            var body = JSON.stringify({ restaurant_id: restaurant.id, total: 25.5 });
            var options = {
              method: "POST",
              token: customer.token,
              headers: { "Idempotency-Key": key },
              body: body
            };
            var result = await retryRequest("/api/orders", options, "orderRetries");
            if (!result.ok || !result.data || !result.data.id) {
              throw new Error("Create order " + (index + 1) + ": " + describeFailure(result));
            }
            var record = { id: result.data.id, restaurant: restaurant, customer: customer, index: index };
            if (index === 0) {
              var replay = await request("/api/orders", options);
              if (!replay.ok || !replay.data || replay.data.id !== record.id) {
                throw new Error("Idempotency replay did not return the original order");
              }
              setCheck("m2", "pass", "Same-key replay verified");
              addLog("Idempotency verified · repeated key returned the same order.", "success");
              var gate = await request("/api/orders/" + encodeURIComponent(record.id) + "/status", {
                method: "POST",
                token: restaurant.token,
                body: JSON.stringify({ status: "ACCEPTED" })
              });
              if (!checkExpected(gate, 409, "PAYMENT_REQUIRED")) {
                throw new Error("Payment gate check expected 409 PAYMENT_REQUIRED, received " + describeFailure(gate));
              }
              addLog("Payment gate verified · unpaid order rejected with 409 PAYMENT_REQUIRED.", "success");
            }
            orderRecords[index] = record;
            stats.orderIds.push(record.id);
            stats.ordersCreated += 1;
            updateMetrics();
            if (stats.ordersCreated % 20 === 0 || stats.ordersCreated === orderCount) {
              showStatus("Creating orders · " + stats.ordersCreated + " / " + orderCount, "running");
            }
          });
        }

        async function signPaymentBatch(customer) {
          var events = orderRecords.filter(Boolean).map(function (order, index) {
            return {
              id: "sim-payment-" + uniqueId(),
              type: "payment.succeeded",
              data: { order_id: order.id, amount: 25.5 },
              index: index
            };
          });
          if (!events.length) return [];
          var body = JSON.stringify({ events: events.map(function (event) {
            return { id: event.id, type: event.type, data: event.data };
          }) });
          var response = await request("/api/eval/payment-signatures", {
            method: "POST",
            token: customer.token,
            body: body,
            timeout: 30000
          });
          var data = requireOk(response, "Sign test payment batch");
          if (!data || !Array.isArray(data.events) || data.events.length !== events.length) {
            throw new Error("Payment signer returned an incomplete batch");
          }
          return data.events;
        }

        function tamperSignature(signature) {
          var last = signature.charAt(signature.length - 1);
          return signature.slice(0, -1) + (last === "0" ? "1" : "0");
        }

        async function sendPayments(signedEvents, customer) {
          if (!signedEvents.length) return [];
          var first = signedEvents[0];
          var forged = await request("/api/payments/webhook", {
            method: "POST",
            headers: { "X-Signature": tamperSignature(first.signature) },
            body: first.body
          });
          if (!checkExpected(forged, 401, "INVALID_WEBHOOK_SIGNATURE")) {
            throw new Error("Forged webhook check expected 401 INVALID_WEBHOOK_SIGNATURE");
          }
          setCheck("m6", "running", "Testing signed webhook");
          addLog("Forged webhook rejected with 401 · signature validation passed.", "success");

          var paid = [];
          await parallel(signedEvents, actorSet.concurrency, async function (signed) {
            assertNotStopped();
            var result = await retryRequest("/api/payments/webhook", {
              method: "POST",
              headers: { "X-Signature": signed.signature },
              body: signed.body
            }, "paymentRetries");
            if (!result.ok) {
              throw new Error("Payment webhook for " + signed.order_id + ": " + describeFailure(result));
            }
            stats.paymentsSucceeded += 1;
            paid.push(signed.order_id);
            updateMetrics();
            if (signed === first) {
              var replay = await request("/api/payments/webhook", {
                method: "POST",
                headers: { "X-Signature": signed.signature },
                body: signed.body
              });
              if (!replay.ok || !replay.data || replay.data.duplicate !== true) {
                throw new Error("Webhook replay did not return duplicate: true");
              }
              setCheck("m6", "pass", "Forgery + replay verified");
              addLog("Webhook replay returned duplicate: true; event was processed once.", "success");
            }
          });
          return paid;
        }

        async function acceptRestaurantOrder(order) {
          for (var attempt = 0; attempt <= 2; attempt += 1) {
            var result = await request("/api/orders/" + encodeURIComponent(order.id) + "/status", {
              method: "POST",
              token: order.restaurant.token,
              body: JSON.stringify({ status: "ACCEPTED" })
            });
            if (result.ok) return result;
            var code = result.data && result.data.error && result.data.error.code;
            var transient = result.status === 0 || result.status >= 500;
            if (!transient && !(result.status === 409 && code === "INVALID_STATE_TRANSITION")) return result;

            var current = await request("/api/orders/" + encodeURIComponent(order.id), {
              token: order.restaurant.token
            });
            if (current.ok && current.data && current.data.status === "ACCEPTED") {
              return { ok: true, status: 200, data: current.data, latency: result.latency };
            }
            if (!transient || (current.ok && current.data && current.data.status !== "PLACED")) return result;
            if (attempt === 2) return result;
            stats.acceptRetries += 1;
            addLog("Transient acceptance failure; confirmed order is still PLACED and retrying.", "warn");
            await delay(250 * Math.pow(2, attempt));
          }
          return { ok: false, status: 0, data: null, latency: 0, networkError: "Acceptance retries exhausted" };
        }

        async function acceptOrders(paidOrderIds, concurrency) {
          var paidSet = new Set(paidOrderIds);
          var payableOrders = orderRecords.filter(function (order) { return order && paidSet.has(order.id); });
          var acceptedIds = new Set();
          await parallel(payableOrders, concurrency, async function (order) {
            assertNotStopped();
            var result = await acceptRestaurantOrder(order);
            if (!result.ok) {
              recordConflict(result);
              throw new Error("Accept order " + order.id + ": " + describeFailure(result));
            }
            stats.ordersAccepted += 1;
            acceptedIds.add(order.id);
            updateMetrics();
          });
          return acceptedIds;
        }

        async function moveReadyOrders(acceptedOrders, dispatchCap, concurrency) {
          var readyCandidates = acceptedOrders.slice(0, Math.min(dispatchCap, acceptedOrders.length));
          if (!readyCandidates.length) {
            setCheck("m4", "idle", "Skipped · cap is 0");
            return [];
          }
          var readyOrders = [];
          await parallel(readyCandidates, concurrency, async function (order) {
            assertNotStopped();
            var result = await request("/api/orders/" + encodeURIComponent(order.id) + "/status", {
              method: "POST",
              token: order.restaurant.token,
              body: JSON.stringify({ status: "READY" })
            });
            if (!result.ok) throw new Error("Advance order to READY: " + describeFailure(result));
            stats.ordersReady += 1;
            readyOrders.push(order);
            updateMetrics();
          });
          addLog("READY transition complete · " + stats.ordersReady + " QStash dispatches requested.", "success");
          return readyOrders;
        }

        async function pollAndAcceptOffers(readyOrders, concurrency) {
          var targetIds = new Set(readyOrders.map(function (order) { return order.id; }));
          if (!targetIds.size) return new Set();
          var acceptedIds = new Set();
          var attempted = new Set();
          var deadline = Date.now() + 60000;
          showStatus("Waiting for signed QStash offers and accepting them…", "running");
          while (Date.now() < deadline && acceptedIds.size < targetIds.size && !stopRequested) {
            var discovered = [];
            await parallel(actorSet.riders, concurrency, async function (rider) {
              var listed = await request("/api/riders/" + encodeURIComponent(rider.id) + "/offers", {
                token: rider.token
              });
              if (!listed.ok) {
                if (listed.status === 409) recordConflict(listed);
                throw new Error("List rider offers: " + describeFailure(listed));
              }
              var offers = listed.data && Array.isArray(listed.data.offers) ? listed.data.offers : [];
              offers.forEach(function (offer) {
                if (targetIds.has(offer.order_id) && !attempted.has(offer.offer_id)) {
                  attempted.add(offer.offer_id);
                  discovered.push({ rider: rider, offer: offer });
                }
              });
            });
            await parallel(discovered, concurrency, async function (item) {
              var result = await request(
                "/api/riders/" + encodeURIComponent(item.rider.id) +
                  "/offers/" + encodeURIComponent(item.offer.offer_id) + "/accept",
                { method: "POST", token: item.rider.token }
              );
              if (result.status === 409) recordConflict(result);
              if (result.ok) {
                acceptedIds.add(item.offer.order_id);
                stats.assignments[item.offer.order_id] = item.rider.id;
                stats.offersAccepted += 1;
                var dot = riderDots.find(function (node) { return node.dataset.riderId === item.rider.id; });
                if (dot) dot.classList.add("assigned");
                updateMetrics();
              } else if (result.status !== 409) {
                throw new Error("Accept dispatch offer: " + describeFailure(result));
              }
            });
            if (acceptedIds.size < targetIds.size) await delay(1800);
          }
          if (acceptedIds.size < targetIds.size && !stopRequested) {
            stats.errors.push("Offer poll timed out: accepted " + acceptedIds.size + " of " + targetIds.size + " dispatched orders.");
            addLog("Offer poll timed out · accepted " + acceptedIds.size + " of " + targetIds.size + ".", "error");
          }
          return acceptedIds;
        }

        async function auditAssignments(customer) {
          if (!stats.orderIds.length) return;
          var result = await request("/api/eval/audit", {
            method: "POST",
            token: customer.token,
            body: JSON.stringify({ order_ids: stats.orderIds.slice(0, 300) }),
            timeout: 20000
          });
          if (!result.ok) {
            stats.doubleAssignments = null;
            stats.riderReuse = null;
            setCheck("m4", "fail", "Audit unavailable");
            throw new Error("Assignment audit: " + describeFailure(result));
          }
          stats.doubleAssignments = result.data.double_assignments;
          stats.riderReuse = result.data.riders_with_multiple_accepted_offers;
          if (!stats.ordersReady) {
            setCheck("m4", "idle", "No READY dispatch requested");
          } else if (
            stats.doubleAssignments === 0 &&
            stats.riderReuse === 0 &&
            stats.offersAccepted === stats.ordersReady
          ) {
            setCheck("m4", "pass", "QStash + zero duplicates");
            addLog("Assignment audit passed · no order or rider has multiple accepted offers.", "success");
          } else {
            setCheck("m4", "fail", "Assignment invariant failed");
            stats.errors.push("Assignment audit detected duplicate order or rider assignments.");
          }
          updateMetrics();
        }

        async function readTracking(orderId, token) {
          var controller = new AbortController();
          var timeout = window.setTimeout(function () { controller.abort(); }, 15000);
          var response;
          try {
            response = await fetch("/api/orders/" + encodeURIComponent(orderId) + "/track", {
              headers: { Authorization: "Bearer " + token, Accept: "text/event-stream" },
              cache: "no-store",
              credentials: "same-origin",
              signal: controller.signal
            });
            if (!response.ok || !response.body) {
              var text = await response.text();
              throw new Error("Tracking stream HTTP " + response.status + " " + text.slice(0, 140));
            }
            var reader = response.body.getReader();
            var decoder = new TextDecoder();
            var buffer = "";
            try {
              while (true) {
                var chunk = await reader.read();
                if (chunk.done) break;
                buffer += decoder.decode(chunk.value, { stream: true }).replace(/\r\n/g, "\n");
                var split = buffer.indexOf("\n\n");
                while (split !== -1) {
                  var frame = buffer.slice(0, split);
                  buffer = buffer.slice(split + 2);
                  var eventName = "message";
                  var dataLines = [];
                  frame.split("\n").forEach(function (line) {
                    if (line.indexOf("event:") === 0) eventName = line.slice(6).trim();
                    if (line.indexOf("data:") === 0) dataLines.push(line.slice(5).replace(/^ /, ""));
                  });
                  if (eventName === "tracking" && dataLines.length) return JSON.parse(dataLines.join("\n"));
                  if (eventName === "error" && dataLines.length) throw new Error("Tracking stream returned an error event.");
                  split = buffer.indexOf("\n\n");
                }
              }
            } finally {
              try { await reader.cancel(); } catch (_error) {}
              reader.releaseLock();
            }
            throw new Error("Tracking stream closed before sending an update.");
          } finally {
            window.clearTimeout(timeout);
          }
        }

        async function testSupport() {
          if (!firstCustomer || !orderRecords.length) return;
          supportButton.disabled = true;
          $("support-answer").textContent = "Checking live order tools…";
          var result = await request("/api/support/ask", {
            method: "POST",
            token: firstCustomer.token,
            body: JSON.stringify({
              order_id: orderRecords[0].id,
              question: $("support-question").value.trim() || "Where is my order?"
            }),
            timeout: 30000
          });
          if (!result.ok) {
            setCheck("m7", "fail", describeFailure(result));
            $("support-answer").textContent = describeFailure(result);
            addLog("AI support failed · " + describeFailure(result), "error");
          } else {
            var response = result.data;
            $("support-answer").textContent = response.answer + "  [mode: " + response.mode + "; delay: " + response.delay_reason + "]";
            setCheck("m7", "pass", response.mode === "llm" ? "Gemini tools grounded" : "tool_fallback grounded");
            addLog("Support answered from order data · " + response.mode + ".", "success");
          }
          supportButton.disabled = false;
        }

        function resetChecks() {
          checks.forEach(function (id) { setCheck(id, "idle", id === "m7" ? "Optional" : "Waiting"); });
        }

        function resetRun() {
          stats = freshStats();
          orderRecords = [];
          actorSet = null;
          firstCustomer = null;
          riderDots = [];
          pingRound = 0;
          $("support-answer").textContent = "Support is available after orders are created.";
          supportButton.disabled = true;
          $("fleet-label").textContent = "No riders online yet";
          var map = $("city-map");
          Array.from(map.querySelectorAll(".rider-dot")).forEach(function (dot) { dot.remove(); });
          updateMetrics();
          resetChecks();
        }

        async function runSimulation() {
          var orderCount = Number($("order-count").value);
          var riderCount = Number($("rider-count").value);
          var concurrency = Number($("concurrency").value);
          var dispatchCap = Number($("dispatch-cap").value);
          if (!Number.isInteger(orderCount) || orderCount < 1 || orderCount > 300 ||
              !Number.isInteger(riderCount) || riderCount < 1 || riderCount > 100 ||
              !Number.isInteger(concurrency) || concurrency < 1 || concurrency > 40 ||
              !Number.isInteger(dispatchCap) || dispatchCap < 0 || dispatchCap > 10) {
            showStatus("Check the limits: orders 1–300, riders 1–100, concurrency 1–40, READY cap 0–10.", "error");
            return;
          }
          if (!consent.checked || runActive) return;

          resetRun();
          runActive = true;
          stopRequested = false;
          runStartedAt = performance.now();
          startButton.disabled = true;
          stopButton.disabled = false;
          consent.disabled = true;
          ["order-count", "rider-count", "concurrency", "dispatch-cap", "admin-token"].forEach(function (id) {
            $(id).disabled = true;
          });
          $("run-state").textContent = "Running · writes in progress";
          showStatus("Checking health and provisioning " + riderCount + " riders…", "running");
          var startedAt = performance.now();
          var failed = false;
          var readyOrders = [];

          try {
            var health = await request("/health");
            if (!health.ok || !health.data || health.data.status !== "ok") {
              throw new Error("GET /health failed: " + describeFailure(health));
            }
            setCheck("m1", "running", "Checking JWT + validation");

            var actorResponse = await request("/api/eval/actors", {
              method: "POST",
              body: JSON.stringify({
                riders: riderCount,
                restaurants: Math.max(1, Math.min(orderCount, riderCount)),
                customers: 1,
                near: { lat: 22.5, lng: 88.3 },
                rider_capacity: 1
              }),
              timeout: 30000
            });
            var actors = requireOk(actorResponse, "Provision evaluation actors");
            if (!actors.riders || !actors.restaurants || !actors.customers ||
                actors.riders.length !== riderCount || !actors.customers[0] ||
                actors.restaurants.length < 1) {
              throw new Error("Eval actor endpoint returned an incomplete actor set. Check ENABLE_EVAL_HOOKS=true.");
            }
            actorSet = { riders: actors.riders, restaurants: actors.restaurants, concurrency: concurrency };
            firstCustomer = actors.customers[0];
            addLog("Actors provisioned · " + actors.riders.length + " riders, " + actors.restaurants.length + " restaurants, 1 customer.", "success");
            makeRiderDots(actorSet.riders);

            var identityResults = await Promise.all([
              request("/api/auth/me", { token: firstCustomer.token }),
              request("/api/auth/me", { token: actors.restaurants[0].token }),
              request("/api/auth/me", { token: actors.riders[0].token })
            ]);
            var identitiesValid = identityResults.every(function (result, index) {
              var roles = ["customer", "restaurant", "rider"];
              return result.ok && result.data && result.data.role === roles[index];
            });
            var adminToken = $("admin-token").value.trim();
            if (adminToken) {
              var adminIdentity = await request("/api/auth/me", { token: adminToken });
              identitiesValid = identitiesValid && adminIdentity.ok &&
                adminIdentity.data && adminIdentity.data.role === "admin";
              $("admin-token").value = "";
            }
            var invalid = await request("/api/orders", {
              method: "POST",
              token: firstCustomer.token,
              headers: { "Idempotency-Key": "invalid-" + uniqueId() },
              body: JSON.stringify({ restaurant_id: "not-a-uuid", total: -1 })
            });
            var wrongRole = await request("/api/riders/" + encodeURIComponent(actors.riders[0].id) + "/location", {
              method: "POST",
              token: firstCustomer.token,
              body: JSON.stringify({ lat: 22.5, lng: 88.3 })
            });
            var authPassed = identitiesValid &&
              checkExpected(invalid, 400, "VALIDATION_ERROR") &&
              checkExpected(wrongRole, 403, "FORBIDDEN");
            var roleStatus = adminToken ? "4 roles · 400 · 403 verified" : "3 eval roles · 400 · 403 · admin omitted";
              setCheck("m1", authPassed ? (adminToken ? "pass" : "partial") : "fail", authPassed ? roleStatus : "Auth/validation check failed");
            if (!authPassed) throw new Error("M1 auth, validation, or role-guard check failed.");
            addLog("M1 verified · JWT identities, Zod 400 envelope, and cross-role 403.", "success");

            showStatus("Publishing initial locations for " + riderCount + " riders…", "running");
            await parallel(actorSet.riders, concurrency, function (rider, index) {
              return pingOne(rider, index, 0);
            });
            if (stats.pings !== riderCount) throw new Error("Not all initial rider location pings succeeded.");
            setCheck("m3", "pass", "Online · 60s TTL");
            pingTimer = window.setInterval(refreshRiderFleet, 20000);
            assertNotStopped();

            orderStartedAt = performance.now();
            showStatus("Creating " + orderCount + " idempotent orders…", "running");
            await createOrders(orderCount, concurrency, actorSet.restaurants, firstCustomer);
            setCheck("m2", "pass", "Idempotency + payment gate verified");
            assertNotStopped();

            showStatus("Signing payment events server-side…", "running");
            var signedEvents = await signPaymentBatch(firstCustomer);
            addLog("Server signed " + signedEvents.length + " events; payment secret stayed server-side.", "success");
            setCheck("m6", "running", "Testing forgery + replay");
            showStatus("Posting signed payment webhooks…", "running");
            var paidOrderIds = await sendPayments(signedEvents, firstCustomer);
            if (stats.paymentsSucceeded !== signedEvents.length) {
              setCheck("m6", "fail", "One or more payment events failed");
            }
            assertNotStopped();

            showStatus("Restaurants accepting paid orders…", "running");
            var acceptedOrderIds = await acceptOrders(paidOrderIds, concurrency);
            var acceptedOrders = orderRecords.filter(function (order) {
              return order && acceptedOrderIds.has(order.id);
            });
            if (
              stats.ordersAccepted === paidOrderIds.length &&
              stats.ordersCreated === orderCount
            ) {
              setCheck("m2", "pass", "Idempotency + payment gate verified");
            } else {
              setCheck("m2", "fail", "Some order/payment checks failed");
            }
            assertNotStopped();

            var dispatchLimit = Math.min(dispatchCap, acceptedOrders.length);
            readyOrders = await moveReadyOrders(acceptedOrders, dispatchLimit, concurrency);
            if (readyOrders.length) {
              showStatus("Waiting for QStash offers · " + readyOrders.length + " READY orders…", "running");
              await pollAndAcceptOffers(readyOrders, concurrency);
              if (stats.offersAccepted === readyOrders.length) {
                setCheck("m4", "running", "Offers accepted · auditing");
              } else {
                setCheck("m4", "fail", "Offer poll incomplete");
              }
            }
            assertNotStopped();

            await auditAssignments(firstCustomer);
            var firstReady = readyOrders.find(function (order) { return Boolean(stats.assignments[order.id]); });
            if (firstReady) {
              try {
                var tracking = await readTracking(firstReady.id, firstCustomer.token);
                setCheck("m5", "pass", "SSE " + tracking.status + " · live update");
                addLog("Tracking stream delivered a live " + tracking.status + " update.", "success");
              } catch (trackingError) {
                setCheck("m5", "fail", "Tracking stream failed");
                stats.errors.push("Tracking: " + trackingError.message);
                addLog("Tracking stream failed · " + trackingError.message, "error");
              }
            } else {
              setCheck("m5", "idle", "No assigned order to stream");
            }

            var elapsed = (performance.now() - orderStartedAt) / 1000;
            $("run-state").textContent = stopRequested ? "Stopped · partial records remain" : "Complete · records remain in DB";
            if (!stopRequested) {
              showStatus("Run complete · " + stats.ordersCreated + " orders created in " + elapsed.toFixed(1) + "s order-processing time.", "success");
              addLog("Simulation complete · " + stats.ordersCreated + " orders, " + stats.paymentsSucceeded + " payments, " + stats.offersAccepted + " offers accepted.", "success");
            }
          } catch (error) {
            failed = true;
            var message = error && error.message ? error.message : "Simulation failed";
            stats.errors.push(message);
            addLog(message, "error");
            showStatus(message + " · partial test records may remain.", "error");
            $("run-state").textContent = stopRequested ? "Stopped · partial records remain" : "Failed · partial records may remain";
          } finally {
            runActive = false;
            if (pingTimer) window.clearInterval(pingTimer);
            pingTimer = 0;
            pingBusy = false;
            stopButton.disabled = true;
            consent.disabled = false;
            ["order-count", "rider-count", "concurrency", "dispatch-cap", "admin-token"].forEach(function (id) {
              $(id).disabled = false;
            });
            consent.checked = false;
            startButton.textContent = "Run another simulation";
            startButton.disabled = true;
            supportButton.disabled = !firstCustomer || orderRecords.length === 0;
            if (!stopRequested) {
              var total = (performance.now() - startedAt) / 1000;
              $("elapsed-label").textContent = "Total " + total.toFixed(1) + "s";
              if (!failed && stats.errors.length > 0) {
                $("run-state").textContent = "Complete with " + stats.errors.length + " errors";
                showStatus("Run completed with " + stats.errors.length + " failed operation(s). Check Activity.", "error");
              }
            }
            updateMetrics();
          }
        }

        consent.addEventListener("change", function () {
          startButton.disabled = !consent.checked || runActive;
        });
        startButton.addEventListener("click", runSimulation);
        stopButton.addEventListener("click", function () {
          stopRequested = true;
          stopButton.disabled = true;
          showStatus("Stopping after current requests finish…", "running");
        });
        supportButton.addEventListener("click", testSupport);
        $("clear-log").addEventListener("click", function () {
          logNode.replaceChildren();
        });
        ["order-count", "rider-count", "concurrency", "dispatch-cap"].forEach(function (id) {
          $(id).addEventListener("input", function () {
            var orders = Number($("order-count").value) || 0;
            startButton.textContent = "Start " + orders + "-order simulation";
          });
        });
        updateMetrics();
        window.setInterval(updateMetrics, 500);
      })();
    </script>
  </body>
</html>`;
