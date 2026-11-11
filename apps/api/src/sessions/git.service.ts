import { Injectable, NotFoundException } from '@nestjs/common';
import { exec } from 'node:child_process';
import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import { promisify } from 'node:util';
import { PrismaService } from '../prisma/prisma.service.js';
import { SessionsService } from './sessions.service.js';

const execAsync = promisify(exec);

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

    private async runGitCommand(workspaceDir: string, cmd: string): Promise<{ stdout: string; stderr: string; exitCode: number }> {
        try {
            const { stdout, stderr } = await execAsync(cmd, {
                cwd: workspaceDir,
                timeout: 30000,
                env: { ...process.env, GIT_TERMINAL_PROMPT: '0' },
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
        const branchRes = await this.runGitCommand(workspaceDir, 'git branch --show-current');
        if (branchRes.exitCode === 0 && branchRes.stdout) {
            branch = branchRes.stdout;
        }

        // Get uncommitted files
        const statusRes = await this.runGitCommand(workspaceDir, 'git status --porcelain');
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
        const logRes = await this.runGitCommand(workspaceDir, 'git log -n 5 --oneline');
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
        const remoteRes = await this.runGitCommand(workspaceDir, 'git remote get-url origin');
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
            await this.runGitCommand(workspaceDir, 'git init');
        }

        // 2. Configure Git author
        await this.runGitCommand(workspaceDir, `git config user.name "${authorName}"`);
        await this.runGitCommand(workspaceDir, `git config user.email "${authorEmail}"`);

        // 3. Stage changes
        await this.runGitCommand(workspaceDir, 'git add -A');

        // 4. Commit changes
        let commitHash = '';
        const commitRes = await this.runGitCommand(
            workspaceDir,
            `git commit -m "${commitMsg.replace(/"/g, '\\"')}"`,
        );

        if (commitRes.exitCode === 0) {
            const hashRes = await this.runGitCommand(workspaceDir, 'git rev-parse --short HEAD');
            commitHash = hashRes.stdout;
        } else {
            // Check if there was simply nothing to commit
            const hashRes = await this.runGitCommand(workspaceDir, 'git rev-parse --short HEAD');
            if (hashRes.exitCode === 0) {
                commitHash = hashRes.stdout;
            }
        }

        // 5. Ensure branch is set
        await this.runGitCommand(workspaceDir, `git branch -M "${branch}"`);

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
        let authenticatedUrl = targetRemote;
        if (options.githubToken) {
            const cleanUrl = targetRemote.replace(/^https?:\/\/[^@]+@/, 'https://');
            authenticatedUrl = cleanUrl.replace(/^https:\/\//, `https://${options.githubToken}@`);
        }

        // Set remote origin
        await this.runGitCommand(workspaceDir, 'git remote remove origin');
        const addRemoteRes = await this.runGitCommand(workspaceDir, `git remote add origin "${authenticatedUrl}"`);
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
            `git push -u origin "${branch}"`,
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

