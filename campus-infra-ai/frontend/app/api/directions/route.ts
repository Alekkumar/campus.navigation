import { NextRequest, NextResponse } from "next/server";
import {
  getApproximateCampusCoordinates,
  isWithinCampusBounds,
  LOCATIONS,
} from "@/lib/constants";
import type { GeographicCoordinates, LocationItem } from "@/lib/constants";

interface DirectionStep {
  instruction: string;
  landmark: string;
  distanceHint: string;
}

interface DirectionsResponse {
  origin: LocationItem;
  destination: LocationItem;
  originLabel: string;
  originCoordinates: GeographicCoordinates;
  destinationCoordinates: GeographicCoordinates;
  summary: string;
  estimatedMinutes: number;
  distanceMeters: number;
  shuttleTip: string;
  landmarksOnWay: string[];
  steps: DirectionStep[];
  routeGeometry: [number, number][];
  routeSource: "OpenStreetMap";
}

interface CampusLocationCoordinates {
  origin: GeographicCoordinates;
  destination: GeographicCoordinates;
  mainGate: GeographicCoordinates;
}

interface OsrmStep {
  name: string;
  distance: number;
  duration: number;
  maneuver: {
    type: string;
    modifier?: string;
    exit?: number;
  };
}

interface OsrmRoute {
  distance: number;
  duration: number;
  geometry: {
    coordinates: [number, number][];
  };
  legs: {
    steps: OsrmStep[];
  }[];
}

interface OsrmRouteResponse {
  code: string;
  message?: string;
  routes?: OsrmRoute[];
}

const MAIN_GATE_BUFFER_METERS = 250;

function formatDistance(meters: number): string {
  return meters >= 1000
    ? `${(meters / 1000).toFixed(1)} km`
    : `${Math.round(meters)} m`;
}

function isValidCoordinates(value: unknown): value is GeographicCoordinates {
  if (typeof value !== "object" || value === null) return false;
  const coordinates = value as Record<string, unknown>;

  return (
    typeof coordinates.latitude === "number" &&
    Number.isFinite(coordinates.latitude) &&
    coordinates.latitude >= -90 &&
    coordinates.latitude <= 90 &&
    typeof coordinates.longitude === "number" &&
    Number.isFinite(coordinates.longitude) &&
    coordinates.longitude >= -180 &&
    coordinates.longitude <= 180
  );
}

function isValidCampusLocationCoordinates(
  value: unknown
): value is CampusLocationCoordinates {
  if (typeof value !== "object" || value === null) return false;
  const coordinates = value as Record<string, unknown>;

  return (
    isValidCoordinates(coordinates.origin) &&
    isWithinCampusBounds(coordinates.origin) &&
    isValidCoordinates(coordinates.destination) &&
    isWithinCampusBounds(coordinates.destination) &&
    isValidCoordinates(coordinates.mainGate) &&
    isWithinCampusBounds(coordinates.mainGate)
  );
}

function distanceBetweenCoordinates(
  first: GeographicCoordinates,
  second: GeographicCoordinates
): number {
  const radians = (degrees: number) => (degrees * Math.PI) / 180;
  const latitudeDelta = radians(second.latitude - first.latitude);
  const longitudeDelta = radians(second.longitude - first.longitude);
  const firstLatitude = radians(first.latitude);
  const secondLatitude = radians(second.latitude);
  const haversine =
    Math.sin(latitudeDelta / 2) ** 2 +
    Math.cos(firstLatitude) *
      Math.cos(secondLatitude) *
      Math.sin(longitudeDelta / 2) ** 2;

  return 6371000 * 2 * Math.atan2(Math.sqrt(haversine), Math.sqrt(1 - haversine));
}

function isNearMainGate(
  coordinates: GeographicCoordinates,
  mainGateCoordinates: GeographicCoordinates
): boolean {
  return (
    distanceBetweenCoordinates(coordinates, mainGateCoordinates) <=
    MAIN_GATE_BUFFER_METERS
  );
}

function routeSegmentRespectsCampusBoundary(
  points: GeographicCoordinates[],
  mainGateCoordinates: GeographicCoordinates,
  exteriorAllowed: boolean
): boolean {
  for (let index = 1; index < points.length; index += 1) {
    const start = points[index - 1];
    const end = points[index];
    const distance = distanceBetweenCoordinates(start, end);
    const sampleCount = Math.max(1, Math.ceil(distance / 30));

    for (let sample = 0; sample <= sampleCount; sample += 1) {
      const ratio = sample / sampleCount;
      const point = {
        latitude: start.latitude + (end.latitude - start.latitude) * ratio,
        longitude: start.longitude + (end.longitude - start.longitude) * ratio,
      };
      const insideCampus = isWithinCampusBounds(point);
      const nearMainGate = isNearMainGate(point, mainGateCoordinates);

      if (exteriorAllowed ? insideCampus && !nearMainGate : !insideCampus && !nearMainGate) {
        return false;
      }
    }
  }

  return true;
}

