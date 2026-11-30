"use client";

import React, { useState, useRef, useEffect, useMemo } from "react";
import {
  Globe,
  Info,
  MapPin,
  RefreshCw,
  Maximize2,
  Minimize2,
  Navigation,
  ChevronDown,
  X,
  Building2,
  Compass,
  Sparkles,
  Layers,
  ShieldCheck,
  Check,
  Map as MapIcon,
  Eye,
} from "lucide-react";
import LPUHeader from "@/components/layout/LPUHeader";
import Panorama360Viewer from "@/components/tour/Panorama360Viewer";
import CampusSatelliteMap from "@/components/tour/CampusSatelliteMap";
import LandmarkPhotoViewer from "@/components/tour/LandmarkPhotoViewer";
import DirectionsMapModal from "@/components/tour/DirectionsMapModal";
import {
  getApproximateCampusCoordinates,
  getLocationGroups,
  getNormalizedCampusPosition,
  isWithinCampusBounds,
  LOCATIONS,
  LocationItem,
  type GeographicCoordinates,
} from "@/lib/constants";

const TYPE_COLORS: Record<LocationItem["type"], { dot: string; label: string }> = {
  LANDMARK: { dot: "#F97316", label: "Key Landmarks" },
  CSE_ACADEMIC: { dot: "#2563EB", label: "Academic Blocks" },
  BOYS_HOSTEL: { dot: "#0D9488", label: "Boys Hostels" },
  GIRLS_HOSTEL: { dot: "#DB2777", label: "Girls Hostels" },
  MEDICAL: { dot: "#DC2626", label: "Medical" },
};

const LANDMARK_EDITS_STORAGE_KEY = "lpu-campus-landmark-edits-v1";
const HIDDEN_LOCATION_IDS = new Set([
  "Sports-Complex",
  "Robo-Park",
  "BH-4",
  "BH-5",
  "BH-6",
]);

interface StoredCustomLandmark {
  id: string;
  name: string;
  mapX: number;
  mapY: number;
}

interface StoredLandmarkPosition {
  id: string;
  mapX: number;
  mapY: number;
}

interface StoredLandmarkEdits {
  version: 1;
  removedIds: string[];
  customLandmarks: StoredCustomLandmark[];
  movedLandmarks: StoredLandmarkPosition[];
}

const EMPTY_LANDMARK_EDITS: StoredLandmarkEdits = {
  version: 1,
  removedIds: [],
  customLandmarks: [],
  movedLandmarks: [],
};

function isStoredCustomLandmark(value: unknown): value is StoredCustomLandmark {
  if (typeof value !== "object" || value === null) return false;
  const record = value as Record<string, unknown>;
  return (
    typeof record.id === "string" &&
    record.id.startsWith("custom-") &&
    typeof record.name === "string" &&
    record.name.trim().length > 0 &&
    typeof record.mapX === "number" &&
    Number.isFinite(record.mapX) &&
    record.mapX >= 0 &&
    record.mapX <= 100 &&
    typeof record.mapY === "number" &&
    Number.isFinite(record.mapY) &&
    record.mapY >= 0 &&
    record.mapY <= 100
  );
}

function isStoredLandmarkPosition(value: unknown): value is StoredLandmarkPosition {
  if (typeof value !== "object" || value === null) return false;
  const record = value as Record<string, unknown>;
  const knownIds = new Set(LOCATIONS.map((location) => location.id));
  return (
    typeof record.id === "string" &&
    knownIds.has(record.id) &&
    typeof record.mapX === "number" &&
    Number.isFinite(record.mapX) &&
    record.mapX >= 0 &&
    record.mapX <= 100 &&
    typeof record.mapY === "number" &&
    Number.isFinite(record.mapY) &&
    record.mapY >= 0 &&
    record.mapY <= 100
  );
}

function parseStoredLandmarkEdits(value: unknown): StoredLandmarkEdits {
  if (typeof value !== "object" || value === null) {
    throw new Error("Saved landmark edits have an unsupported format.");
  }
  const record = value as Record<string, unknown>;
  const knownIds = new Set(LOCATIONS.map((location) => location.id));
  if (
    record.version !== 1 ||
    !Array.isArray(record.removedIds) ||
    !Array.isArray(record.customLandmarks)
  ) {
    throw new Error("Saved landmark edits have an unsupported format.");
  }

  const removedIds = record.removedIds.filter(
    (id): id is string =>
      typeof id === "string" && knownIds.has(id)
  );
  const customLandmarks = record.customLandmarks.filter(isStoredCustomLandmark);
  const movedLandmarkCount = Array.isArray(record.movedLandmarks)
    ? record.movedLandmarks.length
    : 0;
  const movedLandmarks =
    record.movedLandmarks === undefined
      ? []
      : Array.isArray(record.movedLandmarks)
        ? record.movedLandmarks.filter(isStoredLandmarkPosition)
        : null;

  if (
    removedIds.length !== record.removedIds.length ||
    customLandmarks.length !== record.customLandmarks.length ||
    new Set(customLandmarks.map((location) => location.id)).size !==
      customLandmarks.length ||
    movedLandmarks === null ||
    movedLandmarks.length !== movedLandmarkCount ||
    new Set(movedLandmarks.map((location) => location.id)).size !==
      movedLandmarks.length
  ) {
    throw new Error("Saved landmark edits have an unsupported format.");
  }

  return { version: 1, removedIds, customLandmarks, movedLandmarks };
}

