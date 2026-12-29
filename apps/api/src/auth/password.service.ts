import { BadRequestException, ConflictException, HttpException, Injectable, OnModuleInit, UnauthorizedException } from '@nestjs/common';
import { randomBytes, scrypt, timingSafeEqual } from 'crypto';
import { promisify } from 'util';
import pg from 'pg';
import { PrismaService } from '../prisma/prisma.service.js';
import { AuthService } from './auth.service.js';

const derive = promisify(scrypt) as (password: string, salt: string, length: number) => Promise<Buffer>;
const now = () => Math.floor(Date.now() / 1000);

async function hashPassword(password: string) {
    const salt = randomBytes(16).toString('hex');
    return `${salt}:${(await derive(password, salt, 64)).toString('hex')}`;
}

async function matches(password: string, stored: string) {
    const [salt, hash] = stored.split(':');
    return timingSafeEqual(await derive(password, salt!, 64), Buffer.from(hash!, 'hex'));
}

function cleanEmail(email: unknown) {
    const value = typeof email === 'string' ? email.trim().toLowerCase() : '';
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(value) || value.length > 200) throw new BadRequestException('Enter a valid email');
    return value;
}

@Injectable()
export class PasswordService implements OnModuleInit {
    private pool!: pg.Pool;
    private fails = new Map<string, { count: number; until: number }>();

    constructor(private readonly prisma: PrismaService, private readonly auth: AuthService) { }

    async onModuleInit() {
        this.pool = new pg.Pool({ connectionString: process.env['DATABASE_URL'] });
        await this.pool.query(`CREATE TABLE IF NOT EXISTS auth_credential (
            email text PRIMARY KEY, password_hash text, otp_hash text,
            otp_expires integer NOT NULL DEFAULT 0, otp_sent integer NOT NULL DEFAULT 0, otp_attempts integer NOT NULL DEFAULT 0)`);
    }

    async signup(rawEmail: unknown, password: unknown) {
        const email = cleanEmail(rawEmail);
        if (typeof password !== 'string' || password.length < 8 || password.length > 100) {
            throw new BadRequestException('Password must be 8 to 100 characters');
        }
        // Emails are not verified, so an existing account can never be claimed by signing up
        const claimable = process.env['ALLOW_CLAIM_EMAIL']?.toLowerCase() === email;
        const exists = await this.prisma.db.orm.public.User.first({ email });
        const saved = exists && !claimable ? null : await this.pool.query(
            `INSERT INTO auth_credential (email, password_hash) VALUES ($1, $2)
             ON CONFLICT (email) DO UPDATE SET password_hash = $2 WHERE auth_credential.password_hash IS NULL`,
            [email, await hashPassword(password)]);
        if (!saved?.rowCount) throw new ConflictException('An account with this email already exists. Sign in instead.');
        return this.signIn(email);
    }

    // Google and GitHub prove who owns an email, so an unverified password on it is removed
    async dropPassword(email: string) {
        await this.pool.query('DELETE FROM auth_credential WHERE email = $1', [email.toLowerCase()]);
    }

    async socialSignIn(email: string) {
        await this.dropPassword(email);
        return this.signIn(email.toLowerCase());
    }

    async login(rawEmail: unknown, password: unknown) {
        const email = cleanEmail(rawEmail);
        const record = this.fails.get(email);
        if (record && record.count >= 5 && record.until > now()) {
            throw new HttpException('Too many attempts. Try again in 15 minutes.', 429);
        }
        const count = record && record.until > now() ? record.count + 1 : 1;
        this.fails.set(email, { count, until: now() + 900 });
        const { rows } = await this.pool.query('SELECT password_hash FROM auth_credential WHERE email = $1', [email]);
        const stored = rows[0]?.password_hash;
        if (!stored || typeof password !== 'string' || !(await matches(password, stored))) {
            throw new UnauthorizedException('Email or password is incorrect');
        }
        this.fails.delete(email);
        return this.signIn(email);
    }

    private async signIn(email: string) {
        const users = this.prisma.db.orm.public.User;
        const user = (await users.first({ email })) ?? (await users.create({ email, updatedAt: Temporal.Now.instant() }));
        return this.auth.login(user);
    }
}
