import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module.js';
import { SessionsModule } from '../sessions/sessions.module.js';
import { AgentService } from './agent.service.js';
import { DesignController } from './design.controller.js';
import { AgentController } from './agent.controller.js';

@Module({
    imports: [AuthModule, SessionsModule],
    controllers: [AgentController, DesignController],
    providers: [AgentService],
    exports: [AgentService],
})
export class AgentModule { }
