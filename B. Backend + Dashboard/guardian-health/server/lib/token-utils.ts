import { randomBytes } from "crypto";

const textEncoder = new TextEncoder();

const hmacSha256 = async (data: string, secret: string) => {
    const key = await crypto.subtle.importKey(
        "raw",
        textEncoder.encode(secret),
        { name: "HMAC", hash: "SHA-256" },
        false,
        ["sign"],
    );
    const signature = await crypto.subtle.sign("HMAC", key, textEncoder.encode(data));
    return Buffer.from(signature).toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
};

const toBase64Url = (obj: any) => {
    return Buffer.from(JSON.stringify(obj)).toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
};

export const generateAuthToken = async (userId: number, secret: string, expiresInSec: number = 7 * 24 * 60 * 60): Promise<string> => {
    const header = { alg: "HS256", typ: "JWT" };
    const payload = {
        sub: String(userId),
        user_id: userId,
        iat: Math.floor(Date.now() / 1000),
        exp: Math.floor(Date.now() / 1000) + expiresInSec
    };
    const signingInput = `${toBase64Url(header)}.${toBase64Url(payload)}`;
    const signature = await hmacSha256(signingInput, secret);
    return `${signingInput}.${signature}`;
};

/**
 * Generate a secure random token for password reset
 */
export function generateSecureToken(): string {
    return randomBytes(32).toString("hex");
}

/**
 * Validate token expiry
 */
export function isTokenExpired(expiresAt: Date): boolean {
    return new Date() > expiresAt;
}
