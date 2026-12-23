import { Router } from 'express';
import {
  listPublicDepartments,
  listPublicJobs,
  getPublicJob,
  submitPublicApplication,
} from '../controllers/publicController.js';
import { validate } from '../middleware/validate.js';
import { uploadResume } from '../middleware/upload.js';
import { publicApplySchema } from '../validators/candidateValidator.js';

const router = Router();

router.get('/departments', listPublicDepartments);
router.get('/jobs', listPublicJobs);
router.get('/jobs/:id', getPublicJob);

router.post(
  '/apply',
  uploadResume.single('resume'),
  validate(publicApplySchema),
  submitPublicApplication
);

export default router;
