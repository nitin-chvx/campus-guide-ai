import { Router } from "express";
import { createHash, timingSafeEqual } from "node:crypto";
import process from "node:process";
import { isIP } from "node:net";
import { pool } from "../db.js";
import { encryptSubscription, hashBrowserKey } from "../notifications/security.js";
import { runReminders } from "../notifications/runReminders.js";

const router = Router();
const DAY_INDEX = new Map([
  ["Monday", 0], ["Tuesday", 1], ["Wednesday", 2],
  ["Thursday", 3], ["Friday", 4], ["Saturday", 5],
]);
const TIME_PATTERN = /^(?:[01]\d|2[0-3]):[0-5]\d$/;
const TOKEN_PATTERN = /^[A-Za-z0-9_-]{40,60}$/;
const FCM_HOST = "fcm.googleapis.com";
const MOZILLA_HOST = "updates.push.services.mozilla.com";
const MAX_ATTEMPTS = 4;
const CRON_SECRET_MIN_LENGTH = 32;
let cronRunPromise = null;

export function isTrustedPushEndpoint(endpoint) {
  if (typeof endpoint !== "string" || endpoint.length > 2048) return false;
  let url;
  try {
    url = new URL(endpoint);
  } catch {
    return false;
  }

  const host = url.hostname.toLowerCase();
  const hostnameLabels = host.split(".");
  const validHostname = host.length <= 253 && hostnameLabels.every((label) =>
    label.length > 0 && label.length <= 63 &&
    /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/.test(label)
  );
  if (url.protocol !== "https:" || url.username || url.password || url.port ||
      url.hash || !url.pathname || url.pathname === "/" || !validHostname || isIP(host)) {
    return false;
  }

  if (host === FCM_HOST) return url.pathname.startsWith("/fcm/send/");
  if (host === MOZILLA_HOST) return url.pathname.startsWith("/wpush/");
  if (host === "web.push.apple.com" || host.endsWith(".push.apple.com")) return true;
  // Keep Chromium-based Microsoft Edge Web Push endpoints working.
  if (host.endsWith(".notify.windows.com")) return true;
  return false;
}

function requireBrowserKey(req, res, next) {
  const token = req.get("x-browser-key");
  if (!token || !TOKEN_PATTERN.test(token)) {
    return res.status(401).json({ success: false, message: "This browser is not registered for notifications." });
  }
  req.browserKeyHash = hashBrowserKey(token);
  next();
}

function isValidCronAuthorization(req) {
  const authorization = req.get("authorization");
  const prefix = "Bearer ";
  if (typeof authorization !== "string" || !authorization.startsWith(prefix)) return false;
  const providedSecret = authorization.slice(prefix.length);
  if (!providedSecret || providedSecret.length > 512 || /\s/.test(providedSecret)) return false;

  const configuredSecret = process.env.CRON_SECRET;
  if (typeof configuredSecret !== "string" || configuredSecret.length < CRON_SECRET_MIN_LENGTH) return false;
  const expectedDigest = createHash("sha256").update(configuredSecret).digest();
  const providedDigest = createHash("sha256").update(providedSecret).digest();
  return timingSafeEqual(expectedDigest, providedDigest);
}

function validTimeZone(timeZone) {
  if (typeof timeZone !== "string" || timeZone.length > 100) return false;
  try {
    new Intl.DateTimeFormat("en-US", { timeZone }).format();
    return true;
  } catch {
    return false;
  }
}

function validSubscription(subscription) {
  return subscription &&
    isTrustedPushEndpoint(subscription.endpoint) &&
    typeof subscription.keys?.p256dh === "string" && subscription.keys.p256dh.length >= 40 &&
    subscription.keys.p256dh.length <= 200 && /^[A-Za-z0-9_-]+={0,2}$/.test(subscription.keys.p256dh) &&
    typeof subscription.keys?.auth === "string" && subscription.keys.auth.length >= 16 &&
    subscription.keys.auth.length <= 100 && /^[A-Za-z0-9_-]+={0,2}$/.test(subscription.keys.auth);
}

