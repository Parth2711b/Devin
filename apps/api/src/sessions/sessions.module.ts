import { Module } from '@nestjs/common';
import { SessionsController } from './sessions.controller.js';
import { SessionsService } from './sessions.service.js';
import { MessagesController } from './messages.controller.js';
import { MessagesService } from './messages.service.js';
import { FileChangesController } from './file-changes.controller.js';
import { FileChangesService } from './file-changes.service.js';
import { SandboxPreviewController } from './sandbox-preview.controller.js';
import { GitController } from './git.controller.js';
import { GitService } from './git.service.js';

@Module({
    controllers: [
        SessionsController,
        MessagesController,
        FileChangesController,
        SandboxPreviewController,
        GitController,
    ],
    providers: [
        SessionsService,
        MessagesService,
        FileChangesService,
        GitService,
    ],
    exports: [
        SessionsService,
        MessagesService,
        FileChangesService,
        GitService,
    ],
})
export class SessionsModule { }
