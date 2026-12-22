const API_BASE_URL = import.meta.env.VITE_API_URL || "http://localhost:5000";
const BROWSER_KEY_STORAGE = "campus-guide-ai.push-browser-key.v1";

let scheduleSyncQueue = Promise.resolve();

export function supportsWebPush() {
  return typeof window !== "undefined" &&
    "Notification" in window &&
    "serviceWorker" in navigator &&
    "PushManager" in window;
}

function getBrowserKey() {
  let key = window.localStorage.getItem(BROWSER_KEY_STORAGE);
  if (key) return key;

  const bytes = new Uint8Array(32);
  window.crypto.getRandomValues(bytes);
  key = btoa(String.fromCharCode(...bytes))
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replaceAll("=", "");
  window.localStorage.setItem(BROWSER_KEY_STORAGE, key);
  return key;
}

function urlBase64ToUint8Array(value) {
  const normalized = value.replace(/-/g, "+").replace(/_/g, "/");
  const padded = normalized.padEnd(Math.ceil(normalized.length / 4) * 4, "=");
  return Uint8Array.from(atob(padded), (character) => character.charCodeAt(0));
}

function getLocalTimeZone() {
  return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
}

async function apiRequest(path, browserKey, options = {}) {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...options,
    headers: {
      "Content-Type": "application/json",
      "X-Browser-Key": browserKey,
      ...options.headers,
    },
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(result.message || "Notification service request failed.");
  return result;
}

async function syncScheduleNow(classes) {
  const browserKey = window.localStorage.getItem(BROWSER_KEY_STORAGE);
  if (!browserKey || !supportsWebPush() || Notification.permission !== "granted") return;
  const registration = await navigator.serviceWorker.getRegistration("/");
  const subscription = await registration?.pushManager.getSubscription();
  if (!subscription) return;

  await apiRequest("/api/notifications/schedule", browserKey, {
    method: "PUT",
    body: JSON.stringify({ classes, timeZone: getLocalTimeZone() }),
  });
}

export function syncBrowserSchedule(classes) {
  scheduleSyncQueue = scheduleSyncQueue
    .catch(() => undefined)
    .then(() => syncScheduleNow(classes));
  return scheduleSyncQueue;
}

export async function checkBrowserNotifications() {
  if (!supportsWebPush() || Notification.permission !== "granted") return false;
  const registration = await navigator.serviceWorker.getRegistration("/");
  const subscription = await registration?.pushManager.getSubscription();
  const browserKey = window.localStorage.getItem(BROWSER_KEY_STORAGE);
  if (!subscription || !browserKey) return false;
  const result = await apiRequest("/api/notifications/status", browserKey);
  if (!result.subscribed) {
    await subscription.unsubscribe();
    return false;
  }
  return true;
}

export async function enableBrowserNotifications(classes) {
  if (!supportsWebPush()) {
    throw new Error("This browser does not support push notifications. Try a recent browser over HTTPS.");
  }
  const publicKey = import.meta.env.VITE_VAPID_PUBLIC_KEY;
  if (!publicKey) throw new Error("Notifications are not configured for this website yet.");

  // The permission prompt is intentionally initiated directly by the button click.
  const permission = Notification.permission === "default"
    ? await Notification.requestPermission()
    : Notification.permission;
  if (permission !== "granted") {
    throw new Error(permission === "denied"
      ? "Notifications are blocked in browser settings. Allow them there, then try again."
      : "Notification permission was not granted.");
  }

  const browserKey = getBrowserKey();
  const registration = await navigator.serviceWorker.register("/service-worker.js", { scope: "/" });
  let subscription = await registration.pushManager.getSubscription();
  if (!subscription) {
    subscription = await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(publicKey),
    });
  }

  await apiRequest("/api/notifications/subscribe", browserKey, {
    method: "POST",
    body: JSON.stringify({
      subscription: subscription.toJSON(),
      timeZone: getLocalTimeZone(),
    }),
  });
  await apiRequest("/api/notifications/schedule", browserKey, {
    method: "PUT",
    body: JSON.stringify({ classes, timeZone: getLocalTimeZone() }),
  });
}

export async function disableBrowserNotifications() {
  if (!supportsWebPush()) return;
  const browserKey = window.localStorage.getItem(BROWSER_KEY_STORAGE);
  const registration = await navigator.serviceWorker.getRegistration("/");
  const subscription = await registration?.pushManager.getSubscription();
  let serverError;
  if (browserKey) {
    try {
      await apiRequest("/api/notifications/subscription", browserKey, { method: "DELETE" });
    } catch (error) {
      serverError = error;
    }
  }
  await subscription?.unsubscribe();
  if (serverError) throw serverError;
}
