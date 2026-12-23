import crypto from 'node:crypto';
import { Types } from 'mongoose';
import { ServiceModel } from '../models/Service.model.js';
import { StationModel } from '../models/Station.model.js';
import type { IPlace, TransportMode } from '../types/domain.js';
import type { CacheService } from './cache.service.js';
import { haversineKm } from './hubGraph.service.js';

export interface TimetableStation {
  id: string;
  stationKey: string;
  name: string;
  mode: 'train' | 'bus' | 'metro';
  lat: number;
  lng: number;
  city: string;
  operatorUrl?: string;
}

export interface ScheduledDeparture {
  serviceKey: string;
  serviceName: string;
  operator: string;
  mode: 'train' | 'bus' | 'metro';
  verified: boolean;
  fromStation: TimetableStation;
  toStation: TimetableStation;
  departureAt?: string;
  arrivalAt?: string;
  distanceKm: number;
  bookingUrl: string;
  durationMin?: number;
  frequency?: {
    firstTrain: string;
    lastTrain: string;
    headwayPeakMin: [number, number];
    headwayOffPeakMin: [number, number];
  };
}

export interface TimetableSearchInput {
  origin: IPlace;
  destination: IPlace;
  date: Date;
  time: string;
}

export interface TimetableSearchProvider {
  findNextDepartures(input: TimetableSearchInput): Promise<ScheduledDeparture[]>;
}

export interface TimetableRepository {
  findNearestStations(point: Pick<IPlace, 'lat' | 'lng'>): Promise<TimetableStation[]>;
  findServices(
    stationIds: string[],
    includeUnverified: boolean,
  ): Promise<
    Array<{
      serviceKey: string;
      serviceName: string;
      operator: string;
      mode: 'train' | 'bus' | 'metro';
      verified: boolean;
      operatorUrl?: string;
      daysOfOperation: string[] | null;
      frequencyBased?: boolean;
      firstTrain?: string;
      lastTrain?: string;
      headwayPeakMin?: [number, number];
      headwayOffPeakMin?: [number, number];
      travelTimeMin?: number;
      stops: Array<{
        station: TimetableStation;
        sequence: number;
        arrivalTime: string | null;
        departureTime: string | null;
        arrivalDaysOffset?: number;
      }>;
    }>
  >;
}

const INDIA_OFFSET_MS = 330 * 60 * 1000;
const MAX_STATION_DISTANCE_METERS = 25000;
const MAX_STATIONS_PER_SIDE = 8;
const NEXT_DEPARTURES_LIMIT = 3;
const CACHE_TTL_SECONDS = 120;
const DAYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'] as const;
const BOOKING_URLS: Partial<Record<TransportMode, string>> = {
  train: 'https://www.irctc.co.in/nget/train-search',
  bus: 'https://msrtc.maharashtra.gov.in/',
};

function indiaDateString(date: Date): string {
  return new Date(date.getTime() + INDIA_OFFSET_MS).toISOString().slice(0, 10);
}

function weekdayFor(dateString: string): string {
  return DAYS[new Date(`${dateString}T00:00:00Z`).getUTCDay()];
}

