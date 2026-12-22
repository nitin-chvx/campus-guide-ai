import dotenv from "dotenv";
import process from "node:process";
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";
import webpush from "web-push";
import { pool } from "../db.js";
import { decryptSubscription } from "./security.js";

dotenv.config();

const REQUIRED_CONFIG = ["VAPID_PUBLIC_KEY", "VAPID_PRIVATE_KEY", "VAPID_SUBJECT", "PUSH_ENCRYPTION_KEY"];
const MAX_ATTEMPTS = 4;
const CLAIM_LEASE_SECONDS = 300;
const ADVISORY_LOCK_KEY = [1128746575, 1];

const dueRemindersSql = `
  WITH class_occurrences AS (
    SELECT
      e.browser_key_hash,
      e.class_id,
      e.subject,
      e.place,
      dates.local_day::date AS class_date,
      (dates.local_day::date + e.start_time) AT TIME ZONE p.time_zone AS starts_at,
      sub.encrypted_subscription,
      sub.nonce,
      sub.auth_tag
    FROM notification_schedule_entries e
    JOIN notification_profiles p USING (browser_key_hash)
    JOIN notification_subscriptions sub USING (browser_key_hash)
    CROSS JOIN LATERAL generate_series(
      ((NOW() AT TIME ZONE p.time_zone)::date - 1)::timestamp,
      ((NOW() AT TIME ZONE p.time_zone)::date + 8)::timestamp,
      INTERVAL '1 day'
    ) AS dates(local_day)
    WHERE ((EXTRACT(DOW FROM dates.local_day)::integer + 6) % 7) = e.day_of_week
  ), reminder_times AS (
    SELECT occurrences.*, reminders.reminder_type, reminders.notify_at
    FROM class_occurrences occurrences
    CROSS JOIN LATERAL (VALUES
      ('10_minutes'::text, occurrences.starts_at - INTERVAL '10 minutes'),
      ('start'::text, occurrences.starts_at)
    ) AS reminders(reminder_type, notify_at)
  )
  SELECT r.* FROM reminder_times r
  WHERE r.notify_at <= NOW()
    AND (
      r.notify_at > NOW() - INTERVAL '5 minutes'
      OR (
        EXISTS (
          SELECT 1 FROM notification_deliveries stale
          WHERE stale.browser_key_hash = r.browser_key_hash
            AND stale.class_id = r.class_id
            AND stale.class_start_at = r.starts_at
            AND stale.reminder_type = r.reminder_type
            AND stale.status = 'processing'
            AND stale.claimed_at <= NOW() - INTERVAL '5 minutes'
        )
        AND (
          (r.reminder_type = '10_minutes' AND r.starts_at > NOW())
          OR (r.reminder_type = 'start' AND r.starts_at > NOW() - INTERVAL '15 minutes')
        )
      )
    )
    AND NOT EXISTS (
      SELECT 1 FROM notification_deliveries d
      WHERE d.browser_key_hash = r.browser_key_hash
        AND d.class_id = r.class_id
        AND d.class_start_at = r.starts_at
        AND (
          d.status = 'sent'
          OR (d.status = 'processing' AND d.claimed_at > NOW() - INTERVAL '5 minutes')
          OR (d.status = 'failed' AND
            (d.attempt_count >= ${MAX_ATTEMPTS} OR d.retry_after > NOW() OR d.retry_after IS NULL))
        )
    )
  ORDER BY r.notify_at ASC
  LIMIT 500
`;

async function claimReminder(reminder) {
  const result = await pool.query(
    `INSERT INTO notification_deliveries
       (browser_key_hash, class_id, class_start_at, reminder_type,
        status, attempt_count, claimed_at, retry_after, updated_at)
     VALUES ($1, $2, $3, $4, 'processing', 1, NOW(), NULL, NOW())
     ON CONFLICT (browser_key_hash, class_id, class_start_at, reminder_type)
     DO UPDATE SET
       status = 'processing',
       attempt_count = notification_deliveries.attempt_count + 1,
       claimed_at = NOW(),
       retry_after = NULL,
       last_error_code = NULL,
       updated_at = NOW()
     WHERE notification_deliveries.attempt_count < $5
       AND (
         notification_deliveries.status = 'pending'
         OR (notification_deliveries.status = 'failed' AND notification_deliveries.retry_after <= NOW())
         OR (notification_deliveries.status = 'processing'
             AND notification_deliveries.claimed_at <= NOW() - ($6 * INTERVAL '1 second'))
       )
     RETURNING attempt_count`,
    [reminder.browser_key_hash, reminder.class_id, reminder.starts_at,
      reminder.reminder_type, MAX_ATTEMPTS, CLAIM_LEASE_SECONDS]
  );
  return result.rows[0] || null;
}

async function markSent(reminder) {
  const result = await pool.query(
    `UPDATE notification_deliveries SET
       status = 'sent', delivered_at = NOW(), claimed_at = NULL,
       retry_after = NULL, last_error_code = NULL, updated_at = NOW()
     WHERE browser_key_hash = $1 AND class_id = $2
       AND class_start_at = $3 AND reminder_type = $4 AND status = 'processing'`,
    [reminder.browser_key_hash, reminder.class_id, reminder.starts_at, reminder.reminder_type]
  );
  return result.rowCount === 1;
}

