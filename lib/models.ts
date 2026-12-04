import mongoose, { Schema, type InferSchemaType, type Model } from 'mongoose';
import { STAGES } from './workflow';

const statusHistoryEntrySchema = new Schema(
  {
    from: { type: String, enum: [...STAGES, null], default: null },
    to: { type: String, enum: STAGES, required: true },
    at: { type: Date, required: true, default: Date.now },
  },
  { _id: false },
);

const bookingSchema = new Schema(
  {
    bookingId: { type: String, required: true, unique: true, trim: true },
    devotee: {
      name: { type: String, required: true, trim: true },
      phone: { type: String, required: true, trim: true },
      gotra: { type: String, trim: true },
    },
    pujaName: { type: String, required: true, trim: true },
    templeName: { type: String, required: true, trim: true },
    pujaDate: { type: Date, required: true },
    amount: {
      type: Number,
      required: true,
      min: 0,
      validate: {
        validator: Number.isInteger,
        message: 'Amount must be whole rupees',
      },
    },
    status: {
      type: String,
      enum: STAGES,
      required: true,
      default: 'BOOKING_CONFIRMED',
      index: true,
    },
    videoUrl: { type: String, trim: true },
    statusHistory: {
      type: [statusHistoryEntrySchema],
      default: [],
    },
  },
  { timestamps: true },
);

const notificationSchema = new Schema(
  {
    booking: {
      type: Schema.Types.ObjectId,
      ref: 'Booking',
      required: true,
      index: true,
    },
    stage: { type: String, enum: STAGES, required: true },
    to: { type: String, required: true, trim: true },
    body: { type: String, required: true },
    status: { type: String, enum: ['SENT', 'FAILED'], required: true },
    attempts: { type: Number, required: true, default: 1, min: 1 },
    providerMessageId: { type: String, index: { sparse: true } },
    error: { type: String },
  },
  { timestamps: { createdAt: true, updatedAt: false } },
);

notificationSchema.index({ booking: 1, stage: 1 }, { unique: true });

const counterSchema = new Schema({
  _id: { type: String, required: true },
  seq: { type: Number, required: true, default: 1040 },
});

// Mongoose infers nested objects as optional; `devotee.name` and `devotee.phone` are
// required in the schema, so the TypeScript type states that the object is always present.
export type BookingDoc = Omit<InferSchemaType<typeof bookingSchema>, 'devotee'> & {
  _id: mongoose.Types.ObjectId;
  devotee: { name: string; phone: string; gotra?: string | null };
};

export type NotificationDoc = InferSchemaType<typeof notificationSchema> & {
  _id: mongoose.Types.ObjectId;
};

interface CounterDoc {
  _id: string;
  seq: number;
}

export const Booking: Model<BookingDoc> =
  (mongoose.models.Booking as Model<BookingDoc>) ||
  mongoose.model<BookingDoc>('Booking', bookingSchema);

export const Notification: Model<NotificationDoc> =
  (mongoose.models.Notification as Model<NotificationDoc>) ||
  mongoose.model<NotificationDoc>('Notification', notificationSchema);

export const Counter: Model<CounterDoc> =
  (mongoose.models.Counter as Model<CounterDoc>) ||
  mongoose.model<CounterDoc>('Counter', counterSchema);
