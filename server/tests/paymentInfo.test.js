import { describe, it, mock, afterEach } from "node:test";
import assert from "node:assert/strict";
import mongoose from "mongoose";

import Payment from "../src/models/Payment.js";
import Order from "../src/models/Order.js";
import {
  savePaymentInfo,
  retrievePayments,
  stripeService,
} from "../src/controllers/paymentController.js";
import {
  extractStripePaymentInfo,
  sanitizePaymentCredentials,
} from "../src/utils/stripePaymentInfo.js";

describe("Stripe payment info persistence (Issue #106)", () => {
  afterEach(() => {
    mock.restoreAll();
  });

  it("saves Stripe payment credentials retrieved from paymentIntentId without storing raw card number or CVV", async () => {
    const fakeOrderId = new mongoose.Types.ObjectId();
    const fakeCustomerId = new mongoose.Types.ObjectId();

    mock.method(Order, "findById", async () => ({
      _id: fakeOrderId,
      customer_id: fakeCustomerId,
      order_items: [],
    }));

    mock.method(mongoose, "startSession", async () => ({
      startTransaction() {},
      async commitTransaction() {},
      async abortTransaction() {},
      endSession() {},
    }));

    let savedDoc = null;
    mock.method(Payment.prototype, "save", async function () {
      await this.validate();
      savedDoc = this;
      return this;
    });

    const retrieveMock = mock.fn(async () => ({
      id: "pi_3QxTest123456",
      status: "succeeded",
      payment_method: {
        id: "pm_1QxTest",
        type: "card",
        card: {
          brand: "visa",
          last4: "4242",
          exp_month: 12,
          exp_year: 2028,
          country: "US",
          funding: "credit",
        },
      },
      latest_charge: {
        receipt_url: "https://pay.stripe.com/receipts/test_receipt",
      },
    }));

    mock.method(stripeService, "getClient", () => ({
      paymentIntents: {
        retrieve: retrieveMock,
      },
    }));

    const req = {
      body: {
        order_id: fakeOrderId.toString(),
        amount: 250,
        paymentMethod: "credit_card",
        paymentStatus: "completed",
        currency: "mad",
        paymentIntentId: "pi_3QxTest123456",
      },
    };

    let statusCode = null;
    let jsonPayload = null;
    const res = {
      status(code) {
        statusCode = code;
        return this;
      },
      json(payload) {
        jsonPayload = payload;
        return this;
      },
    };

    await savePaymentInfo(req, res);

    assert.equal(statusCode, 200);
    assert.equal(retrieveMock.mock.callCount(), 1);
    assert.equal(retrieveMock.mock.calls[0].arguments[0], "pi_3QxTest123456");

    assert.ok(savedDoc, "Expected payment document to be saved");
    assert.equal(
      savedDoc.paymentCredentials.paymentIntentId,
      "pi_3QxTest123456",
    );
    assert.equal(savedDoc.paymentCredentials.cardBrand, "visa");
    assert.equal(savedDoc.paymentCredentials.cardLast4, "4242");
    assert.equal(savedDoc.paymentCredentials.expiryDate, "12/2028");
    assert.equal(savedDoc.paymentCredentials.cardCountry, "US");
    assert.equal(savedDoc.paymentCredentials.funding, "credit");
    assert.equal(
      savedDoc.paymentCredentials.receiptUrl,
      "https://pay.stripe.com/receipts/test_receipt",
    );
    assert.equal(savedDoc.paymentCredentials.cardNumber, undefined);
    assert.equal(savedDoc.paymentCredentials.cvv, undefined);
    assert.equal(jsonPayload.data.paymentCredentials.cardLast4, "4242");
  });

  it("falls back gracefully if Stripe lookup fails while keeping paymentIntentId", async () => {
    const fakeOrderId = new mongoose.Types.ObjectId();

    mock.method(Order, "findById", async () => ({
      _id: fakeOrderId,
      customer_id: new mongoose.Types.ObjectId(),
      order_items: [],
    }));

    mock.method(mongoose, "startSession", async () => ({
      startTransaction() {},
      async commitTransaction() {},
      async abortTransaction() {},
      endSession() {},
    }));

    let savedDoc = null;
    mock.method(Payment.prototype, "save", async function () {
      await this.validate();
      savedDoc = this;
      return this;
    });

    mock.method(stripeService, "getClient", () => ({
      paymentIntents: {
        retrieve: async () => {
          throw new Error("Stripe network error");
        },
      },
    }));

    const req = {
      body: {
        order_id: fakeOrderId.toString(),
        amount: 100,
        paymentMethod: "credit_card",
        paymentStatus: "completed",
        currency: "mad",
        paymentIntentId: "pi_fallback_123",
      },
    };

    let statusCode = null;
    const res = {
      status(code) {
        statusCode = code;
        return this;
      },
      json() {
        return this;
      },
    };

    await savePaymentInfo(req, res);

    assert.equal(statusCode, 200);
    assert.equal(
      savedDoc.paymentCredentials.paymentIntentId,
      "pi_fallback_123",
    );
  });

  it("returns saved paymentCredentials in retrievePayments for Admin PaymentList", async () => {
    const fakePayment = {
      _id: "pay_1",
      amount: 250,
      paymentMethod: "credit_card",
      paymentStatus: "completed",
      currency: "mad",
      paymentCredentials: {
        paymentIntentId: "pi_3QxTest123456",
        cardBrand: "visa",
        cardLast4: "4242",
        expiryDate: "12/2028",
        cardCountry: "US",
        funding: "credit",
      },
      order_id: {
        _id: "ord_1",
        customer_id: {
          first_name: "Ada",
          last_name: "Lovelace",
        },
      },
    };

    mock.method(Payment, "find", () => ({
      populate() {
        return {
          async lean() {
            return [fakePayment];
          },
        };
      },
    }));

    let statusCode = null;
    let jsonPayload = null;
    const res = {
      status(code) {
        statusCode = code;
        return this;
      },
      json(payload) {
        jsonPayload = payload;
        return this;
      },
    };

    await retrievePayments({}, res);

    assert.equal(statusCode, 200);
    assert.equal(jsonPayload.data.length, 1);
    assert.equal(jsonPayload.data[0].paymentCredentials.cardBrand, "visa");
    assert.equal(jsonPayload.data[0].paymentCredentials.cardLast4, "4242");
    assert.equal(jsonPayload.data[0].order.customer.first_name, "Ada");
  });

  it("extracts card info from latest_charge fallback and strips raw cardNumber/cvv", () => {
    const extracted = extractStripePaymentInfo({
      id: "pi_charge_fallback",
      payment_method: "pm_string_only",
      latest_charge: {
        receipt_url: "https://pay.stripe.com/receipts/fallback",
        payment_method_details: {
          card: {
            brand: "mastercard",
            last4: "5555",
            exp_month: 3,
            exp_year: 2030,
            country: "FR",
            funding: "debit",
          },
        },
      },
    });

    assert.deepEqual(extracted, {
      paymentIntentId: "pi_charge_fallback",
      cardBrand: "mastercard",
      cardLast4: "5555",
      expiryDate: "03/2030",
      cardCountry: "FR",
      funding: "debit",
      receiptUrl: "https://pay.stripe.com/receipts/fallback",
    });

    const sanitized = sanitizePaymentCredentials({
      cardNumber: "4111111111111234",
      cvv: "999",
      expiryDate: "01/2029",
      cardCountry: "MA",
    });

    assert.deepEqual(sanitized, {
      cardLast4: "1234",
      expiryDate: "01/2029",
      cardCountry: "MA",
    });
    assert.equal(sanitized.cardNumber, undefined);
    assert.equal(sanitized.cvv, undefined);
  });
});
