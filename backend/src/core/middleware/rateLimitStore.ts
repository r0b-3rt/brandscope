import type { IncrementResponse, Options, Store } from "express-rate-limit";
import { type HydratedDocument, type InferSchemaType, Schema, model } from "mongoose";

/** Contoarele limitatoarelor, în MongoDB: merg la fel cu mai multe instanțe de server și după restart. */
const rateLimitSchema = new Schema(
  {
    _id: { type: String, required: true },
    hits: { type: Number, required: true },
    expiresAt: { type: Date, required: true },
  },
  { collection: "rateLimits", versionKey: false },
);

rateLimitSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export type RateLimit = InferSchemaType<typeof rateLimitSchema>;
export type RateLimitDocument = HydratedDocument<RateLimit>;
export const RateLimitModel = model("RateLimit", rateLimitSchema);

export class MongoRateLimitStore implements Store {
  windowMs = 60_000;
  readonly localKeys = false;

  constructor(readonly prefix: string) {}

  init(options: Options): void {
    this.windowMs = options.windowMs;
  }

  private id(key: string) {
    return `${this.prefix}:${key}`;
  }

  async increment(key: string): Promise<IncrementResponse> {
    const now = new Date();
    const fresh = new Date(now.getTime() + this.windowMs);
    const active = { $gt: ["$expiresAt", now] };
    // O singură operație atomică: fereastra expirată pornește de la 1, altfel adunăm 1.
    const doc = await RateLimitModel.collection.findOneAndUpdate(
      { _id: this.id(key) as never },
      [
        {
          $set: {
            hits: { $cond: [active, { $add: ["$hits", 1] }, 1] },
            expiresAt: { $cond: [active, "$expiresAt", fresh] },
          },
        },
      ],
      { upsert: true, returnDocument: "after" },
    );
    return { totalHits: (doc?.hits as number) ?? 1, resetTime: (doc?.expiresAt as Date) ?? fresh };
  }

  async decrement(key: string): Promise<void> {
    await RateLimitModel.updateOne({ _id: this.id(key), hits: { $gt: 0 } }, { $inc: { hits: -1 } });
  }

  async resetKey(key: string): Promise<void> {
    await RateLimitModel.deleteOne({ _id: this.id(key) });
  }
}
