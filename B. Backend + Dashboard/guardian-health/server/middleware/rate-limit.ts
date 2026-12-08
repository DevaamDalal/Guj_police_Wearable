import type { Context, Next } from "hono";

const requestCounts = new Map<string, { count: number; resetTime: number }>();

export const rateLimit = (limit: number, windowMs: number) => {
    return async (c: Context, next: Next) => {
        const ip = c.req.header("x-forwarded-for") || c.req.header("x-real-ip") || "unknown";
        const now = Date.now();
        
        let record = requestCounts.get(ip);
        if (!record || now > record.resetTime) {
            record = { count: 0, resetTime: now + windowMs };
            requestCounts.set(ip, record);
        }
        
        record.count++;
        if (record.count > limit) {
            return c.json({ error: "Too many requests" }, 429);
        }
        
        await next();
    };
};
