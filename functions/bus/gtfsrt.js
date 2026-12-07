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

// Decodes a GTFS-RT feed into tracked vehicles keyed "{tripId}:{startDate}", the same key the
// departures use. Skips vehicles without a trip or a position.
export const decodeVehicles = (buffer) => {
  const feed = FeedMessage.toObject(FeedMessage.decode(buffer), { longs: Number })
  const vehicles = new Map()
  for (const { vehicle } of feed.entity ?? []) {
    const tripId = vehicle?.trip?.tripId
    const position = vehicle?.position
    if (!tripId || !vehicle.trip.startDate || position?.latitude == null || position?.longitude == null) continue
    const key = `${tripId}:${vehicle.trip.startDate}`
    const reportedAt = (vehicle.timestamp ?? feed.header?.timestamp ?? 0) * 1000
    // Keep the newest report if a trip appears twice.
    if ((vehicles.get(key)?.reportedAt ?? -1) >= reportedAt) continue
    vehicles.set(key, {
      lat: position.latitude,
      lon: position.longitude,
      reportedAt,
      vehicle: vehicle.vehicle?.label || vehicle.vehicle?.id || null,
    })
  }
  return vehicles
}

// Encoder for tests.
export const encodeFeed = (message) => FeedMessage.encode(FeedMessage.fromObject(message)).finish()
