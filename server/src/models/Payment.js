import Joi from "joi";
import mongoose from "mongoose";
import { sanitizePaymentCredentials } from "../utils/stripePaymentInfo.js";

const paymentJoiSchema = Joi.object({
  _id: Joi.any().optional().strip(),
  order_id: Joi.any().required(),
  amount: Joi.number().positive().required(),
  paymentMethod: Joi.string().valid("credit_card", "paypal", "cod").required(),
  paymentStatus: Joi.string()
    .valid("pending", "completed", "failed", "refunded")
    .default("pending"),
  currency: Joi.string().default("USD"),

  paymentCredentials: Joi.when("paymentMethod", {
    is: "credit_card",
    then: Joi.object({
      paymentIntentId: Joi.string().trim().allow("", null).optional(),
      cardBrand: Joi.string().trim().allow("", null).optional(),
      cardLast4: Joi.string()
        .trim()
        .pattern(/^\d{4}$/)
        .allow("", null)
        .optional(),
      expiryDate: Joi.string().trim().allow("", null).optional(),
      cardCountry: Joi.string().trim().allow("", null).optional(),
      funding: Joi.string().trim().allow("", null).optional(),
      receiptUrl: Joi.string().trim().allow("", null).optional(),
    }).optional(),
    otherwise: Joi.forbidden(),
  }),
}).options({ stripUnknown: true });

const paymentSchema = new mongoose.Schema(
  {
    order_id: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "Order",
      required: true,
    },
    amount: {
      type: Number,
      required: true,
      min: [0, "Amount must be a positive value"],
    },
    paymentMethod: {
      type: String,
      enum: ["credit_card", "paypal", "cod"],
      required: true,
    },
    paymentStatus: {
      type: String,
      enum: ["pending", "completed", "failed", "refunded"],
      default: "pending",
    },
    currency: {
      type: String,
      default: "USD",
    },

    paymentCredentials: {
      paymentIntentId: { type: String },
      cardBrand: { type: String },
      cardLast4: { type: String },
      expiryDate: { type: String },
      cardCountry: { type: String },
      funding: { type: String },
      receiptUrl: { type: String },
    },
  },
  {
    timestamps: true,
    collection: "Payments",
    versionKey: false,
  },
);

paymentSchema.pre("save", async function () {
  try {
    const rawObject = this.toObject();
    if (rawObject.paymentMethod === "credit_card") {
      const sanitized = sanitizePaymentCredentials(
        rawObject.paymentCredentials,
      );
      if (sanitized) {
        rawObject.paymentCredentials = sanitized;
      } else {
        delete rawObject.paymentCredentials;
      }
    }

    const validatedData = await paymentJoiSchema.validateAsync(rawObject);

    this.order_id = validatedData.order_id;
    this.amount = validatedData.amount;
    this.paymentMethod = validatedData.paymentMethod;
    this.paymentStatus = validatedData.paymentStatus;
    this.currency = validatedData.currency || this.currency;

    if (
      validatedData.paymentMethod === "credit_card" &&
      validatedData.paymentCredentials
    ) {
      this.paymentCredentials = validatedData.paymentCredentials;
    } else {
      this.paymentCredentials = undefined;
    }
  } catch (error) {
    console.error(error);
  }
});

const Payment = mongoose.model("Payment", paymentSchema);

if (Payment) {
  console.log("Payment Schema created");
} else {
  console.log("Error creating Payment Schema");
}

export default Payment;
