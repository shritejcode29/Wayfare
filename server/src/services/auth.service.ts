import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { AppError } from '../middleware/errorHandler.js';
import { UserModel } from '../models/User.model.js';
import type { LoginInput, RegisterInput } from '../schemas/auth.schema.js';

export interface PublicUser {
  id: string;
  name: string;
  email: string;
  savedPlaces: string[];
}

export interface StoredUser extends PublicUser {
  passwordHash: string;
  refreshTokenHash?: string;
}

export interface UserStore {
  findByEmail(email: string): Promise<StoredUser | null>;
  findById(id: string): Promise<StoredUser | null>;
  create(input: { name: string; email: string; passwordHash: string }): Promise<StoredUser>;
  setRefreshTokenHash(userId: string, refreshTokenHash: string | null): Promise<void>;
}

export interface JwtAuthConfig {
  accessSecret: string;
  refreshSecret: string;
  accessExpiresIn: string;
  refreshExpiresIn: string;
}

export interface AuthTokenPayload {
  sub: string;
  email: string;
  name: string;
  type: 'access' | 'refresh';
}

export interface AuthResult {
  user: PublicUser;
  accessToken: string;
  refreshToken: string;
}

const BCRYPT_SALT_ROUNDS = 12;

function toPublicUser(user: StoredUser): PublicUser {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    savedPlaces: user.savedPlaces,
  };
}

function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

/** Mongoose-backed UserStore implementation. */
export class MongooseUserStore implements UserStore {
  async findByEmail(email: string): Promise<StoredUser | null> {
    const doc = await UserModel.findOne({ email: email.toLowerCase() });
    if (!doc) return null;
    return {
      id: doc._id.toString(),
      name: doc.name,
      email: doc.email,
      passwordHash: doc.passwordHash,
      refreshTokenHash: doc.refreshTokenHash,
      savedPlaces: doc.savedPlaces.map((id) => id.toString()),
    };
  }

  async findById(id: string): Promise<StoredUser | null> {
    const doc = await UserModel.findById(id);
    if (!doc) return null;
    return {
      id: doc._id.toString(),
      name: doc.name,
      email: doc.email,
      passwordHash: doc.passwordHash,
      refreshTokenHash: doc.refreshTokenHash,
      savedPlaces: doc.savedPlaces.map((placeId) => placeId.toString()),
    };
  }

  async create(input: { name: string; email: string; passwordHash: string }): Promise<StoredUser> {
    const doc = await UserModel.create({
      name: input.name,
      email: input.email.toLowerCase(),
      passwordHash: input.passwordHash,
      savedPlaces: [],
    });
    return {
      id: doc._id.toString(),
      name: doc.name,
      email: doc.email,
      passwordHash: doc.passwordHash,
      refreshTokenHash: doc.refreshTokenHash,
      savedPlaces: [],
    };
  }

  async setRefreshTokenHash(userId: string, refreshTokenHash: string | null): Promise<void> {
    if (refreshTokenHash === null) {
      await UserModel.findByIdAndUpdate(userId, { $unset: { refreshTokenHash: '' } });
      return;
    }
    await UserModel.findByIdAndUpdate(userId, { $set: { refreshTokenHash } });
  }
}

/** Handles registration, login, token issuing/refresh, logout, and profile lookup. */
export class AuthService {
  constructor(
    private readonly jwtConfig: JwtAuthConfig,
    private readonly userStore: UserStore = new MongooseUserStore(),
  ) {}

  private signAccessToken(user: PublicUser): string {
    const payload: AuthTokenPayload = {
      sub: user.id,
      email: user.email,
      name: user.name,
      type: 'access',
    };
    return jwt.sign(payload, this.jwtConfig.accessSecret, {
      expiresIn: this.jwtConfig.accessExpiresIn as jwt.SignOptions['expiresIn'],
    });
  }

  private signRefreshToken(user: PublicUser): string {
    const payload: AuthTokenPayload = {
      sub: user.id,
      email: user.email,
      name: user.name,
      type: 'refresh',
    };
    return jwt.sign(payload, this.jwtConfig.refreshSecret, {
      expiresIn: this.jwtConfig.refreshExpiresIn as jwt.SignOptions['expiresIn'],
    });
  }

  private async issueSession(storedUser: StoredUser): Promise<AuthResult> {
    const user = toPublicUser(storedUser);
    const accessToken = this.signAccessToken(user);
    const refreshToken = this.signRefreshToken(user);
    await this.userStore.setRefreshTokenHash(user.id, hashToken(refreshToken));
    return { user, accessToken, refreshToken };
  }

  verifyAccessToken(token: string): AuthTokenPayload {
    try {
      const decoded = jwt.verify(token, this.jwtConfig.accessSecret) as AuthTokenPayload;
      if (decoded.type !== 'access' || !decoded.sub) {
        throw new AppError('Invalid access token', 401, 'UNAUTHORIZED');
      }
      return decoded;
    } catch (error) {
      if (error instanceof AppError) throw error;
      throw new AppError('Invalid or expired access token', 401, 'UNAUTHORIZED');
    }
  }

  async register(input: RegisterInput): Promise<AuthResult> {
    const existing = await this.userStore.findByEmail(input.email);
    if (existing) {
      throw new AppError('An account with this email already exists', 409, 'EMAIL_TAKEN');
    }

    const passwordHash = await bcrypt.hash(input.password, BCRYPT_SALT_ROUNDS);
    const created = await this.userStore.create({
      name: input.name,
      email: input.email,
      passwordHash,
    });

    return this.issueSession(created);
  }

  async login(input: LoginInput): Promise<AuthResult> {
    const existing = await this.userStore.findByEmail(input.email);
    if (!existing) {
      throw new AppError('Invalid email or password', 401, 'INVALID_CREDENTIALS');
    }

    const passwordValid = await bcrypt.compare(input.password, existing.passwordHash);
    if (!passwordValid) {
      throw new AppError('Invalid email or password', 401, 'INVALID_CREDENTIALS');
    }

    return this.issueSession(existing);
  }

  async refresh(refreshToken: string): Promise<AuthResult> {
    if (!refreshToken) {
      throw new AppError('Refresh token is required', 401, 'UNAUTHORIZED');
    }

    let decoded: AuthTokenPayload;
    try {
      decoded = jwt.verify(refreshToken, this.jwtConfig.refreshSecret) as AuthTokenPayload;
    } catch {
      throw new AppError('Invalid or expired refresh token', 401, 'UNAUTHORIZED');
    }

    if (decoded.type !== 'refresh' || !decoded.sub) {
      throw new AppError('Invalid refresh token', 401, 'UNAUTHORIZED');
    }

    const user = await this.userStore.findById(decoded.sub);
    if (!user || !user.refreshTokenHash || user.refreshTokenHash !== hashToken(refreshToken)) {
      throw new AppError('Refresh session is no longer valid', 401, 'UNAUTHORIZED');
    }

    return this.issueSession(user);
  }

  async logout(userId?: string): Promise<void> {
    if (userId) {
      await this.userStore.setRefreshTokenHash(userId, null);
    }
  }

  async getCurrentUser(userId: string): Promise<PublicUser> {
    const user = await this.userStore.findById(userId);
    if (!user) {
      throw new AppError('User not found', 401, 'UNAUTHORIZED');
    }
    return toPublicUser(user);
  }
}
