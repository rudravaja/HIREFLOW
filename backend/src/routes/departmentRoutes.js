import { Router } from 'express';
import {
  listDepartments,
  getDepartment,
  createDepartment,
  updateDepartment,
  deleteOrDeactivateDepartment,
} from '../controllers/departmentController.js';
import { authenticate, authorize } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import {
  createDepartmentSchema,
  updateDepartmentSchema,
} from '../validators/departmentValidator.js';

const router = Router();

router.use(authenticate);

router.get('/', authorize('admin', 'recruiter'), listDepartments);
router.get('/:id', authorize('admin', 'recruiter'), getDepartment);
router.post('/', authorize('admin'), validate(createDepartmentSchema), createDepartment);
router.patch('/:id', authorize('admin'), validate(updateDepartmentSchema), updateDepartment);
router.delete('/:id', authorize('admin'), deleteOrDeactivateDepartment);

export default router;
