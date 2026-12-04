# TfL Unified API – working notes

Base URL: `https://api.tfl.gov.uk` (avoid `https://api.digital.tfl.gov.uk/`, it's slow).

## Context

- A **mode** is a transport type: `tube`, `bus`, etc.
- A **line** is a specific line or route: `victoria`, `1` (bus number).
- A **stopPoint** is a place that other stops converge on, e.g. Victoria Station, which includes a tube station, bus station and coach station.
- A **stopPointId** is the ID of a particular stopPoint, e.g. `940GZZLUVIC`.

Example test values: mode `tube`, modes `tube,dlr,bus`, lineId `victoria`, stopPointId `940GZZLUVIC`, placeTypes `boroughs` (see the Reference page), bikePointId `BikePoints_303`, vehicleIds `LX58CFV` (comma separated), roadIds `A406`.

## Contents

1. Accident stats
2. Air quality
3. BikePoint
4. Cabwise
5. Journey
6. Line
7. Mode
8. Occupancy
9. Place
10. Road
11. Search
12. StopPoint
13. Travel time
14. Vehicle

## 1. Accident stats

_No notes yet._

## 2. Air quality

_No notes yet._

## 3. BikePoint

| Endpoint | Notes |
| --- | --- |
| `/BikePoint` | All bike point locations. The Place object's `additionalProperties` array contains `nbBikes`, `nbDocks` and `nbSpaces`. If `nbDocks - (nbBikes + nbSpaces) != 0`, some docks are broken. |
| `/BikePoint/{bikePointId}` | The bike point with the given id. |
| `/BikePoint/Search` | Search bike stations by name (names often include the street or nearby landmarks). Results don't include PlaceProperties (status/occupancy); fetch `/BikePoint/{id}` for that. Unsure how the query works. |

## 4. Cabwise

`/Cabwise/search`: taxi and minicab contact information.

| Param | Notes |
| --- | --- |
| `lat`, `lon` | Location |
| `optype` | e.g. `minicab` |
| `wc` | Wheelchair accessible (string?) |
| `radius` | Metres, e.g. `10` |
| `name` | Trading name of operating company |
| `maxresults` | Max 20 |
| `legacyformat`, `forcexml` | boolean |
| `twentyfoursevenonly` | Only 24/7 operators |

## 5. Journey

- `/Journey/Meta/Modes`: all available journey planner modes.
- `/Journey/JourneyResults/{from}/to/{to}`: journey planner search. Could be a separate app in its own right, it's very large.

| Param | Notes |
| --- | --- |
| `from`, `to`, `via` | WGS84 `lat,long`, UK postcode, Naptan (StopPoint) id, ICS StopId, or free text (disambiguates unless it exactly matches a point of interest) |
| `nationalSearch` | boolean: does the journey cover stops outside London? |
| `date` | `yyyyMMdd` |
| `time` | `HHmm` |
| `timeIs` | `departing` \| `arriving` |
| `journeyPreference` | `leastinterchange` \| `leasttime` \| `leastwalking` |
| `mode` | Comma separated: `public-bus,overground,train,tube,coach,dlr,cablecar,tram,river,walking,cycle` |
| `accessibilityPreference` | Comma separated: `noSolidStairs,noEscalators,noElevators,stepFreeToVehicle,stepFreeToPlatform` |
| `fromName`, `toName`, `viaName` | Optional display names |
| `maxTransferMinutes`, `maxWalkingMinutes` | e.g. `120` |
| `walkingSpeed` | `slow` \| `average` \| `fast` |
| `cyclePreference` | `allTheWay` \| `leaveAtStation` \| `takeOnTransport` \| `cycleHire` |
| `adjustment` | `TripFirst` \| `TripLast` |
| `bikeProficiency` | Comma separated: `easy,moderate,fast` |
| `alternativeCycle`, `alternativeWalking` | Return alternative cycling/walking journeys |
| `applyHtmlMarkup` | Output some text (e.g. walking instructions) with HTML tags |
| `useMultiModalCall` | Return 3 public transport journeys plus bus, cycle hire, personal cycle and walking journeys |
| `walkingOptimization` | Optimise journeys using walking |
| `taxiOnlyTrip` | Return taxi journeys only (overrides `useMultiModalCall`) |
| `routeBetweenEntrances` | Include directions between platforms and station entrances |
| `useRealTimeLiveArrivals` | Use real-time arrivals where available |

## 6. Line

- `/Line/{lineId}`
- `/Line/Meta/Modes`
- `/Line/{lineId}/Route`
- `/Line/Mode/{modes}/Route`
- `/Line/{lineId}/StopPoints`

## 7. Mode

- `/Mode/ActiveServiceTypes`: service type active for a mode (currently tube only; returns "regular service").
- `/Mode/{mode}/Arrivals?count=`: next arrival predictions for all stops of a mode. `count` is arrivals per stop, `-1` for all.

## 8. Occupancy

_No notes yet._

## 9. Place

_No notes yet._

## 10. Road

| Endpoint | Notes |
| --- | --- |
| `/Road` | All roads managed by TfL |
| `/Road/{roadIds}` | Road(s) by id, e.g. `A1` |
| `/Road/{roadIds}/Status` | Status aggregated over a date range (`dateRangeNullable.startDate`, `dateRangeNullable.endDate`), or now until end of today |
| `/Road/{roadIds}/Disruption` | Active disruptions. `stripContent` (strip to key fields), `severities`, `categories`, `closures` (default true: always include closures regardless of severity filter) |
| `/Road/all/Street/Disruption` | Disrupted streets, `startDate`/`endDate`. Returned 404 when tested. |
| `/Road/all/Disruption/{disruptionIds}` | Disruptions by id. Returned 404 when tested. |
| `/Road/Meta/Categories` | Valid disruption categories |
| `/Road/Meta/Severities` | Valid disruption severity codes |

## 11. Search

| Endpoint | Notes |
| --- | --- |
| `/Search?query=` | Search the site. Max page size 100; use the paginated overload for more. Unsure how it works yet. |
| `/Search/BusSchedules?query=` | Searches the bus schedules folder on S3 for a bus number. |
| `/Search/Meta/SearchProviders` | Search provider names |
| `/Search/Meta/Categories` | Returns `pages`, `news`, `docs` |
| `/Search/Meta/Sorts` | Sorting options |

## 12. StopPoint

| Endpoint | Notes |
| --- | --- |
| `/StopPoint/Meta/Categories` | Additional information categories |
| `/StopPoint/Meta/StopTypes` | Stop types |
| `/StopPoint/Meta/Modes` | Modes |
| `/StopPoint/{ids}` | StopPoints by id; one or a comma separated list (max 20) |
| `/StopPoint/{id}/placeTypes?placeTypes=` | Places for an id and place types. Returned 404 when tested. |
| `/StopPoint/{id}/Crowding/{line}` | Static crowding data. Returned 404 when tested. |
| `/StopPoint/Type/{types}` | All stop points of the given type(s) |
| `/StopPoint/Type/{types}/page/{page}` | Paginated version |
| `/StopPoint/ServiceTypes` | Service types for a stop point |
| `/StopPoint/{id}/Arrivals` | Arrival predictions |
| `/StopPoint/{id}/ArrivalDepartures` | Arrival and departure predictions (Overground, Elizabeth line and Thameslink only) |
| `/StopPoint/{id}/CanReachOnLine/{lineId}` | Stops reachable from a station/line combination |
| `/StopPoint/{id}/Route` | Route sections for all lines serving the stop(s) |
| `/StopPoint/Mode/{modes}/Disruption` | Disrupted stop points for modes. `includeRouteBlockedStops` |
| `/StopPoint/{ids}/Disruption` | Disruptions for a stop and its child Naptan records. `getFamily`, `includeRouteBlockedStops`, `flattenResponse` |
| `/StopPoint/{from}/DirectionTo/{to}?lineId=` | Canonical direction (`inbound`/`outbound`) between two stops |
| `/StopPoint?lat=&lon=&stopTypes=&radius=` | Stops within a radius (metres). Also `useStopPointHierarchy`, `modes`, `categories`, `returnLines` |
| `/StopPoint/Mode/{modes}?page=1` | Stops by mode, 1000 per page |
| `/StopPoint/Search/{query}` | Search by common name or 5-digit Countdown bus stop code. `modes`, `faresOnly`, `maxResults` (max 50), `lines`, `includeHubs`, `tflOperatedNationalRailStationsOnly` |
| `/StopPoint/Sms/{id}?output=web` | StopPoint for a 5-digit SMS code |
| `/StopPoint/{id}/TaxiRanks` | Taxi ranks at a stop |
| `/StopPoint/{id}/CarParks` | Car parks at a stop |

## 13. Travel time

- `/TravelTimes/overlay/{z}/mapcenter/{mapCenterLat}/{mapCenterLon}/pinlocation/{pinLat}/{pinLon}/dimensions/{width}/{height}`: TravelTime overlay. Required: `scenarioTitle`, `timeOfDayId` (AM/INTER/PM), `modeId`, `travelTimeInterval` (minutes between bands). Optional `direction`: `Average` \| `From` \| `To`.
- `/TravelTimes/compareOverlay/{z}/mapcenter/…/dimensions/{width}/{height}`: same params plus `compareType` and `compareValue`.

## 14. Vehicle

- `/Vehicle/{vehicleIds}/Arrivals`: predictions for vehicle ids (e.g. reg plates), max 25.
