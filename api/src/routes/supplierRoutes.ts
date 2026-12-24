import { Router } from 'express';
import { supplierController } from '../controllers/supplierController';
import { authMiddleware } from '../middlewares/authMiddleware';
import { authorizeRole } from '../middlewares/roleMiddleware';
import { validate } from '../middlewares/validate';
import { idParamsSchema } from '../schemas/common';
import { createSupplierSchema, supplierQuerySchema, updateSupplierSchema } from '../schemas/supplierSchema';

const router = Router();
router.use(authMiddleware);
router.get('/', validate(supplierQuerySchema, 'query'), supplierController.list);
router.post('/', authorizeRole(['ADMIN', 'FUNCIONARIO']), validate(createSupplierSchema), supplierController.create);
router.put('/:id', authorizeRole(['ADMIN', 'FUNCIONARIO']), validate(idParamsSchema, 'params'), validate(updateSupplierSchema), supplierController.update);
router.delete('/:id', authorizeRole(['ADMIN', 'FUNCIONARIO']), validate(idParamsSchema, 'params'), supplierController.delete);
export default router;