function routeRespectsCampusBoundary(
  routeGeometry: [number, number][],
  mainGateCoordinates: GeographicCoordinates,
  startsOutsideCampus: boolean
): boolean {
  if (routeGeometry.length < 2) return false;

  const points = routeGeometry.map(([longitude, latitude]) => ({
    latitude,
    longitude,
  }));
  if (!startsOutsideCampus) {
    return routeSegmentRespectsCampusBoundary(
      points,
      mainGateCoordinates,
      false
    );
  }

  const gateIndex = points.reduce(
    (nearestIndex, point, index) =>
      distanceBetweenCoordinates(point, mainGateCoordinates) <
      distanceBetweenCoordinates(points[nearestIndex], mainGateCoordinates)
        ? index
        : nearestIndex,
    0
  );

  if (
    !isNearMainGate(points[gateIndex], mainGateCoordinates) ||
    !routeSegmentRespectsCampusBoundary(
      points.slice(0, gateIndex + 1),
      mainGateCoordinates,
      true
    ) ||
    !routeSegmentRespectsCampusBoundary(
      points.slice(gateIndex),
      mainGateCoordinates,
      false
    )
  ) {
    return false;
  }

  return true;
}

function describeManeuver(step: OsrmStep): string {
  const { type, modifier, exit } = step.maneuver;
  const street = step.name ? ` onto ${step.name}` : "";
  const direction = modifier ? ` ${modifier}` : "";

  switch (type) {
    case "depart": {
      if (step.name) {
        return modifier
          ? `Start by heading ${modifier} on ${step.name}.`
          : `Start on ${step.name}.`;
      }
      return modifier
        ? `Start by heading ${modifier} along the mapped path.`
        : "Start along the mapped path.";
    }
    case "arrive":
      return "Arrive at your destination.";
    case "turn":
    case "end of road":
      return `Turn${direction || " as indicated"}${
        step.name ? ` onto ${step.name}` : " at the next mapped junction"
      }.`;
    case "new name":
    case "continue":
    case "merge":
      return `Continue${direction}${step.name ? ` on ${step.name}` : " along the mapped path"}.`;
    case "fork":
      return `Keep${direction || " to the indicated path"}${
        step.name ? ` onto ${step.name}` : " at the fork"
      }.`;
    case "roundabout":
    case "rotary":
      return `Enter the roundabout and take exit ${exit ?? "toward the destination"}${street}.`;
    case "uturn":
      return `Make a U-turn${street}.`;
    case "on ramp":
      return `Take the ramp${street}.`;
    case "off ramp":
      return `Leave the ramp${street}.`;
    default:
      return `Continue${direction}${step.name ? ` on ${step.name}` : " along the mapped path"}.`;
  }
}

