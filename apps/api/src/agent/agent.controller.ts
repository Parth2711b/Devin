import { Body, Controller, ForbiddenException, Param, Post, Req, UseGuards } from '@nestjs/common';
import { IsNotEmpty, IsString } from 'class-validator';
import { AccessService } from '../auth/auth.service.js';
import { JwtAuthGuard } from '../auth/auth.guard.js';
import { AgentService } from './agent.service.js';
import { AccessGuard } from '../auth/access.guard.js';

export class PromptDto {
    @IsString()
    @IsNotEmpty()
    prompt: string;
}

@Controller('sessions/:sessionId/prompt')
@UseGuards(JwtAuthGuard, AccessGuard)
export class AgentController {
    constructor(
        private readonly agentService: AgentService,
        private readonly accessService: AccessService,
    ) { }

    @Post()
    async runPrompt(@Req() req: any, @Param('sessionId') sessionId: string, @Body() dto: PromptDto) {
        const role = await this.accessService.assertSession(req.user.sub, sessionId);
        if (role === 'VIEWER') throw new ForbiddenException();
        return this.agentService.runTask(sessionId, dto.prompt);
    }

    @Post('stop')
    async stopPrompt(@Req() req: any, @Param('sessionId') sessionId: string) {
        const role = await this.accessService.assertSession(req.user.sub, sessionId);
        if (role === 'VIEWER') throw new ForbiddenException();
        this.agentService.stopTask(sessionId);
        return { success: true, message: `Session ${sessionId} task stopped` };
    }
}
