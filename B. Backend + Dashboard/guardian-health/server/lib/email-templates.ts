/**
 * Email templates for Surat Police Health Monitoring System
 */

export const emailTemplates = {
    passwordReset: (userName: string, resetLink: string, expiryMinutes: number = 60) => ({
        subject: "SPANDAN — Password Reset Request",
        html: `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>SPANDAN — Password Reset</title>
  <!--[if mso]><noscript><xml><o:OfficeDocumentSettings><o:PixelsPerInch>96</o:PixelsPerInch></o:OfficeDocumentSettings></xml></noscript><![endif]-->
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, 'Helvetica Neue', Arial, sans-serif;
      background: #1e1650;
      color: #333;
      -webkit-text-size-adjust: 100%;
    }
    .outer {
      width: 100%;
      background: linear-gradient(160deg, #1e1650 0%, #2d2461 50%, #3b2f7a 100%);
      padding: 40px 16px 60px;
    }
    .card {
      max-width: 580px;
      margin: 0 auto;
      background: #ffffff;
      border-radius: 16px;
      overflow: hidden;
      box-shadow: 0 20px 60px rgba(0,0,0,0.45);
    }
    /* ---- Tricolor top strip ---- */
    .tricolor-top {
      height: 5px;
      background: linear-gradient(90deg, #FF9933 0%, #FF9933 33.3%, #ffffff 33.3%, #ffffff 66.6%, #138808 66.6%, #138808 100%);
    }
    /* ---- Header ---- */
    .header {
      background: linear-gradient(135deg, #2d2461 0%, #3b2f7a 60%, #4a3d8f 100%);
      padding: 32px 30px 28px;
      text-align: center;
      position: relative;
    }
    .header-inner {
      display: inline-flex;
      align-items: center;
      gap: 14px;
      margin-bottom: 8px;
    }
    .logo-circle {
      width: 60px;
      height: 60px;
      background: rgba(255,255,255,0.12);
      border-radius: 50%;
      border: 2px solid rgba(255,255,255,0.25);
      display: flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
      overflow: hidden;
    }
    .logo-circle img {
      width: 44px;
      height: 44px;
      object-fit: contain;
    }
    .brand-text h1 {
      color: #ffffff;
      font-size: 26px;
      font-weight: 800;
      letter-spacing: 2px;
      line-height: 1.1;
      text-align: left;
    }
    .brand-text p {
      color: rgba(255,255,255,0.65);
      font-size: 10px;
      letter-spacing: 2.5px;
      text-transform: uppercase;
      text-align: left;
      margin-top: 3px;
    }
    .header-subtitle {
      color: rgba(255,255,255,0.75);
      font-size: 13px;
      letter-spacing: 0.5px;
      margin-top: 4px;
    }
    /* Decorative wave under header */
    .header-wave {
      display: block;
      width: 100%;
      margin-bottom: -2px;
    }
    /* ---- Body ---- */
    .body {
      padding: 36px 36px 28px;
    }
    .greeting {
      font-size: 18px;
      font-weight: 700;
      color: #2d2461;
      margin-bottom: 14px;
    }
    .intro-text {
      font-size: 15px;
      line-height: 1.75;
      color: #555;
      margin-bottom: 32px;
    }
    /* ---- CTA Button ---- */
    .btn-wrapper {
      text-align: center;
      margin: 32px 0;
    }
    .btn {
      display: inline-block;
      background: linear-gradient(135deg, #2d2461 0%, #3b2f7a 100%);
      color: #ffffff !important;
      text-decoration: none;
      padding: 16px 48px;
      border-radius: 10px;
      font-size: 16px;
      font-weight: 700;
      letter-spacing: 0.5px;
      box-shadow: 0 6px 24px rgba(45,36,97,0.45);
    }
    /* ---- Expiry banner ---- */
    .expiry-banner {
      background: linear-gradient(90deg, #fff8ec, #fff3db);
      border-left: 4px solid #FF9933;
      border-radius: 6px;
      padding: 14px 18px;
      margin: 24px 0;
      font-size: 14px;
      color: #7a5200;
      line-height: 1.55;
    }
    .expiry-banner strong {
      display: block;
      font-size: 13px;
      font-weight: 700;
      margin-bottom: 4px;
      color: #5a3b00;
    }
    /* ---- Alt link box ---- */
    .alt-link-label {
      font-size: 13px;
      color: #777;
      margin: 20px 0 6px;
    }
    .alt-link-box {
      background: #f3f4f8;
      border-left: 4px solid #2d2461;
      border-radius: 6px;
      padding: 12px 14px;
      font-size: 12px;
      color: #2d2461;
      word-break: break-all;
      line-height: 1.6;
    }
    .alt-link-box a {
      color: #2d2461;
      text-decoration: underline;
    }
    /* ---- Security note ---- */
    .security-note {
      background: #eef2ff;
      border-left: 4px solid #2d2461;
      border-radius: 6px;
      padding: 14px 18px;
      margin-top: 24px;
      font-size: 13px;
      color: #2d2461;
      line-height: 1.6;
    }
    /* ---- Divider ---- */
    .divider {
      border: none;
      border-top: 1px solid #e9ecef;
      margin: 28px 0 0;
    }
    /* ---- Footer ---- */
    .footer {
      background: #f8f9fa;
      padding: 22px 36px 24px;
      text-align: center;
    }
    .tricolor-footer {
      height: 3px;
      background: linear-gradient(90deg, #138808 0%, #138808 33.3%, #ffffff 33.3%, #ffffff 66.6%, #FF9933 66.6%, #FF9933 100%);
      margin-bottom: 18px;
      border-radius: 2px;
    }
    .footer-copyright {
      font-size: 12px;
      color: #888;
      line-height: 1.6;
    }
    .footer-contact {
      margin-top: 14px;
      padding-top: 14px;
      border-top: 1px solid #e0e0e0;
      font-size: 12px;
      color: #666;
      line-height: 1.8;
    }
    .footer-contact strong {
      color: #444;
    }
    .footer-auto {
      margin-top: 14px;
      font-size: 11px;
      color: #bbb;
    }
  </style>
</head>
<body>
  <div class="outer">
    <div class="card">

      <!-- Tricolor top strip -->
      <div class="tricolor-top"></div>

      <!-- Header -->
      <div class="header">
        <div class="header-inner">
          <div class="logo-circle">
            <!-- Ashoka Emblem SVG (same as website) -->
            <svg viewBox="0 0 100 120" width="44" height="44" xmlns="http://www.w3.org/2000/svg">
              <rect x="30" y="90" width="40" height="6" rx="1" fill="#f5d78a"/>
              <rect x="34" y="84" width="32" height="7" rx="1" fill="#f0c85c"/>
              <rect x="28" y="74" width="44" height="10" rx="2" fill="#e8b84b"/>
              <circle cx="50" cy="79" r="4" stroke="#fff" stroke-width="1" fill="none"/>
              <circle cx="50" cy="79" r="1" fill="#fff"/>
              <line x1="50" y1="76" x2="50" y2="75" stroke="#fff" stroke-width="0.8" transform="rotate(0 50 79)"/>
              <line x1="50" y1="76" x2="50" y2="75" stroke="#fff" stroke-width="0.8" transform="rotate(30 50 79)"/>
              <line x1="50" y1="76" x2="50" y2="75" stroke="#fff" stroke-width="0.8" transform="rotate(60 50 79)"/>
              <line x1="50" y1="76" x2="50" y2="75" stroke="#fff" stroke-width="0.8" transform="rotate(90 50 79)"/>
              <line x1="50" y1="76" x2="50" y2="75" stroke="#fff" stroke-width="0.8" transform="rotate(120 50 79)"/>
              <line x1="50" y1="76" x2="50" y2="75" stroke="#fff" stroke-width="0.8" transform="rotate(150 50 79)"/>
              <line x1="50" y1="76" x2="50" y2="75" stroke="#fff" stroke-width="0.8" transform="rotate(180 50 79)"/>
              <line x1="50" y1="76" x2="50" y2="75" stroke="#fff" stroke-width="0.8" transform="rotate(210 50 79)"/>
              <line x1="50" y1="76" x2="50" y2="75" stroke="#fff" stroke-width="0.8" transform="rotate(240 50 79)"/>
              <line x1="50" y1="76" x2="50" y2="75" stroke="#fff" stroke-width="0.8" transform="rotate(270 50 79)"/>
              <line x1="50" y1="76" x2="50" y2="75" stroke="#fff" stroke-width="0.8" transform="rotate(300 50 79)"/>
              <line x1="50" y1="76" x2="50" y2="75" stroke="#fff" stroke-width="0.8" transform="rotate(330 50 79)"/>
              <ellipse cx="50" cy="52" rx="12" ry="16" fill="#f0c85c"/>
              <ellipse cx="50" cy="44" rx="8" ry="9" fill="#f5d78a"/>
              <circle cx="47" cy="42" r="1.2" fill="#fff"/>
              <circle cx="53" cy="42" r="1.2" fill="#fff"/>
              <ellipse cx="50" cy="46" rx="2.5" ry="1.5" fill="#e8b84b"/>
              <ellipse cx="50" cy="38" rx="10" ry="6" fill="#f9e9a0" opacity="0.8"/>
              <ellipse cx="34" cy="56" rx="8" ry="12" fill="#e8b84b"/>
              <ellipse cx="34" cy="50" rx="6" ry="7" fill="#f0c85c"/>
              <ellipse cx="66" cy="56" rx="8" ry="12" fill="#e8b84b"/>
              <ellipse cx="66" cy="50" rx="6" ry="7" fill="#f0c85c"/>
              <text x="50" y="108" text-anchor="middle" fill="#fff" font-size="5.5" font-weight="bold" font-family="serif" letter-spacing="0.5">सत्यमेव जयते</text>
            </svg>
          </div>
          <div class="brand-text">
            <h1>SPANDAN</h1>
            <p>Surat Police Rural District</p>
          </div>
        </div>
        <p class="header-subtitle">Health Monitoring System</p>
      </div>

      <!-- Decorative wave -->
      <svg class="header-wave" viewBox="0 0 580 30" preserveAspectRatio="none" xmlns="http://www.w3.org/2000/svg">
        <path d="M0,0 C145,30 435,30 580,0 L580,30 L0,30 Z" fill="#3b2f7a"/>
        <path d="M0,0 C145,28 435,28 580,0 L580,30 L0,30 Z" fill="#ffffff"/>
      </svg>

      <!-- Body -->
      <div class="body">
        <p class="greeting">Dear ${userName},</p>

        <p class="intro-text">
          We received a request to reset the password for your <strong>SPANDAN</strong> officer account.
          If you made this request, click the button below to set a new password. If you did not request
          a password reset, you can safely ignore this email — your account remains secure.
        </p>

        <div class="btn-wrapper">
          <a href="${resetLink}" class="btn">&#128274;&nbsp; Reset My Password</a>
        </div>

        <div class="expiry-banner">
          <strong>&#9201; Link expires in ${expiryMinutes} minutes</strong>
          This reset link is valid for ${expiryMinutes} minutes from when this email was sent.
          After expiry you will need to request a new reset link from the login page.
        </div>

        <p class="alt-link-label">If the button above does not work, copy and paste this URL into your browser:</p>
        <div class="alt-link-box">
          <a href="${resetLink}">${resetLink}</a>
        </div>

        <div class="security-note">
          &#128274; <strong>Security Reminder:</strong>&nbsp;
          Never share this link with anyone, including SPANDAN support staff.
          Our team will never ask you for this link or your password.
        </div>

        <hr class="divider">
      </div>

      <!-- Footer -->
      <div class="footer">
        <div class="tricolor-footer"></div>
        <p class="footer-copyright">
          &copy; 2026 Surat Police Rural District &nbsp;|&nbsp; SPANDAN Health Monitoring System
        </p>
        <div class="footer-contact">
          <strong>Need help?</strong><br>
          &#128222; Helpdesk: 0261-2651831<br>
          &#128231; support@suratpolice.gov.in
        </div>
        <p class="footer-auto">
          This is an automated message. Please do not reply to this email.
        </p>
      </div>

    </div>
  </div>
</body>
</html>`,
        text: `
Dear ${userName},

PASSWORD RESET REQUEST — SPANDAN
Surat Police Rural District Health Monitoring System

We received a request to reset the password for your SPANDAN officer account.

To reset your password, open the link below in your browser:
${resetLink}

IMPORTANT: This link expires in ${expiryMinutes} minutes.

If you did not request a password reset, please ignore this email. Your account remains secure.

Security Reminder: Never share this link with anyone. SPANDAN staff will never ask for it.

---
© 2026 Surat Police Rural District
Helpdesk: 0261-2651831
Email: support@suratpolice.gov.in
        `.trim(),
    }),

    /** Sent to a newly created officer so they can set a password and fill in their details. */
    officerInvite: (
        inviteLink: string,
        details: {
            roleLabel: string;
            station?: string;
            subdistrict?: string;
            district?: string;
            expiryHours?: number;
        },
    ) => {
        const expiryHours = details.expiryHours ?? 72;
        const posting = [details.station, details.subdistrict, details.district]
            .filter(Boolean)
            .join(" • ");

        return {
            subject: "SPANDAN — Set up your officer account",
            html: `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>SPANDAN — Account Setup</title>
</head>
<body style="margin:0;padding:0;background:#1e1650;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#1e1650;padding:32px 16px;">
    <tr><td align="center">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background:#ffffff;border-radius:12px;overflow:hidden;">
        <tr><td style="background:#2d1b69;padding:28px 32px;">
          <h1 style="margin:0;color:#ffffff;font-size:20px;font-weight:700;">SPANDAN</h1>
          <p style="margin:6px 0 0;color:#c4b5fd;font-size:13px;">Surat Police Rural District — Health Monitoring</p>
        </td></tr>
        <tr><td style="padding:32px;color:#333;">
          <h2 style="margin:0 0 16px;font-size:18px;color:#1e1650;">Your officer account is ready</h2>
          <p style="margin:0 0 16px;font-size:14px;line-height:1.6;">
            An administrator has created a SPANDAN account for you as
            <strong>${details.roleLabel}</strong>${posting ? ` at ${posting}` : ""}.
          </p>
          <p style="margin:0 0 24px;font-size:14px;line-height:1.6;">
            Use the button below to choose your password and fill in your profile details.
          </p>
          <table role="presentation" cellpadding="0" cellspacing="0" style="margin:0 auto 24px;">
            <tr><td style="border-radius:8px;background:#6d28d9;">
              <a href="${inviteLink}" style="display:inline-block;padding:14px 28px;color:#ffffff;font-size:15px;font-weight:600;text-decoration:none;">Set Up My Account</a>
            </td></tr>
          </table>
          <p style="margin:0 0 8px;font-size:13px;color:#666;">Or paste this link into your browser:</p>
          <p style="margin:0 0 24px;font-size:12px;color:#6d28d9;word-break:break-all;">${inviteLink}</p>
          <p style="margin:0;padding:12px 16px;background:#fef3c7;border-radius:6px;font-size:13px;color:#92400e;">
            This link expires in ${expiryHours} hours and can be used once.
          </p>
        </td></tr>
        <tr><td style="background:#f8f7fc;padding:20px 32px;font-size:12px;color:#777;">
          © 2026 Surat Police Rural District · Helpdesk: 0261-2651831
        </td></tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`,
            text: `
SPANDAN — Surat Police Rural District Health Monitoring System

Your officer account is ready.

An administrator has created a SPANDAN account for you as ${details.roleLabel}${posting ? ` at ${posting}` : ""}.

Open the link below to choose your password and fill in your profile details:
${inviteLink}

IMPORTANT: This link expires in ${expiryHours} hours and can be used once.

---
© 2026 Surat Police Rural District
Helpdesk: 0261-2651831
            `.trim(),
        };
    },

    /** Sent to the control room when an officer registers their phone number. */
    controlRoomContact: (officer: {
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
    }) => {
        const posting = [officer.station, officer.subdistrict, officer.district]
            .filter(Boolean)
            .join(" • ");

        const rows: Array<[string, string]> = [
            ["Name", officer.name],
            ["Phone", officer.phone],
        ];
        if (officer.emergencyContact) rows.push(["Emergency contact", officer.emergencyContact]);
        if (officer.karmyogiId) rows.push(["Karmyogi ID", officer.karmyogiId]);
        if (officer.badgeId) rows.push(["Service ID", officer.badgeId]);
        if (officer.rank) rows.push(["Rank", officer.rank]);
        if (officer.roleLabel) rows.push(["Role", officer.roleLabel]);
        if (posting) rows.push(["Posting", posting]);
        if (officer.email) rows.push(["Email", officer.email]);

        const htmlRows = rows
            .map(
                ([label, value]) =>
                    `<tr><td style="padding:8px 12px;background:#f8f7fc;font-size:13px;color:#555;width:38%;">${label}</td><td style="padding:8px 12px;font-size:13px;color:#1e1650;font-weight:600;">${value}</td></tr>`,
            )
            .join("");

        return {
            subject: `SPANDAN — Officer contact registered: ${officer.name}`,
            html: `<!DOCTYPE html>
<html lang="en">
<head><meta charset="UTF-8"><title>Officer contact registered</title></head>
<body style="margin:0;padding:0;background:#f4f4f7;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif;">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="padding:24px 16px;">
    <tr><td align="center">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border-radius:10px;overflow:hidden;border:1px solid #e5e5ef;">
        <tr><td style="background:#2d1b69;padding:20px 24px;">
          <h1 style="margin:0;color:#ffffff;font-size:16px;font-weight:700;">SPANDAN — Control Room Notice</h1>
        </td></tr>
        <tr><td style="padding:24px;">
          <p style="margin:0 0 18px;font-size:14px;color:#333;line-height:1.6;">
            The following officer has completed account setup and registered a contact number.
          </p>
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:separate;border-spacing:0 4px;">
            ${htmlRows}
          </table>
        </td></tr>
        <tr><td style="background:#f8f7fc;padding:16px 24px;font-size:12px;color:#777;">
          Automated notice · © 2026 Surat Police Rural District
        </td></tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`,
            text: `
SPANDAN — Control Room Notice

The following officer has completed account setup and registered a contact number.

${rows.map(([label, value]) => `${label}: ${value}`).join("\n")}

---
Automated notice · © 2026 Surat Police Rural District
            `.trim(),
        };
    },
};
