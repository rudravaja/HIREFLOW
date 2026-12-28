import { Router } from 'express';
import {
  listCandidates,
  getCandidate,
  createCandidate,
  updateCandidate,
  updateCandidateStage,
  archiveOrDeleteCandidate,
  restoreCandidate,
  serveResumeFile,
  getCandidateResume,
  exportCandidatesCsv,
} from '../controllers/candidateController.js';
import { authenticate, authorize } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { uploadResume } from '../middleware/upload.js';
import {
  createCandidateSchema,
  updateCandidateSchema,
  updateCandidateStageSchema,
} from '../validators/candidateValidator.js';

const router = Router();

router.use(authenticate);

router.get('/export/csv', authorize('admin', 'recruiter'), exportCandidatesCsv);
router.get('/resume-file/:fileName', serveResumeFile);

router.get('/', listCandidates);
router.get('/:id', getCandidate);
router.get('/:id/resume', getCandidateResume);

router.post(
  '/',
  authorize('admin', 'recruiter'),
  uploadResume.single('resume'),
  validate(createCandidateSchema),
  createCandidate
);

router.patch(
  '/:id',
  authorize('admin', 'recruiter'),
  uploadResume.single('resume'),
  validate(updateCandidateSchema),
  updateCandidate
);

router.patch(
  '/:id/stage',
  authorize('admin', 'recruiter'),
  validate(updateCandidateStageSchema),
  updateCandidateStage
);

router.patch('/:id/restore', authorize('admin'), restoreCandidate);
router.delete('/:id', authorize('admin'), archiveOrDeleteCandidate);

export default router;
