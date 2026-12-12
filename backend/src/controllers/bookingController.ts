import type { Request, Response } from 'express';
import * as bookingService from '../services/bookingService';
import { toBookingDto } from '../utils/dto';

export async function listMine(req: Request, res: Response) {
  const bookings = await bookingService.listForUser(req.user!.id);
  res.json(bookings.map(toBookingDto));
}

export async function cancel(req: Request, res: Response) {
  const booking = await bookingService.cancel(req.user!.id, String(req.params.id));
  res.json(toBookingDto(booking));
}
