import 'temporal-polyfill/global';
import { NotFoundException } from '@nestjs/common';
import * as fs from 'node:fs/promises';
import { GitService } from './git.service.js';
import { PrismaService } from '../prisma/prisma.service.js';
import { SessionsService } from './sessions.service.js';

vi.mock('node:fs/promises', () => ({
    mkdir: vi.fn().mockResolvedValue(undefined),
    stat: vi.fn(),
}));

describe('GitService', () => {
    let service: GitService;
    let mockPrisma: any;
    let mockSessionsService: any;

    beforeEach(() => {
        vi.mocked(fs.mkdir).mockResolvedValue(undefined as any);
        vi.mocked(fs.stat).mockReset();

        mockPrisma = {
            db: {
                orm: {
                    public: {
                        Project: {
                            first: vi.fn(),
                        },
                    },
                },
            },
        };

        mockSessionsService = {
            findOne: vi.fn(),
        };

        service = new GitService(
            mockPrisma as unknown as PrismaService,
            mockSessionsService as unknown as SessionsService,
        );
    });

    afterEach(() => {
        vi.restoreAllMocks();
    });

    describe('getStatus', () => {
        it('should throw NotFoundException if session does not exist', async () => {
            mockSessionsService.findOne.mockResolvedValue(null);

            await expect(service.getStatus('invalid-session-id')).rejects.toThrow(
                NotFoundException,
            );
        });

        it('should return uninitialized git status if .git directory does not exist', async () => {
            mockSessionsService.findOne.mockResolvedValue({
                id: 'session-123',
                projectId: 'project-456',
            });
            mockPrisma.db.orm.public.Project.first.mockResolvedValue({
                id: 'project-456',
                name: 'Devin Repo',
                repositoryUrl: 'https://github.com/test/repo',
            });

            vi.mocked(fs.mkdir).mockResolvedValue(undefined as any);
            vi.mocked(fs.stat).mockRejectedValue(new Error('ENOENT'));

            const status = await service.getStatus('session-123');
            expect(status.isGitRepo).toBe(false);
            expect(status.branch).toBe('main');
            expect(status.isClean).toBe(true);
            expect(status.uncommittedFiles).toEqual([]);
            expect(status.recentCommits).toEqual([]);
            expect(status.remoteUrl).toBeNull();
            expect(status.projectRepoUrl).toBe('https://github.com/test/repo');
        });

        it('should return full git status if .git directory exists', async () => {
            mockSessionsService.findOne.mockResolvedValue({
                id: 'session-123',
                projectId: 'project-456',
            });
            mockPrisma.db.orm.public.Project.first.mockResolvedValue({
                id: 'project-456',
                name: 'Devin Repo',
                repositoryUrl: 'https://github.com/test/repo',
            });

            vi.mocked(fs.mkdir).mockResolvedValue(undefined as any);
            vi.mocked(fs.stat).mockResolvedValue({ isDirectory: () => true } as any);

            (service as any).runGitCommand = vi.fn().mockImplementation(async (_dir: string, args: string[]) => {
                const cmd = 'git ' + args.join(' ');
                if (cmd.includes('branch --show-current')) {
                    return { stdout: 'feature-devin', stderr: '', exitCode: 0 };
                }
                if (cmd.includes('status --porcelain')) {
                    return { stdout: 'M  src/index.ts\n?? new-file.txt', stderr: '', exitCode: 0 };
                }
                if (cmd.includes('log -n 5')) {
                    return { stdout: 'c1d2e3f feat: initial agent commit', stderr: '', exitCode: 0 };
                }
                if (cmd.includes('remote get-url origin')) {
                    return { stdout: 'https://github.com/test/repo.git', stderr: '', exitCode: 0 };
                }
                return { stdout: '', stderr: '', exitCode: 0 };
            });

            const status = await service.getStatus('session-123');
            expect(status.isGitRepo).toBe(true);
            expect(status.branch).toBe('feature-devin');
            expect(status.isClean).toBe(false);
            expect(status.uncommittedFiles).toHaveLength(2);
            expect(status.uncommittedFiles[0]).toEqual({ path: 'src/index.ts', status: 'M' });
            expect(status.recentCommits).toHaveLength(1);
            expect(status.recentCommits[0]).toEqual({ hash: 'c1d2e3f', message: 'feat: initial agent commit' });
            expect(status.remoteUrl).toBe('https://github.com/test/repo.git');
        });
    });

    describe('push', () => {
        it('should throw NotFoundException if session does not exist', async () => {
            mockSessionsService.findOne.mockResolvedValue(null);

            await expect(
                service.push('non-existent-session', {
                    branch: 'main',
                    commitMessage: 'feat: test commit',
                }),
            ).rejects.toThrow(NotFoundException);
        });

        it('should commit changes locally when no remote URL is configured', async () => {
            mockSessionsService.findOne.mockResolvedValue({
                id: 'session-123',
                projectId: 'project-456',
            });
            mockPrisma.db.orm.public.Project.first.mockResolvedValue({
                id: 'project-456',
                name: 'Devin Repo',
                repositoryUrl: null,
            });

            vi.mocked(fs.mkdir).mockResolvedValue(undefined as any);
            (service as any).runGitCommand = vi.fn().mockImplementation(async (_dir: string, args: string[]) => {
                const cmd = 'git ' + args.join(' ');
                if (cmd.includes('git rev-parse')) {
                    return { stdout: 'a1b2c3d', stderr: '', exitCode: 0 };
                }
                return { stdout: 'ok', stderr: '', exitCode: 0 };
            });

            const result = await service.push('session-123', {
                branch: 'main',
                commitMessage: 'feat: local test commit',
                authorName: 'Parth',
                authorEmail: 'parth@example.com',
            });

            expect(result.success).toBe(true);
            expect(result.branch).toBe('main');
            expect(result.commitHash).toBe('a1b2c3d');
            expect(result.summary).toContain('Changes committed locally');
        });

        it('should successfully push to remote when remote URL and PAT token are provided', async () => {
            mockSessionsService.findOne.mockResolvedValue({
                id: 'session-123',
                projectId: 'project-456',
            });
            mockPrisma.db.orm.public.Project.first.mockResolvedValue({
                id: 'project-456',
                name: 'Devin Repo',
                repositoryUrl: 'https://github.com/test/repo.git',
            });

            vi.mocked(fs.mkdir).mockResolvedValue(undefined as any);
            (service as any).runGitCommand = vi.fn().mockImplementation(async (_dir: string, args: string[]) => {
                const cmd = 'git ' + args.join(' ');
                if (cmd.includes('git rev-parse')) {
                    return { stdout: '9f8e7d6', stderr: '', exitCode: 0 };
                }
                if (cmd.includes('git push')) {
                    return { stdout: 'Everything up-to-date', stderr: '', exitCode: 0 };
                }
                return { stdout: 'ok', stderr: '', exitCode: 0 };
            });

            const result = await service.push('session-123', {
                branch: 'main',
                remoteUrl: 'https://github.com/test/repo.git',
                githubToken: 'ghp_secretToken123',
                commitMessage: 'feat: pushed with token',
            });

            expect(result.success).toBe(true);
            expect(result.branch).toBe('main');
            expect(result.summary).toContain('Successfully pushed');
            expect(result.stdout).not.toContain('ghp_secretToken123');
        });

        it('should return error result if git remote add fails', async () => {
            mockSessionsService.findOne.mockResolvedValue({
                id: 'session-123',
                projectId: 'project-456',
            });
            mockPrisma.db.orm.public.Project.first.mockResolvedValue({
                id: 'project-456',
                name: 'Devin Repo',
                repositoryUrl: 'https://github.com/test/repo.git',
            });

            vi.mocked(fs.mkdir).mockResolvedValue(undefined as any);
            (service as any).runGitCommand = vi.fn().mockImplementation(async (_dir: string, args: string[]) => {
                const cmd = 'git ' + args.join(' ');
                if (cmd.includes('git remote add')) {
                    return { stdout: '', stderr: 'fatal: remote origin already exists.', exitCode: 128 };
                }
                return { stdout: 'ok', stderr: '', exitCode: 0 };
            });

            const result = await service.push('session-123', {
                branch: 'main',
                remoteUrl: 'https://github.com/test/repo.git',
            });

            expect(result.success).toBe(false);
            expect(result.summary).toContain('Failed to configure remote');
        });

        it('should return failure and sanitize token if git push fails', async () => {
            mockSessionsService.findOne.mockResolvedValue({
                id: 'session-123',
                projectId: 'project-456',
            });
            mockPrisma.db.orm.public.Project.first.mockResolvedValue({
                id: 'project-456',
                name: 'Devin Repo',
                repositoryUrl: 'https://github.com/test/repo.git',
            });

            vi.mocked(fs.mkdir).mockResolvedValue(undefined as any);
            (service as any).runGitCommand = vi.fn().mockImplementation(async (_dir: string, args: string[]) => {
                const cmd = 'git ' + args.join(' ');
                if (cmd.includes('git push')) {
                    return {
                        stdout: '',
                        stderr: 'fatal: Authentication failed for https://ghp_secretToken123@github.com/test/repo.git',
                        exitCode: 1,
                    };
                }
                return { stdout: 'ok', stderr: '', exitCode: 0 };
            });

            const result = await service.push('session-123', {
                branch: 'main',
                remoteUrl: 'https://github.com/test/repo.git',
                githubToken: 'ghp_secretToken123',
            });

            expect(result.success).toBe(false);
            expect(result.summary).toContain('Git push failed');
            // Token must be sanitized in both summary and stderr
            expect(result.summary).not.toContain('ghp_secretToken123');
            expect(result.stderr).not.toContain('ghp_secretToken123');
            expect(result.summary).toContain('***TOKEN***');
        });
    });
});
