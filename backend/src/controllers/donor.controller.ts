import { Request, Response } from 'express';
import * as donorService from '../services/donor.service.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const searchDonors = asyncHandler(async (req: Request, res: Response) => {
  const result = await donorService.searchDiscoverableDonors(req.query);
  res.status(200).json(result);
});

export const getMyDonorProfile = asyncHandler(async (req: Request, res: Response) => {
  const data = await donorService.getOwnDonorProfile(req.user!.id);
  res.status(200).json(data);
});

export const updateMyDonorProfile = asyncHandler(async (req: Request, res: Response) => {
  const updated = await donorService.updateOwnDonorProfile(req.user!.id, req.body);
  res.status(200).json({ donorProfile: updated });
});

export const respondToMatch = asyncHandler(async (req: Request, res: Response) => {
  const match = await donorService.respondToMatchInvitation(
    req.user!.id,
    String(req.params.matchId),
    req.body
  );
  res.status(200).json({ match });
});

export const reportDonor = asyncHandler(async (req: Request, res: Response) => {
  const result = await donorService.reportDonorProfile(
    req.user!.id,
    String(req.params.donorId),
    req.body.reason
  );
  res.status(201).json(result);
});

export const requestContact = asyncHandler(async (req: Request, res: Response) => {
  const match = await donorService.requestContactWithDonor(
    req.user!,
    String(req.params.donorId),
    req.body.requestId
  );
  res.status(201).json({ match });
});