function addDays(dateString: string, days: number): string {
  const date = new Date(`${dateString}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

function toIndiaIso(dateString: string, time: string): string {
  return new Date(`${dateString}T${time}:00+05:30`).toISOString();
}

function findBookingUrl(mode: 'train' | 'bus' | 'metro', operatorUrl?: string): string | undefined {
  return mode === 'metro' ? operatorUrl : BOOKING_URLS[mode];
}

function cacheKey(input: TimetableSearchInput, includeUnverified: boolean): string {
  const serialized = [
    input.origin.lat.toFixed(4),
    input.origin.lng.toFixed(4),
    input.destination.lat.toFixed(4),
    input.destination.lng.toFixed(4),
    indiaDateString(input.date),
    input.time,
  ].join(':');
  return `timetable:departures:v2:${includeUnverified ? 'all' : 'verified'}:${crypto
    .createHash('sha256')
    .update(serialized)
    .digest('hex')}`;
}

export class MongooseTimetableRepository implements TimetableRepository {
  async findNearestStations(point: Pick<IPlace, 'lat' | 'lng'>): Promise<TimetableStation[]> {
    const stations = await StationModel.find({
      location: {
        $near: {
          $geometry: { type: 'Point', coordinates: [point.lng, point.lat] },
          $maxDistance: MAX_STATION_DISTANCE_METERS,
        },
      },
    })
      .limit(MAX_STATIONS_PER_SIDE)
      .lean();

    return stations.map((station) => ({
      id: station._id.toString(),
      stationKey: station.stationKey,
      name: station.name,
      mode: station.mode,
      lat: station.lat,
      lng: station.lng,
      city: station.city,
      operatorUrl: station.operatorUrl,
    }));
  }

  async findServices(stationIds: string[], includeUnverified: boolean) {
    const ids = stationIds.map((id) => new Types.ObjectId(id));
    const services = await ServiceModel.find({
      verified: includeUnverified ? { $in: [true, false] } : true,
      'stops.station': { $in: ids },
    })
      .populate({
        path: 'stops.station',
        select: 'stationKey name mode lat lng city operatorUrl',
      })
      .lean<
        Array<{
          serviceKey: string;
          name: string;
          operator: string;
          mode: 'train' | 'bus' | 'metro';
          verified: boolean;
          operatorUrl?: string;
          daysOfOperation: string[] | null;
          frequencyBased?: boolean;
          firstTrain?: string;
          lastTrain?: string;
          headwayPeakMin?: [number, number];
          headwayOffPeakMin?: [number, number];
          travelTimeMin?: number;
          stops: Array<{
            station: TimetableStation & { _id: Types.ObjectId };
            sequence: number;
            arrivalTime: string | null;
            departureTime: string | null;
            arrivalDaysOffset?: number;
          }>;
        }>
      >();

    return services.map((service) => ({
      serviceKey: service.serviceKey,
      serviceName: service.name,
      operator: service.operator,
      mode: service.mode,
      verified: service.verified,
      operatorUrl: service.operatorUrl,
      daysOfOperation: service.daysOfOperation,
      frequencyBased: service.frequencyBased,
      firstTrain: service.firstTrain,
      lastTrain: service.lastTrain,
      headwayPeakMin: service.headwayPeakMin as [number, number] | undefined,
      headwayOffPeakMin: service.headwayOffPeakMin as [number, number] | undefined,
      travelTimeMin: service.travelTimeMin,
      stops: service.stops.map((stop) => ({
        station: { ...stop.station, id: stop.station._id.toString() },
        sequence: stop.sequence,
        arrivalTime: stop.arrivalTime,
        departureTime: stop.departureTime,
        arrivalDaysOffset: stop.arrivalDaysOffset,
      })),
    }));
  }
}

export class TimetableProvider implements TimetableSearchProvider {
  constructor(
    private readonly repository: TimetableRepository = new MongooseTimetableRepository(),
    private readonly cache?: CacheService,
    private readonly showUnverifiedTimetables = false,
  ) {}

  async findNextDepartures(input: TimetableSearchInput): Promise<ScheduledDeparture[]> {
    const key = cacheKey(input, this.showUnverifiedTimetables);
    const cached = await this.cache?.get<ScheduledDeparture[]>(key);
    if (cached) return cached;

    const [originStations, destinationStations] = await Promise.all([
      this.repository.findNearestStations(input.origin),
      this.repository.findNearestStations(input.destination),
    ]);
    if (originStations.length === 0 || destinationStations.length === 0) {
      await this.cache?.set(key, [], CACHE_TTL_SECONDS);
      return [];
    }

    const stationIds = [...new Set([...originStations, ...destinationStations].map((s) => s.id))];
    const services = await this.repository.findServices(stationIds, this.showUnverifiedTimetables);
    const origins = new Set(originStations.map((station) => station.id));
    const destinations = new Set(destinationStations.map((station) => station.id));
    const firstDate = indiaDateString(input.date);
    const requestedInstant = toIndiaIso(firstDate, input.time);
    const results: ScheduledDeparture[] = [];

    for (const service of services) {
      if (!service.daysOfOperation) continue;
      const stops = [...service.stops].sort((a, b) => a.sequence - b.sequence);
      for (let fromIndex = 0; fromIndex < stops.length - 1; fromIndex += 1) {
        const fromStop = stops[fromIndex];
        if (!origins.has(fromStop.station.id)) continue;
        for (let toIndex = fromIndex + 1; toIndex < stops.length; toIndex += 1) {
          const toStop = stops[toIndex];
          if (!destinations.has(toStop.station.id)) continue;
          const bookingUrl = findBookingUrl(service.mode, service.operatorUrl);
          if (!bookingUrl) continue;

          if (service.frequencyBased) {
            if (
              !service.firstTrain ||
              !service.lastTrain ||
              !service.headwayPeakMin ||
              !service.headwayOffPeakMin ||
              !service.travelTimeMin
            ) {
              continue;
            }
            for (let dayOffset = 0; dayOffset < 7; dayOffset += 1) {
              const serviceDate = addDays(firstDate, dayOffset);
              if (!service.daysOfOperation.includes(weekdayFor(serviceDate))) continue;
              if (
                dayOffset === 0 &&
                (input.time < service.firstTrain || input.time > service.lastTrain)
              ) {
                continue;
              }
              results.push({
                serviceKey: service.serviceKey,
                serviceName: service.serviceName,
                operator: service.operator,
                mode: service.mode,
                verified: service.verified,
                fromStation: fromStop.station,
                toStation: toStop.station,
                distanceKm: Math.round(haversineKm(fromStop.station, toStop.station) * 10) / 10,
                bookingUrl,
                durationMin: service.travelTimeMin,
                frequency: {
                  firstTrain: service.firstTrain,
                  lastTrain: service.lastTrain,
                  headwayPeakMin: service.headwayPeakMin,
                  headwayOffPeakMin: service.headwayOffPeakMin,
                },
              });
              break;
            }
            continue;
          }

          if (!fromStop.departureTime || !toStop.arrivalTime) continue;
          for (let dayOffset = 0; dayOffset < 7; dayOffset += 1) {
            const serviceDate = addDays(firstDate, dayOffset);
            if (!service.daysOfOperation.includes(weekdayFor(serviceDate))) continue;
            const departureAt = toIndiaIso(serviceDate, fromStop.departureTime);
            if (departureAt < requestedInstant) continue;

            const arrivalDate = addDays(
              serviceDate,
              toStop.arrivalDaysOffset ?? (toStop.arrivalTime < fromStop.departureTime ? 1 : 0),
            );
            const arrivalAt = toIndiaIso(arrivalDate, toStop.arrivalTime);
            const result: ScheduledDeparture = {
              serviceKey: service.serviceKey,
              serviceName: service.serviceName,
              operator: service.operator,
              mode: service.mode,
              verified: service.verified,
              fromStation: fromStop.station,
              toStation: toStop.station,
              departureAt,
              arrivalAt,
              distanceKm: Math.round(haversineKm(fromStop.station, toStop.station) * 10) / 10,
              bookingUrl,
            };
            const duplicate = results.some(
              (existing) =>
                existing.serviceKey === result.serviceKey &&
                existing.fromStation.id === result.fromStation.id &&
                existing.toStation.id === result.toStation.id &&
                existing.departureAt === result.departureAt,
            );
            if (!duplicate) results.push(result);
          }
        }
      }
    }

    const departures = results
      .sort((a, b) =>
        (a.departureAt ?? requestedInstant).localeCompare(b.departureAt ?? requestedInstant),
      )
      .slice(0, NEXT_DEPARTURES_LIMIT);
    await this.cache?.set(key, departures, CACHE_TTL_SECONDS);
    return departures;
  }
}
