/**
 * Build the payload sent to `/payments/save-payment-info` after a successful Stripe payment.
 * Never includes raw card numbers or CVV values.
 *
 * @param {object} params
 * @param {string} params.orderId
 * @param {number} params.amount
 * @param {string} [params.currency="mad"]
 * @param {object} params.paymentIntent
 * @returns {object}
 */
export const buildStripePaymentPayload = ({
  orderId,
  amount,
  currency = "mad",
  paymentIntent,
}) => {
  const payload = {
    order_id: orderId,
    amount,
    paymentMethod: "credit_card",
    paymentStatus: "completed",
    currency,
  };

  if (!paymentIntent || typeof paymentIntent !== "object") {
    return payload;
  }

  if (paymentIntent.id) {
    payload.paymentIntentId = paymentIntent.id;
  }

  const card =
    paymentIntent.payment_method &&
    typeof paymentIntent.payment_method === "object"
      ? paymentIntent.payment_method.card
      : null;

  if (card) {
    const credentials = {};
    if (paymentIntent.id) credentials.paymentIntentId = paymentIntent.id;
    if (card.brand) credentials.cardBrand = card.brand;
    if (card.last4) credentials.cardLast4 = card.last4;
    if (card.exp_month && card.exp_year) {
      credentials.expiryDate = `${String(card.exp_month).padStart(2, "0")}/${card.exp_year}`;
    }
    if (card.country) credentials.cardCountry = card.country;
    if (card.funding) credentials.funding = card.funding;

    if (Object.keys(credentials).length > 0) {
      payload.paymentCredentials = credentials;
    }
  }

  return payload;
};
