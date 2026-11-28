export const CLIENT_VERSION = 289;

/** Defaults match webclient/bundle.ts, which bakes these in at build time. */
export const DEFAULT_RSA_MODULUS =
    '7162900525229798032761816791230527296329313291232324290237849263501208207972894053929065636522363163621000728841182238772712427862772219676577293600221789';
export const DEFAULT_RSA_EXPONENT = '58778699976184461502525193738213253649000149147835990136706041084440742975821';

export const LOGIN_RESPONSE: Record<number, string> = {
    3: 'Invalid username or password',
    4: 'Account disabled',
    5: 'Account already logged in',
    6: 'Client out of date (revision or archive CRC mismatch)',
    7: 'World is full',
    8: 'Login server offline',
    9: 'Login limit exceeded',
    10: 'Bad session id',
    11: 'Login server rejected session',
    12: 'Members account required',
    13: 'Could not complete login',
    14: 'Server is being updated',
    15: 'Reconnecting',
    16: 'Too many login attempts',
    17: 'Members area - please subscribe',
    18: 'Account locked'
};

export class LoginError extends Error {
    constructor(
        readonly code: number,
        message: string
    ) {
        super(message);
        this.name = 'LoginError';
    }
}

/**
 * The server runs a different game revision than this checkout: retrying can't help. A login
 * response 6 ("client out of date") with the fix spelled out, so existing LoginError handling
 * still applies.
 */
export class OutdatedClientError extends LoginError {
    constructor(
        readonly origin: string,
        readonly serverRevision: number | null
    ) {
        super(
            6,
            `This lite client is revision ${CLIENT_VERSION}, but ${origin} runs ${serverRevision === null ? 'a different revision' : `revision ${serverRevision}`}. ` +
                'The game server was upgraded: update this checkout (git pull, then cd server/webclient && bun install) and start the client again.'
        );
        this.name = 'OutdatedClientError';
    }
}
