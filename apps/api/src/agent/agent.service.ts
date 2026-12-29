import { Injectable, NotFoundException } from '@nestjs/common';
import { createGoogleGenerativeAI } from '@ai-sdk/google';
import { generateText, isStepCount } from 'ai';
import { PrismaService } from '../prisma/prisma.service.js';
import { SessionsService } from '../sessions/sessions.service.js';
import { MessagesService } from '../sessions/messages.service.js';
import { FileChangesService } from '../sessions/file-changes.service.js';
import { LocalSandbox } from './sandbox/local.sandbox.js';
import { createAgentTools } from './tools/agent-tools.js';
import { DEVIN_SYSTEM_PROMPT } from './prompts/devin.prompt.js';

@Injectable()
export class AgentService {
    private readonly activeAbortControllers = new Map<string, AbortController>();

    constructor(
        private readonly prisma: PrismaService,
        private readonly sessionsService: SessionsService,
        private readonly messagesService: MessagesService,
        private readonly fileChangesService: FileChangesService,
    ) { }

    stopTask(sessionId: string) {
        const controller = this.activeAbortControllers.get(sessionId);
        if (controller) {
            controller.abort();
            this.activeAbortControllers.delete(sessionId);
        }
    }

    private getGoogleModel(modelName: string) {
        const apiKey = process.env['GEMINI_API_KEY'] || process.env['GOOGLE_GENERATIVE_AI_API_KEY'];
        if (!apiKey) {
            throw new Error('GEMINI_API_KEY is not configured in apps/api/.env. Please get a free key from https://aistudio.google.com/');
        }
        const google = createGoogleGenerativeAI({ apiKey });
        return google(modelName);
    }

    async runTask(sessionId: string, prompt: string) {
        // 1. Verify session exists
        const session = await this.sessionsService.findOne(sessionId);
        if (!session) {
            throw new NotFoundException(`Session ${sessionId} not found`);
        }

        // 2. Mark session as RUNNING
        await this.sessionsService.update(sessionId, { status: 'RUNNING' as any });

        // 3. Save User message to database
        await this.messagesService.create(sessionId, {
            role: 'USER' as any,
            summaryText: prompt,
        });

        // 4. Initialize Local Sandbox
        const sandbox = new LocalSandbox(sessionId);
        await sandbox.init();

        // 5. Build strict alternating conversation history for Gemini
        const history = await this.messagesService.findAllForSession(sessionId);
        
        // Filter only USER and AGENT messages (exclude SYSTEM error messages)
        const relevantHistory = history
            .filter((m: any) => m.role === 'USER' || m.role === 'AGENT')
            .map((m: any) => ({
                role: (m.role === 'USER' ? 'user' : 'assistant') as 'user' | 'assistant',
                content: (m.summaryText || '').trim(),
            }))
            .filter((m) => m.content.length > 0);

        // Collapse consecutive messages with same role (Gemini requires alternating turns)
        const alternatingTurns: Array<{ role: 'user' | 'assistant'; content: string }> = [];
        for (const msg of relevantHistory) {
            if (alternatingTurns.length > 0 && alternatingTurns[alternatingTurns.length - 1].role === msg.role) {
                // Combine into single turn
                alternatingTurns[alternatingTurns.length - 1].content += `\n${msg.content}`;
            } else {
                alternatingTurns.push({ ...msg });
            }
        }

        // Gemini conversation MUST start with a 'user' turn
        while (alternatingTurns.length > 0 && alternatingTurns[0].role !== 'user') {
            alternatingTurns.shift();
        }

        // Keep last 8 turns to stay well within token budget and preserve prompt structure
        const prunedMessages = alternatingTurns.slice(-8);
        const messages = prunedMessages.length > 0 ? prunedMessages : [{ role: 'user' as const, content: prompt }];

        const tools = createAgentTools(sandbox, sessionId, this.fileChangesService);

        // Model selection: default to gemini-3.1-flash-lite (fast, high free-tier quota on Google AI Studio)
        let modelName = process.env['AI_MODEL'] || process.env['GEMINI_MODEL'] || 'gemini-3.1-flash-lite';
        const maxSteps = parseInt(process.env['AGENT_MAX_STEPS'] || '15', 10);

        const abortController = new AbortController();
        this.activeAbortControllers.set(sessionId, abortController);

        try {
            // 6. Run autonomous ReAct loop with selected AI model
            const result = await generateText({
                model: this.getGoogleModel(modelName),
                system: DEVIN_SYSTEM_PROMPT,
                messages,
                tools,
                abortSignal: abortController.signal,
                stopWhen: isStepCount(maxSteps),
                onStepFinish: async (step) => {
                    // Save each step's thoughts & tool actions to DB
                    const stepSummary = step.text || (step.toolCalls && step.toolCalls.length > 0
                        ? `Executing: ${step.toolCalls.map((t: any) => t.toolName).join(', ')}`
                        : null);

                    if (stepSummary) {
                        await this.messagesService.create(sessionId, {
                            role: 'AGENT' as any,
                            summaryText: stepSummary,
                            rawTrace: {
                                toolCalls: step.toolCalls,
                                toolResults: step.toolResults,
                            },
                        });
                    }
                    // Smoothly pace requests to stay safely within Google AI Studio's 15 RPM free tier
                    await new Promise((resolve) => setTimeout(resolve, 1500));
                },
            });

            // 7. Mark session as IDLE (completed)
            await this.sessionsService.update(sessionId, { status: 'IDLE' as any });

            // If the model produced a final response text, save it
            if (result.text) {
                await this.messagesService.create(sessionId, {
                    role: 'AGENT' as any,
                    summaryText: result.text,
                });
            }

            return {
                sessionId,
                status: 'COMPLETED',
                finalResponse: result.text,
                stepsCount: result.steps.length,
            };
        } catch (error: any) {
            if (abortController.signal.aborted) {
                console.log('Task stopped by user');
                await this.sessionsService.update(sessionId, { status: 'STOPPED' as any });
                return { sessionId, status: 'STOPPED', finalResponse: '', stepsCount: 0 };
            }

            // Attempt fallback to gemini-flash-lite-latest if gemini-3.1-flash-lite had a quota issue
            if (modelName === 'gemini-3.1-flash-lite') {
                try {
                    const fallbackResult = await generateText({
                        abortSignal: abortController.signal,
                        model: this.getGoogleModel('gemini-flash-lite-latest'),
                        system: DEVIN_SYSTEM_PROMPT,
                        messages,
                        tools,
                        stopWhen: isStepCount(maxSteps),
                    });

                    await this.sessionsService.update(sessionId, { status: 'IDLE' as any });
                    if (fallbackResult.text) {
                        await this.messagesService.create(sessionId, {
                            role: 'AGENT' as any,
                            summaryText: fallbackResult.text,
                        });
                    }
                    return {
                        sessionId,
                        status: 'COMPLETED',
                        finalResponse: fallbackResult.text,
                        stepsCount: fallbackResult.steps.length,
                    };
                } catch {
                    // fall through to primary error handler
                }
            }

            // On error, mark session STOPPED
            await this.sessionsService.update(sessionId, { status: 'STOPPED' as any });
            await this.messagesService.create(sessionId, {
                role: 'SYSTEM' as any,
                summaryText: `Agent encountered error with model [${modelName}]: ${error.message}`,
            });
            throw error;
        } finally {
            this.activeAbortControllers.delete(sessionId);
        }
    }
}
