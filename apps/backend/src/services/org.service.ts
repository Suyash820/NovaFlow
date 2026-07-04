import { orgRepository } from '../repositories/org.repository.js';
import { userRepository } from '../repositories/user.repository.js';
import { projectRepository } from '../repositories/project.repository.js';
import prisma from '../prisma/client.js';
import { AppError } from './auth.service.js';
import { UserRole } from '@prisma/client';

export class OrgService {
  async createOrg(name: string, userId: string) {
    return prisma.$transaction(async (tx) => {
      const org = await orgRepository.createOrg(
        {
          name,
          ownerId: userId,
        },
        tx
      );

      await orgRepository.createMember(
        {
          organizationId: org.id,
          userId,
          role: UserRole.OWNER,
        },
        tx
      );

      return org;
    });
  }

  async listOrgs(userId: string) {
    const memberships = await orgRepository.listOrgsByUserId(userId);
    return memberships.map((m) => m.organization);
  }

  async addMember(orgId: string, email: string, role: string) {
    const targetUser = await userRepository.findByEmail(email);
    if (!targetUser) {
      throw new AppError(
        `User with email ${email} is not registered. Organization invitations are out of scope.`,
        404
      );
    }

    const existingMember = await orgRepository.findMember(orgId, targetUser.id);
    if (existingMember) {
      throw new AppError('User is already a member of this organization', 400);
    }

    const targetRole = role === 'ADMIN' ? UserRole.ADMIN : UserRole.MEMBER;

    return orgRepository.createMember({
      organizationId: orgId,
      userId: targetUser.id,
      role: targetRole,
    });
  }

  async createProject(name: string, orgId: string) {
    return projectRepository.createProject({
      name,
      organizationId: orgId,
    });
  }

  async listProjects(orgId: string) {
    return projectRepository.listProjectsByOrgId(orgId);
  }
}
export const orgService = new OrgService();
