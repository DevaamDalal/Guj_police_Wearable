import { app } from "../index";
import { db } from "../lib/db";
import { authSessions } from "../lib/schema";
import { eq } from "drizzle-orm";

async function main() {
    const sessionId = "test-session-123";
    
    // Insert a temporary session for User 24 (Vijay Barot)
    await db.insert(authSessions).values({
        sessionId,
        userId: 24,
        expiresAt: new Date(Date.now() + 3600 * 1000)
    }).onConflictDoNothing();
    
    const res = await app.request("/api/route-history?member_id=24", {
        headers: {
            "Cookie": `session_id=${sessionId}`
        }
    });
    
    console.log("Response Status:", res.status);
    const data = await res.json() as any;
    console.log("Points returned count:", data.length);
    if (data.length > 0) {
        console.log("First point:", data[0]);
        console.log("Last point:", data[data.length - 1]);
    }
    
    // Clean up temporary session
    await db.delete(authSessions).where(eq(authSessions.sessionId, sessionId));
}

main().catch(console.error);
