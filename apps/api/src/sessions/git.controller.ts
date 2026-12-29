import { Body, Controller, Get, Param, Post, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '../auth/auth.guard.js';
import { GitService } from './git.service.js';
import { GitPushDto } from './dto/git-push.dto.js';
import { AccessGuard } from '../auth/access.guard.js';

@ApiTags('git')
@ApiBearerAuth('JWT-auth')
@Controller('sessions/:sessionId/git')
@UseGuards(JwtAuthGuard, AccessGuard)
export class GitController {
    constructor(private readonly gitService: GitService) { }

    @Get('status')
    @ApiOperation({ summary: 'Get workspace git status, active branch, and changed files' })
    getStatus(@Param('sessionId') sessionId: string) {
        return this.gitService.getStatus(sessionId);
    }

    @Post('push')
    @ApiOperation({ summary: 'Commit changes and push to a remote GitHub repository' })
    push(
        @Param('sessionId') sessionId: string,
        @Body() dto: GitPushDto,
    ) {
        return this.gitService.push(sessionId, dto);
    }
}
