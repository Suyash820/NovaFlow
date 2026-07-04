import prisma from '../prisma/client.js';
import { Project, Prisma } from '@prisma/client';

export class ProjectRepository {
  async createProject(data: Prisma.ProjectUncheckedCreateInput): Promise<Project> {
    return prisma.project.create({ data });
  }

  async listProjectsByOrgId(organizationId: string): Promise<Project[]> {
    return prisma.project.findMany({
      where: { organizationId },
    });
  }

  async findProjectById(id: string): Promise<Project | null> {
    return prisma.project.findUnique({
      where: { id },
    });
  }
}
export const projectRepository = new ProjectRepository();
