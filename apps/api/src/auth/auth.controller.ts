import { Body, Controller, Get, NotFoundException, Post, Req, Res, UseGuards } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';
import { AuthService } from './auth.service.js';
import { JwtAuthGuard } from './auth.guard.js';
import { AccessGuard } from '../auth/access.guard.js';

@Controller('auth')
export class AuthController {
    constructor(private readonly authService: AuthService) { }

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

    // Dev login: Instant token generation for testing
    @Post('dev-login')
    async devLogin(@Body('email') email: string) {
        if (process.env.ENABLE_DEV_LOGIN !== 'true') throw new NotFoundException();
        return this.authService.devLogin(email || 'parth@example.com');
    }
}
