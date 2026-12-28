import { BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { AddMemberDto, OrgRole } from './dto/add-member.dto.js';

@Injectable()
export class MembershipsService {
    constructor(private readonly prisma: PrismaService) { }

    private async requireMembership(organizationId: string, userId: string) {
        const membership = await this.prisma.db.orm.public.Membership.first({ organizationId, userId });
        if (!membership) {
            throw new ForbiddenException('You are not a member of this organization');
        }
        return membership;
    }

    private async requireOwner(organizationId: string, userId: string) {
        const membership = await this.requireMembership(organizationId, userId);
        if (membership.role !== OrgRole.OWNER) {
            throw new ForbiddenException('Only organization owners can manage member roles');
        }
    }

    private async preventRemovingLastOwner(organizationId: string, membership: { role: string }) {
        if (membership.role !== OrgRole.OWNER) return;
        const owners = await this.prisma.db.orm.public.Membership
            .where({ organizationId, role: OrgRole.OWNER })
            .all();
        if (owners.length <= 1) {
            throw new ConflictException('An organization must have at least one owner');
        }
    }

    async addMember(organizationId: string, dto: AddMemberDto, actorUserId: string) {
        await this.requireOwner(organizationId, actorUserId);
        const existing = await this.prisma.db.orm.public.Membership.first({
            userId: dto.userId,
            organizationId,
        });

        if (existing) {
            throw new ConflictException('User is already a member of this organization');
        }

        return this.prisma.db.orm.public.Membership.create({
            organizationId,
            userId: dto.userId,
            role: dto.role,
            updatedAt: Temporal.Now.instant(),
        });
    }

    async getMembers(organizationId: string, actorUserId: string) {
        await this.requireMembership(organizationId, actorUserId);
        return this.prisma.db.orm.public.Membership.where({ organizationId }).all();
    }

    async updateRole(memberId: string, role: string, actorUserId: string) {
        const member = await this.prisma.db.orm.public.Membership.first({ id: memberId });
        if (!member) {
            throw new NotFoundException(`Member ${memberId} not found`);
        }
        await this.requireOwner(member.organizationId, actorUserId);
        if (!Object.values(OrgRole).includes(role as OrgRole)) {
            throw new BadRequestException('Invalid organization role');
        }
        if (role !== OrgRole.OWNER) {
            await this.preventRemovingLastOwner(member.organizationId, member);
        }

        return this.prisma.db.orm.public.Membership.where({ id: memberId }).update({
            role: role as OrgRole,
            updatedAt: Temporal.Now.instant(),
        });
    }

    async removeMember(memberId: string, actorUserId: string) {
        const member = await this.prisma.db.orm.public.Membership.first({ id: memberId });
        if (!member) {
            throw new NotFoundException(`Member ${memberId} not found`);
        }
        await this.requireOwner(member.organizationId, actorUserId);
        await this.preventRemovingLastOwner(member.organizationId, member);

        await this.prisma.db.orm.public.Membership.where({ id: memberId }).delete();
        return { success: true, message: `Member ${memberId} removed` };
    }
}
