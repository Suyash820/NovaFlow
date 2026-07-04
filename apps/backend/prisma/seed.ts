import { PrismaClient, UserRole, JobType, JobStatus, RetryStrategy } from '@prisma/client';

const prisma = new PrismaClient();

async function main() {
  console.log('Seeding database...');

  // 1. Create default user
  const user = await prisma.user.upsert({
    where: { email: 'admin@novaflow.io' },
    update: {},
    create: {
      email: 'admin@novaflow.io',
      passwordHash: '$2b$10$tZ921b7x0pA58aB85L.a.OV4uB52iS/YjZ/8Vz6BvB90rEwF0W8xO', // "password123" placeholder
      firstName: 'Nova',
      lastName: 'Admin',
    },
  });
  console.log(`Created user: ${user.email}`);

  // 2. Create organization (idempotent lookup/create)
  let organization = await prisma.organization.findFirst({
    where: { name: 'Default Org', ownerId: user.id }
  });
  if (!organization) {
    organization = await prisma.organization.create({
      data: {
        name: 'Default Org',
        ownerId: user.id,
      },
    });
  }
  console.log(`Created/found organization: ${organization.name}`);

  // 3. Link user to organization as Owner (idempotent upsert)
  await prisma.organizationMember.upsert({
    where: {
      organizationId_userId: {
        organizationId: organization.id,
        userId: user.id,
      }
    },
    update: {},
    create: {
      organizationId: organization.id,
      userId: user.id,
      role: UserRole.OWNER,
    },
  });
  console.log('Created organization member association');

  // 4. Create project (idempotent lookup/create)
  let project = await prisma.project.findUnique({
    where: {
      organizationId_name: {
        organizationId: organization.id,
        name: 'Core System Scheduler'
      }
    }
  });
  if (!project) {
    project = await prisma.project.create({
      data: {
        name: 'Core System Scheduler',
        organizationId: organization.id,
      },
    });
  }
  console.log(`Created/found project: ${project.name}`);

  // 5. Create default retry policies
  const retryPolicy = await prisma.retryPolicy.upsert({
    where: { name: 'Exponential Backoff' },
    update: {},
    create: {
      name: 'Exponential Backoff',
      strategy: RetryStrategy.EXPONENTIAL,
      maxRetries: 3,
      delayMs: 1000,
      backoffFactor: 2,
      jitterEnabled: true,
      maxDelayMs: 60000,
    },
  });
  console.log(`Created retry policy: ${retryPolicy.name}`);

  // 6. Create default queues (idempotent upserts)
  const emailQueue = await prisma.queue.upsert({
    where: {
      projectId_name: {
        projectId: project.id,
        name: 'email-dispatch',
      }
    },
    update: {},
    create: {
      name: 'email-dispatch',
      projectId: project.id,
      concurrencyLimit: 5,
      visibilityTimeoutMs: 30000,
      defaultJobTimeoutMs: 60000,
      retryPolicyId: retryPolicy.id,
    },
  });

  const webhookQueue = await prisma.queue.upsert({
    where: {
      projectId_name: {
        projectId: project.id,
        name: 'webhook-dispatch',
      }
    },
    update: {},
    create: {
      name: 'webhook-dispatch',
      projectId: project.id,
      concurrencyLimit: 10,
      visibilityTimeoutMs: 15000,
      defaultJobTimeoutMs: 30000,
      retryPolicyId: retryPolicy.id,
    },
  });
  console.log(`Created/upserted queues: ${emailQueue.name}, ${webhookQueue.name}`);

  console.log('Seeding complete! 🚀');
}

main()
  .catch((e) => {
    console.error('Error during seeding:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
