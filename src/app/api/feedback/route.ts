import nodemailer from "nodemailer";

const DEFAULT_TO_EMAIL = "verma.kittu500@gmail.com";
const MAX_FILES = 5;
const MAX_TOTAL_BYTES = 10 * 1024 * 1024; // 10 MB

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export async function POST(req: Request) {
  try {
    const form = await req.formData();
    const name = String(form.get("name") ?? "").trim().slice(0, 100);
    const email = String(form.get("email") ?? "").trim().slice(0, 160);
    const message = String(form.get("message") ?? "").trim().slice(0, 5000);

    if (!name) return Response.json({ error: "Please enter your name." }, { status: 400 });
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return Response.json({ error: "Please enter a valid email address." }, { status: 400 });
    }
    if (!message) return Response.json({ error: "Please enter your feedback message." }, { status: 400 });

    const files = form.getAll("attachments").filter((item): item is File => item instanceof File && item.size > 0);
    if (files.length > MAX_FILES) {
      return Response.json({ error: `Attach at most ${MAX_FILES} files.` }, { status: 400 });
    }
    const totalBytes = files.reduce((sum, f) => sum + f.size, 0);
    if (totalBytes > MAX_TOTAL_BYTES) {
      return Response.json({ error: "Total attachments size must stay under 10 MB." }, { status: 400 });
    }

    const toEmail = (process.env.FEEDBACK_TO_EMAIL || DEFAULT_TO_EMAIL).trim();
    const gmailPass = (process.env.GMAIL_APP_PASSWORD || "").trim();
    const gmailUser = (process.env.GMAIL_USER || toEmail).trim();
    const resendKey = (process.env.RESEND_API_KEY || "").trim();

    const parsedFiles = await Promise.all(
      files.map(async (f) => ({
        filename: f.name || "attachment",
        contentType: f.type || "application/octet-stream",
        buffer: Buffer.from(await f.arrayBuffer()),
      })),
    );

    const subject = `All In Tools Feedback from ${name}`;
    const textBody = `New Feedback Submitted\n\nName: ${name}\nEmail: ${email}\n\nMessage:\n${message}\n`;
    const htmlBody = `
      <div style="font-family: sans-serif; line-height: 1.5; color: #111827;">
        <h2 style="margin: 0 0 12px;">New Feedback — All In Tools</h2>
        <p style="margin: 4px 0;"><strong>Name:</strong> ${escapeHtml(name)}</p>
        <p style="margin: 4px 0;"><strong>Email:</strong> ${escapeHtml(email)}</p>
        <hr style="margin: 16px 0; border: none; border-top: 1px solid #e5e7eb;" />
        <p style="white-space: pre-wrap; margin: 0;">${escapeHtml(message)}</p>
      </div>
    `;

    // 1. Direct Gmail SMTP (when GMAIL_APP_PASSWORD is set in .env.local / Vercel)
    if (gmailPass && gmailUser) {
      const transporter = nodemailer.createTransport({
        service: "gmail",
        auth: { user: gmailUser, pass: gmailPass },
      });

      await transporter.sendMail({
        from: `"${name} (All In Tools)" <${gmailUser}>`,
        to: toEmail,
        replyTo: email,
        subject,
        text: textBody,
        html: htmlBody,
        attachments: parsedFiles.map((f) => ({
          filename: f.filename,
          content: f.buffer,
          contentType: f.contentType,
        })),
      });

      return Response.json({ ok: true, via: "gmail-smtp" });
    }

    // 2. Resend API (when RESEND_API_KEY is set)
    if (resendKey) {
      const res = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${resendKey}`,
        },
        body: JSON.stringify({
          from: process.env.RESEND_FROM_EMAIL || "All In Tools <onboarding@resend.dev>",
          to: [toEmail],
          reply_to: email,
          subject,
          text: textBody,
          html: htmlBody,
          attachments: parsedFiles.map((f) => ({
            filename: f.filename,
            content: f.buffer.toString("base64"),
          })),
        }),
      });

      if (!res.ok) {
        const errJson = (await res.json().catch(() => null)) as { message?: string } | null;
        return Response.json(
          { error: errJson?.message || `Resend failed (HTTP ${res.status}).` },
          { status: 502 },
        );
      }

      return Response.json({ ok: true, via: "resend" });
    }

    // 3. No server mail secret configured yet -> instruct client to post via FormSubmit AJAX relay
    return Response.json({ ok: false, useFormSubmit: true, toEmail });
  } catch (err) {
    return Response.json(
      { error: err instanceof Error ? err.message : "Failed to send feedback." },
      { status: 500 },
    );
  }
}
