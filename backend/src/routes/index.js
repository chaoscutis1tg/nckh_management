import { Router } from 'express';
import systemRoutes from '../modules/system/system.routes.js';
import undoRoutes from '../modules/system/undo.routes.js';
import authRoutes from '../modules/system/auth.routes.js';
import usersRoutes from '../modules/system/users.routes.js';
import catalogsRoutes from '../modules/catalogs/catalogs.routes.js';
import peopleRoutes from '../modules/people/people.routes.js';
import attachmentRoutes from '../modules/attachments/attachment.routes.js';
import projectsRoutes from '../modules/projects/projects.routes.js';
import studentProjectsRoutes from '../modules/student-projects/studentProjects.routes.js';
import publicationsRoutes from '../modules/publications/publications.routes.js';
import teachingMaterialsRoutes from '../modules/teaching-materials/teachingMaterials.routes.js';
import ipEventsRoutes from '../modules/ip-events/ipEvents.routes.js';
import researchGroupsRoutes from '../modules/research-groups/researchGroups.routes.js';
import documentsRoutes from '../modules/documents/documents.routes.js';
import conversionsRoutes from '../modules/conversions/conversions.routes.js';
import disbursementsRoutes from '../modules/disbursements/disbursements.routes.js';

const router = Router();

router.use('/', systemRoutes);
router.use('/undo', undoRoutes);

// Đợt 1: M01, M02, M03, UC08
router.use('/auth', authRoutes);
router.use('/system', usersRoutes);
router.use('/catalogs', catalogsRoutes);
router.use('/people', peopleRoutes);
router.use('/attachments', attachmentRoutes);

// Đợt 2: M04, M05, M06
router.use('/projects', projectsRoutes);
router.use('/student-projects', studentProjectsRoutes);
router.use('/publications', publicationsRoutes);

// Đợt 3: M07, M08
router.use('/teaching-materials', teachingMaterialsRoutes);
router.use('/ip-events', ipEventsRoutes);

// Đợt 4: M09 (Research Groups - F08), M10 (Official Documents - F09)
router.use('/research-groups', researchGroupsRoutes);
router.use('/documents', documentsRoutes);

// Đợt 5: M11 (Conversion Rules, Dry-run/Finalize Hours & Excel Reports - UC10, UC12, UC13, UC14)
router.use('/conversions', conversionsRoutes);

// Duyệt chi phí & Giải ngân theo Đợt (Xác nhận 2 phía) cho Đề tài M04 & NCKH Sinh viên M05
router.use('/disbursements', disbursementsRoutes);

export default router;
