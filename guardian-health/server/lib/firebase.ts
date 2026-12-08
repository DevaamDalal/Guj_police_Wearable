import { initializeApp, cert, getApps } from "firebase-admin";
import { getAuth } from "firebase-admin/auth";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const serviceAccountPath = path.join(__dirname, "../firebase-service-account.json");

let isInitialized = false;

if (fs.existsSync(serviceAccountPath)) {
    try {
        const serviceAccount = JSON.parse(fs.readFileSync(serviceAccountPath, "utf-8"));
        
        if (getApps().length === 0) {
            initializeApp({
                credential: cert(serviceAccount)
            });
        }
        isInitialized = true;
        console.log("[FIREBASE] Admin SDK Initialized for SMS OTP Verification 🔒");
    } catch (e: any) {
        console.error("[FIREBASE ERROR] Initialization failed:", e.message);
    }
} else {
    console.log("[FIREBASE] Warning: firebase-service-account.json not found. Token verification disabled.");
}

export const firebaseAdmin = isInitialized ? {
    auth() {
        return getAuth();
    }
} : null;
