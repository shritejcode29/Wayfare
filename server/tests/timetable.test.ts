import { Types } from 'mongoose';
import { ServiceModel, ServiceSchema } from '../src/models/Service.model.js';
import { StationModel, StationSchema } from '../src/models/Station.model.js';
import {
  parseMaharashtraTimetableDraft,
  parseTimetableFile,
} from '../src/services/timetableImport.service.js';
import {
  MongooseTimetableRepository,
  TimetableProvider,
  type TimetableRepository,
  type TimetableStation,
} from '../src/services/timetable.service.js';

const originStation: TimetableStation = {
  id: 'station-origin',
  stationKey: 'PUNE',
  name: 'Pune Station',
  mode: 'train',
  lat: 18.5204,
  lng: 73.8567,
  city: 'Pune',
};

const destinationStation: TimetableStation = {
  id: 'station-destination',
  stationKey: 'NASHIK',
  name: 'Nashik Station',
  mode: 'train',
  lat: 19.9975,
  lng: 73.7898,
  city: 'Nashik',
};

describe('timetable data', () => {
  it('defines a geospatial station index and unverified service default', async () => {
    expect(StationSchema.indexes().map(([fields]) => fields)).toContainEqual({
      location: '2dsphere',
    });

    const service = new ServiceModel({
      serviceKey: 'sample',
      operator: 'Sample operator',
      mode: 'train',
      name: 'Sample service',
      stops: [
        {
          station: new Types.ObjectId(),
          sequence: 1,
          arrivalTime: null,
          departureTime: null,
        },
        {
          station: new Types.ObjectId(),
          sequence: 2,
          arrivalTime: null,
          departureTime: null,
        },
      ],
      daysOfOperation: ['mon'],
      sourceNote: 'Test fixture only',
    });
    expect(service.verified).toBe(false);
    await expect(service.validate()).resolves.toBeUndefined();
    expect(ServiceSchema.indexes().map(([fields]) => fields)).toContainEqual({
      verified: 1,
      mode: 1,
    });
  });

  it('stores unknown operating days as null instead of rejecting an unverified service', async () => {
    const service = new ServiceModel({
      serviceKey: 'unknown-days',
      operator: 'Sample operator',
      mode: 'train',
      name: 'Sample service',
      stops: [
        {
          station: new Types.ObjectId(),
          sequence: 1,
          arrivalTime: null,
          departureTime: '18:35',
        },
        {
          station: new Types.ObjectId(),
          sequence: 2,
          arrivalTime: '09:50',
          departureTime: null,
          arrivalDaysOffset: 1,
        },
      ],
      daysOfOperation: null,
      sourceNote: 'Test fixture only',
      verified: false,
    });

    await expect(service.validate()).resolves.toBeUndefined();
    expect(service.daysOfOperation).toBeNull();
    expect(service.verified).toBe(false);
  });

  it('rejects invalid files with the filename and field-level validation details', () => {
    expect(() => parseTimetableFile('bad.json', '{')).toThrow('bad.json: invalid JSON');
    expect(() => parseTimetableFile('bad.json', JSON.stringify({ formatVersion: 2 }))).toThrow(
      'bad.json: timetable validation failed',
    );
  });

  it('defaults imported services to unverified', () => {
    const parsed = parseTimetableFile(
      'sample.json',
      JSON.stringify({
        formatVersion: 1,
        stations: [
          {
            stationKey: 'A',
            name: 'Station A',
            mode: 'train',
            lat: 18.5,
            lng: 73.8,
            city: 'Pune',
          },
          {
            stationKey: 'B',
            name: 'Station B',
            mode: 'train',
            lat: 19.9,
            lng: 73.7,
            city: 'Nashik',
          },
        ],
        services: [
          {
            serviceKey: 'SAMPLE',
            operator: 'Sample',
            mode: 'train',
            name: 'Sample service',
            stops: [
              { stationKey: 'A', sequence: 1, arrivalTime: null, departureTime: null },
              { stationKey: 'B', sequence: 2, arrivalTime: null, departureTime: null },
            ],
            daysOfOperation: ['tue'],
            sourceNote: 'Unverified structure-only sample',
          },
        ],
      }),
    );
    expect(parsed.services[0].verified).toBe(false);
  });

  it('converts source train, unknown running days, overnight arrival, and metro frequency data', () => {
    const draft = parseMaharashtraTimetableDraft(
      'maharashtra-from-pune-timetable.json',
      JSON.stringify({
        meta: {
          title: 'Maharashtra services from Pune',
          createdOn: '2026-12-23',
          status: 'UNVERIFIED STARTER DATA',
          notes: ['Times are local time'],
        },
        services: [
          {
            id: 'overnight-pune-nagpur',
            city: 'Nagpur',
            mode: 'medium',
            operator: 'Indian Railways',
            trainNumber: '12129',
            trainName: 'Example Express',
            origin: { station: 'Pune Jn', code: 'PUNE' },
            destination: { station: 'Nagpur Jn', code: 'NGP' },
            departs: '18:35',
            arrives: '09:50',
            arrivesNextDays: 1,
            runningDays: null,
            verified: false,
            checkedOn: null,
            sources: ['unverified-source'],
            sourceNote: 'UNVERIFIED source fixture',
            dataCollectionConfidence: 'medium',
          },
          {
            id: 'pune-metro-frequency',
            city: 'Pimpri Chinchwad',
            mode: 'metro',
            operator: 'Maha Metro',
            line: 'Purple Line',
            origin: { station: 'Swargate', code: null },
            destination: { station: 'PCMC Bhavan', code: null },
            frequencyBased: true,
            firstTrain: '06:00',
            lastTrain: '22:00',
            headwayPeakMin: [7, 10],
            headwayOffPeakMin: [10, 15],
            travelTimeMin: 29,
            runningDays: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'],
            verified: false,
            checkedOn: null,
            sources: ['unverified-source'],
            sourceNote: 'UNVERIFIED frequency fixture',
            dataCollectionConfidence: 'medium',
          },
        ],
      }),
    );

    const overnight = draft.services[0];
    expect(overnight).toMatchObject({
      mode: 'train',
      verified: false,
      daysOfOperation: null,
      stops: [
        { departureTime: '18:35', arrivalDaysOffset: 0 },
        { arrivalTime: '09:50', arrivalDaysOffset: 1 },
      ],
    });

    const metro = draft.services[1];
    expect(metro).toMatchObject({
      mode: 'metro',
      verified: false,
      frequencyBased: true,
      firstTrain: '06:00',
      lastTrain: '22:00',
      headwayPeakMin: [7, 10],
      headwayOffPeakMin: [10, 15],
      travelTimeMin: 29,
      stops: [{ departureTime: null }, { arrivalTime: null }],
    });
    expect(draft.services.every((service) => service.verified === false)).toBe(true);
    expect(draft.servicesByCity).toEqual({ Nagpur: 1, 'Pimpri Chinchwad': 1 });
  });

  it('finds the next verified departure using the nearest origin and destination stations', async () => {
    const repository: TimetableRepository = {
      findNearestStations: jest.fn(async (point) =>
        point.lat < 19 ? [originStation] : [destinationStation],
      ),
      findServices: jest.fn(async () => [
        {
          serviceKey: 'VERIFIED-1',
          serviceName: 'Verified express',
          operator: 'Official operator',
          mode: 'train',
          verified: true,
          daysOfOperation: ['tue'],
          stops: [
            {
              station: originStation,
              sequence: 1,
              arrivalTime: null,
              departureTime: '09:15',
            },
            {
              station: destinationStation,
              sequence: 2,
              arrivalTime: '13:00',
              departureTime: null,
            },
          ],
        },
      ]),
    };
    const provider = new TimetableProvider(repository);

    const departures = await provider.findNextDepartures({
      origin: { name: 'Pune', lat: originStation.lat, lng: originStation.lng, category: 'origin' },
      destination: {
        name: 'Nashik',
        lat: destinationStation.lat,
        lng: destinationStation.lng,
        category: 'destination',
      },
      date: new Date('2027-01-12T00:00:00.000Z'),
      time: '08:00',
    });

    expect(repository.findNearestStations).toHaveBeenCalledTimes(2);
    expect(repository.findServices).toHaveBeenCalledWith(
      [originStation.id, destinationStation.id],
      false,
    );
    expect(departures).toHaveLength(1);
    expect(departures[0]).toMatchObject({
      serviceName: 'Verified express',
      departureAt: '2027-01-12T03:45:00.000Z',
      arrivalAt: '2027-01-12T07:30:00.000Z',
      bookingUrl: 'https://www.irctc.co.in/nget/train-search',
    });
  });

  it('represents verified frequency services without fabricating a departure timestamp', async () => {
    const repository: TimetableRepository = {
      findNearestStations: jest.fn(async (point) =>
        point.lat < 19 ? [originStation] : [destinationStation],
      ),
      findServices: jest.fn(async () => [
        {
          serviceKey: 'PUNE-METRO',
          serviceName: 'Purple Line',
          operator: 'Maha Metro',
          mode: 'metro',
          verified: true,
          operatorUrl: 'https://metro.example.test/',
          daysOfOperation: ['tue'],
          frequencyBased: true,
          firstTrain: '06:00',
          lastTrain: '22:00',
          headwayPeakMin: [7, 10],
          headwayOffPeakMin: [10, 15],
          travelTimeMin: 29,
          stops: [
            {
              station: originStation,
              sequence: 1,
              arrivalTime: null,
              departureTime: null,
            },
            {
              station: destinationStation,
              sequence: 2,
              arrivalTime: null,
              departureTime: null,
            },
          ],
        },
      ]),
    };
    const provider = new TimetableProvider(repository);

    const departures = await provider.findNextDepartures({
      origin: {
        name: 'Pune',
        lat: originStation.lat,
        lng: originStation.lng,
        category: 'origin',
      },
      destination: {
        name: 'Nashik',
        lat: destinationStation.lat,
        lng: destinationStation.lng,
        category: 'destination',
      },
      date: new Date('2027-01-12T00:00:00.000Z'),
      time: '08:00',
    });

    expect(departures).toHaveLength(1);
    expect(departures[0]).toMatchObject({
      durationMin: 29,
      frequency: {
        firstTrain: '06:00',
        lastTrain: '22:00',
        headwayPeakMin: [7, 10],
        headwayOffPeakMin: [10, 15],
      },
    });
    expect(departures[0].departureAt).toBeUndefined();
    expect(departures[0].arrivalAt).toBeUndefined();
  });

  it('uses unverified departures only when the development override is enabled', async () => {
    const service = {
      serviceKey: 'UNVERIFIED-1',
      serviceName: 'Unverified express',
      operator: 'Sample operator',
      mode: 'train' as const,
      verified: false,
      daysOfOperation: ['tue'],
      stops: [
        {
          station: originStation,
          sequence: 1,
          arrivalTime: null,
          departureTime: '09:15',
        },
        {
          station: destinationStation,
          sequence: 2,
          arrivalTime: '13:00',
          departureTime: null,
        },
      ],
    };
    const repository: TimetableRepository = {
      findNearestStations: jest.fn(async (point) =>
        point.lat < 19 ? [originStation] : [destinationStation],
      ),
      findServices: jest.fn(async (_stationIds, includeUnverified) =>
        includeUnverified ? [service] : [],
      ),
    };
    const input = {
      origin: {
        name: 'Pune',
        lat: originStation.lat,
        lng: originStation.lng,
        category: 'origin' as const,
      },
      destination: {
        name: 'Nashik',
        lat: destinationStation.lat,
        lng: destinationStation.lng,
        category: 'destination' as const,
      },
      date: new Date('2027-01-12T00:00:00.000Z'),
      time: '08:00',
    };

    const defaultProvider = new TimetableProvider(repository);
    expect(await defaultProvider.findNextDepartures(input)).toEqual([]);
    expect(repository.findServices).toHaveBeenLastCalledWith(
      [originStation.id, destinationStation.id],
      false,
    );

    const developmentProvider = new TimetableProvider(repository, undefined, true);
    const departures = await developmentProvider.findNextDepartures(input);
    expect(repository.findServices).toHaveBeenLastCalledWith(
      [originStation.id, destinationStation.id],
      true,
    );
    expect(departures[0]).toMatchObject({
      serviceName: 'Unverified express',
      verified: false,
      departureAt: '2027-01-12T03:45:00.000Z',
    });
  });

  it('uses the 2dsphere nearest-station query and filters services to verified records', async () => {
    const stationQuery = {
      limit: jest.fn().mockReturnThis(),
      lean: jest.fn().mockResolvedValue([]),
    };
    const stationFind = jest.spyOn(StationModel, 'find').mockReturnValue(stationQuery as never);
    const serviceQuery = {
      populate: jest.fn().mockReturnThis(),
      lean: jest.fn().mockResolvedValue([]),
    };
    const serviceFind = jest.spyOn(ServiceModel, 'find').mockReturnValue(serviceQuery as never);
    const repository = new MongooseTimetableRepository();

    try {
      await repository.findNearestStations({ lat: originStation.lat, lng: originStation.lng });
      await repository.findServices([new Types.ObjectId().toString()], false);

      expect(stationFind).toHaveBeenCalledWith({
        location: {
          $near: {
            $geometry: {
              type: 'Point',
              coordinates: [originStation.lng, originStation.lat],
            },
            $maxDistance: 25000,
          },
        },
      });
      expect(stationQuery.limit).toHaveBeenCalledWith(8);
      expect(serviceFind).toHaveBeenCalledWith({
        verified: true,
        'stops.station': { $in: [expect.any(Types.ObjectId)] },
      });

      await repository.findServices([new Types.ObjectId().toString()], true);
      expect(serviceFind).toHaveBeenLastCalledWith({
        verified: { $in: [true, false] },
        'stops.station': { $in: [expect.any(Types.ObjectId)] },
      });
    } finally {
      stationFind.mockRestore();
      serviceFind.mockRestore();
    }
  });
});
