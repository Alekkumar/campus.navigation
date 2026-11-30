"use client";

import React, { useState, useEffect, useRef } from "react";
import {
  X,
  Navigation,
  ArrowRightLeft,
  Clock,
  Footprints,
  MapPin,
  Bus,
  Loader2,
  Compass,
  CheckCircle2,
} from "lucide-react";
import {
  getApproximateCampusCoordinates,
  LOCATIONS,
  LocationGroup,
  LocationItem,
} from "@/lib/constants";
import DirectionsRouteMap from "@/components/tour/DirectionsRouteMap";
import type { GeographicCoordinates } from "@/lib/constants";

interface DirectionStep {
  instruction: string;
  landmark: string;
  distanceHint: string;
}

interface DirectionsData {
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

const CURRENT_LOCATION_ID = "__current-location__";
const REROUTE_DISTANCE_METERS = 50;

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

interface DirectionsMapModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialDestinationId?: string;
  locations: LocationItem[];
  locationGroups: LocationGroup[];
  mainGateCoordinates: GeographicCoordinates;
  onSelectLandmarkOnTour?: (loc: LocationItem) => void;
}

export default function DirectionsMapModal({
  isOpen,
  onClose,
  initialDestinationId,
  locations,
  locationGroups,
  mainGateCoordinates,
  onSelectLandmarkOnTour,
}: DirectionsMapModalProps) {
  const [originId, setOriginId] = useState<string>(
    () => locations.find((location) => location.id === "Main-Gate")?.id ??
      locations[0]?.id ??
      ""
  );
  const [destinationId, setDestinationId] = useState<string>(
    initialDestinationId && initialDestinationId !== "Main-Gate"
      ? initialDestinationId
      : "Block-32"
  );
  const [directions, setDirections] = useState<DirectionsData | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const [isTracking, setIsTracking] = useState<boolean>(false);
  const [currentLocation, setCurrentLocation] =
    useState<GeographicCoordinates | null>(null);
  const [trackingError, setTrackingError] = useState<string | null>(null);
  const watchIdRef = useRef<number | null>(null);
  const lastRoutedLocationRef = useRef<GeographicCoordinates | null>(null);
  const routeRequestInFlightRef = useRef(false);
  const pendingRouteRef = useRef<{
    fromId: string;
    toId: string;
    startCoordinates?: GeographicCoordinates;
    keepPreviousRoute: boolean;
  } | null>(null);
  const originIdRef = useRef(originId);
  const destinationIdRef = useRef(destinationId);
  const isOpenRef = useRef(isOpen);
  originIdRef.current = originId;
  destinationIdRef.current = destinationId;
  isOpenRef.current = isOpen;

  useEffect(() => {
    const requestedDestination = locations.find(
      (location) =>
        location.id === initialDestinationId && location.id !== "Main-Gate"
    );
    const defaultDestination =
      locations.find((location) => location.id === "Block-32") ??
      locations.find((location) => location.id !== "Main-Gate") ??
      locations[0];
    if (requestedDestination) {
      setDestinationId(requestedDestination.id);
    } else if (defaultDestination) {
      setDestinationId(defaultDestination.id);
    }
  }, [initialDestinationId, locations]);

  useEffect(() => {
    if (!locations.some((location) => location.id === originId)) {
      const defaultOrigin =
        locations.find((location) => location.id === "Main-Gate") ??
        locations[0];
      if (defaultOrigin) setOriginId(defaultOrigin.id);
    }
    if (!locations.some((location) => location.id === destinationId)) {
      const defaultDestination =
        locations.find((location) => location.id === "Block-32") ??
        locations.find((location) => location.id !== "Main-Gate") ??
        locations[0];
      if (defaultDestination) setDestinationId(defaultDestination.id);
    }
  }, [destinationId, locations, originId]);

  const destLoc =
    locations.find((location) => location.id === destinationId) ??
    locations.find((location) => location.id === "Main-Gate") ??
    LOCATIONS[0];

  const fetchDirections = async (
    fromId = originId,
    toId = destinationId,
    startCoordinates?: GeographicCoordinates,
    keepPreviousRoute = false
  ) => {
    if (routeRequestInFlightRef.current) {
      pendingRouteRef.current = {
        fromId,
        toId,
        startCoordinates,
        keepPreviousRoute,
      };
      return;
    }
    if (fromId === toId && !startCoordinates) {
      setError("Please choose two different campus locations.");
      setDirections(null);
      return;
    }
    routeRequestInFlightRef.current = true;
    setIsLoading(true);
    setError(null);
    if (!keepPreviousRoute) setDirections(null);
    try {
      const originLocation = locations.find(
        (location) => location.id === fromId
      );
      const destinationLocation = locations.find(
        (location) => location.id === toId
      );
      const res = await fetch("/api/directions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          originId: fromId,
          destinationId: toId,
          ...(startCoordinates ? { originCoordinates: startCoordinates } : {}),
          ...(originLocation && destinationLocation
            ? {
                campusLocationCoordinates: {
                  origin: getApproximateCampusCoordinates(originLocation),
                  destination:
                    getApproximateCampusCoordinates(destinationLocation),
                  mainGate: mainGateCoordinates,
                },
              }
            : {}),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        if (isOpenRef.current) {
          setError(data.error || "Unable to fetch directions.");
        }
      } else {
        if (isOpenRef.current) setDirections(data);
      }
    } catch {
      if (isOpenRef.current) {
        setError("Network error while computing campus directions.");
      }
    } finally {
      routeRequestInFlightRef.current = false;
      const pendingRoute = pendingRouteRef.current;
      pendingRouteRef.current = null;
      if (pendingRoute) {
        void fetchDirections(
          pendingRoute.fromId,
          pendingRoute.toId,
          pendingRoute.startCoordinates,
          pendingRoute.keepPreviousRoute
        );
      } else {
        setIsLoading(false);
      }
    }
  };

  useEffect(() => {
    if (isOpen) {
      fetchDirections(originId, destinationId);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  useEffect(() => {
    if (isOpen || watchIdRef.current === null) return;

    navigator.geolocation.clearWatch(watchIdRef.current);
    watchIdRef.current = null;
    lastRoutedLocationRef.current = null;
    pendingRouteRef.current = null;
    setIsTracking(false);
    setCurrentLocation(null);
    setTrackingError(null);
    setDirections(null);
  }, [isOpen]);

  useEffect(
    () => () => {
      if (watchIdRef.current !== null) {
        navigator.geolocation.clearWatch(watchIdRef.current);
      }
    },
    []
  );

  const stopLocationTracking = (recalculateRoute: boolean) => {
    if (watchIdRef.current !== null) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }

    lastRoutedLocationRef.current = null;
    pendingRouteRef.current = null;
    setIsTracking(false);
    setCurrentLocation(null);
    setTrackingError(null);
    setDirections(null);

    if (recalculateRoute && isOpen) {
      void fetchDirections(originIdRef.current, destinationIdRef.current);
    }
  };

  const startLocationTracking = () => {
    if (!navigator.geolocation) {
      setTrackingError("Location tracking is not available in this browser.");
      return;
    }

    setTrackingError(null);
    lastRoutedLocationRef.current = null;
    setIsTracking(true);

    try {
      watchIdRef.current = navigator.geolocation.watchPosition(
        (position) => {
          const nextLocation = {
            latitude: position.coords.latitude,
            longitude: position.coords.longitude,
          };
          setCurrentLocation(nextLocation);
          setTrackingError(null);

          const lastRoutedLocation = lastRoutedLocationRef.current;
          if (
            lastRoutedLocation &&
            distanceBetweenCoordinates(lastRoutedLocation, nextLocation) <
              REROUTE_DISTANCE_METERS
          ) {
            return;
          }

          lastRoutedLocationRef.current = nextLocation;
          if (routeRequestInFlightRef.current) {
            pendingRouteRef.current = {
              fromId: originIdRef.current,
              toId: destinationIdRef.current,
              startCoordinates: nextLocation,
              keepPreviousRoute: true,
            };
            return;
          }

          void fetchDirections(
            originIdRef.current,
            destinationIdRef.current,
            nextLocation,
            true
          );
        },
        (locationError) => {
          if (watchIdRef.current !== null) {
            navigator.geolocation.clearWatch(watchIdRef.current);
            watchIdRef.current = null;
          }
          setIsTracking(false);
          setCurrentLocation(null);
          setTrackingError(
            locationError.code === 1
              ? "Location permission was denied. Allow location access in your browser to use live tracking."
              : "Could not read your location. Check your device location settings and try again."
          );
        },
        { enableHighAccuracy: true, maximumAge: 5000, timeout: 20000 }
      );
    } catch (locationError) {
      setIsTracking(false);
      setTrackingError(
        locationError instanceof Error
          ? locationError.message
          : "Could not start location tracking."
      );
    }
  };

  if (!isOpen) return null;

  const handleClose = () => {
    isOpenRef.current = false;
    pendingRouteRef.current = null;
    stopLocationTracking(false);
    setDirections(null);
    onClose();
  };

  const handleSwap = () => {
    const prevOrigin = originId;
    const prevDest = destinationId;
    setOriginId(prevDest);
    setDestinationId(prevOrigin);
    fetchDirections(prevDest, prevOrigin);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-slate-950/70 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="LPU walking directions and map"
    >
      <div className="bg-white w-full max-w-6xl max-h-[92vh] rounded-2xl shadow-2xl border border-slate-200 overflow-hidden flex flex-col">
        {/* Modal Header */}
        <div className="bg-slate-900 text-white px-5 py-4 flex items-center justify-between border-b border-slate-800 shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-blue-600/20 border border-blue-500/40 flex items-center justify-center">
              <Navigation className="w-4 h-4 text-blue-400" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-base sm:text-lg font-bold tracking-tight">
                  LPU Campus Navigator &amp; OpenStreetMap
                </h2>
                <span className="hidden sm:inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-lpu-orange text-white">
                  <Footprints className="w-3 h-3" />
                  OpenStreetMap
                </span>
              </div>
              <p className="text-xs text-slate-400">
                Routes stay within the mapped campus area. Live locations outside campus are routed
                through Main Gate.
              </p>
            </div>
          </div>
          <button
            onClick={handleClose}
            className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
            aria-label="Close Directions and Map"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body: 2-Column Responsive Grid */}
        <div className="flex-1 overflow-y-auto grid grid-cols-1 lg:grid-cols-12">
          {/* LEFT: Route Controls & Step-by-Step Guide */}
          <div className="lg:col-span-5 p-5 border-b lg:border-b-0 lg:border-r border-slate-200 bg-slate-50/60 flex flex-col gap-4">
            {/* Origin / Destination Selectors */}
            <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs space-y-3">
              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                  Starting Point
                </label>
                <select
                  value={isTracking ? CURRENT_LOCATION_ID : originId}
                  onChange={(e) => {
                    if (e.target.value === CURRENT_LOCATION_ID) return;
                    const nextOriginId = e.target.value;
                    if (isTracking) {
                      stopLocationTracking(false);
                      void fetchDirections(
                        nextOriginId,
                        destinationIdRef.current
                      );
                    }
                    setOriginId(nextOriginId);
                    setDirections(null);
                    setError(null);
                  }}
                  className="lpu-input py-2 text-xs sm:text-sm"
                >
                  {isTracking && (
                    <option value={CURRENT_LOCATION_ID} disabled>
                      Your live location (GPS)
                    </option>
                  )}
                  {locationGroups.map((group) => (
                    <optgroup key={group.label} label={group.label}>
                      {group.items.map((item) => (
                        <option key={item.id} value={item.id}>
                          {item.name} — {item.zone}
                        </option>
                      ))}
                    </optgroup>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() =>
                    isTracking
                      ? stopLocationTracking(true)
                      : startLocationTracking()
                  }
                  className={`mt-2 inline-flex items-center gap-2 rounded-lg border px-3 py-2 text-xs font-semibold transition-colors ${
                    isTracking
                      ? "border-red-200 bg-red-50 text-red-700 hover:bg-red-100"
                      : "border-blue-200 bg-blue-50 text-blue-700 hover:bg-blue-100"
                  }`}
                >
                  <MapPin className="h-3.5 w-3.5" />
                  {isTracking ? "Stop live tracking" : "Track my location"}
                </button>
                <p className="mt-1 text-[11px] leading-relaxed text-slate-500" aria-live="polite">
                  {isTracking
                    ? "Live tracking is on. The blue map dot follows you; the route refreshes after about 50 m. Your location is sent to the OpenStreetMap walking router."
                    : "Live location is off until you opt in. Your location is sent to the OpenStreetMap walking router only while tracking is active."}
                </p>
                {trackingError && (
                  <p className="mt-1 text-xs font-medium text-red-700" role="status">
                    {trackingError}
                  </p>
                )}
              </div>

              <div className="flex justify-center -my-1">
                <button
                  type="button"
                  onClick={handleSwap}
                  disabled={isTracking}
                  className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <ArrowRightLeft className="w-3.5 h-3.5" />
                  <span>{isTracking ? "Stop tracking to swap" : "Swap"}</span>
                </button>
              </div>

              <div>
                <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-1">
                  Destination
                </label>
                <select
                  value={destinationId}
                  onChange={(e) => {
                    const nextDestinationId = e.target.value;
                    setDestinationId(nextDestinationId);
                    setDirections(null);
                    setError(null);
                    if (isTracking && currentLocation) {
                      void fetchDirections(
                        originIdRef.current,
                        nextDestinationId,
                        currentLocation
                      );
                    }
                  }}
                  className="lpu-input py-2 text-xs sm:text-sm"
                >
                  {locationGroups.map((group) => (
                    <optgroup key={group.label} label={group.label}>
                      {group.items.map((item) => (
                        <option key={item.id} value={item.id}>
                          {item.name} — {item.zone}
                        </option>
                      ))}
                    </optgroup>
                  ))}
                </select>
              </div>

              <button
                type="button"
                onClick={() =>
                  fetchDirections(
                    originId,
                    destinationId,
                    isTracking ? currentLocation ?? undefined : undefined
                  )
                }
                disabled={isLoading}
                className="w-full lpu-btn-primary flex items-center justify-center gap-2 text-sm py-2.5 disabled:opacity-60"
              >
                {isLoading ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Calculating Route...</span>
                  </>
                ) : (
                  <>
                    <Navigation className="w-4 h-4" />
                    <span>Get Walking Directions</span>
                  </>
                )}
              </button>
            </div>

            {error && (
              <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700 font-medium">
                {error}
              </div>
            )}

            {/* Route Output */}
            {directions && (
              <div className="space-y-3">
                {/* Summary Stats */}
                <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-blue-50 text-blue-700 text-xs font-bold">
                        <Clock className="w-3.5 h-3.5" />
                        {directions.estimatedMinutes} min walk
                      </span>
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700 text-xs font-semibold">
                        <Footprints className="w-3.5 h-3.5" />~
                        {directions.distanceMeters} m
                      </span>
                    </div>
                    <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-green-100 text-green-800">
                      {directions.routeSource}
                    </span>
                  </div>

                  <p className="text-xs sm:text-sm text-slate-700 leading-relaxed">
                    {directions.summary}
                  </p>

                  {directions.landmarksOnWay.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5 pt-1">
                      <span className="text-[11px] font-semibold text-slate-500">
                        Streets &amp; paths:
                      </span>
                      {directions.landmarksOnWay.map((lm) => (
                        <span
                          key={lm}
                          className="px-2 py-0.5 rounded-md bg-amber-50 border border-amber-200/80 text-[11px] font-medium text-amber-900"
                        >
                          {lm}
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                {/* Step-by-Step List */}
                <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-3">
                    Step-by-Step Directions
                  </h3>
                  <ol className="space-y-3">
                    {directions.steps.map((step, idx) => (
                      <li key={idx} className="flex items-start gap-3">
                        <div className="w-6 h-6 rounded-full bg-orange-100 text-lpu-orange-dark text-xs font-bold flex items-center justify-center shrink-0 mt-0.5">
                          {idx + 1}
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="text-xs sm:text-sm text-slate-800 font-medium leading-snug">
                            {step.instruction}
                          </p>
                          <div className="flex items-center gap-2 mt-1 text-[11px] text-slate-500">
                            <span className="inline-flex items-center gap-1">
                              <MapPin className="w-3 h-3 text-lpu-orange" />
                              {step.landmark}
                            </span>
                            <span>•</span>
                            <span>{step.distanceHint}</span>
                          </div>
                        </div>
                      </li>
                    ))}
                  </ol>

                  <div className="mt-4 pt-3 border-t border-slate-100 flex items-start gap-2 text-xs text-slate-600 bg-blue-50/70 p-2.5 rounded-lg">
                    <Bus className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
                    <span>{directions.shuttleTip}</span>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* RIGHT: Interactive LPU Campus Map */}
          <div className="lg:col-span-7 p-5 flex flex-col gap-3 bg-white">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
                  <Compass className="w-4 h-4 text-lpu-orange" />
                  OpenStreetMap Walking Route
                </h3>
                <p className="text-xs text-slate-500">
                  The highlighted line follows mapped paths; the blue dot shows your live location when tracking
                </p>
              </div>
            </div>

            <div className="relative h-[420px] w-full shrink-0 overflow-hidden rounded-xl border border-slate-200 bg-slate-100 lg:h-[520px]">
              {directions && (
                <DirectionsRouteMap
                  origin={directions.origin}
                  destination={directions.destination}
                  originLabel={directions.originLabel}
                  originCoordinates={directions.originCoordinates}
                  destinationCoordinates={directions.destinationCoordinates}
                  routeGeometry={directions.routeGeometry}
                  currentLocation={currentLocation}
                />
              )}
              {directions && onSelectLandmarkOnTour && (
                <button
                  type="button"
                  onClick={() => {
                    onSelectLandmarkOnTour(destLoc);
                    handleClose();
                  }}
                  className="absolute bottom-3 right-3 z-[1000] inline-flex items-center gap-1 rounded-lg bg-slate-950/90 px-3 py-2 text-xs font-semibold text-white shadow-lg hover:bg-slate-800"
                >
                  <CheckCircle2 className="h-3.5 w-3.5 text-lpu-orange" />
                  <span>View {destLoc.id} in 360°</span>
                </button>
              )}
              {!directions && !error && !isLoading && (
                <div className="absolute inset-0 flex items-center justify-center p-6 text-center text-sm text-slate-500">
                  Choose a starting point and destination to show the walking route.
                </div>
              )}
            </div>
            <p className="text-[11px] leading-relaxed text-slate-500">
              Routes are constrained to the mapped campus area, with Main Gate as the only entry
              and exit. The campus boundary and building endpoints are approximated from the
              campus map and may not mark exact entrances. Some campus paths may not have street
              names in OpenStreetMap. Closing this panel stops location tracking. Map data ©
              OpenStreetMap contributors.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
