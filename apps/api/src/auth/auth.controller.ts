import { BadRequestException, UnauthorizedException } from '@nestjs/common';
import { randomBytes } from 'crypto';
import { PasswordService } from './password.service.js';
import { Body, Controller, Get, Post, Req, Res, UseGuards } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { AuthService } from './auth.service.js';
import { JwtAuthGuard } from './auth.guard.js';
import { AccessGuard } from '../auth/access.guard.js';

@Controller('auth')
export class AuthController {
    constructor(private readonly authService: AuthService, private readonly passwords: PasswordService) { }

    // Step 1: User clicks "Login with GitHub" → redirect to GitHub
    @Get('github')
    @UseGuards(AuthGuard('github'))
    githubLogin() {
        // Passport automatically redirects to GitHub
    }

    // Step 2: GitHub redirects back with code → we get user profile
    @Get('github/callback')
    @UseGuards(AuthGuard('github'))
    async githubCallback(@Req() req: any, @Res() res: any) {
        await this.passwords.dropPassword(req.user.email);
        const result = await this.authService.login(req.user);
        const frontendUrl = new URL(process.env['FRONTEND_URL'] ?? 'http://localhost:5180');
        frontendUrl.hash = new URLSearchParams({ access_token: result.access_token }).toString();
        return res.redirect(frontendUrl.toString());
    }

    // Step 3: Frontend token bhejta hai → user profile milta hai
    @Get('me')
    @UseGuards(JwtAuthGuard, AccessGuard)
    async getMe(@Req() req: any) {
        return this.authService.getProfile(req.user.sub);
    }

    @Post('signup')
    signup(@Body() body: { email?: string; password?: string }) {
        return this.passwords.signup(body?.email, body?.password);
    }

    @Get('google')
    google(@Res() res: any) {
        const clientId = process.env['GOOGLE_CLIENT_ID'];
        if (!clientId) throw new BadRequestException('Google login is not set up');
        const state = randomBytes(16).toString('hex');
        res.cookie('g_state', state, { httpOnly: true, sameSite: 'lax', maxAge: 600000 });
        const query = new URLSearchParams({ client_id: clientId, redirect_uri: this.googleRedirect(), response_type: 'code', scope: 'openid email', state });
        return res.redirect(`https://accounts.google.com/o/oauth2/v2/auth?${query}`);
    }

    @Get('google/callback')
    async googleCallback(@Req() req: any, @Res() res: any) {
        const cookie = /(?:^|; )g_state=([a-f0-9]+)/.exec(req.headers.cookie ?? '')?.[1];
        const { code, state } = req.query;
        if (!code || !cookie || state !== cookie) throw new UnauthorizedException('Google login failed, try again');
        const token: any = await (await fetch('https://oauth2.googleapis.com/token', {
            method: 'POST',
            body: new URLSearchParams({
                code: String(code), client_id: process.env['GOOGLE_CLIENT_ID'] ?? '', client_secret: process.env['GOOGLE_CLIENT_SECRET'] ?? '',
                redirect_uri: this.googleRedirect(), grant_type: 'authorization_code',
            }),
        })).json();
        const profile: any = await (await fetch('https://openidconnect.googleapis.com/v1/userinfo', {
            headers: { Authorization: `Bearer ${token.access_token}` },
        })).json();
        if (!profile.email || profile.email_verified !== true) throw new UnauthorizedException('Google login failed, try again');
        const result = await this.passwords.socialSignIn(profile.email);
        res.clearCookie('g_state');
        const url = new URL(process.env['FRONTEND_URL'] ?? 'http://localhost:5180');
        url.hash = new URLSearchParams({ access_token: result.access_token }).toString();
        return res.redirect(url.toString());
    }

    private googleRedirect() {
        return process.env['GOOGLE_CALLBACK_URL'] || 'http://localhost:3000/auth/google/callback';
    }

    @Post('login')
    passwordLogin(@Body() body: { email?: string; password?: string }) {
        return this.passwords.login(body?.email, body?.password);
    }
}
