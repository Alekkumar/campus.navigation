"use client";

import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import {
  Check,
  Eye,
  Move,
  Navigation,
  Pencil,
  Plus,
  Trash2,
  X,
} from "lucide-react";
import type { CircleMarker, Map as LeafletMap } from "leaflet";
import type { GeographicCoordinates, LocationItem } from "@/lib/constants";
import {
  getApproximateCampusCoordinates,
  isWithinCampusBounds,
} from "@/lib/constants";

interface CampusSatelliteMapProps {
  landmark: LocationItem;
  locations: LocationItem[];
  openPopupRequest: number;
  isEditing: boolean;
  hasRemovedLandmarks: boolean;
  storageError: string | null;
  onSelectLandmark: (location: LocationItem) => void;
  onToggleEditing: () => void;
  onAddLandmark: (
    name: string,
    coordinates: GeographicCoordinates
  ) => boolean;
  onMoveLandmark: (
    location: LocationItem,
    coordinates: GeographicCoordinates
  ) => boolean;
  onRemoveLandmark: (location: LocationItem) => boolean;
  onRestoreRemovedLandmarks: () => boolean;
  onOpenLandmark: () => void;
  onGetDirections: () => void;
}

function fitCampusBounds(
  map: LeafletMap,
  locations: LocationItem[],
  animate: boolean
) {
  const bounds = locations.map((location) => {
    const coordinates = getApproximateCampusCoordinates(location);
    return [coordinates.latitude, coordinates.longitude] as [number, number];
  });

  map.fitBounds(bounds, {
    padding: [36, 36],
    maxZoom: 14,
    animate,
    duration: 0.5,
  });
}

function createMarkerPopup(location: LocationItem) {
  const content = document.createElement("div");
  const name = document.createElement("strong");
  const zone = document.createElement("p");
  const description = document.createElement("p");

  name.textContent = location.name;
  zone.textContent = location.zone;
  description.textContent = location.description;
  content.append(name, zone, description);

  return content;
}

function syncLocationMarkers(
  L: typeof import("leaflet"),
  map: LeafletMap,
  locations: LocationItem[],
  selectedId: string,
  markers: Record<string, CircleMarker>,
  onSelectLandmark: (location: LocationItem) => void
) {
  const locationIds = new Set(locations.map((location) => location.id));
  Object.entries(markers).forEach(([id, marker]) => {
    if (locationIds.has(id)) return;
    marker.remove();
    delete markers[id];
  });

  locations.forEach((location) => {
    const coordinates = getApproximateCampusCoordinates(location);
    const isSelected = location.id === selectedId;
    let marker = markers[location.id];

    if (!marker) {
      marker = L.circleMarker(
        [coordinates.latitude, coordinates.longitude],
        {
          color: "#ffffff",
          fillColor: isSelected ? "#f97316" : "#2563eb",
          fillOpacity: 0.95,
          radius: isSelected ? 10 : 7,
          weight: isSelected ? 3 : 2,
        }
      )
        .bindPopup(createMarkerPopup(location), {
          autoPan: true,
          maxWidth: 280,
        })
        .bindTooltip(location.name, {
          direction: "top",
          offset: [0, -7],
        })
        .on("click", (event) => {
          event.originalEvent.stopPropagation();
          onSelectLandmark(location);
        });
      marker.addTo(map);
      markers[location.id] = marker;
    } else {
      marker.setLatLng([coordinates.latitude, coordinates.longitude]);
      marker.setPopupContent(createMarkerPopup(location));
      marker.setTooltipContent(location.name);
    }

    marker.setStyle({
      color: "#ffffff",
      fillColor: isSelected ? "#f97316" : "#2563eb",
      fillOpacity: 0.95,
      radius: isSelected ? 10 : 7,
      weight: isSelected ? 3 : 2,
    });
  });
}

