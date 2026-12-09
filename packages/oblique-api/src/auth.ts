import type { Request } from 'express';
import { CognitoJwtVerifier } from 'aws-jwt-verify';
import type { CreatorProfile, SessionDescriptor } from '@eno-machine/oblique-contracts';
import { creatorSessionToken, demoUser } from './fixtures.js';
import { ForbiddenError, type ObliqueStore } from './store.js';

type VerifiedIdentity = {
  subject: string;
  email: string;
  name: string;
  authProvider: 'cognito' | 'google';
};

type AuthContext = {
  creator: CreatorProfile;
  session: SessionDescriptor;
};

const nowIso = () => new Date().toISOString();

const parseAuthToken = (req: Request) => {
  const auth = req.headers.authorization;
  if (!auth?.startsWith('Bearer ')) return null;
  return auth.slice('Bearer '.length).trim();
};

const makeInitials = (value: string) =>
  value
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? '')
    .join('') || 'OB';

const providerFromPayload = (payload: Record<string, unknown>): 'cognito' | 'google' => {
  const identities = payload.identities;
  if (typeof identities === 'string' && identities.toLowerCase().includes('google')) {
    return 'google';
  }
  return 'cognito';
};

export class ObliqAuth {
  private readonly verifier: ReturnType<typeof CognitoJwtVerifier.create> | null;

  constructor() {
    const userPoolId = process.env.COGNITO_USER_POOL_ID ?? '';
    const clientId = process.env.COGNITO_CLIENT_ID ?? '';

    this.verifier =
      userPoolId && clientId
        ? CognitoJwtVerifier.create({
            userPoolId,
            tokenUse: 'id',
            clientId,
          })
        : null;
  }

  enabled() {
    return this.verifier !== null;
  }

  async verifiedIdentityFrom(token: string | null): Promise<VerifiedIdentity | null> {
    if (!token) {
      return null;
    }

    if (token === creatorSessionToken) {
      return {
        subject: demoUser.id,
        email: 'preview@obliq.so',
        name: demoUser.name,
        authProvider: 'cognito',
      };
    }

    if (!this.verifier) {
      return null;
    }

    const payload = await this.verifier.verify(token);
    const email = typeof payload.email === 'string' && payload.email ? payload.email : `${payload.sub}@obliq.local`;
    const name =
      (typeof payload.name === 'string' && payload.name) ||
      (typeof payload['cognito:username'] === 'string' && payload['cognito:username']) ||
      email.split('@')[0];

    return {
      subject: payload.sub,
      email,
      name,
      authProvider: providerFromPayload(payload as Record<string, unknown>),
    };
  }

  async authContextFrom(req: Request, store: ObliqueStore): Promise<AuthContext | null> {
    const token = parseAuthToken(req);
    const identity = await this.verifiedIdentityFrom(token);
    if (!identity) {
      return null;
    }

    if (identity.subject === demoUser.id && token === creatorSessionToken) {
      return {
        creator: {
          id: demoUser.id,
          subject: demoUser.id,
          email: identity.email,
          name: demoUser.name,
          initials: demoUser.initials,
          authProvider: 'preview',
          activationStatus: 'active',
          activatedAt: nowIso(),
        },
        session: {
          token,
          role: 'creator',
          authMode: 'preview',
          label: 'Creator preview',
          issuedAt: nowIso(),
          expiresAt: null,
        },
      };
    }

    const creator = await store.getCreatorBySubject(identity.subject);
    if (!creator || creator.activationStatus !== 'active') {
      return null;
    }

    return {
      creator,
      session: {
        token: token!,
        role: 'creator',
        authMode: 'cognito',
        label: 'Creator access',
        issuedAt: nowIso(),
        expiresAt: null,
      },
    };
  }

  async requireCreator(req: Request, store: ObliqueStore): Promise<AuthContext> {
    const context = await this.authContextFrom(req, store);
    if (!context) {
      throw new ForbiddenError('Creator session required.');
    }
    return context;
  }

  async activationIdentityFrom(req: Request): Promise<VerifiedIdentity> {
    const token = parseAuthToken(req);
    const identity = await this.verifiedIdentityFrom(token);
    if (!identity || identity.subject === demoUser.id) {
      throw new ForbiddenError('Valid Cognito creator session required.');
    }
    return {
      ...identity,
      name: identity.name || identity.email,
    };
  }

  previewContext(): AuthContext {
    return {
      creator: {
        id: demoUser.id,
        subject: demoUser.id,
        email: 'preview@obliq.so',
        name: demoUser.name,
        initials: makeInitials(demoUser.name),
        authProvider: 'preview',
        activationStatus: 'active',
        activatedAt: nowIso(),
      },
      session: {
        token: creatorSessionToken,
        role: 'creator',
        authMode: 'preview',
        label: 'Creator preview',
        issuedAt: nowIso(),
        expiresAt: null,
      },
    };
  }
}

export const authTokenFrom = parseAuthToken;
