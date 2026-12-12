import type { Request, Response } from 'express';
import { parseInput } from '../schemas/common';
import { addSeatsSchema, createEventSchema, searchEventsSchema, updateEventSchema } from '../schemas/eventSchemas';
import { bookTicketsSchema } from '../schemas/bookingSchemas';
import * as eventService from '../services/eventService';
import * as bookingService from '../services/bookingService';
import { toBookingDto, toEventDto } from '../utils/dto';

/** Treats "?name=" (empty values) as "no filter", which is what a blank form field means. */
const withoutEmptyValues = (query: Request['query']) =>
  Object.fromEntries(Object.entries(query).filter(([, value]) => value !== '' && value !== undefined));

const idParam = (req: Request) => String(req.params.id);

export async function list(_req: Request, res: Response) {
  const events = await eventService.listUpcoming();
  res.json(events.map(toEventDto));
}

export async function search(req: Request, res: Response) {
  const filters = parseInput(searchEventsSchema, withoutEmptyValues(req.query));
  const events = await eventService.search(filters);
  res.json(events.map(toEventDto));
}

export async function create(req: Request, res: Response) {
  const input = parseInput(createEventSchema, req.body);
  res.status(201).json(toEventDto(await eventService.create(input)));
}

export async function update(req: Request, res: Response) {
  const input = parseInput(updateEventSchema, req.body);
  res.json(toEventDto(await eventService.update(idParam(req), input)));
}

export async function remove(req: Request, res: Response) {
  await eventService.remove(idParam(req));
  res.status(204).end();
}

export async function addSeats(req: Request, res: Response) {
  const { seats } = parseInput(addSeatsSchema, req.body);
  res.json(toEventDto(await eventService.addSeats(idParam(req), seats)));
}

export async function book(req: Request, res: Response) {
  const { tickets } = parseInput(bookTicketsSchema, req.body);
  const booking = await bookingService.book(req.user!.id, idParam(req), tickets);
  res.status(201).json(toBookingDto(booking));
}