export default function CampusSatelliteMap({
  landmark,
  locations,
  openPopupRequest,
  isEditing,
  hasRemovedLandmarks,
  storageError,
  onSelectLandmark,
  onToggleEditing,
  onAddLandmark,
  onMoveLandmark,
  onRemoveLandmark,
  onRestoreRemovedLandmarks,
  onOpenLandmark,
  onGetDirections,
}: CampusSatelliteMapProps) {
  const mapElementRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<LeafletMap | null>(null);
  const leafletRef = useRef<typeof import("leaflet") | null>(null);
  const markersRef = useRef<Record<string, CircleMarker>>({});
  const locationsRef = useRef(locations);
  const onSelectLandmarkRef = useRef(onSelectLandmark);
  const onMoveLandmarkRef = useRef(onMoveLandmark);
  const currentLandmarkRef = useRef(landmark);
  const openPopupRequestRef = useRef(openPopupRequest);
  const isEditingRef = useRef(isEditing);
  const isMovingLandmarkRef = useRef(false);
  const [pendingCoordinates, setPendingCoordinates] =
    useState<GeographicCoordinates | null>(null);
  const [newLandmarkName, setNewLandmarkName] = useState("");
  const [formError, setFormError] = useState<string | null>(null);
  const [confirmingRemoval, setConfirmingRemoval] = useState(false);
  const [isMovingLandmark, setIsMovingLandmark] = useState(false);

  locationsRef.current = locations;
  onSelectLandmarkRef.current = onSelectLandmark;
  onMoveLandmarkRef.current = onMoveLandmark;
  currentLandmarkRef.current = landmark;
  openPopupRequestRef.current = openPopupRequest;
  isEditingRef.current = isEditing;

  useEffect(() => {
    let cancelled = false;
    let resizeObserver: ResizeObserver | null = null;
    let mapInstance: LeafletMap | null = null;

    import("leaflet").then((L) => {
      const element = mapElementRef.current;
      if (cancelled || !element) return;

      const center = getApproximateCampusCoordinates(currentLandmarkRef.current);
      const initializedMap = L.map(element, {
        center: [center.latitude, center.longitude],
        zoom: 15,
        maxZoom: 19,
      });
      mapInstance = initializedMap;
      mapRef.current = initializedMap;
      leafletRef.current = L;

      L.tileLayer(
        "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
        {
          attribution:
            'Imagery &copy; <a href="https://www.esri.com/">Esri</a>, Vantor, Earthstar Geographics, and the GIS User Community',
          maxZoom: 19,
        }
      ).addTo(initializedMap);

      syncLocationMarkers(
        L,
        initializedMap,
        locationsRef.current,
        currentLandmarkRef.current.id,
        markersRef.current,
        (location) => onSelectLandmarkRef.current(location)
      );
      fitCampusBounds(initializedMap, locationsRef.current, false);
      if (openPopupRequestRef.current > 0) {
        markersRef.current[currentLandmarkRef.current.id]?.openPopup();
      }

      initializedMap.on("click", (event) => {
        if (!isEditingRef.current) return;

        const coordinates = {
          latitude: event.latlng.lat,
          longitude: event.latlng.lng,
        };
        if (!isWithinCampusBounds(coordinates)) {
          setPendingCoordinates(null);
          setFormError("Choose a point inside the mapped campus area.");
          return;
        }

        if (isMovingLandmarkRef.current) {
          if (
            onMoveLandmarkRef.current(
              currentLandmarkRef.current,
              coordinates
            )
          ) {
            isMovingLandmarkRef.current = false;
            setIsMovingLandmark(false);
            setFormError(null);
          }
          return;
        }

        setPendingCoordinates(coordinates);
        setNewLandmarkName("");
        setFormError(null);
        setConfirmingRemoval(false);
      });

      let initialFitScheduled = false;
      resizeObserver = new ResizeObserver(() => {
        if (cancelled) return;
        initializedMap.invalidateSize();
        if (initialFitScheduled) return;

        initialFitScheduled = true;
        requestAnimationFrame(() => {
          if (!cancelled) {
            fitCampusBounds(initializedMap, locationsRef.current, false);
          }
        });
      });
      resizeObserver.observe(element);
    });

    return () => {
      cancelled = true;
      resizeObserver?.disconnect();
      mapInstance?.remove();
      mapRef.current = null;
      leafletRef.current = null;
      markersRef.current = {};
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    const leaflet = leafletRef.current;
    if (!map || !leaflet) return;

    syncLocationMarkers(
      leaflet,
      map,
      locations,
      landmark.id,
      markersRef.current,
      (location) => onSelectLandmarkRef.current(location)
    );
  }, [landmark.id, locations]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    const coordinates = getApproximateCampusCoordinates(landmark);
    map.flyTo(
      [coordinates.latitude, coordinates.longitude],
      map.getZoom(),
      { duration: 0.5 }
    );

  }, [landmark, openPopupRequest]);

  useEffect(() => {
    if (openPopupRequest === 0) return;
    markersRef.current[landmark.id]?.openPopup();
  }, [landmark.id, openPopupRequest]);

  useEffect(() => {
    if (isEditing) return;
    isMovingLandmarkRef.current = false;
    setIsMovingLandmark(false);
    setPendingCoordinates(null);
    setConfirmingRemoval(false);
    setFormError(null);
  }, [isEditing]);

  const handleShowAllLandmarks = () => {
    const map = mapRef.current;
    if (!map) return;
    fitCampusBounds(map, locationsRef.current, true);
  };

  const handleAddLandmark = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!pendingCoordinates) return;

    const name = newLandmarkName.trim();
    if (!name) {
      setFormError("Enter a name for this landmark.");
      return;
    }

    if (onAddLandmark(name, pendingCoordinates)) {
      setPendingCoordinates(null);
      setNewLandmarkName("");
      setFormError(null);
    }
  };

  const handleRemoveLandmark = () => {
    if (onRemoveLandmark(landmark)) {
      setConfirmingRemoval(false);
    }
  };

  const handleToggleMovingLandmark = () => {
    const shouldMove = !isMovingLandmark;
    isMovingLandmarkRef.current = shouldMove;
    setIsMovingLandmark(shouldMove);
    setPendingCoordinates(null);
    setFormError(null);
    setConfirmingRemoval(false);
  };

  return (
    <div className="relative z-0 isolate flex h-full w-full flex-col sm:flex-row">
      <div className="relative min-h-[260px] flex-1 bg-slate-800">
        <div
          ref={mapElementRef}
          className="absolute inset-0"
          aria-label={`Satellite imagery around ${landmark.name}; landmark pins are approximate`}
        />
        <button
          type="button"
          onClick={handleShowAllLandmarks}
          className="absolute left-16 top-2 z-[1100] rounded-md border border-slate-300/70 bg-white/95 px-2.5 py-1.5 text-xs font-semibold text-slate-800 shadow transition-colors hover:bg-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lpu-orange"
        >
          Show all landmarks
        </button>
        <button
          type="button"
          onClick={onToggleEditing}
          aria-pressed={isEditing}
          className={`absolute right-2 top-2 z-[1100] inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs font-semibold shadow focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-lpu-orange ${
            isEditing
              ? "border-orange-300 bg-lpu-orange text-white hover:bg-lpu-orange-dark"
              : "border-slate-300/70 bg-white/95 text-slate-800 hover:bg-white"
          }`}
        >
          <Pencil className="h-3.5 w-3.5" />
          {isEditing ? "Done editing" : "Edit landmarks"}
        </button>
        {isEditing && (
          <p className="absolute right-2 top-12 z-[1100] rounded-md bg-slate-950/85 px-2.5 py-1.5 text-[11px] text-white shadow">
            {isMovingLandmark
              ? `Click the map to place ${landmark.name}`
              : "Select a pin to move it, or click the map to add a landmark"}
          </p>
        )}
        <p className="pointer-events-none absolute bottom-4 left-4 z-[1100] max-w-[min(90%,32rem)] rounded-lg border border-white/20 bg-slate-950/85 px-3 py-2 text-[11px] leading-relaxed text-white shadow-lg">
          Satellite imagery · Landmark pins are approximate and are not verified building entrances.
        </p>
      </div>
      <section
        aria-live="polite"
        aria-label={`Selected landmark: ${landmark.name}`}
        className="max-h-44 shrink-0 overflow-y-auto border-t border-slate-700 bg-slate-950 p-4 text-white sm:max-h-none sm:w-72 sm:border-l sm:border-t-0"
      >
        {pendingCoordinates ? (
          <form onSubmit={handleAddLandmark}>
            <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-orange-300">
              Add landmark
            </p>
            <label
              htmlFor="new-landmark-name"
              className="mt-2 block text-xs font-medium text-slate-300"
            >
              Landmark name
            </label>
            <input
              id="new-landmark-name"
              value={newLandmarkName}
              onChange={(event) => setNewLandmarkName(event.target.value)}
              maxLength={80}
              autoFocus
              required
              className="mt-1 w-full rounded-lg border border-slate-600 bg-slate-900 px-3 py-2 text-sm text-white outline-none focus:border-orange-400 focus:ring-2 focus:ring-orange-400/30"
              placeholder="e.g. New academic block"
            />
            <p className="mt-1 text-[10px] text-slate-400">
              {pendingCoordinates.latitude.toFixed(5)},{" "}
              {pendingCoordinates.longitude.toFixed(5)}
            </p>
            {formError && (
              <p className="mt-2 text-xs text-red-300" role="alert">
                {formError}
              </p>
            )}
            {storageError && (
              <p className="mt-2 text-xs text-red-300" role="alert">
                {storageError}
              </p>
            )}
            <div className="mt-3 flex flex-wrap gap-2">
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 rounded-lg bg-lpu-orange px-3 py-2 text-xs font-semibold text-white hover:bg-lpu-orange-dark"
              >
                <Plus className="h-3.5 w-3.5" />
                Add landmark
              </button>
              <button
                type="button"
                onClick={() => {
                  setPendingCoordinates(null);
                  setFormError(null);
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-white/20 px-3 py-2 text-xs font-semibold text-white hover:bg-white/10"
              >
                <X className="h-3.5 w-3.5" />
                Cancel
              </button>
            </div>
          </form>
        ) : (
          <>
            <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-orange-300">
              Selected landmark
            </p>
            <h2 className="mt-1 text-base font-bold leading-snug">{landmark.name}</h2>
            <p className="mt-1 text-xs font-medium text-slate-300">{landmark.zone}</p>
            <p className="mt-2 text-xs leading-relaxed text-slate-300">
              {landmark.description}
            </p>
            {isEditing && (
              <p className="mt-2 text-[11px] text-slate-400">
                Changes are saved in this browser and update all map views.
              </p>
            )}
            {isEditing && (
              <button
                type="button"
                onClick={handleToggleMovingLandmark}
                className={`mt-3 inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-300 ${
                  isMovingLandmark
                    ? "border-orange-300 bg-lpu-orange text-white hover:bg-lpu-orange-dark"
                    : "border-white/20 text-white hover:bg-white/10"
                }`}
              >
                <Move className="h-3.5 w-3.5" />
                {isMovingLandmark ? "Cancel moving pin" : "Move selected pin"}
              </button>
            )}
            {isEditing && hasRemovedLandmarks && (
              <button
                type="button"
                onClick={onRestoreRemovedLandmarks}
                className="mt-2 inline-flex items-center gap-1.5 rounded-lg border border-white/20 px-3 py-2 text-xs font-semibold text-white hover:bg-white/10"
              >
                <Plus className="h-3.5 w-3.5" />
                Restore removed landmarks
              </button>
            )}
            {!pendingCoordinates && formError && (
              <p className="mt-2 text-xs text-red-300" role="alert">
                {formError}
              </p>
            )}
            {storageError && (
              <p className="mt-2 text-xs text-red-300" role="alert">
                {storageError}
              </p>
            )}
            <div className="mt-3 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={onOpenLandmark}
                className="inline-flex items-center gap-1.5 rounded-lg bg-lpu-orange px-3 py-2 text-xs font-semibold text-white transition-colors hover:bg-lpu-orange-dark focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-300"
              >
                <Eye className="h-3.5 w-3.5" />
                {landmark.photo ? "View photo" : "Open 360° view"}
              </button>
              {!landmark.id.startsWith("custom-") && (
                <button
                  type="button"
                  onClick={onGetDirections}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-white/20 px-3 py-2 text-xs font-semibold text-white transition-colors hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
                >
                  <Navigation className="h-3.5 w-3.5" />
                  Directions
                </button>
              )}
              {isEditing && landmark.id === "Main-Gate" && (
                <p className="w-full text-[11px] text-slate-400">
                  Main Gate is required for campus routes and cannot be removed.
                </p>
              )}
              {isEditing && landmark.id !== "Main-Gate" && (
                confirmingRemoval ? (
                  <div className="flex w-full items-center gap-2">
                    <span className="text-xs text-slate-300">Remove this pin?</span>
                    <button
                      type="button"
                      onClick={handleRemoveLandmark}
                      className="inline-flex items-center gap-1 rounded-lg bg-red-600 px-2.5 py-2 text-xs font-semibold text-white hover:bg-red-500"
                    >
                      <Check className="h-3.5 w-3.5" />
                      Confirm
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmingRemoval(false)}
                      className="inline-flex items-center gap-1 rounded-lg border border-white/20 px-2.5 py-2 text-xs font-semibold text-white hover:bg-white/10"
                    >
                      <X className="h-3.5 w-3.5" />
                      Keep
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmingRemoval(true)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-red-400/50 px-3 py-2 text-xs font-semibold text-red-200 hover:bg-red-500/10"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Remove landmark
                  </button>
                )
              )}
            </div>
          </>
        )}
      </section>
    </div>
  );
}
