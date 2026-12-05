import { Router } from 'express';
import { db } from './db';
import { requireUser } from './auth';

export const invoices = Router();

invoices.get('/invoices/:id', requireUser, async (req, res) => {
  const tenantId = req.query.tenantId as string;
  const invoice = await db.invoice.findFirst({ where: { id: req.params.id, tenantId } });
  if (!invoice) return res.status(404).end();
  res.json(invoice);
});

invoices.delete('/invoices/:id', requireUser, async (req, res) => {
  await db.invoice.delete({ where: { id: req.params.id } });
  res.status(204).end();
});
