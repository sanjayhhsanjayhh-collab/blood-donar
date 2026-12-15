import { Request, Response } from 'express';
import * as inventoryService from '../services/inventory.service.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const listInventory = asyncHandler(async (req: Request, res: Response) => {
  const data = await inventoryService.listInventory(req.user!, req.query);
  res.status(200).json(data);
});

export const addUnit = asyncHandler(async (req: Request, res: Response) => {
  const unit = await inventoryService.addBloodUnit(req.user!, req.body);
  res.status(201).json({ unit });
});

export const updateUnit = asyncHandler(async (req: Request, res: Response) => {
  const unit = await inventoryService.updateBloodUnitMetadata(
    req.user!,
    String(req.params.unitId),
    req.body
  );
  res.status(200).json({ unit });
});

export const reserveUnit = asyncHandler(async (req: Request, res: Response) => {
  const unit = await inventoryService.reserveBloodUnit(
    req.user!,
    String(req.params.unitId),
    req.body
  );
  res.status(200).json({ unit });
});

export const issueUnit = asyncHandler(async (req: Request, res: Response) => {
  const unit = await inventoryService.issueBloodUnit(
    req.user!,
    String(req.params.unitId),
    req.body
  );
  res.status(200).json({ unit });
});

export const reconcileUnit = asyncHandler(async (req: Request, res: Response) => {
  const unit = await inventoryService.reconcileBloodUnit(
    req.user!,
    String(req.params.unitId),
    req.body
  );
  res.status(200).json({ unit });
});

export const listMovements = asyncHandler(async (req: Request, res: Response) => {
  const movements = await inventoryService.listInventoryMovements(
    req.user!,
    typeof req.query.organizationId === 'string' ? req.query.organizationId : undefined
  );
  res.status(200).json({ items: movements });
});

export const scanExpiry = asyncHandler(async (req: Request, res: Response) => {
  const summary = await inventoryService.scanExpiryAlerts(req.user!);
  res.status(200).json(summary);
});
