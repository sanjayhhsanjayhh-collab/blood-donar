import { Request, Response } from 'express';
import * as requestService from '../services/request.service.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const listPublicRequests = asyncHandler(async (req: Request, res: Response) => {
  const data = await requestService.listBloodRequests(
    { ...req.query, publicOnly: true },
    req.user
  );
  res.status(200).json(data);
});

export const listRequests = asyncHandler(async (req: Request, res: Response) => {
  const filters: Record<string, unknown> = { ...req.query };
  if (req.user!.role === 'hospital') {
    filters.organizationId = req.user!.organizationId;
  } else if (req.user!.role === 'donor') {
    filters.publicOnly = true;
  }
  const data = await requestService.listBloodRequests(filters, req.user);
  res.status(200).json(data);
});

export const createRequest = asyncHandler(async (req: Request, res: Response) => {
  const idempotencyHeader = req.headers['idempotency-key'];
  const result = await requestService.createBloodRequest(req.user!, {
    ...req.body,
    idempotencyKey:
      req.body.idempotencyKey ??
      (typeof idempotencyHeader === 'string' ? idempotencyHeader : undefined),
  });
  res.status(result.deduplicated ? 200 : 201).json(result);
});

export const updateRequest = asyncHandler(async (req: Request, res: Response) => {
  const updated = await requestService.updateBloodRequestDetails(
    req.user!,
    String(req.params.requestId),
    req.body
  );
  res.status(200).json({ request: updated });
});

export const verifyRequest = asyncHandler(async (req: Request, res: Response) => {
  const updated = await requestService.verifyBloodRequest(
    req.user!,
    String(req.params.requestId),
    req.body
  );
  res.status(200).json({ request: updated });
});

export const updateRequestStatus = asyncHandler(async (req: Request, res: Response) => {
  const updated = await requestService.updateBloodRequestStatus(
    req.user!,
    String(req.params.requestId),
    req.body
  );
  res.status(200).json({ request: updated });
});

export const matchDonors = asyncHandler(async (req: Request, res: Response) => {
  const result = await requestService.matchCompatibleDonorsForRequest(
    req.user!,
    String(req.params.requestId),
    req.body.donorIds
  );
  res.status(201).json(result);
});

export const autoMatchDonors = asyncHandler(async (req: Request, res: Response) => {
  const result = await requestService.autoMatchCompatibleDonors(
    req.user!,
    String(req.params.requestId)
  );
  res.status(201).json(result);
});

export const respondToRequest = asyncHandler(async (req: Request, res: Response) => {
  const match = await requestService.respondToVerifiedRequest(
    req.user!,
    String(req.params.requestId),
    req.body
  );
  res.status(201).json({ match });
});

export const listMatches = asyncHandler(async (req: Request, res: Response) => {
  const items = await requestService.listRequestMatches(req.user!, String(req.params.requestId));
  res.status(200).json({ items });
});

export const completeMatchDonation = asyncHandler(async (req: Request, res: Response) => {
  const donation = await requestService.completeMatchDonation(
    req.user!,
    String(req.params.requestId),
    String(req.params.matchId),
    req.body
  );
  res.status(201).json({ donation });
});
