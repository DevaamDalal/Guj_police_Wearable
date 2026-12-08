import nodemailer from "nodemailer";

import { config } from "dotenv";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

import { emailTemplates } from "../lib/email-templates";

const __dirname = dirname(fileURLToPath(import.meta.url));

config({ path: join(__dirname, ".env") });

// Initialize transporter from environment variables
export function getTransporter() {
    const host = process.env.SMTP_HOST || "smtp.gmail.com";
    const port = parseInt(process.env.SMTP_PORT || "587");
    const user = process.env.SMTP_USER;
    const pass = process.env.SMTP_PASSWORD || process.env.SMTP_PASS;

    if (!host || !user || !pass) {
        console.warn(
            "Email service not fully configured. Set SMTP_HOST, SMTP_USER, and SMTP_PASSWORD/SMTP_PASS to enable email sending."
        );
    }
    return nodemailer.createTransport({
        host,
        port,
        secure: port === 465, // true for 465, false for other ports
        auth: {
            user,
            pass,
        },
    });
}

export async function sendPasswordResetEmail(
    userEmail: string,
    userName: string,
    resetToken: string,
    expiryMinutes: number = 60
): Promise<{ success: boolean; error?: string }> {
    try {
        const resetLink = `${process.env.RESET_PASSWORD_BASE_URL}/reset-password?token=${resetToken}`;
        const template = emailTemplates.passwordReset(userName, resetLink, expiryMinutes);

        const transporter = getTransporter();
        const fromEmail = process.env.SMTP_FROM_EMAIL || process.env.SMTP_USER;

        if (!fromEmail) {
            console.error("SMTP_FROM_EMAIL not configured");
            return {
                success: false,
                error: "Email service not configured",
            };
        }

        // In development, log instead of sending
        if (process.env.NODE_ENV === "development") {
            console.log('[EMAIL] Processing password reset request (development mode)');
            // Do not log sensitive data like email or reset link
            return { success: true };
        }

        const info = await transporter.sendMail({
            from: fromEmail,
            to: userEmail,
            subject: template.subject,
            html: template.html,
            text: template.text,
        });

        console.log(`Password reset email sent to ${userEmail}. Message ID: ${info.messageId}`);
        return { success: true };
    } catch (error) {
        const message = error instanceof Error ? error.message : "Failed to send email";
        console.error("Error sending password reset email:", message);
        return {
            success: false,
            error: message,
        };
    }
}


type MailResult = { success: boolean; error?: string };

/**
 * Shared send path. In development we log instead of sending so that local work
 * never mails real officers.
 */
async function sendMail(
    to: string,
    template: { subject: string; html: string; text: string },
    label: string,
): Promise<MailResult> {
    const fromEmail = process.env.SMTP_FROM_EMAIL || process.env.SMTP_USER;
    if (!fromEmail) {
        console.error(`[EMAIL] ${label}: SMTP_FROM_EMAIL not configured`);
        return { success: false, error: "Email service not configured" };
    }
    if (!to) {
        return { success: false, error: "No recipient address" };
    }

    if (process.env.NODE_ENV === "development") {
        console.log(`[EMAIL] ${label}: suppressed in development mode`);
        return { success: true };
    }

    try {
        const info = await getTransporter().sendMail({
            from: fromEmail,
            to,
            subject: template.subject,
            html: template.html,
            text: template.text,
        });
        console.log(`[EMAIL] ${label} sent. Message ID: ${info.messageId}`);
        return { success: true };
    } catch (error) {
        const message = error instanceof Error ? error.message : "Failed to send email";
        console.error(`[EMAIL ERROR] ${label}:`, message);
        return { success: false, error: message };
    }
}

export function inviteExpiryHours() {
    const parsed = Number(process.env.INVITE_TOKEN_EXPIRY_HOURS || 72);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 72;
}

export function buildInviteLink(token: string) {
    const base = (process.env.RESET_PASSWORD_BASE_URL || "http://localhost:8080").replace(/\/+$/, "");
    return `${base}/complete-signup?token=${encodeURIComponent(token)}`;
}

/** Emails a newly created officer the link they use to set a password. */
export async function sendOfficerInviteEmail(
    userEmail: string,
    inviteToken: string,
    details: {
        roleLabel: string;
        station?: string;
        subdistrict?: string;
        district?: string;
    },
): Promise<MailResult> {
    const expiryHours = inviteExpiryHours();
    const template = emailTemplates.officerInvite(buildInviteLink(inviteToken), {
        ...details,
        expiryHours,
    });
    return sendMail(userEmail, template, `officer invite -> ${userEmail}`);
}

/**
 * Notifies the control room of an officer's registered phone number. Returns
 * `skipped` when CONTROL_ROOM_EMAIL is not configured, so callers can stay quiet.
 */
export async function sendControlRoomContactEmail(officer: {
    name: string;
    phone: string;
    karmyogiId?: string;
    badgeId?: string;
    email?: string;
    rank?: string;
    roleLabel?: string;
    station?: string;
    subdistrict?: string;
    district?: string;
    emergencyContact?: string;
}): Promise<MailResult & { skipped?: boolean }> {
    const controlRoom = (process.env.CONTROL_ROOM_EMAIL || "").trim();
    if (!controlRoom) {
        console.warn("[EMAIL] CONTROL_ROOM_EMAIL not configured; skipping control room notice");
        return { success: false, skipped: true, error: "CONTROL_ROOM_EMAIL not configured" };
    }
    if (!officer.phone) {
        return { success: false, skipped: true, error: "No phone number to report" };
    }

    const template = emailTemplates.controlRoomContact(officer);
    const recipients = controlRoom
        .split(",")
        .map((value) => value.trim())
        .filter(Boolean)
        .join(",");

    return sendMail(recipients, template, `control room contact notice (${officer.name})`);
}
