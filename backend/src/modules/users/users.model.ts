import { type HydratedDocument, type InferSchemaType, Schema, model } from "mongoose";

const userSchema = new Schema(
  {
    email: { type: String, required: true, unique: true, lowercase: true, trim: true, maxlength: 254 },
    passwordHash: { type: String, required: true, select: false },
    emailVerified: { type: Boolean, required: true, default: false },
    /**
     * Intră în fiecare sesiune (JWT). Crește la resetarea sau schimbarea parolei și la „ieși de peste tot”,
     * iar toate sesiunile emise înainte nu mai sunt acceptate.
     */
    sessionVersion: { type: Number, required: true, default: 0, min: 0 },
    passwordChangedAt: { type: Date, default: null },
  },
  { collection: "users", timestamps: true },
);

export type User = InferSchemaType<typeof userSchema>;
export type UserDocument = HydratedDocument<User>;
export const UserModel = model("User", userSchema);
