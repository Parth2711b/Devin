import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';

@Injectable()
export class AccessGuard implements CanActivate {
    constructor(private readonly prisma: PrismaService) { }

    async canActivate(context: ExecutionContext): Promise<boolean> {
        const req = context.switchToHttp().getRequest();
        const db = this.prisma.db.orm.public;
        const userId: string = req.user.sub;
        const route: string = req.route.path;
        const params = req.params;
        const isRead = req.method === 'GET';
        const deny = () => { throw new ForbiddenException(); };

        if (route.startsWith('/users')) {
            return isRead || params.id === userId ? true : deny();
        }

        let orgId: string | undefined = params.orgId;
        let projectId: string | undefined = params.projectId;
        let sessionId: string | undefined = params.sessionId;

        if (route.startsWith('/orgs/slug/')) {
            orgId = (await db.Organization.first({ slug: params.slug }))?.id ?? deny();
        } else if (route === '/orgs/:id') {
            orgId = params.id;
        } else if (route === '/projects/:id') {
            projectId = params.id;
        } else if (route === '/sessions/:id' || route === '/sessions/:id/stop') {
            sessionId = params.id;
        } else if (route === '/file-changes/:id') {
            sessionId = (await db.FileChange.first({ id: params.id }))?.sessionId ?? deny();
        }

        if (sessionId) {
            projectId = (await db.Session.first({ id: sessionId }))?.projectId ?? deny();
        }
        if (projectId) {
            orgId = (await db.Project.first({ id: projectId }))?.organizationId ?? deny();
        }
        if (!orgId) return true;

        const member = await db.Membership.first({ userId, organizationId: orgId });
        console.log('GUARD', { userId, route, orgId, member });
        if (!member) return deny();

        if (params.memberId && !(await db.Membership.first({ id: params.memberId, organizationId: orgId }))) deny();
        if (route.includes('/integrations/:id') && !(await db.Integration.first({ id: params.id, organizationId: orgId }))) deny();
        if (route.includes('/env-vars/:id') && !(await db.EnvVar.first({ id: params.id, projectId: projectId! }))) deny();
        if (route.includes('/templates/:id') && !(await db.SandboxTemplate.first({ id: params.id, projectId: projectId! }))) deny();

        const ownerOnly = !isRead && (route.includes('/members') || route === '/orgs/:id');
        if (ownerOnly && member.role !== 'OWNER') deny();
        if ((!isRead || route.includes('/env-vars')) && member.role === 'VIEWER') deny();
        return true;
    }
}