/**
 * Extract safe, non-PCI-sensitive card and transaction metadata from a Stripe PaymentIntent.
 *
 * @param {object|null|undefined} paymentIntent
 * @returns {object|null}
 */
export const extractStripePaymentInfo = (paymentIntent) => {
  if (!paymentIntent || typeof paymentIntent !== "object") {
    return null;
  }

  const paymentMethodObj =
    paymentIntent.payment_method &&
    typeof paymentIntent.payment_method === "object"
      ? paymentIntent.payment_method
      : null;

  const latestCharge =
    paymentIntent.latest_charge &&
    typeof paymentIntent.latest_charge === "object"
      ? paymentIntent.latest_charge
      : null;

  const card =
    paymentMethodObj?.card ||
    latestCharge?.payment_method_details?.card ||
    null;

  const info = {};

  if (paymentIntent.id) {
    info.paymentIntentId = String(paymentIntent.id).trim();
  }
  if (card?.brand) {
    info.cardBrand = String(card.brand).trim();
  }
  if (card?.last4) {
    info.cardLast4 = String(card.last4).trim();
  }
  if (card?.exp_month && card?.exp_year) {
    info.expiryDate = `${String(card.exp_month).padStart(2, "0")}/${card.exp_year}`;
  }
  if (card?.country) {
    info.cardCountry = String(card.country).trim();
  }
  if (card?.funding) {
    info.funding = String(card.funding).trim();
  }
  if (latestCharge?.receipt_url) {
    info.receiptUrl = String(latestCharge.receipt_url).trim();
  }

  return Object.keys(info).length > 0 ? info : null;
};

/**
 * Sanitize payment credentials to ensure raw PAN / CVV are never persisted.
 *
 * @param {object|null|undefined} credentials
 * @returns {object|undefined}
 */
export const sanitizePaymentCredentials = (credentials) => {
  if (!credentials || typeof credentials !== "object") {
    return undefined;
  }

  const sanitized = {};

  if (credentials.paymentIntentId) {
    sanitized.paymentIntentId = String(credentials.paymentIntentId).trim();
  }
  if (credentials.cardBrand) {
    sanitized.cardBrand = String(credentials.cardBrand).trim();
  }
  if (credentials.cardLast4) {
    const digits = String(credentials.cardLast4).replace(/\D/g, "");
    if (digits.length === 4) {
      sanitized.cardLast4 = digits;
    }
  } else if (credentials.cardNumber) {
    const digits = String(credentials.cardNumber).replace(/\D/g, "");
    if (digits.length >= 4) {
      sanitized.cardLast4 = digits.slice(-4);
    }
  }
  if (credentials.expiryDate) {
    sanitized.expiryDate = String(credentials.expiryDate).trim();
  }
  if (credentials.cardCountry) {
    sanitized.cardCountry = String(credentials.cardCountry).trim();
  }
  if (credentials.funding) {
    sanitized.funding = String(credentials.funding).trim();
  }
  if (credentials.receiptUrl) {
    sanitized.receiptUrl = String(credentials.receiptUrl).trim();
  }

  return Object.keys(sanitized).length > 0 ? sanitized : undefined;
};
