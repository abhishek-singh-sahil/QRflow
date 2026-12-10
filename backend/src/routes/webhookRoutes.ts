import express, { Router } from 'express';
import { asyncHandler } from '../utils/asyncHandler.js';
import * as whatsappController from '../controllers/whatsappController.js';
import { handleResAvenueWebhook } from '../services/resavenueService.js';

const router = Router();

router.get('/whatsapp', asyncHandler(whatsappController.verifyWebhook));
router.post('/whatsapp', asyncHandler(whatsappController.receiveWebhook));
router.get('/whatsapp/:slug', asyncHandler(whatsappController.verifyWebhook));
router.post('/whatsapp/:slug', asyncHandler(whatsappController.receiveWebhook));

router.post(
  '/resavenue/:businessId',
  express.text({ type: ['application/xml', 'text/xml', 'text/plain', '*/*'], limit: '1mb' }),
  asyncHandler(async (req, res) => {
    const rawBody = (req as express.Request & { rawBody?: Buffer }).rawBody;
    const rawXml =
      typeof req.body === 'string'
        ? req.body
        : rawBody
          ? rawBody.toString('utf8')
          : JSON.stringify(req.body || {});
    const result = await handleResAvenueWebhook(String(req.params.businessId), rawXml, {
      contentType:
        typeof req.headers['content-type'] === 'string'
          ? req.headers['content-type']
          : undefined,
      authorization:
        typeof req.headers.authorization === 'string'
          ? req.headers.authorization
          : undefined,
    });
    res.setHeader('Content-Type', result.contentType || 'application/xml; charset=utf-8');
    res.status(result.statusCode).send(result.xmlResponse);
  }),
);

export default router;
