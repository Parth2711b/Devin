import { AccessGuard } from '../auth/access.guard.js';
import { Body, Controller, Delete, Get, Param, Patch, Post, Req, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../auth/auth.guard.js';
import { MembershipsService } from './memberships.service.js';
import { AddMemberDto } from './dto/add-member.dto.js';

@Controller('orgs/:orgId/members')
@UseGuards(JwtAuthGuard, AccessGuard)
export class MembershipsController {
    constructor(private readonly membershipsService: MembershipsService) { }

    @Post()
    addMember(@Param('orgId') orgId: string, @Body() dto: AddMemberDto, @Req() req: any) {
        return this.membershipsService.addMember(orgId, dto, req.user.sub);
    }

    @Get()
    getMembers(@Param('orgId') orgId: string, @Req() req: any) {
        return this.membershipsService.getMembers(orgId, req.user.sub);
    }

    @Patch(':memberId')
    updateRole(@Param('memberId') memberId: string, @Body('role') role: string, @Req() req: any) {
        return this.membershipsService.updateRole(memberId, role, req.user.sub);
    }

    @Delete(':memberId')
    removeMember(@Param('memberId') memberId: string, @Req() req: any) {
        return this.membershipsService.removeMember(memberId, req.user.sub);
    }
}