function rateLimit({ action, limit, windowSeconds }) {
  const windowInterval = `INTERVAL '${windowSeconds} seconds'`;
  return async (req, res, next) => {
    try {
      // Hash the client address so raw IP addresses are not retained in the DB.
      const bucketHash = hashBrowserKey(`notification-rate:${req.ip || "unknown"}`);
      const result = await pool.query(
        `INSERT INTO notification_api_rate_limits
           (bucket_hash, action, window_started_at, request_count, updated_at)
         VALUES ($1, $2, NOW(), 1, NOW())
         ON CONFLICT (bucket_hash, action) DO UPDATE SET
           request_count = CASE
             WHEN notification_api_rate_limits.window_started_at <= NOW() - ${windowInterval} THEN 1
             ELSE notification_api_rate_limits.request_count + 1
           END,
           window_started_at = CASE
             WHEN notification_api_rate_limits.window_started_at <= NOW() - ${windowInterval} THEN NOW()
             ELSE notification_api_rate_limits.window_started_at
           END,
           updated_at = NOW()
         RETURNING request_count, window_started_at`,
        [bucketHash, action]
      );
      const bucket = result.rows[0];
      if (bucket.request_count > limit) {
        const resetAt = new Date(bucket.window_started_at).getTime() + windowSeconds * 1000;
        res.set("Retry-After", String(Math.max(1, Math.ceil((resetAt - Date.now()) / 1000))));
        return res.status(429).json({ success: false, message: "Too many notification requests. Please wait and try again." });
      }
      return next();
    } catch {
      return res.status(503).json({ success: false, message: "Notification service is temporarily unavailable." });
    }
  };
}

const limitSubscriptionWrites = rateLimit({ action: "subscribe", limit: 120, windowSeconds: 3600 });
const limitScheduleSync = rateLimit({ action: "schedule-sync", limit: 120, windowSeconds: 60 });
const limitStatusChecks = rateLimit({ action: "status", limit: 120, windowSeconds: 60 });

router.post("/cron", async (req, res) => {
  const authorization = req.get("authorization");
  if (typeof authorization !== "string" || !authorization.startsWith("Bearer ") ||
      !authorization.slice("Bearer ".length) || /\s/.test(authorization.slice("Bearer ".length))) {
    res.set("WWW-Authenticate", 'Bearer realm="notifications-cron"');
    return res.status(401).json({ success: false, message: "Unauthorized." });
  }
  if (!process.env.CRON_SECRET || process.env.CRON_SECRET.length < CRON_SECRET_MIN_LENGTH) {
    return res.status(503).json({ success: false, message: "Reminder service is unavailable." });
  }
  if (!isValidCronAuthorization(req)) {
    res.set("WWW-Authenticate", 'Bearer realm="notifications-cron"');
    return res.status(401).json({ success: false, message: "Unauthorized." });
  }
  if (cronRunPromise) {
    return res.status(409).json({ success: false, message: "A reminder run is already active." });
  }

  const currentRun = runReminders();
  cronRunPromise = currentRun;
  try {
    const result = await currentRun;
    if (result.skipped) {
      return res.status(409).json({ success: false, message: "A reminder run is already active." });
    }
    return res.json({ success: true, ...result });
  } catch (error) {
    const code = typeof error?.code === "string" ? error.code : "unknown";
    console.error("POST /api/notifications/cron failed; error code:", code);
    const unavailable = code === "PUSH_CONFIG_MISSING" || code.startsWith("08") ||
      ["ECONNREFUSED", "ECONNRESET", "ETIMEDOUT", "ENOTFOUND"].includes(code);
    return res.status(unavailable ? 503 : 500).json({
      success: false,
      message: unavailable ? "Reminder service is unavailable." : "Reminder run failed.",
    });
  } finally {
    if (cronRunPromise === currentRun) cronRunPromise = null;
  }
});

router.get("/status", requireBrowserKey, limitStatusChecks, async (req, res) => {
  try {
    const result = await pool.query(
      "SELECT 1 FROM notification_subscriptions WHERE browser_key_hash = $1",
      [req.browserKeyHash]
    );
    return res.json({ success: true, subscribed: result.rowCount > 0 });
  } catch (error) {
    console.error("GET /api/notifications/status failed; error code:", error?.code || "unknown");
    return res.status(500).json({ success: false, message: "Could not check notification status." });
  }
});