function createCustomLocation(location: StoredCustomLandmark): LocationItem {
  return {
    id: location.id,
    name: location.name,
    type: "LANDMARK",
    description: "Custom landmark saved in this browser.",
    zone: "Custom location",
    mapX: location.mapX,
    mapY: location.mapY,
    highlights: ["Custom landmark"],
    skyTop: "#0F172A",
    skyHorizon: "#475569",
    buildingPrimary: "#E2E8F0",
    buildingAccent: "#F97316",
    hotspots: [],
  };
}

function getVisibleLocations(edits: StoredLandmarkEdits): LocationItem[] {
  const removedIds = new Set(edits.removedIds);
  const movedPositions = new Map(
    edits.movedLandmarks.map(({ id, mapX, mapY }) => [id, { mapX, mapY }])
  );
  return [
    ...LOCATIONS.filter(
      (location) =>
        !HIDDEN_LOCATION_IDS.has(location.id) && !removedIds.has(location.id)
    ).map((location) => {
      const movedPosition = movedPositions.get(location.id);
      return {
        ...location,
        ...(movedPosition ?? {}),
        hotspots: location.hotspots.filter(
          (hotspot) =>
            !HIDDEN_LOCATION_IDS.has(hotspot.targetId) &&
            !removedIds.has(hotspot.targetId)
        ),
      };
    }),
    ...edits.customLandmarks.map(createCustomLocation),
  ];
}

