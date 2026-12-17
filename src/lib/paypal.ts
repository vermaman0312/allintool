/**
 * PayPal Donation Configuration
 *
 * Setup (choose ONE or BOTH):
 * 1) Environment variables in `.env.local` (or Vercel Project Settings -> Environment Variables):
 *    NEXT_PUBLIC_PAYPAL_EMAIL="your-paypal-email@example.com"   # Recommended: PayPal email or Merchant ID (supports PayPal + Cards)
 *    NEXT_PUBLIC_PAYPAL_ME="yourpaypalhandle"                   # Optional: your paypal.me/<handle> username
 *    NEXT_PUBLIC_PAYPAL_CLIENT_ID=""                            # Optional: PayPal REST App Client ID for embedded Smart Buttons
 *    NEXT_PUBLIC_PAYPAL_RECIPIENT_NAME="Aman Verma"             # Optional: display name shown on the Donate page
 *
 * 2) OR edit the fallback constants below directly in code.
 */

const FALLBACK_PAYPAL_EMAIL = "";
const FALLBACK_PAYPAL_ME = "";
const FALLBACK_PAYPAL_CLIENT_ID = "";
const FALLBACK_RECIPIENT_NAME = "All In Tools";

export interface PayPalConfig {
  businessEmail: string;
  paypalMeHandle: string;
  clientId: string;
  recipientName: string;
  isConfigured: boolean;
}

export function cleanPayPalMeHandle(raw: string): string {
  return raw
    .trim()
    .replace(/^https?:\/\/(www\.)?paypal\.me\//i, "")
    .replace(/^@/, "")
    .replace(/\/+$/, "");
}

export function getPayPalConfig(): PayPalConfig {
  const businessEmail = (process.env.NEXT_PUBLIC_PAYPAL_EMAIL ?? FALLBACK_PAYPAL_EMAIL).trim();
  const paypalMeHandle = cleanPayPalMeHandle(process.env.NEXT_PUBLIC_PAYPAL_ME ?? FALLBACK_PAYPAL_ME);
  const clientId = (process.env.NEXT_PUBLIC_PAYPAL_CLIENT_ID ?? FALLBACK_PAYPAL_CLIENT_ID).trim();
  const recipientName =
    (process.env.NEXT_PUBLIC_PAYPAL_RECIPIENT_NAME ?? FALLBACK_RECIPIENT_NAME).trim() || "All In Tools";

  return {
    businessEmail,
    paypalMeHandle,
    clientId,
    recipientName,
    isConfigured: Boolean(businessEmail || paypalMeHandle || clientId),
  };
}

export function buildPayPalDonateUrl({
  businessEmail,
  amount,
  currency,
  note,
}: {
  businessEmail: string;
  amount: number;
  currency: string;
  note?: string;
}): string {
  const cleanAmount = Number.isFinite(amount) && amount > 0 ? amount.toFixed(2) : "5.00";
  const cleanNote = note?.trim() ? `Support All In Tools — ${note.trim()}` : "Support All In Tools";
  const params = new URLSearchParams({
    business: businessEmail,
    no_recurring: "0",
    item_name: cleanNote.slice(0, 127),
    amount: cleanAmount,
    currency_code: currency.toUpperCase(),
  });
  return `https://www.paypal.com/donate/?${params.toString()}`;
}

export function buildPayPalMeUrl({
  handle,
  amount,
  currency,
}: {
  handle: string;
  amount: number;
  currency: string;
}): string {
  const cleanHandle = cleanPayPalMeHandle(handle);
  const cleanAmount = Number.isFinite(amount) && amount > 0 ? Number(amount.toFixed(2)) : 5;
  return `https://www.paypal.com/paypalme/${encodeURIComponent(cleanHandle)}/${cleanAmount}${encodeURIComponent(currency.toUpperCase())}`;
}
