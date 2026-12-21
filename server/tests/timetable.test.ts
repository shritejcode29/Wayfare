import { Types } from 'mongoose';
import { ServiceModel, ServiceSchema } from '../src/models/Service.model.js';
import { StationModel, StationSchema } from '../src/models/Station.model.js';
import { parseTimetableFile } from '../src/services/timetableImport.service.js';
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

  it('finds the next verified departure using the nearest origin and destination stations', async () => {
    const repository: TimetableRepository = {
      findNearestStations: jest.fn(async (point) =>
        point.lat < 19 ? [originStation] : [destinationStation],
      ),
      findVerifiedServices: jest.fn(async () => [
        {
          serviceKey: 'VERIFIED-1',
          serviceName: 'Verified express',
          operator: 'Official operator',
          mode: 'train',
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
    expect(repository.findVerifiedServices).toHaveBeenCalledWith([
      originStation.id,
      destinationStation.id,
    ]);
    expect(departures).toHaveLength(1);
    expect(departures[0]).toMatchObject({
      serviceName: 'Verified express',
      departureAt: '2027-01-12T03:45:00.000Z',
      arrivalAt: '2027-01-12T07:30:00.000Z',
      bookingUrl: 'https://www.irctc.co.in/nget/train-search',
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
      await repository.findVerifiedServices([new Types.ObjectId().toString()]);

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
    } finally {
      stationFind.mockRestore();
      serviceFind.mockRestore();
    }
  });
});
