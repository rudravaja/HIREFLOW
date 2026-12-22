import { Router } from 'express';
import {
  listEmployees,
  getEmployee,
  createEmployee,
  updateEmployee,
} from '../controllers/employeeController.js';
import { authenticate, authorize } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { createEmployeeSchema, updateEmployeeSchema } from '../validators/employeeValidator.js';

const router = Router();

router.use(authenticate, authorize('admin'));

router.get('/', listEmployees);
router.get('/:id', getEmployee);
router.post('/', validate(createEmployeeSchema), createEmployee);
router.patch('/:id', validate(updateEmployeeSchema), updateEmployee);

export default router;
