import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { execFile } from 'node:child_process';
import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import { promisify } from 'node:util';
import { PrismaService } from '../prisma/prisma.service.js';
import { SessionsService } from './sessions.service.js';

const execFileAsync = promisify(execFile);

export interface GitStatusResult {
    isGitRepo: boolean;
    branch: string;
    isClean: boolean;
    uncommittedFiles: Array<{ path: string; status: string }>;
    recentCommits: Array<{ hash: string; message: string }>;
    remoteUrl: string | null;
    projectRepoUrl: string | null;
}

export interface GitPushOptions {
    commitMessage?: string;
    branch?: string;
    remoteUrl?: string;
    githubToken?: string;
    authorName?: string;
    authorEmail?: string;
}

export interface GitPushResult {
    success: boolean;
    commitHash?: string;
    branch: string;
    remoteUrl?: string;
    summary: string;
    stdout: string;
    stderr?: string;
}

@Injectable()
export class GitService {
    constructor(
        private readonly prisma: PrismaService,
        private readonly sessionsService: SessionsService,
    ) { }

    private getWorkspacePath(sessionId: string): string {
        return path.resolve(process.cwd(), 'workspaces', sessionId);
    }

    private async runGitCommand(workspaceDir: string, args: string[], extraEnv: Record<string, string> = {}): Promise<{ stdout: string; stderr: string; exitCode: number }> {
        try {
            const { stdout, stderr } = await execFileAsync('git', ['-c', 'core.hooksPath=/dev/null', ...args], {
                cwd: workspaceDir,
                timeout: 30000,
                env: {
                    PATH: process.env['PATH'],
                    HOME: process.env['HOME'],
                    SystemRoot: process.env['SystemRoot'],
                    CI: 'true',
                    GIT_TERMINAL_PROMPT: '0',
                    ...extraEnv,
                },
            });
            return { stdout: stdout.trim(), stderr: stderr.trim(), exitCode: 0 };
        } catch (error: any) {
            return {
                stdout: (error.stdout || '').trim(),
                stderr: (error.stderr || error.message || '').trim(),
                exitCode: error.code || 1,
            };
        }
    }

    async getStatus(sessionId: string): Promise<GitStatusResult> {
        const session = await this.sessionsService.findOne(sessionId);
        if (!session) {
            throw new NotFoundException(`Session ${sessionId} not found`);
        }

        // Fetch parent project to get repositoryUrl if configured
        const project = await this.prisma.db.orm.public.Project.first({ id: session.projectId });
        const projectRepoUrl = project?.repositoryUrl || null;

        const workspaceDir = this.getWorkspacePath(sessionId);
        await fs.mkdir(workspaceDir, { recursive: true });

        // Check if .git directory exists
        const gitDir = path.join(workspaceDir, '.git');
        let isGitRepo = false;
        try {
            const stat = await fs.stat(gitDir);
            isGitRepo = stat.isDirectory();
        } catch {
            isGitRepo = false;
        }

        if (!isGitRepo) {
            return {
                isGitRepo: false,
                branch: 'main',
                isClean: true,
                uncommittedFiles: [],
                recentCommits: [],
                remoteUrl: null,
                projectRepoUrl,
            };
        }

        // Get current branch
        let branch = 'main';
        const branchRes = await this.runGitCommand(workspaceDir, ['branch', '--show-current']);
        if (branchRes.exitCode === 0 && branchRes.stdout) {
            branch = branchRes.stdout;
        }

        // Get uncommitted files
        const statusRes = await this.runGitCommand(workspaceDir, ['status', '--porcelain']);
        const uncommittedFiles: Array<{ path: string; status: string }> = [];
        if (statusRes.stdout) {
            const lines = statusRes.stdout.split('\n').filter(Boolean);
            for (const line of lines) {
                const status = line.slice(0, 2).trim();
                const filePath = line.slice(3).trim();
                uncommittedFiles.push({ path: filePath, status });
            }
        }

        // Get recent commits
        const logRes = await this.runGitCommand(workspaceDir, ['log', '-n', '5', '--oneline']);
        const recentCommits: Array<{ hash: string; message: string }> = [];
        if (logRes.exitCode === 0 && logRes.stdout) {
            const logLines = logRes.stdout.split('\n').filter(Boolean);
            for (const line of logLines) {
                const parts = line.split(' ');
                const hash = parts[0];
                const msg = parts.slice(1).join(' ');
                recentCommits.push({ hash, message: msg });
            }
        }

        // Get remote origin URL
        const remoteRes = await this.runGitCommand(workspaceDir, ['remote', 'get-url', 'origin']);
        let remoteUrl: string | null = null;
        if (remoteRes.exitCode === 0 && remoteRes.stdout) {
            remoteUrl = remoteRes.stdout;
        }

        return {
            isGitRepo: true,
            branch,
            isClean: uncommittedFiles.length === 0,
            uncommittedFiles,
            recentCommits,
            remoteUrl,
            projectRepoUrl,
        };
    }

