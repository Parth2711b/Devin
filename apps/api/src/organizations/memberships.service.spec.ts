import { ConflictException, ForbiddenException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { OrgRole } from './dto/add-member.dto.js';
import { MembershipsService } from './memberships.service.js';

describe('MembershipsService', () => {
    let service: MembershipsService;
    let mockPrisma: any;

    beforeEach(() => {
        mockPrisma = {
            db: {
                orm: {
                    public: {
                        Membership: {
                            first: vi.fn(),
                            create: vi.fn(),
                            where: vi.fn(),
                        },
                    },
                },
            },
        };
        service = new MembershipsService(mockPrisma as unknown as PrismaService);
    });

    it('prevents non-owners from assigning organization roles', async () => {
        mockPrisma.db.orm.public.Membership.first.mockResolvedValue({ role: 'DEVELOPER' });

        await expect(
            service.addMember('org-1', { userId: 'user-2', role: OrgRole.OWNER }, 'user-1'),
        ).rejects.toThrow(ForbiddenException);
        expect(mockPrisma.db.orm.public.Membership.create).not.toHaveBeenCalled();
    });

    it('prevents removing the last organization owner', async () => {
        mockPrisma.db.orm.public.Membership.first
            .mockResolvedValueOnce({ id: 'membership-1', organizationId: 'org-1', role: 'OWNER' })
            .mockResolvedValueOnce({ role: 'OWNER' });
        mockPrisma.db.orm.public.Membership.where.mockReturnValue({
            all: vi.fn().mockResolvedValue([{ id: 'membership-1', role: 'OWNER' }]),
        });

        await expect(
            service.removeMember('membership-1', 'user-1'),
        ).rejects.toThrow(ConflictException);
    });
});
