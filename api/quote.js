// Vercel serverless function: receives a quote request from either form on the
// site and emails it to the owner through Resend (https://resend.com), with any
// customer photos attached.
//
// Environment variables (Vercel → Project → Settings → Environment Variables):
//   RESEND_API_KEY    required. API key from resend.com.
//   QUOTE_TO_EMAIL    optional. Where requests go. Default: wesuckupholstery@gmail.com
//   QUOTE_FROM_EMAIL  optional. Sender. Default: "We Suck Website <onboarding@resend.dev>"
//                     (Resend's test sender only delivers to the address the Resend
//                     account was created with — use a verified domain to send elsewhere.)

const TO_DEFAULT = "wesuckupholstery@gmail.com";
const FROM_DEFAULT = "We Suck Website <onboarding@resend.dev>";
const MAX_PHOTOS = 5;
const MAX_PHOTO_BYTES = 3 * 1024 * 1024; // per photo, after decoding

const FIELDS = [
  ["name", "Name"],
  ["phone", "Phone"],
  ["email", "Email"],
  ["town", "Town"],
  ["interest", "What needs cleaning"],
  ["seats", "Seats"],
  ["message", "Message"],
  ["source", "Sent from"],
];

function clean(value, max) {
  return typeof value === "string" ? value.trim().slice(0, max || 500) : "";
}

function escapeHtml(str) {
  return str.replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]));
}

module.exports = async function handler(req, res) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ ok: false, error: "method_not_allowed" });
  }

  let body = req.body;
  if (typeof body === "string") {
    try { body = JSON.parse(body); } catch (e) { body = null; }
  }
  if (!body || typeof body !== "object") {
    return res.status(400).json({ ok: false, error: "bad_request" });
  }

  // Honeypot: real people never fill this hidden field. Pretend it worked.
  if (clean(body._gotcha)) return res.status(200).json({ ok: true });

  const data = {};
  for (const [key] of FIELDS) data[key] = clean(body[key], key === "message" ? 3000 : 200);

  if (!data.name || !data.phone) {
    return res.status(400).json({ ok: false, error: "missing_fields" });
  }

  const attachments = [];
  const photos = Array.isArray(body.photos) ? body.photos.slice(0, MAX_PHOTOS) : [];
  photos.forEach((photo, i) => {
    if (!photo || typeof photo.data !== "string") return;
    const bytes = Buffer.from(photo.data, "base64");
    if (!bytes.length || bytes.length > MAX_PHOTO_BYTES) return;
    // Only accept real JPEG/PNG/WebP data, whatever the browser called it.
    const isJpeg = bytes[0] === 0xff && bytes[1] === 0xd8;
    const isPng = bytes.slice(0, 4).toString("hex") === "89504e47";
    const isWebp = bytes.slice(0, 4).toString() === "RIFF" && bytes.slice(8, 12).toString() === "WEBP";
    if (!isJpeg && !isPng && !isWebp) return;
    const ext = isJpeg ? "jpg" : isPng ? "png" : "webp";
    const base = clean(photo.name, 60).replace(/\.[^.]+$/, "").replace(/[^\w-]+/g, "-") || "photo";
    attachments.push({ filename: `${i + 1}-${base}.${ext}`, content: bytes.toString("base64") });
  });

  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) {
    console.error("quote: RESEND_API_KEY is not set — request not sent", { name: data.name, phone: data.phone });
    return res.status(503).json({ ok: false, error: "not_configured" });
  }

  const rows = FIELDS
    .filter(([key]) => data[key])
    .map(([key, label]) =>
      `<tr><td style="padding:6px 14px 6px 0;color:#666;vertical-align:top;white-space:nowrap">${label}</td>` +
      `<td style="padding:6px 0;color:#111">${escapeHtml(data[key]).replace(/\n/g, "<br>")}</td></tr>`)
    .join("");

  const html =
    `<div style="font-family:Arial,sans-serif;font-size:15px;line-height:1.5">` +
    `<h2 style="margin:0 0 12px">New quote request</h2>` +
    `<table style="border-collapse:collapse">${rows}</table>` +
    `<p style="margin-top:16px;color:#666">${attachments.length ? attachments.length + " photo(s) attached." : "No photos attached."}</p>` +
    `</div>`;

  const text = FIELDS.filter(([key]) => data[key]).map(([key, label]) => `${label}: ${data[key]}`).join("\n") +
    `\n\n${attachments.length ? attachments.length + " photo(s) attached." : "No photos attached."}`;

  const email = {
    from: process.env.QUOTE_FROM_EMAIL || FROM_DEFAULT,
    to: [process.env.QUOTE_TO_EMAIL || TO_DEFAULT],
    subject: `New quote request: ${data.name}${data.interest ? " (" + data.interest + ")" : ""}${data.town ? " · " + data.town : ""}`,
    html,
    text,
  };
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email)) email.reply_to = data.email;
  if (attachments.length) email.attachments = attachments;

  try {
    const r = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify(email),
    });
    if (!r.ok) {
      console.error("quote: Resend error", r.status, await r.text());
      return res.status(502).json({ ok: false, error: "send_failed" });
    }
    return res.status(200).json({ ok: true });
  } catch (err) {
    console.error("quote: network error", err);
    return res.status(502).json({ ok: false, error: "send_failed" });
  }
};