    async push(sessionId: string, options: GitPushOptions): Promise<GitPushResult> {
        const session = await this.sessionsService.findOne(sessionId);
        if (!session) {
            throw new NotFoundException(`Session ${sessionId} not found`);
        }

        const project = await this.prisma.db.orm.public.Project.first({ id: session.projectId });
        const workspaceDir = this.getWorkspacePath(sessionId);
        await fs.mkdir(workspaceDir, { recursive: true });

        const branch = options.branch || 'main';
        if (!/^[A-Za-z0-9][A-Za-z0-9._\/-]*$/.test(branch)) {
            throw new BadRequestException('Invalid branch name');
        }
        const authorName = options.authorName || 'Devin AI';
        const authorEmail = options.authorEmail || 'devin@ai-agent.local';
        const commitMsg = options.commitMessage || `Devin AI Session updates (${new Date().toISOString()})`;

        // 1. Initialize git if not already present
        const gitDir = path.join(workspaceDir, '.git');
        let isGitRepo = false;
        try {
            const stat = await fs.stat(gitDir);
            isGitRepo = stat.isDirectory();
        } catch {
            isGitRepo = false;
        }

        if (!isGitRepo) {
            await this.runGitCommand(workspaceDir, ['init']);
        }

        // 2. Configure Git author
        await this.runGitCommand(workspaceDir, ['config', 'user.name', authorName]);
        await this.runGitCommand(workspaceDir, ['config', 'user.email', authorEmail]);

        // 3. Stage changes
        await this.runGitCommand(workspaceDir, ['add', '-A']);

        // 4. Commit changes
        let commitHash = '';
        const commitRes = await this.runGitCommand(
            workspaceDir,
            ['commit', '-m', commitMsg],
        );

        if (commitRes.exitCode === 0) {
            const hashRes = await this.runGitCommand(workspaceDir, ['rev-parse', '--short', 'HEAD']);
            commitHash = hashRes.stdout;
        } else {
            // Check if there was simply nothing to commit
            const hashRes = await this.runGitCommand(workspaceDir, ['rev-parse', '--short', 'HEAD']);
            if (hashRes.exitCode === 0) {
                commitHash = hashRes.stdout;
            }
        }

        // 5. Ensure branch is set
        await this.runGitCommand(workspaceDir, ['branch', '-M', branch]);

        // 6. Handle remote URL
        let targetRemote = options.remoteUrl || project?.repositoryUrl || null;

        if (!targetRemote) {
            return {
                success: true,
                commitHash: commitHash || 'HEAD',
                branch,
                summary: 'Changes committed locally (no remote GitHub URL specified).',
                stdout: commitRes.stdout || 'Workspace committed locally.',
            };
        }

        // If GitHub token is provided, embed token into HTTPS remote URL for authenticated push
        const authEnv: Record<string, string> = {};
        if (options.githubToken) {
            if (!targetRemote.startsWith('https://github.com/')) {
                throw new BadRequestException('A token can only be used with https://github.com/ URLs');
            }
            const basic = Buffer.from(`x-access-token:${options.githubToken}`).toString('base64');
            authEnv['GIT_CONFIG_COUNT'] = '1';
            authEnv['GIT_CONFIG_KEY_0'] = 'http.https://github.com/.extraHeader';
            authEnv['GIT_CONFIG_VALUE_0'] = `Authorization: Basic ${basic}`;
        }

        // Set remote origin
        await this.runGitCommand(workspaceDir, ['remote', 'remove', 'origin']);
        const addRemoteRes = await this.runGitCommand(workspaceDir, ['remote', 'add', 'origin', targetRemote]);
        if (addRemoteRes.exitCode !== 0) {
            return {
                success: false,
                commitHash,
                branch,
                remoteUrl: targetRemote,
                summary: `Failed to configure remote: ${addRemoteRes.stderr}`,
                stdout: addRemoteRes.stdout,
                stderr: addRemoteRes.stderr,
            };
        }

        // 7. Push to remote
        const pushRes = await this.runGitCommand(
            workspaceDir,
            ['push', '-u', 'origin', branch],
            authEnv,
        );

        // Sanitize output to prevent leaking token
        const sanitize = (text: string) => {
            if (!options.githubToken) return text;
            return text.replace(new RegExp(options.githubToken, 'g'), '***TOKEN***');
        };

        if (pushRes.exitCode === 0) {
            return {
                success: true,
                commitHash,
                branch,
                remoteUrl: targetRemote,
                summary: `Successfully pushed branch '${branch}' to remote repository!`,
                stdout: sanitize(pushRes.stdout || 'Push completed successfully.'),
            };
        } else {
            // Push failed (e.g. auth failed, remote branch conflict, etc.)
            return {
                success: false,
                commitHash,
                branch,
                remoteUrl: targetRemote,
                summary: `Git push failed: ${sanitize(pushRes.stderr || pushRes.stdout)}`,
                stdout: sanitize(pushRes.stdout),
                stderr: sanitize(pushRes.stderr),
            };
        }
    }
}