router.post("/subscribe", requireBrowserKey, limitSubscriptionWrites, async (req, res) => {
  const { subscription, timeZone } = req.body || {};
  if (!validSubscription(subscription) || !validTimeZone(timeZone)) {
    return res.status(400).json({ success: false, message: "A valid push subscription and local time zone are required." });
  }
  if (!process.env.PUSH_ENCRYPTION_KEY || !process.env.VAPID_PUBLIC_KEY ||
      !process.env.VAPID_PRIVATE_KEY || !process.env.VAPID_SUBJECT) {
    return res.status(503).json({ success: false, message: "Push notifications are not configured on the server yet." });
  }

  try {
    // Store only the three fields required by Web Push, never arbitrary client data.
    const encrypted = encryptSubscription({
      endpoint: subscription.endpoint,
      keys: {
        p256dh: subscription.keys.p256dh,
        auth: subscription.keys.auth,
      },
    });
    await pool.query(
      `INSERT INTO notification_profiles (browser_key_hash, time_zone, updated_at)
       VALUES ($1, $2, NOW())
       ON CONFLICT (browser_key_hash) DO UPDATE SET time_zone = EXCLUDED.time_zone, updated_at = NOW()`,
      [req.browserKeyHash, timeZone]
    );
    await pool.query(
      `INSERT INTO notification_subscriptions
         (browser_key_hash, encrypted_subscription, nonce, auth_tag, updated_at)
       VALUES ($1, $2, $3, $4, NOW())
       ON CONFLICT (browser_key_hash) DO UPDATE SET
         encrypted_subscription = EXCLUDED.encrypted_subscription,
         nonce = EXCLUDED.nonce, auth_tag = EXCLUDED.auth_tag, updated_at = NOW()`,
      [req.browserKeyHash, encrypted.encrypted, encrypted.nonce, encrypted.authTag]
    );
    return res.json({ success: true });
  } catch (error) {
    console.error("POST /api/notifications/subscribe failed; error code:", error?.code || "unknown");
    return res.status(500).json({ success: false, message: "Could not save this browser's notification subscription." });
  }
});

router.put("/schedule", requireBrowserKey, limitScheduleSync, async (req, res) => {
  const { classes, timeZone } = req.body || {};
  if (!Array.isArray(classes) || classes.length > 200 || !validTimeZone(timeZone)) {
    return res.status(400).json({ success: false, message: "A valid timetable and local time zone are required." });
  }
  const normalized = [];
  const ids = new Set();
  for (const item of classes) {
    if (!item || typeof item.id !== "string" || !item.id || item.id.length > 100 || ids.has(item.id) ||
        typeof item.subject !== "string" || !item.subject.trim() || item.subject.length > 100 ||
        !DAY_INDEX.has(item.day) || !TIME_PATTERN.test(item.startTime) || !TIME_PATTERN.test(item.endTime) ||
        item.endTime <= item.startTime || typeof (item.place || "") !== "string" || (item.place || "").length > 120 ||
        typeof (item.notes || "") !== "string" || (item.notes || "").length > 500) {
      return res.status(400).json({ success: false, message: "One or more timetable entries are invalid." });
    }
    ids.add(item.id);
    normalized.push(item);
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await client.query(
      `INSERT INTO notification_profiles (browser_key_hash, time_zone, updated_at)
       VALUES ($1, $2, NOW())
       ON CONFLICT (browser_key_hash) DO UPDATE SET time_zone = EXCLUDED.time_zone, updated_at = NOW()`,
      [req.browserKeyHash, timeZone]
    );
    await client.query("DELETE FROM notification_schedule_entries WHERE browser_key_hash = $1", [req.browserKeyHash]);
    for (const item of normalized) {
      await client.query(
        `INSERT INTO notification_schedule_entries
           (browser_key_hash, class_id, subject, day_of_week, start_time, end_time, place, notes, updated_at)
         VALUES ($1, $2, $3, $4, $5::time, $6::time, $7, $8, NOW())`,
        [req.browserKeyHash, item.id, item.subject.trim(), DAY_INDEX.get(item.day), item.startTime,
          item.endTime, item.place || "", item.notes || ""]
      );
    }
    await client.query("COMMIT");
    return res.json({ success: true, count: normalized.length });
  } catch (error) {
    await client.query("ROLLBACK");
    console.error("PUT /api/notifications/schedule failed; error code:", error?.code || "unknown");
    return res.status(500).json({ success: false, message: "Could not sync this browser's timetable." });
  } finally {
    client.release();
  }
});

router.delete("/subscription", requireBrowserKey, limitSubscriptionWrites, async (req, res) => {
  try {
    await pool.query("DELETE FROM notification_subscriptions WHERE browser_key_hash = $1", [req.browserKeyHash]);
    return res.json({ success: true });
  } catch (error) {
    console.error("DELETE /api/notifications/subscription failed; error code:", error?.code || "unknown");
    return res.status(500).json({ success: false, message: "Could not disable browser notifications." });
  }
});

export default router;
