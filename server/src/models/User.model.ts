import { type HydratedDocument, model, Schema, type Types } from 'mongoose';

export interface IUserDoc {
  name: string;
  email: string;
  passwordHash: string;
  role: 'user' | 'admin';
  refreshTokenHash?: string;
  savedPlaces: Types.ObjectId[];
}

export const UserSchema = new Schema<IUserDoc>(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 120,
    },
    email: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
      maxlength: 254,
    },
    passwordHash: {
      type: String,
      required: true,
    },
    role: {
      type: String,
      enum: ['user', 'admin'],
      required: true,
      default: 'user',
    },
    refreshTokenHash: {
      type: String,
    },
    savedPlaces: [
      {
        type: Schema.Types.ObjectId,
        ref: 'SavedPlace',
      },
    ],
  },
  {
    timestamps: true,
    toJSON: {
      transform(_doc, ret) {
        const sanitized = ret as { passwordHash?: string; refreshTokenHash?: string };
        delete sanitized.passwordHash;
        delete sanitized.refreshTokenHash;
        return ret;
      },
    },
  },
);

UserSchema.index({ email: 1 }, { unique: true });

export type UserDocument = HydratedDocument<IUserDoc>;
export const UserModel = model<IUserDoc>('User', UserSchema);
