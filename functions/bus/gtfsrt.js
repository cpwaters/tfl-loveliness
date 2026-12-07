import protobuf from 'protobufjs'

// The parts of the GTFS Realtime schema (gtfs-realtime.proto) that BODS fills in for vehicle
// positions. Field numbers must match the spec; protobufjs skips any field not listed here.
const SCHEMA = `
syntax = "proto2";
message FeedMessage { optional FeedHeader header = 1; repeated FeedEntity entity = 2; }
message FeedHeader { optional string gtfs_realtime_version = 1; optional uint64 timestamp = 3; }
message FeedEntity { optional string id = 1; optional VehiclePosition vehicle = 4; }
message VehiclePosition {
  optional TripDescriptor trip = 1;
  optional Position position = 2;
  optional uint64 timestamp = 5;
  optional VehicleDescriptor vehicle = 8;
}
message TripDescriptor {
  optional string trip_id = 1;
  optional string start_time = 2;
  optional string start_date = 3;
  optional string route_id = 5;
}
message Position { optional float latitude = 1; optional float longitude = 2; optional float bearing = 3; }
message VehicleDescriptor { optional string id = 1; optional string label = 2; }
`

const FeedMessage = protobuf.parse(SCHEMA).root.lookupType('FeedMessage')

// Every vehicle in a GTFS-RT feed that has a position:
// { id, tripId, startDate, routeId, lat, lon, bearing, reportedAt, vehicle }.
export const decodePositions = (buffer) => {
  const feed = FeedMessage.toObject(FeedMessage.decode(buffer), { longs: Number })
  const positions = []
  for (const { id, vehicle } of feed.entity ?? []) {
    const position = vehicle?.position
    if (position?.latitude == null || position?.longitude == null) continue
    positions.push({
      id: id ?? null,
      tripId: vehicle.trip?.tripId || null,
      startDate: vehicle.trip?.startDate || null,
      routeId: vehicle.trip?.routeId || null,
      lat: position.latitude,
      lon: position.longitude,
      bearing: position.bearing ?? null,
      reportedAt: (vehicle.timestamp ?? feed.header?.timestamp ?? 0) * 1000,
      vehicle: vehicle.vehicle?.label || vehicle.vehicle?.id || null,
    })
  }
  return positions
}

// Tracked vehicles keyed "{tripId}:{startDate}", the same key the departures use. Skips
// vehicles not assigned to a trip.
export const vehiclesByTrip = (positions) => {
  const vehicles = new Map()
  for (const { tripId, startDate, lat, lon, reportedAt, vehicle } of positions) {
    if (!tripId || !startDate) continue
    const key = `${tripId}:${startDate}`
    // Keep the newest report if a trip appears twice.
    if ((vehicles.get(key)?.reportedAt ?? -1) >= reportedAt) continue
    vehicles.set(key, { lat, lon, reportedAt, vehicle })
  }
  return vehicles
}

export const decodeVehicles = (buffer) => vehiclesByTrip(decodePositions(buffer))

// Encoder for tests.
export const encodeFeed = (message) => FeedMessage.encode(FeedMessage.fromObject(message)).finish()
