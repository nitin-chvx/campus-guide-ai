import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
import { Buffer } from "node:buffer";
import process from "node:process";

export function hashBrowserKey(browserKey) {
  return createHash("sha256").update(browserKey).digest("hex");
}

function getEncryptionKey() {
  const encoded = process.env.PUSH_ENCRYPTION_KEY;
  if (!encoded) throw new Error("Push encryption is not configured.");
  const key = Buffer.from(encoded, "base64");
  if (key.length !== 32) throw new Error("Push encryption key must decode to 32 bytes.");
  return key;
}

export function encryptSubscription(subscription) {
  const nonce = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", getEncryptionKey(), nonce);
  const encrypted = Buffer.concat([
    cipher.update(JSON.stringify(subscription), "utf8"),
    cipher.final(),
  ]);
  return {
    encrypted: encrypted.toString("base64"),
    nonce: nonce.toString("base64"),
    authTag: cipher.getAuthTag().toString("base64"),
  };
}

export function decryptSubscription(encrypted, nonce, authTag) {
  const decipher = createDecipheriv("aes-256-gcm", getEncryptionKey(), Buffer.from(nonce, "base64"));
  decipher.setAuthTag(Buffer.from(authTag, "base64"));
  const clear = Buffer.concat([
    decipher.update(Buffer.from(encrypted, "base64")),
    decipher.final(),
  ]);
  return JSON.parse(clear.toString("utf8"));
}
