import 'temporal-polyfill/global';
import { NotFoundException, ConflictException } from '@nestjs/common';
import { ProjectsService } from './projects.service.js';
import { PrismaService } from '../prisma/prisma.service.js';

describe('ProjectsService', () => {
    let service: ProjectsService;
    let mockPrisma: any;

    beforeEach(() => {
        mockPrisma = {
            db: {
                orm: {
                    public: {
                        Organization: {
                            first: vi.fn(),
                        },
                        Project: {
                            first: vi.fn(),
                            create: vi.fn(),
                            where: vi.fn(),
                        },
                    },
                },
            },
        };

        service = new ProjectsService(mockPrisma as unknown as PrismaService);
    });

    describe('create', () => {
        it('should throw NotFoundException if organization does not exist', async () => {
            mockPrisma.db.orm.public.Organization.first.mockResolvedValue(null);

            await expect(
                service.create('non-existent-org', { name: 'New Project' })
            ).rejects.toThrow(NotFoundException);
        });

        it('should throw ConflictException if project with same name exists in org', async () => {
            mockPrisma.db.orm.public.Organization.first.mockResolvedValue({ id: 'org-1', name: 'Acme Corp' });
            mockPrisma.db.orm.public.Project.first.mockResolvedValue({ id: 'proj-1', name: 'Duplicate Project' });

            await expect(
                service.create('org-1', { name: 'Duplicate Project' })
            ).rejects.toThrow(ConflictException);
        });

        it('should successfully create project with valid inputs', async () => {
            mockPrisma.db.orm.public.Organization.first.mockResolvedValue({ id: 'org-1', name: 'Acme Corp' });
            mockPrisma.db.orm.public.Project.first.mockResolvedValue(null);
            const expectedCreated = {
                id: 'proj-123',
                organizationId: 'org-1',
                name: 'Devin Super App',
                description: 'Full stack autonomous project',
                repositoryUrl: 'https://github.com/org/repo',
                techStack: ['Node.js', 'React'],
            };
            mockPrisma.db.orm.public.Project.create.mockResolvedValue(expectedCreated);

            const result = await service.create('org-1', {
                name: 'Devin Super App',
                description: 'Full stack autonomous project',
                repositoryUrl: 'https://github.com/org/repo',
                techStack: ['Node.js', 'React'],
            });

            expect(result).toEqual(expectedCreated);
            expect(mockPrisma.db.orm.public.Project.create).toHaveBeenCalled();
        });
    });

    describe('findAllForOrg', () => {
        it('should return all projects for an organization', async () => {
            const projects = [
                { id: 'proj-1', name: 'Project Alpha' },
                { id: 'proj-2', name: 'Project Beta' },
            ];
            mockPrisma.db.orm.public.Project.where.mockReturnValue({
                all: vi.fn().mockResolvedValue(projects),
            });

            const result = await service.findAllForOrg('org-1');
            expect(result).toEqual(projects);
        });
    });

    describe('findOne', () => {
        it('should throw NotFoundException if project is missing', async () => {
            mockPrisma.db.orm.public.Project.first.mockResolvedValue(null);

            await expect(service.findOne('invalid-id')).rejects.toThrow(NotFoundException);
        });

        it('should return project if found', async () => {
            const project = { id: 'proj-1', name: 'Valid Project' };
            mockPrisma.db.orm.public.Project.first.mockResolvedValue(project);

            const result = await service.findOne('proj-1');
            expect(result).toEqual(project);
        });
    });
});

