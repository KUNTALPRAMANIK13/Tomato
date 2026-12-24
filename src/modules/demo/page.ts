export const DEMO_HTML = String.raw`<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <meta name="theme-color" content="#f6f7f2" />
    <title>Tomato Live | Order tracking</title>
    <link
      rel="stylesheet"
      href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css"
      integrity="sha256-p4NxAoJBhIIN+hmNHrzRCf9tD/miZyoHS5obTRR9BMY="
      crossorigin=""
    />
    <style>
      :root {
        color-scheme: light;
        font-family: Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
        color: #17241d;
        background: #f6f7f2;
        font-synthesis: none;
        text-rendering: optimizeLegibility;
      }
      * { box-sizing: border-box; }
      body { margin: 0; min-width: 320px; }
      header {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 1rem;
        padding: 1rem clamp(1rem, 4vw, 3rem);
        border-bottom: 1px solid #e1e6dd;
        background: rgba(255, 255, 255, .9);
      }
      .brand { display: flex; align-items: center; gap: .75rem; font-weight: 750; letter-spacing: -.03em; }
      .brand-mark {
        display: grid;
        width: 2.4rem;
        height: 2.4rem;
        place-items: center;
        border-radius: .8rem;
        background: #da4e2e;
        color: white;
        font-size: 1.3rem;
      }
      .health { color: #56665c; font-size: .85rem; }
      main {
        display: grid;
        grid-template-columns: minmax(270px, 360px) minmax(0, 1fr);
        gap: 1.25rem;
        max-width: 1500px;
        min-height: calc(100vh - 4.5rem);
        margin: 0 auto;
        padding: clamp(1rem, 3vw, 2rem);
      }
      aside, .map-card {
        overflow: hidden;
        border: 1px solid #e1e6dd;
        border-radius: 1.1rem;
        background: #fff;
        box-shadow: 0 12px 40px rgba(24, 43, 30, .06);
      }
      aside { align-self: start; padding: 1.35rem; }
      h1 { margin: 0 0 .45rem; font-size: 1.55rem; letter-spacing: -.04em; }
      .intro { margin: 0 0 1.35rem; color: #657369; font-size: .92rem; line-height: 1.5; }
      label { display: block; margin: 1rem 0 .4rem; font-size: .82rem; font-weight: 700; }
      input {
        width: 100%;
        min-height: 2.75rem;
        padding: .7rem .8rem;
        border: 1px solid #cdd7cd;
        border-radius: .65rem;
        color: #17241d;
        background: white;
        font: inherit;
        font-size: .9rem;
      }
      input:focus { outline: 3px solid rgba(218, 78, 46, .18); border-color: #da4e2e; }
      .actions { display: flex; gap: .6rem; margin-top: 1.1rem; }
      button {
        min-height: 2.75rem;
        padding: .65rem 1rem;
        border: 0;
        border-radius: .65rem;
        background: #da4e2e;
        color: white;
        font: inherit;
        font-weight: 700;
        cursor: pointer;
      }
      button.secondary { border: 1px solid #cdd7cd; background: white; color: #34443a; }
      button:disabled { cursor: not-allowed; opacity: .48; }
      .status {
        display: flex;
        align-items: center;
        gap: .55rem;
        margin: 1.25rem 0;
        color: #657369;
        font-size: .86rem;
      }
      .dot { width: .55rem; height: .55rem; border-radius: 50%; background: #9aa79d; }
      .dot.live { background: #24945c; box-shadow: 0 0 0 4px rgba(36, 148, 92, .13); }
      .facts { display: grid; grid-template-columns: 1fr 1fr; gap: .65rem; }
      .fact { min-width: 0; padding: .8rem; border-radius: .7rem; background: #f5f7f3; }
      .fact span { display: block; color: #758177; font-size: .73rem; }
      .fact strong { display: block; overflow: hidden; margin-top: .35rem; font-size: .9rem; text-overflow: ellipsis; }
      .hint { margin: 1rem 0 0; color: #758177; font-size: .76rem; line-height: 1.45; }
      .map-card { position: relative; min-height: 560px; }
      #map { position: absolute; inset: 0; background: #e8eee7; }
      .map-label {
        position: absolute;
        z-index: 500;
        top: 1rem;
        left: 1rem;
        padding: .55rem .75rem;
        border: 1px solid rgba(20, 40, 25, .08);
        border-radius: .65rem;
        background: rgba(255, 255, 255, .94);
        box-shadow: 0 3px 14px rgba(0, 0, 0, .08);
        font-size: .8rem;
        font-weight: 700;
        pointer-events: none;
      }
      .events {
        max-height: 125px;
        overflow: auto;
        margin-top: 1rem;
        padding: .65rem;
        border-radius: .65rem;
        background: #17241d;
        color: #dce8df;
        font: .72rem/1.5 ui-monospace, SFMono-Regular, Consolas, monospace;
        overflow-wrap: anywhere;
      }
      @media (max-width: 760px) {
        main { grid-template-columns: 1fr; }
        .map-card { min-height: 52vh; order: -1; }
        aside { width: 100%; }
      }
    </style>
  </head>
  <body>
    <header>
      <div class="brand"><span class="brand-mark" aria-hidden="true">T</span><span>Tomato Live</span></div>
      <div class="health">Live order tracking demo</div>
    </header>
    <main>
      <aside>
        <h1>Track an order</h1>
        <p class="intro">Connect with a customer, restaurant, rider, or admin JWT to view the live order stream.</p>
        <form id="track-form">
          <label for="order-id">Order ID</label>
          <input id="order-id" name="order-id" autocomplete="off" placeholder="UUID" required />
          <label for="token">Bearer token</label>
          <input id="token" name="token" type="password" autocomplete="off" placeholder="Paste JWT (kept in this page only)" required />
          <div class="actions">
            <button id="connect" type="submit">Track order</button>
            <button id="stop" class="secondary" type="button" disabled>Stop</button>
          </div>
        </form>
        <div class="status" aria-live="polite"><span id="status-dot" class="dot"></span><span id="connection-status">Not connected</span></div>
        <div class="facts">
          <div class="fact"><span>Order status</span><strong id="order-status">—</strong></div>
          <div class="fact"><span>ETA</span><strong id="eta">—</strong></div>
          <div class="fact"><span>Distance</span><strong id="distance">—</strong></div>
          <div class="fact"><span>Rider</span><strong id="rider">Not assigned</strong></div>
        </div>
        <div id="events" class="events" role="log" aria-live="polite">Tracking events will appear here.</div>
        <p class="hint">The stream reconnects automatically when the server closes its 25-second polling window. Your token is sent only to this site's tracking endpoint.</p>
      </aside>
      <section class="map-card" aria-label="Rider location map">
        <div id="map"></div>
        <div class="map-label">Rider location</div>
      </section>
    </main>
    <script
      src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"
      integrity="sha256-20nQCchB9co0qIjJZRGuk2/Z9VM+kNiyxNV1lvTlZBo="
      crossorigin=""
    ></script>
    <script>
      (function () {
        var map = L.map("map", { scrollWheelZoom: true }).setView([22.5, 88.3], 12);
        L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
          maxZoom: 19,
          attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
        }).addTo(map);

        var marker = null;
        var running = false;
        var controller = null;
        var form = document.getElementById("track-form");
        var connectButton = document.getElementById("connect");
        var stopButton = document.getElementById("stop");
        var statusText = document.getElementById("connection-status");
        var statusDot = document.getElementById("status-dot");
        var orderStatus = document.getElementById("order-status");
        var etaText = document.getElementById("eta");
        var distanceText = document.getElementById("distance");
        var riderText = document.getElementById("rider");
        var eventLog = document.getElementById("events");

        function setConnectionStatus(text, live) {
          statusText.textContent = text;
          statusDot.className = live ? "dot live" : "dot";
        }

        function logEvent(name, data) {
          var line = document.createElement("div");
          line.textContent = new Date().toLocaleTimeString() + "  " + name + "  " + JSON.stringify(data);
          if (eventLog.textContent === "Tracking events will appear here.") {
            eventLog.textContent = "";
          }
          eventLog.appendChild(line);
          eventLog.scrollTop = eventLog.scrollHeight;
        }

        function updateLocation(location) {
          if (!location || !Number.isFinite(location.lat) || !Number.isFinite(location.lng)) {
            return;
          }
          var position = [location.lat, location.lng];
          if (!marker) {
            marker = L.marker(position).addTo(map).bindPopup("Current rider location");
            map.setView(position, 15);
          } else {
            marker.setLatLng(position);
          }
          riderText.textContent = location.online ? "Online" : "Last known";
        }

        function handleEvent(name, data) {
          logEvent(name, data);
          if (name === "tracking") {
            orderStatus.textContent = data.status || "—";
            updateLocation(data.rider_location);
            etaText.textContent = Number.isFinite(data.eta_minutes)
              ? data.eta_minutes + " min"
              : "—";
            distanceText.textContent = Number.isFinite(data.distance_km)
              ? data.distance_km.toFixed(2) + " km"
              : "—";
            return "continue";
          }
          if (name === "order_update") {
            orderStatus.textContent = data.status || "—";
          }
          if (name === "done") {
            running = false;
            setConnectionStatus("Order tracking complete", false);
            return "done";
          }
          if (name === "reconnect") {
            setConnectionStatus("Reconnecting to live stream…", false);
            return "reconnect";
          }
          if (name === "error") {
            var message = data && data.error && data.error.message
              ? data.error.message
              : "Tracking stream reported an error";
            setConnectionStatus(message, false);
          }
          return "continue";
        }

        function consumeFrame(frame) {
          var name = "message";
          var dataLines = [];
          frame.split("\n").forEach(function (line) {
            if (line.indexOf("event:") === 0) {
              name = line.slice(6).trim();
            } else if (line.indexOf("data:") === 0) {
              dataLines.push(line.slice(5).replace(/^ /, ""));
            }
          });
          if (!dataLines.length) {
            return "continue";
          }
          var data;
          try {
            data = JSON.parse(dataLines.join("\n"));
          } catch (_error) {
            logEvent("parse_error", { event: name });
            return "continue";
          }
          return handleEvent(name, data);
        }

        function wait(milliseconds) {
          return new Promise(function (resolve) {
            window.setTimeout(resolve, milliseconds);
          });
        }

        function stopTracking() {
          running = false;
          if (controller) {
            controller.abort();
            controller = null;
          }
          connectButton.disabled = false;
          stopButton.disabled = true;
          setConnectionStatus("Not connected", false);
        }

        async function startTracking(orderId, token) {
          stopTracking();
          running = true;
          controller = new AbortController();
          connectButton.disabled = true;
          stopButton.disabled = false;

          while (running) {
            try {
              setConnectionStatus("Connecting…", false);
              var response = await fetch("/api/orders/" + encodeURIComponent(orderId) + "/track", {
                method: "GET",
                headers: {
                  "Authorization": "Bearer " + token,
                  "Accept": "text/event-stream"
                },
                cache: "no-store",
                signal: controller.signal
              });
              if (!response.ok) {
                var errorText = await response.text();
                var errorMessage = "Tracking request failed (HTTP " + response.status + ")";
                try {
                  var errorBody = JSON.parse(errorText);
                  if (errorBody.error && errorBody.error.message) {
                    errorMessage = errorBody.error.message;
                  }
                } catch (_error) {}
                throw new Error(errorMessage);
              }
              if (!response.body) {
                throw new Error("This browser does not support streaming responses");
              }

              setConnectionStatus("Live", true);
              var reader = response.body.getReader();
              var decoder = new TextDecoder();
              var buffer = "";
              var reconnect = false;
              while (running && !reconnect) {
                var result = await reader.read();
                if (result.done) {
                  break;
                }
                buffer += decoder.decode(result.value, { stream: true });
                buffer = buffer.replace(/\r\n/g, "\n");
                var boundary = buffer.indexOf("\n\n");
                while (boundary !== -1) {
                  var frame = buffer.slice(0, boundary);
                  buffer = buffer.slice(boundary + 2);
                  var outcome = consumeFrame(frame);
                  if (outcome === "done") {
                    reconnect = false;
                    break;
                  }
                  if (outcome === "reconnect") {
                    reconnect = true;
                    break;
                  }
                  boundary = buffer.indexOf("\n\n");
                }
              }
              try {
                await reader.cancel();
              } catch (_error) {}
              reader.releaseLock();
              if (running) {
                await wait(1000);
              }
            } catch (error) {
              if (!running || (error && error.name === "AbortError")) {
                break;
              }
              running = false;
              setConnectionStatus(error.message || "Unable to connect", false);
              logEvent("error", { message: error.message || "Unable to connect" });
            }
          }
          connectButton.disabled = false;
          stopButton.disabled = true;
          if (!statusText.textContent || statusText.textContent === "Live") {
            setConnectionStatus("Not connected", false);
          }
        }

        form.addEventListener("submit", function (event) {
          event.preventDefault();
          var orderId = document.getElementById("order-id").value.trim();
          var token = document.getElementById("token").value.trim();
          if (!orderId || !token) {
            setConnectionStatus("Enter both an order ID and bearer token", false);
            return;
          }
          orderStatus.textContent = "—";
          etaText.textContent = "—";
          distanceText.textContent = "—";
          riderText.textContent = "Not assigned";
          eventLog.textContent = "Tracking events will appear here.";
          if (marker) {
            map.removeLayer(marker);
            marker = null;
          }
          startTracking(orderId, token);
        });

        stopButton.addEventListener("click", stopTracking);
      })();
    </script>
  </body>
</html>`;