export async function POST(req: NextRequest) {
  try {
    const body: {
      originId?: unknown;
      destinationId?: unknown;
      originCoordinates?: unknown;
      campusLocationCoordinates?: unknown;
    } = await req.json();
    const {
      originId,
      destinationId,
      originCoordinates: requestedCoordinates,
      campusLocationCoordinates: requestedCampusCoordinates,
    } = body;

    if (typeof originId !== "string" || typeof destinationId !== "string") {
      return NextResponse.json(
        { error: "Please select valid origin and destination campus locations." },
        { status: 400 }
      );
    }

    if (
      requestedCoordinates !== undefined &&
      !isValidCoordinates(requestedCoordinates)
    ) {
      return NextResponse.json(
        { error: "Your location coordinates are invalid." },
        { status: 400 }
      );
    }

    if (
      requestedCampusCoordinates !== undefined &&
      !isValidCampusLocationCoordinates(requestedCampusCoordinates)
    ) {
      return NextResponse.json(
        { error: "Campus landmark coordinates are invalid." },
        { status: 400 }
      );
    }

    const origin = LOCATIONS.find((location) => location.id === originId);
    const destination = LOCATIONS.find(
      (location) => location.id === destinationId
    );

    if (!origin || !destination) {
      return NextResponse.json(
        { error: "Please select valid origin and destination campus locations." },
        { status: 400 }
      );
    }

    if (origin.id === destination.id && requestedCoordinates === undefined) {
      return NextResponse.json(
        { error: "Origin and destination cannot be the same location." },
        { status: 400 }
      );
    }

    const hasLiveCoordinates = isValidCoordinates(requestedCoordinates);
    const originCoordinates = hasLiveCoordinates
      ? requestedCoordinates
      : requestedCampusCoordinates?.origin ??
        getApproximateCampusCoordinates(origin);
    const originLabel = hasLiveCoordinates ? "Your live location" : origin.name;
    const destinationCoordinates =
      requestedCampusCoordinates?.destination ??
      getApproximateCampusCoordinates(destination);
    const mainGate = LOCATIONS.find((location) => location.id === "Main-Gate");
    if (!mainGate) {
      console.error("Main Gate is missing from the campus locations.");
      return NextResponse.json(
        { error: "Campus entry routing is unavailable." },
        { status: 500 }
      );
    }

    const mainGateCoordinates =
      requestedCampusCoordinates?.mainGate ??
      getApproximateCampusCoordinates(mainGate);
    const startsOutsideCampus = !isWithinCampusBounds(originCoordinates);
    const directRouteCoordinates = [originCoordinates, destinationCoordinates];
    const routeAttempts = startsOutsideCampus
      ? [[originCoordinates, mainGateCoordinates, destinationCoordinates]]
      : [directRouteCoordinates, [
          originCoordinates,
          mainGateCoordinates,
          destinationCoordinates,
        ]];
    let route: OsrmRoute | undefined;
    let routeUsesMainGate = startsOutsideCampus;

    for (let attemptIndex = 0; attemptIndex < routeAttempts.length; attemptIndex += 1) {
      const waypoints = routeAttempts[attemptIndex];
      const routeCoordinates = waypoints
        .map(({ latitude, longitude }) => `${longitude},${latitude}`)
        .join(";");
      const routeUrl = new URL(
        `https://routing.openstreetmap.de/routed-foot/route/v1/driving/${routeCoordinates}`
      );
      routeUrl.searchParams.set("steps", "true");
      routeUrl.searchParams.set("geometries", "geojson");
      routeUrl.searchParams.set("overview", "full");
      if (waypoints.length === 2) {
        routeUrl.searchParams.set("alternatives", "3");
      }

      let routeResponse: Response;
      try {
        routeResponse = await fetch(routeUrl, {
          cache: "no-store",
          headers: {
            Accept: "application/json",
            "User-Agent": "LPU360CampusNavigator/1.0",
          },
          signal: AbortSignal.timeout(12000),
        });
      } catch (error) {
        console.error("OpenStreetMap walking route request failed:", error);
        return NextResponse.json(
          { error: "The OpenStreetMap walking route service is unavailable. Please try again." },
          { status: 502 }
        );
      }

      if (!routeResponse.ok) {
        console.error(
          `OpenStreetMap walking route service returned HTTP ${routeResponse.status}.`
        );
        return NextResponse.json(
          { error: "Could not retrieve a walking route from OpenStreetMap. Please try again." },
          { status: 502 }
        );
      }

      const routeData = (await routeResponse.json()) as OsrmRouteResponse;
      if (routeData.code !== "Ok") continue;

      const validRoute = routeData.routes?.find(
        (candidate) =>
          candidate.legs.length === waypoints.length - 1 &&
          candidate.geometry.coordinates.length >= 2 &&
          routeRespectsCampusBoundary(
            candidate.geometry.coordinates,
            mainGateCoordinates,
            startsOutsideCampus
          )
      );

      if (validRoute) {
        route = validRoute;
        routeUsesMainGate =
          startsOutsideCampus || attemptIndex > 0;
        break;
      }
    }

    if (!route) {
      return NextResponse.json(
        {
          error:
            "No walking route was found that stays inside campus. Enter or leave through Main Gate.",
        },
        { status: 422 }
      );
    }

    const steps = route.legs.flatMap((leg, legIndex) =>
      leg.steps.map((step, stepIndex): DirectionStep => {
        const isGateArrival =
          routeUsesMainGate &&
          legIndex === 0 &&
          stepIndex === leg.steps.length - 1;
        const isLastStep =
          legIndex === route.legs.length - 1 &&
          stepIndex === leg.steps.length - 1;

        return {
          instruction: isGateArrival
            ? startsOutsideCampus
              ? "Enter campus through Main Gate."
              : "Continue through Main Gate to stay on the campus route."
            : isLastStep && step.maneuver.type !== "arrive"
              ? `Continue to ${destination.name}.`
              : describeManeuver(step),
          landmark:
            step.name ||
            (step.maneuver.type === "depart"
              ? originLabel
              : isGateArrival
                ? mainGate.name
                : step.maneuver.type === "arrive"
                  ? destination.name
                  : "Unnamed mapped path"),
          distanceHint:
            step.maneuver.type === "arrive"
              ? isGateArrival
                ? "Main Gate"
                : "Arrival"
              : `${formatDistance(step.distance)} · ${Math.max(
                  1,
                  Math.round(step.duration / 60)
                )} min`,
        };
      })
    );

    const roadNames = Array.from(
      new Set(
        route.legs.flatMap((leg) =>
          leg.steps.map((step) => step.name).filter(Boolean)
        )
      )
    );
    const distanceMeters = Math.round(route.distance);

    return NextResponse.json({
      origin,
      destination,
      originLabel,
      originCoordinates,
      destinationCoordinates,
      summary: `Walk from ${originLabel} to ${destination.name}${
        routeUsesMainGate ? " via Main Gate" : ""
      } along mapped pedestrian paths and roads.`,
      estimatedMinutes: Math.max(1, Math.round(route.duration / 60)),
      distanceMeters,
      shuttleTip:
        distanceMeters > 600
          ? "For this longer route, check campus shuttle availability before setting out."
          : "Follow the mapped pedestrian paths and observe campus crossing signs.",
      landmarksOnWay: roadNames,
      steps,
      routeGeometry: route.geometry.coordinates,
      routeSource: "OpenStreetMap",
    } satisfies DirectionsResponse);
  } catch (error) {
    console.error("Directions API error:", error);
    return NextResponse.json(
      { error: "Failed to generate campus directions." },
      { status: 500 }
    );
  }
}