export default function CampusTourClient() {
  const viewerContainerRef = useRef<HTMLDivElement>(null);
  const landmarksDropdownRef = useRef<HTMLDivElement>(null);

  const [selectedLandmark, setSelectedLandmark] = useState<LocationItem>(() => {
    const firstVisibleLocation = getVisibleLocations(EMPTY_LANDMARK_EDITS)[0];
    if (!firstVisibleLocation) {
      throw new Error("At least one visible campus location is required.");
    }
    return firstVisibleLocation;
  });
  const [landmarkEdits, setLandmarkEdits] =
    useState<StoredLandmarkEdits>(EMPTY_LANDMARK_EDITS);
  const [isLandmarkStorageReady, setIsLandmarkStorageReady] = useState(false);
  const [landmarkStorageError, setLandmarkStorageError] = useState<string | null>(
    null
  );
  const [isEditingLandmarks, setIsEditingLandmarks] = useState(false);
  const [isLandmarksOpen, setIsLandmarksOpen] = useState(false);
  const [landmarkSelectionRequest, setLandmarkSelectionRequest] = useState(0);
  const [showControlsHint, setShowControlsHint] = useState(true);
  const [showTipsPanel, setShowTipsPanel] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [isDirectionsOpen, setIsDirectionsOpen] = useState(false);
  const [resetCounter, setResetCounter] = useState(0);
  const [viewMode, setViewMode] = useState<
    "360" | "map" | "satellite" | "lpu360"
  >("satellite");
  const [hoveredPin, setHoveredPin] = useState<LocationItem | null>(null);

  const locations = useMemo(
    () => getVisibleLocations(landmarkEdits),
    [landmarkEdits]
  );
  const locationGroups = useMemo(
    () => getLocationGroups(locations),
    [locations]
  );
  const routeableLocations = useMemo(
    () => locations.filter((location) => !location.id.startsWith("custom-")),
    [locations]
  );
  const routeableLocationGroups = useMemo(
    () => getLocationGroups(routeableLocations),
    [routeableLocations]
  );
  const mainGateCoordinates = useMemo(() => {
    const mainGate = LOCATIONS.find((location) => location.id === "Main-Gate");
    if (!mainGate) {
      throw new Error("Main Gate is required as the campus routing anchor.");
    }
    const movedMainGate = landmarkEdits.movedLandmarks.find(
      (location) => location.id === mainGate.id
    );
    return getApproximateCampusCoordinates(
      movedMainGate ? { ...mainGate, ...movedMainGate } : mainGate
    );
  }, [landmarkEdits.movedLandmarks]);

  useEffect(() => {
    try {
      const savedEdits = window.localStorage.getItem(
        LANDMARK_EDITS_STORAGE_KEY
      );
      if (savedEdits) {
        const parsedEdits: unknown = JSON.parse(savedEdits);
        setLandmarkEdits(parseStoredLandmarkEdits(parsedEdits));
      }
    } catch (error) {
      setLandmarkStorageError(
        error instanceof Error
          ? `Could not load saved landmark edits: ${error.message}`
          : "Could not load saved landmark edits from this browser."
      );
    } finally {
      setIsLandmarkStorageReady(true);
    }
  }, []);

  useEffect(() => {
    const updatedSelection = locations.find(
      (location) => location.id === selectedLandmark.id
    );
    if (updatedSelection) {
      if (updatedSelection !== selectedLandmark) {
        setSelectedLandmark(updatedSelection);
      }
      return;
    }
    const fallbackLocation = locations[0];
    if (fallbackLocation) {
      setSelectedLandmark(fallbackLocation);
      setLandmarkSelectionRequest((request) => request + 1);
    }
  }, [locations, selectedLandmark.id]);

  const saveLandmarkEdits = (nextEdits: StoredLandmarkEdits): boolean => {
    if (!isLandmarkStorageReady) {
      setLandmarkStorageError("Landmark edits are still loading. Try again.");
      return false;
    }
    try {
      window.localStorage.setItem(
        LANDMARK_EDITS_STORAGE_KEY,
        JSON.stringify(nextEdits)
      );
      setLandmarkEdits(nextEdits);
      setLandmarkStorageError(null);
      return true;
    } catch (error) {
      setLandmarkStorageError(
        error instanceof Error
          ? `Could not save landmark edits: ${error.message}`
          : "Could not save landmark edits in this browser."
      );
      return false;
    }
  };

  const handleAddLandmark = (
    name: string,
    coordinates: GeographicCoordinates
  ): boolean => {
    if (!isWithinCampusBounds(coordinates)) {
      setLandmarkStorageError("Choose a point inside the mapped campus area.");
      return false;
    }
    const mapPosition = getNormalizedCampusPosition(coordinates);
    const customLandmark: StoredCustomLandmark = {
      id: `custom-${crypto.randomUUID()}`,
      name,
      mapX: mapPosition.mapX,
      mapY: mapPosition.mapY,
    };
    const nextEdits: StoredLandmarkEdits = {
      ...landmarkEdits,
      customLandmarks: [...landmarkEdits.customLandmarks, customLandmark],
    };
    if (!saveLandmarkEdits(nextEdits)) return false;

    const addedLocation = createCustomLocation(customLandmark);
    setSelectedLandmark(addedLocation);
    setLandmarkSelectionRequest((request) => request + 1);
    return true;
  };

  const handleMoveLandmark = (
    location: LocationItem,
    coordinates: GeographicCoordinates
  ): boolean => {
    if (!isWithinCampusBounds(coordinates)) {
      setLandmarkStorageError("Choose a point inside the mapped campus area.");
      return false;
    }

    const mapPosition = getNormalizedCampusPosition(coordinates);
    const nextEdits: StoredLandmarkEdits = location.id.startsWith("custom-")
      ? {
          ...landmarkEdits,
          customLandmarks: landmarkEdits.customLandmarks.map((customLandmark) =>
            customLandmark.id === location.id
              ? { ...customLandmark, ...mapPosition }
              : customLandmark
          ),
        }
      : {
          ...landmarkEdits,
          movedLandmarks: [
            ...landmarkEdits.movedLandmarks.filter(
              (movedLandmark) => movedLandmark.id !== location.id
            ),
            { id: location.id, ...mapPosition },
          ],
        };
    return saveLandmarkEdits(nextEdits);
  };

  const handleRemoveLandmark = (location: LocationItem): boolean => {
    const isCustomLandmark = location.id.startsWith("custom-");
    const nextEdits: StoredLandmarkEdits = isCustomLandmark
      ? {
          ...landmarkEdits,
          customLandmarks: landmarkEdits.customLandmarks.filter(
            (customLandmark) => customLandmark.id !== location.id
          ),
        }
      : {
          ...landmarkEdits,
          removedIds: landmarkEdits.removedIds.includes(location.id)
            ? landmarkEdits.removedIds
            : [...landmarkEdits.removedIds, location.id],
        };
    if (!saveLandmarkEdits(nextEdits)) return false;

    const remainingLocations = getVisibleLocations(nextEdits);
    if (selectedLandmark.id === location.id && remainingLocations[0]) {
      setSelectedLandmark(remainingLocations[0]);
      setLandmarkSelectionRequest((request) => request + 1);
    }
    setHoveredPin(null);
    return true;
  };

  const handleRestoreRemovedLandmarks = (): boolean => {
    if (landmarkEdits.removedIds.length === 0) return true;
    return saveLandmarkEdits({
      ...landmarkEdits,
      removedIds: [],
    });
  };

  // Close landmarks dropdown on outside click
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (
        landmarksDropdownRef.current &&
        !landmarksDropdownRef.current.contains(event.target as Node)
      ) {
        setIsLandmarksOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  // Sync fullscreen state with browser
  useEffect(() => {
    const handleFsChange = () => {
      setIsFullscreen(Boolean(document.fullscreenElement));
    };
    document.addEventListener("fullscreenchange", handleFsChange);
    return () => document.removeEventListener("fullscreenchange", handleFsChange);
  }, []);

  const handleToggleFullscreen = async () => {
    if (!viewerContainerRef.current) return;
    try {
      if (!document.fullscreenElement) {
        await viewerContainerRef.current.requestFullscreen();
      } else {
        await document.exitFullscreen();
      }
    } catch (err) {
      console.warn("Fullscreen toggle unavailable:", err);
    }
  };

  const handleRefreshTour = () => {
    setResetCounter((prev) => prev + 1);
  };

  const handleSelectLandmark = (loc: LocationItem) => {
    setSelectedLandmark(loc);
    setIsLandmarksOpen(false);
    setLandmarkSelectionRequest((request) => request + 1);
    setViewMode("satellite");
  };

  const handleHotspotNavigate = (targetId: string) => {
    const nextLoc = locations.find((l) => l.id === targetId);
    if (nextLoc) {
      setSelectedLandmark(nextLoc);
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-lpu-blue-light">
      <LPUHeader />

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-5">
        {/* 1. CAMPUS TOUR HERO */}
        <section className="relative isolate overflow-hidden rounded-3xl border border-slate-800 bg-gradient-to-br from-slate-950 via-blue-950 to-slate-900 text-white shadow-xl">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -right-20 -top-24 h-80 w-80 rounded-full bg-lpu-orange/15 blur-3xl"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -bottom-36 left-1/3 h-72 w-72 rounded-full bg-blue-500/15 blur-3xl"
          />

          <div className="relative grid gap-8 p-6 sm:p-8 lg:grid-cols-[minmax(0,1.35fr)_minmax(280px,0.65fr)] lg:items-center lg:p-10">
            <div>
              <div className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3 py-1.5 text-[11px] font-semibold uppercase tracking-[0.16em] text-orange-100">
                <Globe className="h-3.5 w-3.5 text-lpu-orange" />
                Lovely Professional University · Phagwara
              </div>

              <h1 className="mt-5 max-w-3xl text-3xl font-extrabold leading-tight tracking-tight sm:text-4xl lg:text-5xl">
                Discover LPU,{" "}
                <span className="text-orange-400">one landmark at a time.</span>
              </h1>
              <p className="mt-4 max-w-2xl text-sm leading-relaxed text-slate-300 sm:text-base">
                Explore satellite imagery, browse the campus schematic, view real landmark photos
                where available, and plan walking routes between locations.
              </p>

              <div className="mt-6 flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setViewMode("satellite");
                    viewerContainerRef.current?.scrollIntoView({ block: "start" });
                  }}
                  className="inline-flex items-center gap-2 rounded-xl bg-lpu-orange px-4 py-2.5 text-sm font-bold text-white shadow-lg shadow-orange-950/20 hover:bg-lpu-orange-dark focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-300 focus-visible:ring-offset-2 focus-visible:ring-offset-slate-950"
                >
                  <Compass className="h-4 w-4" />
                  Explore the campus
                </button>
                <button
                  type="button"
                  onClick={() => setIsDirectionsOpen(true)}
                  className="inline-flex items-center gap-2 rounded-xl border border-white/20 bg-white/10 px-4 py-2.5 text-sm font-semibold text-white hover:bg-white/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-slate-950"
                >
                  <Navigation className="h-4 w-4" />
                  Plan a walk
                </button>
              </div>

              <div className="mt-6 flex flex-wrap gap-x-5 gap-y-2 text-xs font-medium text-slate-300">
                <span className="inline-flex items-center gap-1.5">
                  <Eye className="h-3.5 w-3.5 text-orange-300" />
                  Real satellite imagery
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <MapIcon className="h-3.5 w-3.5 text-blue-300" />
                  Interactive campus map
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Navigation className="h-3.5 w-3.5 text-emerald-300" />
                  OpenStreetMap routes
                </span>
              </div>
            </div>

            <div className="relative overflow-hidden rounded-2xl border border-white/15 bg-slate-950/35 p-5 shadow-inner sm:p-6">
              <div className="flex items-center gap-3">
                <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-lpu-orange/15 text-orange-300">
                  <MapPin className="h-5 w-5" />
                </div>
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-[0.16em] text-slate-400">
                    Featured destination
                  </p>
                  <p className="mt-1 text-xs font-medium text-orange-200">
                    {selectedLandmark.zone}
                  </p>
                </div>
              </div>

              <h2 className="mt-6 text-2xl font-bold leading-snug">{selectedLandmark.name}</h2>
              <p className="mt-2 text-sm leading-relaxed text-slate-300">
                {selectedLandmark.highlights.slice(0, 2).join(" · ")}
              </p>

              <div className="mt-6 flex items-end justify-between gap-4 border-t border-white/10 pt-4">
                <div>
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                    Places to explore
                  </p>
                  <p className="mt-1 text-sm font-bold text-white">
                    {locations.length} campus stops
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setIsLandmarksOpen(true);
                    viewerContainerRef.current?.scrollIntoView({ block: "start" });
                  }}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 px-3 py-2 text-xs font-semibold text-white hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
                >
                  Browse landmarks
                  <ChevronDown className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          </div>

          <div className="relative grid grid-cols-1 gap-4 border-t border-white/10 bg-slate-950/35 px-6 py-4 sm:grid-cols-3 sm:gap-6 sm:px-8 lg:px-10">
            <div className="flex items-center gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white/10">
                <Layers className="h-4 w-4 text-lpu-orange" />
              </div>
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                  Campus scale
                </p>
                <p className="text-sm font-bold text-white">600+ acres</p>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white/10">
                <Building2 className="h-4 w-4 text-amber-300" />
              </div>
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                  Residential communities
                </p>
                <p className="text-sm font-bold text-white">14 hostel blocks</p>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white/10">
                <ShieldCheck className="h-4 w-4 text-emerald-300" />
              </div>
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                  Getting around
                </p>
                <p className="text-sm font-bold text-white">Mapped walking routes</p>
              </div>
            </div>
          </div>
        </section>

        {/* 3. INTERACTIVE VIEWER CONTAINER */}
        <section
          ref={viewerContainerRef}
          className={`bg-white rounded-2xl border border-slate-200 shadow-md overflow-hidden flex flex-col ${
            isFullscreen ? "fixed inset-0 z-50 rounded-none" : ""
          }`}
        >
          {/* VIEWER TOOLBAR */}
          <div className="bg-slate-950 text-white px-4 py-3 flex flex-wrap items-center justify-between gap-3 border-b border-slate-800">
            {/* Left Dark Pill */}
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-slate-800/90 border border-slate-700 text-xs font-semibold text-slate-100">
              <Globe className="w-3.5 h-3.5 text-lpu-orange" />
              <span>LPU Campus Tour &amp; Location Finder</span>
            </div>

            {/* Right Controls */}
            <div className="flex flex-wrap items-center gap-2">
              {/* Tips Toggle */}
              <button
                type="button"
                onClick={() => {
                  setShowTipsPanel((prev) => !prev);
                  if (!showControlsHint) setShowControlsHint(true);
                }}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                  showTipsPanel
                    ? "bg-amber-500/20 border-amber-400/50 text-amber-300"
                    : "bg-slate-800 border-slate-700 text-slate-200 hover:bg-slate-700"
                }`}
              >
                <Info className="w-3.5 h-3.5" />
                <span>Tips</span>
              </button>

              {/* Landmarks Dropdown */}
              <div className="relative" ref={landmarksDropdownRef}>
                <button
                  type="button"
                  onClick={() => setIsLandmarksOpen((prev) => !prev)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-slate-800 border border-slate-700 text-slate-200 hover:bg-slate-700 transition-colors"
                >
                  <MapPin className="w-3.5 h-3.5 text-lpu-orange" />
                  <span>Landmarks</span>
                  <ChevronDown
                    className={`w-3.5 h-3.5 transition-transform ${
                      isLandmarksOpen ? "rotate-180" : ""
                    }`}
                  />
                </button>

                {isLandmarksOpen && (
                    <div className="absolute right-0 mt-2 w-72 sm:w-80 max-h-96 overflow-y-auto bg-white text-slate-900 rounded-xl shadow-2xl border border-slate-200 z-40 p-2">
                      <div className="px-2.5 py-1.5 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                        Explore Campus Landmarks
                      </div>
                      {locationGroups.map((group) => (
                        <div key={group.label} className="mb-2 last:mb-0">
                          <div className="px-2.5 py-1 text-[11px] font-bold text-lpu-orange-dark bg-orange-50/70 rounded-md">
                            {group.label}
                          </div>
                          <div className="mt-1 space-y-0.5">
                            {group.items.map((item) => {
                              const isSelected = selectedLandmark.id === item.id;
                              return (
                                <button
                                  key={item.id}
                                  type="button"
                                  onClick={() => handleSelectLandmark(item)}
                                  className={`w-full text-left px-2.5 py-1.5 rounded-lg text-xs flex items-center justify-between transition-colors ${
                                    isSelected
                                      ? "bg-orange-100/80 text-lpu-orange-dark font-semibold"
                                      : "hover:bg-slate-100 text-slate-700"
                                  }`}
                                >
                                  <div className="min-w-0 pr-2">
                                    <div className="truncate">{item.name}</div>
                                    <div className="text-[10px] text-slate-400 truncate">
                                      {item.zone}
                                    </div>
                                  </div>
                                  {isSelected && (
                                    <Check className="w-3.5 h-3.5 text-lpu-orange shrink-0" />
                                  )}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
              </div>

              {viewMode === "360" && !selectedLandmark.photo && (
                <button
                  type="button"
                  onClick={handleRefreshTour}
                  title="Reset 360° Camera Angle & Zoom"
                  className="p-1.5 rounded-lg bg-slate-800 border border-slate-700 text-slate-200 hover:bg-slate-700 transition-colors"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                </button>
              )}

              {/* Fullscreen Toggle */}
              <button
                type="button"
                onClick={handleToggleFullscreen}
                title={isFullscreen ? "Exit Fullscreen" : "Fullscreen"}
                className="p-1.5 rounded-lg bg-slate-800 border border-slate-700 text-slate-200 hover:bg-slate-700 transition-colors"
              >
                {isFullscreen ? (
                  <Minimize2 className="w-3.5 h-3.5" />
                ) : (
                  <Maximize2 className="w-3.5 h-3.5" />
                )}
              </button>

              {/* Blue Directions & Map Button */}
              <button
                type="button"
                onClick={() => setIsDirectionsOpen(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-blue-600 hover:bg-blue-700 text-white shadow-xs transition-colors"
              >
                <Navigation className="w-3.5 h-3.5" />
                <span>Directions &amp; Map</span>
              </button>

              <div className="flex flex-wrap items-center gap-1 rounded-xl border border-slate-700 bg-slate-800 p-1">
                <button
                  type="button"
                  aria-pressed={viewMode === "satellite"}
                  onClick={() => setViewMode("satellite")}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                    viewMode === "satellite"
                      ? "bg-lpu-orange text-white"
                      : "text-slate-200 hover:bg-slate-700"
                  }`}
                >
                  <Layers className="h-3.5 w-3.5" />
                  <span>Satellite</span>
                </button>
                <button
                  type="button"
                  aria-pressed={viewMode === "map"}
                  onClick={() => setViewMode("map")}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                    viewMode === "map"
                      ? "bg-lpu-orange text-white"
                      : "text-slate-200 hover:bg-slate-700"
                  }`}
                >
                  <MapIcon className="h-3.5 w-3.5" />
                  <span>Campus Map</span>
                </button>
                <button
                  type="button"
                  aria-pressed={viewMode === "360"}
                  onClick={() => setViewMode("360")}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                    viewMode === "360"
                      ? "bg-lpu-orange text-white"
                      : "text-slate-200 hover:bg-slate-700"
                  }`}
                >
                  <Eye className="h-3.5 w-3.5" />
                  <span>{selectedLandmark.photo ? "Landmark Photo" : "360° Illustration"}</span>
                </button>
                <button
                  type="button"
                  aria-pressed={viewMode === "lpu360"}
                  onClick={() => setViewMode("lpu360")}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors ${
                    viewMode === "lpu360"
                      ? "bg-lpu-orange text-white"
                      : "text-slate-200 hover:bg-slate-700"
                  }`}
                >
                  <Globe className="h-3.5 w-3.5" />
                  <span>LPU 360° View</span>
                </button>
              </div>
            </div>
          </div>

          {/* CONTROLS HINT STRIP */}
          {showControlsHint && viewMode === "360" && !selectedLandmark.photo && (
            <div className="bg-slate-900/95 text-slate-300 px-4 py-2 border-b border-slate-800 flex items-center justify-between gap-3 text-[11px] sm:text-xs">
                <div className="flex items-center gap-2">
                  <Compass className="w-3.5 h-3.5 text-lpu-orange shrink-0" />
                  <span>
                    Drag to rotate the illustrative 360° view • Scroll / Pinch to zoom in/out • Click
                    arrows/hotspots to step into buildings
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setShowControlsHint(false)}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white text-[11px] font-medium shrink-0 transition-colors"
                >
                  <span>Dismiss</span>
                  <X className="w-3 h-3" />
                </button>
            </div>
          )}

          {/* OPTIONAL EXPANDABLE TIPS PANEL */}
          {showTipsPanel && (
            <div className="bg-amber-50 border-b border-amber-200 px-4 py-3 text-xs text-amber-950 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-lpu-orange shrink-0" />
                  <span>
                    <strong>Navigation Tips:</strong>{" "}
                    {viewMode === "satellite"
                      ? "Zoom and pan the satellite map; campus pins are approximate."
                      : viewMode === "map"
                        ? "Click a schematic pin to view the location or open walking directions."
                        : viewMode === "lpu360"
                          ? "Launch the LPU 360° campus tour in a new tab."
                          : selectedLandmark.photo
                            ? selectedLandmark.photo.caption
                            : "Drag the illustrative 360° view to look around or click orange hotspots."}{" "}
                    Switch to <strong>Satellite</strong>, <strong>Campus Map</strong>, or{" "}
                    <strong>Directions &amp; Map</strong>, or <strong>LPU 360° View</strong> to
                    explore the campus.
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setShowTipsPanel(false)}
                  className="text-amber-800 hover:text-amber-950 font-semibold underline"
                >
                  Hide Tips
                </button>
            </div>
          )}

          {/* SATELLITE MAP, LANDMARK VIEW, OR INLINE CAMPUS MAP */}
          <div
            className={`relative w-full bg-slate-950 ${
              isFullscreen ? "flex-1" : "h-[460px] sm:h-[540px] lg:h-[600px]"
            }`}
          >
            {viewMode === "lpu360" ? (
              <div className="flex h-full w-full items-center justify-center bg-slate-950 px-5 py-8">
                <div className="flex max-w-lg flex-col items-center rounded-2xl border border-slate-700 bg-slate-900 p-6 text-center shadow-xl sm:p-8">
                  <Globe className="h-10 w-10 text-lpu-orange" />
                  <h2 className="mt-4 text-xl font-bold text-white">
                    Explore LPU in 360°
                  </h2>
                  <p className="mt-2 text-sm leading-relaxed text-slate-300">
                    Open the interactive campus tour in a new tab to use its full-screen and
                    panorama controls.
                  </p>
                  <a
                    href="https://iviewd.com/lpu2/"
                    target="_blank"
                    rel="noreferrer"
                    className="mt-5 inline-flex items-center gap-2 rounded-xl bg-lpu-orange px-5 py-3 text-sm font-bold text-white transition-colors hover:bg-lpu-orange-dark focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-orange-300 focus-visible:ring-offset-2 focus-visible:ring-offset-slate-900"
                  >
                    <Globe className="h-4 w-4" />
                    Open LPU 360° Tour
                  </a>
                  <p className="mt-3 text-xs text-slate-400">
                    Tour hosted by iviewd.com
                  </p>
                </div>
              </div>
            ) : viewMode === "satellite" ? (
              <CampusSatelliteMap
                landmark={selectedLandmark}
                locations={locations}
                openPopupRequest={landmarkSelectionRequest}
                isEditing={isEditingLandmarks}
                hasRemovedLandmarks={landmarkEdits.removedIds.length > 0}
                storageError={landmarkStorageError}
                onSelectLandmark={handleSelectLandmark}
                onToggleEditing={() =>
                  setIsEditingLandmarks((editing) => !editing)
                }
                onAddLandmark={handleAddLandmark}
                onMoveLandmark={handleMoveLandmark}
                onRemoveLandmark={handleRemoveLandmark}
                onRestoreRemovedLandmarks={handleRestoreRemovedLandmarks}
                onOpenLandmark={() => setViewMode("360")}
                onGetDirections={() => setIsDirectionsOpen(true)}
              />
            ) : viewMode === "360" ? (
              selectedLandmark.photo ? (
                <LandmarkPhotoViewer photo={selectedLandmark.photo} />
              ) : (
              <Panorama360Viewer
                landmark={selectedLandmark}
                onSelectLandmark={handleHotspotNavigate}
                resetSignal={resetCounter}
              />
              )
            ) : (
              /* INLINE INTERACTIVE CAMPUS MAP VIEW */
              <div className="w-full h-full flex flex-col bg-slate-900 p-4 sm:p-6 overflow-hidden">
                <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
                  <div>
                    <h2 className="text-sm sm:text-base font-bold text-white flex items-center gap-2">
                      <MapIcon className="w-4 h-4 text-lpu-orange" />
                      Interactive LPU Campus Map (600+ Acres)
                    </h2>
                    <p className="text-xs text-slate-400">
                      Click a campus pin to locate it on satellite imagery or get OpenStreetMap
                      walking directions. Building positions are approximate.
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-3">
                    {Object.entries(TYPE_COLORS).map(([type, info]) => (
                      <div key={type} className="flex items-center gap-1.5 text-[11px] text-slate-300">
                        <span
                          className="w-2.5 h-2.5 rounded-full inline-block"
                          style={{ backgroundColor: info.dot }}
                        />
                        <span>{info.label}</span>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="relative flex-1 bg-slate-950 rounded-xl border border-slate-800 overflow-hidden">
                  <svg
                    viewBox="0 0 100 100"
                    className="w-full h-full select-none"
                    preserveAspectRatio="xMidYMid meet"
                  >
                    <defs>
                      <pattern
                        id="inline-campus-grid"
                        width="10"
                        height="10"
                        patternUnits="userSpaceOnUse"
                      >
                        <path
                          d="M 10 0 L 0 0 0 10"
                          fill="none"
                          stroke="rgba(148,163,184,0.12)"
                          strokeWidth="0.3"
                        />
                      </pattern>
                    </defs>

                    <rect width="100" height="100" fill="url(#inline-campus-grid)" />

                    {/* Zone Regions */}
                    <rect
                      x="43"
                      y="67"
                      width="24"
                      height="20"
                      rx="3"
                      fill="rgba(13, 148, 136, 0.08)"
                      stroke="rgba(13, 148, 136, 0.25)"
                      strokeWidth="0.3"
                    />
                    <text x="45" y="70" fontSize="2.2" fill="#5EEAD4" fontWeight="600">
                      BOYS HOSTELS (BH 1–8)
                    </text>

                    <rect
                      x="73"
                      y="7"
                      width="20"
                      height="22"
                      rx="3"
                      fill="rgba(219, 39, 119, 0.08)"
                      stroke="rgba(219, 39, 119, 0.25)"
                      strokeWidth="0.3"
                    />
                    <text x="75" y="10" fontSize="2.2" fill="#F472B6" fontWeight="600">
                      GIRLS HOSTELS (GH 1–6)
                    </text>

                    <rect
                      x="28"
                      y="25"
                      width="43"
                      height="34"
                      rx="3"
                      fill="rgba(37, 99, 235, 0.09)"
                      stroke="rgba(59, 130, 246, 0.28)"
                      strokeWidth="0.3"
                    />
                    <text x="31" y="29" fontSize="2.2" fill="#93C5FD" fontWeight="600">
                      ACADEMIC &amp; CSE CORE
                    </text>

                    {/* Spine Roads */}
                    <path
                      d="M 55 96 L 55 82 L 52 69 L 53 58 L 50 46 L 51 35 L 60 26 L 74 20 L 81 10"
                      fill="none"
                      stroke="rgba(255,255,255,0.12)"
                      strokeWidth="1.1"
                      strokeLinecap="round"
                    />
                    <path
                      d="M 52 80 L 46 77 L 40 77 L 30 81 L 18 82"
                      fill="none"
                      stroke="rgba(255,255,255,0.1)"
                      strokeWidth="0.9"
                      strokeLinecap="round"
                    />
                    <path
                      d="M 25 46 L 40 44 L 53 46 L 69 47"
                      fill="none"
                      stroke="rgba(255,255,255,0.1)"
                      strokeWidth="0.9"
                      strokeLinecap="round"
                    />
                    <text
                      x="48"
                      y="53"
                      textAnchor="middle"
                      fontSize="1.8"
                      fill="#CBD5E1"
                    >
                      LPU OPEN AUDI RD
                    </text>

                    {/* Pins */}
                    {locations.map((loc) => {
                      const isActive = loc.id === selectedLandmark.id;
                      const color = TYPE_COLORS[loc.type].dot;
                      return (
                        <g
                          key={loc.id}
                          className="cursor-pointer"
                          onMouseEnter={() => setHoveredPin(loc)}
                          onMouseLeave={() => setHoveredPin(null)}
                          onClick={() => handleSelectLandmark(loc)}
                        >
                          {isActive && (
                            <circle
                              cx={loc.mapX}
                              cy={loc.mapY}
                              r="3.8"
                              fill="#F97316"
                              opacity="0.3"
                            />
                          )}
                          <circle
                            cx={loc.mapX}
                            cy={loc.mapY}
                            r={isActive ? "2.1" : "1.5"}
                            fill={isActive ? "#F97316" : color}
                            stroke="#FFFFFF"
                            strokeWidth={isActive ? "0.6" : "0.35"}
                          />
                          <text
                            x={loc.mapX}
                            y={loc.mapY - 2.4}
                            textAnchor="middle"
                            fontSize={isActive ? "2.4" : "1.9"}
                            fontWeight={isActive ? "700" : "500"}
                            fill={isActive ? "#FFFFFF" : "#CBD5E1"}
                          >
                            {loc.id}
                          </text>
                        </g>
                      );
                    })}
                  </svg>

                  {/* Bottom Action Bar inside Inline Map */}
                  <div className="absolute bottom-3 left-3 right-3 flex flex-wrap items-center justify-between gap-2 bg-slate-950/90 backdrop-blur-md border border-slate-700 rounded-xl px-4 py-2.5 text-xs text-slate-200">
                    <div className="flex items-center gap-2 min-w-0">
                      <MapPin className="w-4 h-4 text-lpu-orange shrink-0" />
                      <span className="font-bold text-white truncate">
                        {(hoveredPin || selectedLandmark).name}
                      </span>
                      <span className="text-slate-400 hidden md:inline truncate">
                        — {(hoveredPin || selectedLandmark).description}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => setViewMode("360")}
                        className="px-3 py-1.5 rounded-lg bg-lpu-orange hover:bg-lpu-orange-dark text-white font-semibold text-xs transition-colors"
                      >
                        View landmark
                      </button>
                      <button
                        type="button"
                        onClick={() => setIsDirectionsOpen(true)}
                        className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs transition-colors"
                      >
                        Get Walking Directions
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        </section>

        {/* 4. BOTTOM QUICK-ACCESS CARDS (3 CLEAN CARDS) */}
        <section className="grid grid-cols-1 md:grid-cols-3 gap-4 pb-6">
          {/* Card 1: Hostel & Block Locator */}
          <button
            type="button"
            onClick={() => {
              setIsLandmarksOpen(true);
              viewerContainerRef.current?.scrollIntoView({ block: "start" });
            }}
            className="rounded-xl border border-slate-200 bg-white p-5 text-left shadow-sm group hover:border-lpu-orange/60"
          >
            <div className="flex items-start gap-3.5">
              <div className="w-10 h-10 rounded-xl bg-orange-100 text-lpu-orange flex items-center justify-center shrink-0">
                <Building2 className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900 group-hover:text-lpu-orange">
                  Hostel &amp; Block Locator
                </h3>
                <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                  Browse hostels, academic blocks, and campus facilities on satellite imagery; building
                  pins are approximate, with landmark photos available where licensed sources exist.
                </p>
              </div>
            </div>
          </button>

          {/* Card 2: Campus Navigation */}
          <button
            type="button"
            onClick={() => {
              setViewMode("map");
              viewerContainerRef.current?.scrollIntoView({ block: "start" });
            }}
            className="rounded-xl border border-slate-200 bg-white p-5 text-left shadow-sm group hover:border-blue-400/70"
          >
            <div className="flex items-start gap-3.5">
              <div className="w-10 h-10 rounded-xl bg-blue-100 text-blue-600 flex items-center justify-center shrink-0">
                <Compass className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900 group-hover:text-blue-600">
                  Campus Navigation
                </h3>
                <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                  Explore the 600-acre interactive campus schematic with clickable building pins and
                  zones.
                </p>
              </div>
            </div>
          </button>

          {/* Card 3: Walking Route Guide */}
          <button
            type="button"
            onClick={() => setIsDirectionsOpen(true)}
            className="rounded-xl border border-slate-200 bg-white p-5 text-left shadow-sm group hover:border-emerald-400/70"
          >
            <div className="flex items-start gap-3.5">
              <div className="w-10 h-10 rounded-xl bg-emerald-100 text-emerald-600 flex items-center justify-center shrink-0">
                <Sparkles className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900 group-hover:text-emerald-600">
                  OpenStreetMap Route Guide
                </h3>
                <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                  Get street-by-street walking directions, mapped paths, and route distance.
                </p>
              </div>
            </div>
          </button>
        </section>
      </main>

      {/* Walking Directions & Interactive Map Modal */}
      <DirectionsMapModal
        isOpen={isDirectionsOpen}
        onClose={() => setIsDirectionsOpen(false)}
        initialDestinationId={selectedLandmark.id}
        locations={routeableLocations}
        locationGroups={routeableLocationGroups}
        mainGateCoordinates={mainGateCoordinates}
        onSelectLandmarkOnTour={handleSelectLandmark}
      />
    </div>
  );
}
