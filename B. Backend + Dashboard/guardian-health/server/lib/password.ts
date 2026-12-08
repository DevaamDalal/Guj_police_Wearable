import { randomBytes, scryptSync, timingSafeEqual } from "node:crypto";

// Password strength validation
// Minimum 8 characters, at least one uppercase, one lowercase, one digit, one special character
export function validatePasswordStrength(password: string): { valid: boolean; error?: string } {
    // Minimum 8 characters
    if (password.length < 8) {
        return { valid: false, error: "Password must be at least 8 characters long" };
    }
    // At least one uppercase letter
    if (!/[A-Z]/.test(password)) {
        return { valid: false, error: "Password must contain at least one uppercase letter" };
    }
    // At least one lowercase letter
    if (!/[a-z]/.test(password)) {
        return { valid: false, error: "Password must contain at least one lowercase letter" };
    }
    // At least one digit
    if (!/[0-9]/.test(password)) {
        return { valid: false, error: "Password must contain at least one digit" };
    }
    // At least one special character
    if (!/[!@#$%^&*(),.?":{}|<>]/.test(password)) {
        return { valid: false, error: "Password must contain at least one special character" };
    }
    return { valid: true };
}

export function hashPassword(password: string): string {
    const salt = randomBytes(16).toString("hex");
    const derivedKey = scryptSync(password, salt, 64).toString("hex");
    return `${salt}:${derivedKey}`;
}

export function verifyPassword(password: string, hash: string): boolean {
    if (!hash || !hash.includes(":")) {
        return false;
    }
    const [salt, key] = hash.split(":");
    const keyBuffer = Buffer.from(key, "hex");
    const derivedKey = scryptSync(password, salt, 64);
    if (keyBuffer.length !== derivedKey.length) return false;
    return timingSafeEqual(keyBuffer, derivedKey);
}
