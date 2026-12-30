import { describe, it } from "node:test";
import assert from "node:assert/strict";

import {
  formatPaymentInfoSummary,
  applyFilter,
  getComparator,
} from "./utils.js";
import { buildStripePaymentPayload } from "../../../(frontoffice)/cart/payment/paymentPayload.js";

describe("Admin PaymentList payment info formatting and filtering (Issue #106)", () => {
  it("formats Stripe card credentials for display in PaymentList", () => {
    const summary = formatPaymentInfoSummary({
      paymentIntentId: "pi_3QxTest123456",
      cardBrand: "visa",
      cardLast4: "4242",
      expiryDate: "12/2028",
      cardCountry: "US",
      funding: "credit",
      receiptUrl: "https://pay.stripe.com/receipts/test",
    });

    assert.ok(summary);
    assert.equal(summary.cardLabel, "VISA •••• 4242");
    assert.equal(summary.metaLabel, "12/2028 · US");
    assert.equal(summary.paymentIntentId, "pi_3QxTest123456");
    assert.equal(summary.funding, "credit");
    assert.equal(summary.receiptUrl, "https://pay.stripe.com/receipts/test");
  });

  it("returns null when no paymentCredentials exist", () => {
    assert.equal(formatPaymentInfoSummary(undefined), null);
    assert.equal(formatPaymentInfoSummary({}), null);
  });

  it("filters payments safely by customer name or card info without throwing when customer_id is missing", () => {
    const payments = [
      {
        _id: "1",
        amount: 200,
        paymentMethod: "credit_card",
        paymentCredentials: {
          cardBrand: "mastercard",
          cardLast4: "9999",
          paymentIntentId: "pi_abc",
        },
        order: {
          customer: { first_name: "Grace", last_name: "Hopper" },
        },
      },
      {
        _id: "2",
        amount: 100,
        paymentMethod: "cod",
        order: {
          customer_id: { first_name: "Alan", last_name: "Turing" },
        },
      },
    ];

    const byCardLast4 = applyFilter({
      inputData: payments,
      comparator: getComparator("asc", "amount"),
      filterName: "9999",
      paymentMethodFilter: "",
      totalPriceFilter: "",
    });
    assert.equal(byCardLast4.length, 1);
    assert.equal(byCardLast4[0]._id, "1");

    const byName = applyFilter({
      inputData: payments,
      comparator: getComparator("asc", "amount"),
      filterName: "Grace",
      paymentMethodFilter: "",
      totalPriceFilter: "",
    });
    assert.equal(byName.length, 1);
    assert.equal(byName[0]._id, "1");
  });

  it("builds Stripe save-payment-info payload with paymentIntentId", () => {
    const payload = buildStripePaymentPayload({
      orderId: "order_123",
      amount: 350,
      currency: "mad",
      paymentIntent: {
        id: "pi_999",
        status: "succeeded",
        payment_method: {
          card: {
            brand: "visa",
            last4: "4242",
            exp_month: 8,
            exp_year: 2029,
            country: "MA",
            funding: "debit",
          },
        },
      },
    });

    assert.equal(payload.order_id, "order_123");
    assert.equal(payload.amount, 350);
    assert.equal(payload.paymentMethod, "credit_card");
    assert.equal(payload.paymentStatus, "completed");
    assert.equal(payload.currency, "mad");
    assert.equal(payload.paymentIntentId, "pi_999");
    assert.equal(payload.paymentCredentials.cardBrand, "visa");
    assert.equal(payload.paymentCredentials.cardLast4, "4242");
    assert.equal(payload.paymentCredentials.expiryDate, "08/2029");
    assert.equal(payload.paymentCredentials.cardCountry, "MA");
    assert.equal(payload.paymentCredentials.funding, "debit");
  });
});
