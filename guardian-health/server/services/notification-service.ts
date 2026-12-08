import { getTransporter } from "./email-service";
import twilio from "twilio";

const transporter = getTransporter();

// Configure Twilio (SMS)
const twilioClient = process.env.TWILIO_SID && process.env.TWILIO_AUTH_TOKEN
    ? twilio(process.env.TWILIO_SID, process.env.TWILIO_AUTH_TOKEN)
    : null;

export async function sendEmailOtp(email: string, otp: string): Promise<boolean> {
    if (!process.env.SMTP_USER || !process.env.SMTP_PASS) {
        console.log(`[EMAIL] Warning: SMTP Credentials missing. OTP: [REDACTED] (Not Sent to ${email})`);
        return false;
    }

    const mailOptions = {
        from: `"Police Hub Secure" <${process.env.SMTP_USER}>`,
        to: email,
        subject: 'Your Secure Login OTP - Police Data Hub',
        text: `Your One-Time Password (OTP) for the Police Data Hub is: ${otp}. This code is valid for 5 minutes.`,
        html: `
            <div style="font-family: Arial, sans-serif; padding: 20px; color: #333; border: 1px solid #ddd; max-width: 600px;">
                <h2 style="color: #6f42c1;">Police Data Hub</h2>
                <p>Hello,</p>
                <p>Your One-Time Password (OTP) for secure login access is:</p>
                <div style="font-size: 32px; font-weight: bold; color: #007bff; background: #f8f9fa; padding: 15px; text-align: center; border-radius: 5px; margin: 20px 0;">
                    ${otp}
                </div>
                <p>This code is valid for <strong>5 minutes</strong>. If you did not request this, please ignore this email.</p>
                <hr style="border: none; border-top: 1px solid #eee; margin: 20px 0;">
                <p style="font-size: 12px; color: #777;">Secure Transmission | Surat Police Data Hub</p>
            </div>
        `,
    };

    try {
        const info = await transporter.sendMail(mailOptions);
        console.log(`[EMAIL] OTP Sent to ${email}: ${info.messageId}`);
        return true;
    } catch (error: any) {
        console.error(`[EMAIL ERROR] Failed to send to ${email}:`, error.message);
        return false;
    }
}

export async function sendSmsOtp(mobile: string, otp: string): Promise<boolean> {
    // Standardize phone number for India if not provided with country code
    let phoneNum = mobile.trim();
    if (!phoneNum.startsWith('+')) {
        // Assume India (+91) if it's 10 digits
        if (phoneNum.length === 10) phoneNum = '+91' + phoneNum;
    }

    if (!twilioClient) {
        console.log(`[SMS] Warning: Twilio Credentials missing. OTP: [REDACTED] (Not Sent to ${phoneNum})`);
        return false;
    }

    try {
        const message = await twilioClient.messages.create({
            body: `Police Hub: Your secure login OTP is ${otp}. Valid for 5 minutes. - Surat Police`,
            from: process.env.TWILIO_PHONE_NUMBER,
            to: phoneNum,
        });
        console.log(`[SMS] OTP Sent to ${phoneNum}: ${message.sid}`);
        return true;
    } catch (error: any) {
        console.error(`[SMS ERROR] Failed to send to ${phoneNum}:`, error.message);
        return false;
    }
}
