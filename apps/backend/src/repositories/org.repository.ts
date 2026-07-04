import prisma from '../prisma/client.js';
import { Organization, OrganizationMember, Prisma } from '@prisma/client';

export class OrgRepository {
  async createOrg(
    data: Prisma.OrganizationUncheckedCreateInput,
    tx?: Prisma.TransactionClient
  ): Promise<Organization> {
    const client = tx || prisma;
    return client.organization.create({ data });
  }

  async createMember(
    data: Prisma.OrganizationMemberUncheckedCreateInput,
    tx?: Prisma.TransactionClient
  ): Promise<OrganizationMember> {
    const client = tx || prisma;
    return client.organizationMember.create({ data });
  }

  async findMember(
    organizationId: string,
    userId: string
  ): Promise<OrganizationMember | null> {
    return prisma.organizationMember.findUnique({
      where: {
        organizationId_userId: {
          organizationId,
          userId,
        },
      },
    });
  }

  async listOrgsByUserId(userId: string) {
    return prisma.organizationMember.findMany({
      where: { userId },
      include: { organization: true },
    });
  }
}
export const orgRepository = new OrgRepository();