async function markFailed(reminder, error, attemptCount, terminal = false) {
  const statusCode = Number.isInteger(error?.statusCode) ? error.statusCode : null;
  const expired = statusCode === 404 || statusCode === 410;
  const retryable = statusCode === null || statusCode === 429 || statusCode >= 500;
  const finalFailure = terminal || expired || !retryable || attemptCount >= MAX_ATTEMPTS;
  if (expired) {
    await pool.query(
      "DELETE FROM notification_subscriptions WHERE browser_key_hash = $1",
      [reminder.browser_key_hash]
    );
  }
  const retryDelaySeconds = Math.min(120, 30 * (2 ** Math.max(0, attemptCount - 1)));
  await pool.query(
    `UPDATE notification_deliveries SET
       status = 'failed',
       attempt_count = CASE WHEN $5 THEN $6 ELSE attempt_count END,
       claimed_at = NULL,
       retry_after = CASE WHEN $5 THEN NULL ELSE NOW() + ($7 * INTERVAL '1 second') END,
       last_error_code = $8,
       updated_at = NOW()
     WHERE browser_key_hash = $1 AND class_id = $2
       AND class_start_at = $3 AND reminder_type = $4 AND status = 'processing'`,
    [reminder.browser_key_hash, reminder.class_id, reminder.starts_at,
      reminder.reminder_type, finalFailure, MAX_ATTEMPTS, retryDelaySeconds, statusCode]
  );
  return { expired, retryable: !finalFailure };
}

export async function runReminders() {
  const missingConfig = REQUIRED_CONFIG.filter((name) => !process.env[name]);
  if (missingConfig.length) {
    const error = new Error("Reminder worker is not configured.");
    error.code = "PUSH_CONFIG_MISSING";
    throw error;
  }

  webpush.setVapidDetails(
    process.env.VAPID_SUBJECT,
    process.env.VAPID_PUBLIC_KEY,
    process.env.VAPID_PRIVATE_KEY
  );

  const lockClient = await pool.connect();
  let lockAcquired = false;
  try {
    const lockResult = await lockClient.query(
      "SELECT pg_try_advisory_lock($1, $2) AS acquired",
      ADVISORY_LOCK_KEY
    );
    lockAcquired = lockResult.rows[0]?.acquired === true;
    if (!lockAcquired) return { skipped: true, sent: 0, failed: 0, expired: 0 };

    let sent = 0;
    let failed = 0;
    let expired = 0;

    // Retain rate-limit buckets for a day; only hashed IPs are stored.
    await pool.query("DELETE FROM notification_api_rate_limits WHERE updated_at < NOW() - INTERVAL '1 day'");
    // A crashed worker's exhausted or too-late claim must not remain processing forever.
    await pool.query(
      `UPDATE notification_deliveries SET status = 'failed', claimed_at = NULL,
         retry_after = NULL, updated_at = NOW()
       WHERE status = 'processing'
         AND claimed_at <= NOW() - ($1 * INTERVAL '1 second')
         AND (
           attempt_count >= $2
           OR (reminder_type = '10_minutes' AND class_start_at <= NOW())
           OR (reminder_type = 'start' AND class_start_at <= NOW() - INTERVAL '15 minutes')
         )`,
      [CLAIM_LEASE_SECONDS, MAX_ATTEMPTS]
    );

    const { rows } = await pool.query(dueRemindersSql);
    for (const reminder of rows) {
      const claim = await claimReminder(reminder);
      if (!claim) continue;

      let subscription;
      try {
        subscription = decryptSubscription(reminder.encrypted_subscription, reminder.nonce, reminder.auth_tag);
      } catch {
        await markFailed(reminder, null, claim.attempt_count, true);
        failed += 1;
        continue;
      }

      const isPreNotice = reminder.reminder_type === "10_minutes";
      const placeSuffix = reminder.place ? ` · ${reminder.place}` : "";
      try {
        await webpush.sendNotification(subscription, JSON.stringify({
          title: isPreNotice ? "Class starts in 10 minutes" : "Class starting now",
          body: `${reminder.subject}${placeSuffix}`,
          url: "/schedule",
        }), { TTL: 300, urgency: "high" });
      } catch (error) {
        // Never log the endpoint, subscription keys, browser key, or raw error text.
        const result = await markFailed(reminder, error, claim.attempt_count);
        if (result.expired) expired += 1;
        else failed += 1;
        console.error("Push attempt failed; HTTP status:", Number.isInteger(error?.statusCode) ? error.statusCode : "network");
        continue;
      }

      try {
        if (await markSent(reminder)) {
          sent += 1;
        } else {
          // Leave the claim until its lease expires rather than immediately resending.
          failed += 1;
          console.error("Push accepted but its delivery claim could not be marked sent.");
        }
      } catch (error) {
        // A future stale-claim retry may duplicate a push accepted before this DB failure.
        failed += 1;
        console.error("Push accepted but sent-state persistence failed; database error code:", error?.code || "unknown");
      }
    }

    return { skipped: false, sent, failed, expired, examined: rows.length };
  } finally {
    if (lockAcquired) {
      try {
        await lockClient.query("SELECT pg_advisory_unlock($1, $2)", ADVISORY_LOCK_KEY);
        lockClient.release();
      } catch {
        // Destroy the session if unlock failed so PostgreSQL releases its advisory lock.
        lockClient.release(true);
      }
    } else {
      lockClient.release();
    }
  }
}

const isDirectExecution = process.argv[1] &&
  import.meta.url === pathToFileURL(resolve(process.argv[1])).href;

if (isDirectExecution) {
  try {
    const result = await runReminders();
    console.log(result.skipped
      ? "Reminder pass skipped: another run is already active."
      : `Reminder pass complete: ${result.sent} sent, ${result.failed} failed/retrying, ${result.expired} expired subscriptions removed.`);
  } catch (error) {
    console.error("Reminder pass failed; error code:", error?.code || "unknown");
    process.exitCode = 1;
  } finally {
    await pool.end();
  }
}
