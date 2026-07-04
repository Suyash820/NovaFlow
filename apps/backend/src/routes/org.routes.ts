import { Router } from 'express';
import { createOrg, listOrgs, addMember, createProject, listProjects } from '../controllers/org.controller.js';
import { authenticateJWT, authorizeOrganization } from '../middlewares/auth.js';
import { validateBody } from '../middlewares/validation.js';
import { createOrgSchema, addMemberSchema, createProjectSchema } from '@novaflow/shared';
import { UserRole } from '@prisma/client';

const router = Router();

// Enforce authentication on all organization and project routes
router.use(authenticateJWT);

router.get('/', listOrgs);
router.post('/', validateBody(createOrgSchema), createOrg);

// Organization specific actions (Adding members requires OWNER or ADMIN role)
router.post(
  '/:orgId/members',
  authorizeOrganization([UserRole.OWNER, UserRole.ADMIN]),
  validateBody(addMemberSchema),
  addMember
);

// Project configurations
router.get('/:orgId/projects', authorizeOrganization(), listProjects);
router.post(
  '/:orgId/projects',
  authorizeOrganization([UserRole.OWNER, UserRole.ADMIN]),
  validateBody(createProjectSchema),
  createProject
);

export default router;
