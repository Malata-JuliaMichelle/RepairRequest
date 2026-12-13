import nodemailer from "nodemailer";

export function isSmtpConfigured(): boolean {
  return Boolean(
    process.env.SMTP_HOST?.trim() &&
      process.env.SMTP_USER?.trim() &&
      process.env.SMTP_PASS?.trim()
  );
}

export type VerificationPurpose = "signup" | "reset-password";

export async function sendVerificationEmail(
  toEmail: string,
  fullName: string,
  code: string,
  purpose: VerificationPurpose = "signup"
): Promise<void> {
  const host = process.env.SMTP_HOST?.trim();
  const port = Number(process.env.SMTP_PORT?.trim() || "587");
  const secureEnv = process.env.SMTP_SECURE?.trim().toLowerCase();
  const secure =
    secureEnv === "true" || secureEnv === "1" || port === 465;
  const user = process.env.SMTP_USER?.trim();
  const pass = process.env.SMTP_PASS?.trim();

  if (!host || !user || !pass) {
    throw new Error("SMTP credentials are not configured.");
  }

  const transporter = nodemailer.createTransport({
    host,
    port,
    secure,
    auth: {
      user,
      pass,
    },
  });

  const safeName = fullName.trim() || "Campus Member";
  const isReset = purpose === "reset-password";
  const subject = isReset
    ? "Your JDJS University Password Reset Verification Code"
    : "Your JDJS University Sign-Up Verification Code";
  const actionLine = isReset
    ? "Enter the 6-digit verification code below to verify your identity and reset your JDJS University School Repair System password:"
    : "Enter the 6-digit verification code below to finish creating your JDJS University School Repair System account:";

  await transporter.sendMail({
    from: `"JDJS University Repair System" <${user}>`,
    to: toEmail,
    subject,
    text: [
      `Hello ${safeName},`,
      "",
      actionLine,
      "",
      `Verification code: ${code}`,
      "",
      "This code expires in 10 minutes. If you did not request this, you can safely ignore this email.",
    ].join("\n"),
    html: `
      <div style="font-family: Arial, sans-serif; max-width: 520px; margin: 0 auto; border: 1px solid #e2e8f0; border-radius: 12px; overflow: hidden; color: #162338;">
        <div style="background: #162338; padding: 20px 24px; border-bottom: 3px solid #d4a843;">
          <p style="margin: 0; font-size: 11px; letter-spacing: 0.14em; text-transform: uppercase; color: #d4a843; font-weight: bold;">JDJS University</p>
          <h2 style="margin: 4px 0 0; font-size: 18px; color: #ffffff;">School Repair System</h2>
        </div>
        <div style="padding: 24px;">
          <p style="margin: 0 0 12px; font-size: 14px;">Hello <strong>${safeName.replace(/[<>&"']/g, "")}</strong>,</p>
          <p style="margin: 0 0 18px; font-size: 14px; color: #475569; line-height: 1.5;">
            ${actionLine}
          </p>
          <div style="background: #f8fafc; border: 1px solid #cbd5e1; border-radius: 10px; padding: 16px; text-align: center; margin-bottom: 18px;">
            <span style="font-family: monospace; font-size: 28px; font-weight: bold; letter-spacing: 0.25em; color: #162338;">${code}</span>
          </div>
          <p style="margin: 0; font-size: 12px; color: #64748b;">
            This code expires in 10 minutes. If you did not request this, please ignore this message.
          </p>
        </div>
      </div>
    `,
  });
}

export async function sendSignupVerificationEmail(
  toEmail: string,
  fullName: string,
  code: string
): Promise<void> {
  return sendVerificationEmail(toEmail, fullName, code, "signup");
}
