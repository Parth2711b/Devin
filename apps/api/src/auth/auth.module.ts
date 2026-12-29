import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { PassportModule } from '@nestjs/passport';
import { AuthController } from './auth.controller.js';
import { AccessService, AuthService } from './auth.service.js';
import { JwtAuthGuard } from './auth.guard.js';
import { GithubStrategy } from './strategies/github.strategy.js';

import { PasswordService } from './password.service.js';

@Module({
    imports: [
        PassportModule,
        JwtModule.registerAsync({
            global: true,
            useFactory: () => {
                const secret = process.env['JWT_SECRET'];
                if (!secret) throw new Error('JWT_SECRET is missing');
                return { secret, signOptions: { expiresIn: '7d' } };
            },
        }),
    ],
    controllers: [AuthController],
    providers: [PasswordService, AccessService, AuthService, GithubStrategy, JwtAuthGuard],
    exports: [AccessService, AuthService, JwtAuthGuard],
})
export class AuthModule { }
