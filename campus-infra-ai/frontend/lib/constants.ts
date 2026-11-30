/**
 * LPU Campus Tour & Satellite Map Navigator Constants
 * Lovely Professional University, Phagwara, Punjab
 */

export type LocationType =
  | "LANDMARK"
  | "BOYS_HOSTEL"
  | "GIRLS_HOSTEL"
  | "CSE_ACADEMIC"
  | "MEDICAL";

export interface PanoramaHotspot {
  targetId: string;
  label: string;
  /** Horizontal angle in degrees (-180 to 180) */
  yaw: number;
  /** Vertical angle in degrees (-30 to 30) */
  pitch: number;
}

export interface LocationPhoto {
  src: string;
  alt: string;
  caption: string;
  creator?: string;
  sourceUrl?: string;
  licenseName?: string;
  licenseUrl?: string;
}

export interface LocationItem {
  id: string;
  name: string;
  type: LocationType;
  description: string;
  zone: string;
  /** Approximate normalized (0-100) positions based on the campus site plan */
  mapX: number;
  mapY: number;
  highlights: string[];
  /** Visual style for procedural 360° equirectangular panorama */
  skyTop: string;
  skyHorizon: string;
  buildingPrimary: string;
  buildingAccent: string;
  hotspots: PanoramaHotspot[];
  photo?: LocationPhoto;
}

export interface LocationGroup {
  label: string;
  type: LocationType;
  items: LocationItem[];
}

export interface GeographicCoordinates {
  latitude: number;
  longitude: number;
}

const CAMPUS_BOUNDS = {
  south: 31.2457534,
  west: 75.6973474,
  north: 31.2607949,
  east: 75.7091258,
};

export function isWithinCampusBounds(
  coordinates: GeographicCoordinates
): boolean {
  return (
    coordinates.latitude >= CAMPUS_BOUNDS.south &&
    coordinates.latitude <= CAMPUS_BOUNDS.north &&
    coordinates.longitude >= CAMPUS_BOUNDS.west &&
    coordinates.longitude <= CAMPUS_BOUNDS.east
  );
}

// The supplied plan is not to scale, so projected route points are approximate.
export function getApproximateCampusCoordinates(
  location: LocationItem
): GeographicCoordinates {
  return {
    latitude:
      CAMPUS_BOUNDS.north -
      (location.mapY / 100) * (CAMPUS_BOUNDS.north - CAMPUS_BOUNDS.south),
    longitude:
      CAMPUS_BOUNDS.west +
      (location.mapX / 100) * (CAMPUS_BOUNDS.east - CAMPUS_BOUNDS.west),
  };
}

export function getNormalizedCampusPosition(
  coordinates: GeographicCoordinates
): Pick<LocationItem, "mapX" | "mapY"> {
  return {
    mapX:
      ((coordinates.longitude - CAMPUS_BOUNDS.west) /
        (CAMPUS_BOUNDS.east - CAMPUS_BOUNDS.west)) *
      100,
    mapY:
      ((CAMPUS_BOUNDS.north - coordinates.latitude) /
        (CAMPUS_BOUNDS.north - CAMPUS_BOUNDS.south)) *
      100,
  };
}

export const LOCATIONS: LocationItem[] = [
  // Key Campus Landmarks
  {
    id: "Main-Gate",
    name: "Main Gate & Admission Block",
    type: "LANDMARK",
    description:
      "Campus main entrance from Grand Trunk Road (GT Road/NH-44), Visitor Reception & Admission Wing. The LPU 360° aerial scene labels Entrance Gate-1 and Entrance Gate-2.",
    zone: "GT Road (NH-44) Campus Entrance",
    mapX: 55,
    mapY: 90,
    highlights: [
      "GT Road / NH-44 Main Entrance",
      "Entrance Gate-1 & Gate-2 (360° tour labels)",
      "Admission Counseling",
    ],
    photo: {
      src: "/images/lpu-main-gate-2010.jpg",
      alt: "Lovely Professional University entrance gate viewed from the highway in 2010",
      caption: "Historical Main Gate reference photo · 21 May 2010",
      creator: "Gopal Aggarwal",
      sourceUrl:
        "https://commons.wikimedia.org/wiki/File:Lovely_Professional_University_(LPU),_Jalandhar-Phagwara_Highway,_Jalandhar.jpg",
      licenseName: "CC BY 2.0",
      licenseUrl: "https://creativecommons.org/licenses/by/2.0/",
    },
    skyTop: "#1E40AF",
    skyHorizon: "#93C5FD",
    buildingPrimary: "#E2E8F0",
    buildingAccent: "#F97316",
    hotspots: [
      { targetId: "Uni-Mall", label: "Walk to Uni-Mall & Unipolis", yaw: 0, pitch: -2 },
      { targetId: "Uni-Hospital", label: "Head to Uni-Hospital", yaw: 72, pitch: -3 },
      { targetId: "GH-4", label: "Towards Girls Hostels (GH-1–GH-6)", yaw: -68, pitch: -3 },
    ],
  },
  {
    id: "Uni-Mall",
    name: "Uni-Mall & Unipolis",
    type: "LANDMARK",
    description: "Central Student Plaza, Food Courts, Shopping & Open-Air Amphitheatre",
    zone: "Central Campus Spine",
    mapX: 53,
    mapY: 58,
    highlights: ["Unipolis Amphitheatre", "Food Courts & Cafes", "Student Activity Center"],
    photo: {
      src: "/images/lpu-unicenter-user.png",
      alt: "UniCenter building with LPU letters outside at Lovely Professional University",
      caption: "UniCenter at Lovely Professional University",
    },
    skyTop: "#0284C7",
    skyHorizon: "#BAE6FD",
    buildingPrimary: "#F8FAFC",
    buildingAccent: "#EA580C",
    hotspots: [
      { targetId: "Central-Library", label: "Step into Central Library", yaw: 28, pitch: -1 },
      { targetId: "Block-32", label: "Walk to CSE Block-32", yaw: -15, pitch: 0 },
      { targetId: "Sports-Complex", label: "To Sports Complex", yaw: 95, pitch: -2 },
      { targetId: "Main-Gate", label: "Back to Main Gate", yaw: 175, pitch: -3 },
    ],
  },
  {
    id: "Central-Library",
    name: "Central Library (Block-37)",
    type: "LANDMARK",
    description: "Multi-story Knowledge Resource Center with Digital Labs & Reading Halls",
    zone: "Academic Core",
    mapX: 49,
    mapY: 51,
    highlights: ["24/7 Reading Zones", "Digital Repository", "Research Commons"],
    skyTop: "#1D4ED8",
    skyHorizon: "#BFDBFE",
    buildingPrimary: "#F1F5F9",
    buildingAccent: "#2563EB",
    hotspots: [
      { targetId: "Block-32", label: "Walk to CSE Block-32", yaw: -32, pitch: 0 },
      { targetId: "Auditorium", label: "Shanti Devi Mittal Auditorium", yaw: 45, pitch: -1 },
      { targetId: "Uni-Mall", label: "Return to Uni-Mall", yaw: -140, pitch: -2 },
    ],
  },
  {
    id: "Auditorium",
    name: "Shanti Devi Mittal Auditorium",
    type: "LANDMARK",
    description: "Iconic 2,500-seat Grand Auditorium & Cultural Convention Center",
    zone: "Academic & Cultural Core",
    mapX: 62,
    mapY: 42,
    highlights: ["2,500-Seat Convention Hall", "Acoustic Dome", "Convocation Plaza"],
    photo: {
      src: "/images/lpu-open-air-theatre-2016.jpg",
      alt: "Shanti Devi Mittal Auditorium at Lovely Professional University",
      caption: "Shanti Devi Mittal Auditorium · LPU open-air-theatre photo, 2016",
      creator: "Tanya2016",
      sourceUrl: "https://commons.wikimedia.org/wiki/File:Admission-block-copy.jpg",
      licenseName: "CC BY-SA 4.0",
      licenseUrl: "https://creativecommons.org/licenses/by-sa/4.0/",
    },
    skyTop: "#0369A1",
    skyHorizon: "#E0F2FE",
    buildingPrimary: "#FEF3C7",
    buildingAccent: "#D97706",
    hotspots: [
      { targetId: "Central-Library", label: "Central Library (Block-37)", yaw: -55, pitch: -1 },
      { targetId: "Sports-Complex", label: "Sports Complex", yaw: 65, pitch: -2 },
      { targetId: "Block-34", label: "CSE Block-34", yaw: -10, pitch: 1 },
    ],
  },
  {
    id: "Sports-Complex",
    name: "Shanti Devi Mittal Sports Complex",
    type: "LANDMARK",
    description: "Indoor Stadium, Olympic-size Swimming Pool, Shooting Range & Courts",
    zone: "South-West Sports Field",
    mapX: 11,
    mapY: 79,
    highlights: ["Indoor Stadium", "Swimming Pool", "Basketball & Tennis Courts"],
    skyTop: "#0284C7",
    skyHorizon: "#7DD3FC",
    buildingPrimary: "#E2E8F0",
    buildingAccent: "#16A34A",
    hotspots: [
      { targetId: "Auditorium", label: "Mittal Auditorium", yaw: -60, pitch: -1 },
      { targetId: "Uni-Hospital", label: "Uni-Hospital", yaw: 130, pitch: -2 },
      { targetId: "Uni-Mall", label: "Central Uni-Mall", yaw: -105, pitch: -2 },
    ],
  },

  // CSE & Academic Blocks
  {
    id: "Block-25",
    name: "Block-25",
    type: "CSE_ACADEMIC",
    description: "School of Computer Science & Engineering — Block 25",
    zone: "Academic Corridor",
    mapX: 44.9348,
    mapY: 53.88359,
    highlights: ["Lecture Theatres", "Computing Labs", "Faculty Cabins"],
    skyTop: "#1E3A8A",
    skyHorizon: "#93C5FD",
    buildingPrimary: "#F1F5F9",
    buildingAccent: "#2563EB",
    hotspots: [
      { targetId: "Block-26", label: "Next to Block-26", yaw: 35, pitch: 0 },
      { targetId: "BH-1", label: "Boys Hostels (BH-1–BH-8)", yaw: -75, pitch: -2 },
      { targetId: "Uni-Mall", label: "Walk to Uni-Mall", yaw: 150, pitch: -2 },
    ],
  },
  {
    id: "Block-26",
    name: "Block-26",
    type: "CSE_ACADEMIC",
    description: "School of Computer Science & Engineering — Block 26",
    zone: "Academic Corridor",
    mapX: 47.82144,
    mapY: 54.28249,
    highlights: ["Smart Classrooms", "Seminar Halls", "Project Studios"],
    skyTop: "#1D4ED8",
    skyHorizon: "#BFDBFE",
    buildingPrimary: "#E2E8F0",
    buildingAccent: "#3B82F6",
    hotspots: [
      { targetId: "Block-32", label: "CSE Block-32", yaw: 40, pitch: 0 },
      { targetId: "Block-25", label: "Back to Block-25", yaw: -115, pitch: -1 },
    ],
  },
  {
    id: "Block-27",
    name: "Block-27",
    type: "CSE_ACADEMIC",
    description: "Academic Block 27",
    zone: "Academic Corridor",
    mapX: 51.04768,
    mapY: 54.216,
    highlights: ["Academic facilities"],
    skyTop: "#1D4ED8",
    skyHorizon: "#BFDBFE",
    buildingPrimary: "#E2E8F0",
    buildingAccent: "#3B82F6",
    hotspots: [],
  },
  {
    id: "Block-28",
    name: "Block-28",
    type: "CSE_ACADEMIC",
    description: "Academic Block 28",
    zone: "Academic Corridor",
    mapX: 55.03804,
    mapY: 54.01655,
    highlights: ["Academic facilities"],
    skyTop: "#1D4ED8",
    skyHorizon: "#BFDBFE",
    buildingPrimary: "#E2E8F0",
    buildingAccent: "#3B82F6",
    hotspots: [],
  },
  {
    id: "Block-29",
    name: "Block-29",
    type: "CSE_ACADEMIC",
    description: "Academic Block 29",
    zone: "Academic Corridor",
    mapX: 58.34918,
    mapY: 54.08304,
    highlights: ["Academic facilities"],
    skyTop: "#1D4ED8",
    skyHorizon: "#BFDBFE",
    buildingPrimary: "#E2E8F0",
    buildingAccent: "#3B82F6",
    hotspots: [],
  },
  {
    id: "Block-30",
    name: "Block-30",
    type: "CSE_ACADEMIC",
    description: "Academic Block 30",
    zone: "Academic Corridor",
    mapX: 61.91503,
    mapY: 54.81435,
    highlights: ["Academic facilities"],
    skyTop: "#1D4ED8",
    skyHorizon: "#BFDBFE",
    buildingPrimary: "#E2E8F0",
    buildingAccent: "#3B82F6",
    hotspots: [],
  },
  {
    id: "Block-31",
    name: "Block-31",
    type: "CSE_ACADEMIC",
    description: "Academic Block 31",
    zone: "Academic Corridor",
    mapX: 65.05637,
    mapY: 54.68138,
    highlights: ["Academic facilities"],
    skyTop: "#1D4ED8",
    skyHorizon: "#BFDBFE",
    buildingPrimary: "#E2E8F0",
    buildingAccent: "#3B82F6",
    hotspots: [],
  },
  {
    id: "Block-32",
    name: "Block-32",
    type: "CSE_ACADEMIC",
    description: "CSE Central Academic & Lab Complex — Block 32",
    zone: "Central Academic Hub",
    mapX: 73,
    mapY: 36,
    highlights: ["High-Performance Labs", "Auditorium", "Placement Cell"],
    skyTop: "#0F172A",
    skyHorizon: "#60A5FA",
    buildingPrimary: "#F8FAFC",
    buildingAccent: "#F97316",
    hotspots: [
      { targetId: "Block-33", label: "Walk to Block-33", yaw: 50, pitch: 0 },
      { targetId: "Central-Library", label: "Central Library", yaw: 135, pitch: -1 },
      { targetId: "Block-26", label: "Block-26", yaw: -85, pitch: -1 },
    ],
  },
  {
    id: "Block-33",
    name: "Block-33",
    type: "CSE_ACADEMIC",
    description: "CSE Academic Block 33",
    zone: "Central Academic Hub",
    mapX: 73,
    mapY: 48,
    highlights: ["Innovation Studios", "AI & Cloud Labs", "Department Office"],
    skyTop: "#1E40AF",
    skyHorizon: "#93C5FD",
    buildingPrimary: "#F1F5F9",
    buildingAccent: "#2563EB",
    hotspots: [
      { targetId: "Block-34", label: "Walk to Block-34", yaw: 30, pitch: 0 },
      { targetId: "Block-32", label: "CSE Block-32", yaw: -110, pitch: -1 },
    ],
  },
  {
    id: "Block-34",
    name: "Block-34",
    type: "CSE_ACADEMIC",
    description: "CSE Advanced Computing Block 34",
    zone: "Central Academic Hub",
    mapX: 72,
    mapY: 60,
    highlights: ["Robotics & IoT Labs", "Collaborative Classrooms", "Research Wing"],
    skyTop: "#0369A1",
    skyHorizon: "#BAE6FD",
    buildingPrimary: "#E2E8F0",
    buildingAccent: "#F97316",
    hotspots: [
      { targetId: "Block-38", label: "Research Labs Block-38", yaw: 42, pitch: 0 },
      { targetId: "Block-33", label: "Back to Block-33", yaw: -125, pitch: -1 },
    ],
  },
  {
    id: "Block-38",
    name: "Block-38",
    type: "CSE_ACADEMIC",
    description: "CSE Server & Research Labs — Block 38",
    zone: "North-East Academic Zone",
    mapX: 39,
    mapY: 41,
    highlights: ["Data Center & Servers", "PhD Research Labs", "Incubation Center"],
    skyTop: "#1E3A8A",
    skyHorizon: "#93C5FD",
    buildingPrimary: "#F8FAFC",
    buildingAccent: "#0284C7",
    hotspots: [
      { targetId: "Block-34", label: "CSE Block-34", yaw: -120, pitch: -1 },
      { targetId: "Auditorium", label: "Mittal Auditorium", yaw: 145, pitch: -2 },
    ],
  },
  {
    id: "CSE-Parking",
    name: "CSE Parking",
    type: "LANDMARK",
    description: "CSE parking area marked in the supplied campus map reference",
    zone: "CSE Academic Area",
    mapX: 66,
    mapY: 25,
    highlights: ["CSE Parking"],
    skyTop: "#334155",
    skyHorizon: "#CBD5E1",
    buildingPrimary: "#E2E8F0",
    buildingAccent: "#F97316",
    hotspots: [],
  },
  {
    id: "Robo-Park",
    name: "Robo Park",
    type: "LANDMARK",
    description: "Robo Park marked in the supplied campus map reference",
    zone: "South-West Campus",
    mapX: 21,
    mapY: 84,
    highlights: ["Robo Park"],
    skyTop: "#14532D",
    skyHorizon: "#BBF7D0",
    buildingPrimary: "#F8FAFC",
    buildingAccent: "#16A34A",
    hotspots: [],
  },

  // Boys Hostels (BH-1 to BH-8)
  {
    id: "BH-1",
    name: "BH-1",
    type: "BOYS_HOSTEL",
    description: "Boys Hostel 1 — Residential Wing near Central Mess",
    zone: "North-West Hostel Zone",
    mapX: 46,
    mapY: 73,
    highlights: ["Residential Rooms", "Mess Facility", "24/7 Security"],
    skyTop: "#0F766E",
    skyHorizon: "#99F6E4",
    buildingPrimary: "#F8FAFC",
    buildingAccent: "#0D9488",
    hotspots: [
      { targetId: "BH-2", label: "Walk to BH-2", yaw: 25, pitch: 0 },
      { targetId: "Block-25", label: "To CSE Block-25", yaw: 95, pitch: -1 },
    ],
  },
  {
    id: "BH-2",
    name: "BH-2",
    type: "BOYS_HOSTEL",
    description: "Boys Hostel 2 — Residential Complex",
    zone: "North-West Hostel Zone",
    mapX: 53,
    mapY: 75,
    highlights: ["Common Study Lounge", "Laundry & Tuck Shop", "Wi-Fi Campus"],
    skyTop: "#0F766E",
    skyHorizon: "#A7F3D0",
    buildingPrimary: "#F1F5F9",
    buildingAccent: "#0D9488",
    hotspots: [
      { targetId: "BH-3", label: "Walk to BH-3", yaw: 20, pitch: 0 },
      { targetId: "BH-1", label: "Back to BH-1", yaw: -145, pitch: -1 },
    ],
  },
  {
    id: "BH-3",
    name: "BH-3",
    type: "BOYS_HOSTEL",
    description: "Boys Hostel 3 — Residential Complex",
    zone: "North-West Hostel Zone",
    mapX: 45,
    mapY: 81,
    highlights: ["Indoor Games", "Dining Hall", "Medical Aid Desk"],
    skyTop: "#115E59",
    skyHorizon: "#99F6E4",
    buildingPrimary: "#F8FAFC",
    buildingAccent: "#14B8A6",
    hotspots: [
      { targetId: "BH-4", label: "Walk to BH-4", yaw: 35, pitch: 0 },
      { targetId: "BH-2", label: "Back to BH-2", yaw: -135, pitch: -1 },
    ],
  },
  {
    id: "BH-4",
    name: "BH-4",
    type: "BOYS_HOSTEL",
    description: "Boys Hostel 4 — Residential Complex",
    zone: "South Hostel Zone",
    mapX: 59,
    mapY: 72,
    highlights: ["AC & Non-AC Wings", "Study Rooms", "Shuttle Stop"],
    skyTop: "#0F766E",
    skyHorizon: "#BAE6FD",
    buildingPrimary: "#E2E8F0",
    buildingAccent: "#0D9488",
    hotspots: [
      { targetId: "BH-5", label: "Mega Hostel BH-5", yaw: -45, pitch: 0 },
      { targetId: "Block-26", label: "To Academic Block-26", yaw: 110, pitch: -1 },
    ],
  },
  {
    id: "BH-5",
    name: "BH-5",
    type: "BOYS_HOSTEL",
    description: "Boys Hostel 5 (Mega Hostel Complex)",
    zone: "South Hostel Zone",
    mapX: 65,
    mapY: 78,
    highlights: ["Multi-Tower Mega Hostel", "Food Kiosks", "Gym & Recreation"],
    skyTop: "#0D9488",
    skyHorizon: "#CCFBF1",
    buildingPrimary: "#F8FAFC",
    buildingAccent: "#F97316",
    hotspots: [
      { targetId: "BH-6", label: "Walk to BH-6–BH-8", yaw: 45, pitch: 0 },
      { targetId: "BH-4", label: "Towards BH-4", yaw: 120, pitch: -1 },
    ],
  },
  {
    id: "BH-6",
    name: "BH-6 (BH-6 to BH-8 Sector)",
    type: "BOYS_HOSTEL",
    description: "Boys Hostels 6, 7 & 8 — North Residential Sector",
    zone: "South Hostel Zone",
    mapX: 57,
    mapY: 84,
    highlights: ["Residential Towers", "24/7 Power Backup", "Mess Hall"],
    skyTop: "#115E59",
    skyHorizon: "#99F6E4",
    buildingPrimary: "#F1F5F9",
    buildingAccent: "#0D9488",
    hotspots: [
      { targetId: "BH-5", label: "Mega Hostel BH-5", yaw: -115, pitch: -1 },
      { targetId: "Block-32", label: "Walk to CSE Block-32", yaw: 115, pitch: -1 },
    ],
  },

  // Girls Hostels (GH-1 to GH-6)
  {
    id: "GH-1",
    name: "GH-1",
    type: "GIRLS_HOSTEL",
    description: "Girls Hostel 1 — Central Residential Wing",
    zone: "North-East Hostel Zone",
    mapX: 76,
    mapY: 12,
    highlights: ["Secure Biometric Entry", "Dining Hall", "Reading Room"],
    skyTop: "#9D174D",
    skyHorizon: "#FBCFE8",
    buildingPrimary: "#FFF1F2",
    buildingAccent: "#DB2777",
    hotspots: [
      { targetId: "GH-2", label: "Walk to GH-2", yaw: 35, pitch: 0 },
      { targetId: "Uni-Mall", label: "Walk to Uni-Mall", yaw: 85, pitch: -1 },
    ],
  },
  {
    id: "GH-2",
    name: "GH-2",
    type: "GIRLS_HOSTEL",
    description: "Girls Hostel 2 — Residential Complex",
    zone: "North-East Hostel Zone",
    mapX: 85,
    mapY: 14,
    highlights: ["Common Lounge", "24/7 Warden Desk", "Convenience Store"],
    skyTop: "#BE185D",
    skyHorizon: "#FCE7F3",
    buildingPrimary: "#F8FAFC",
    buildingAccent: "#DB2777",
    hotspots: [
      { targetId: "GH-3", label: "Walk to GH-3", yaw: 30, pitch: 0 },
      { targetId: "GH-1", label: "Back to GH-1", yaw: -120, pitch: -1 },
    ],
  },
  {
    id: "GH-3",
    name: "GH-3",
    type: "GIRLS_HOSTEL",
    description: "Girls Hostel 3 — Residential Complex",
    zone: "North-East Hostel Zone",
    mapX: 77,
    mapY: 20,
    highlights: ["Wi-Fi Enabled", "Mess & Cafeteria", "Shuttle Access"],
    skyTop: "#9D174D",
    skyHorizon: "#FBCFE8",
    buildingPrimary: "#FFF1F2",
    buildingAccent: "#EC4899",
    hotspots: [
      { targetId: "GH-4", label: "Walk to GH-4–GH-6", yaw: 45, pitch: 0 },
      { targetId: "GH-2", label: "Back to GH-2", yaw: -130, pitch: -1 },
    ],
  },
  {
    id: "GH-4",
    name: "GH-4 (GH-4 to GH-6 Sector)",
    type: "GIRLS_HOSTEL",
    description: "Girls Hostels 4, 5 & 6 — South-West Residential Complex",
    zone: "North-East Hostel Zone",
    mapX: 87,
    mapY: 24,
    highlights: ["AC & Cooler Wings", "Gymnasium", "Courtyard"],
    skyTop: "#BE185D",
    skyHorizon: "#FCE7F3",
    buildingPrimary: "#F8FAFC",
    buildingAccent: "#DB2777",
    hotspots: [
      { targetId: "Main-Gate", label: "Walk to Main Gate", yaw: 70, pitch: -1 },
      { targetId: "GH-3", label: "Towards GH-3", yaw: -110, pitch: -1 },
    ],
  },

  // Medical
  {
    id: "Uni-Hospital",
    name: "Uni-Hospital",
    type: "MEDICAL",
    description: "LPU University Multi-Specialty Hospital & Healthcare Center",
    zone: "North-East Medical Zone",
    mapX: 80,
    mapY: 6,
    highlights: ["24/7 Emergency Care", "Pharmacy", "Ambulance Bay"],
    skyTop: "#991B1B",
    skyHorizon: "#FECACA",
    buildingPrimary: "#FFFFFF",
    buildingAccent: "#DC2626",
    hotspots: [
      { targetId: "Sports-Complex", label: "To Sports Complex", yaw: -25, pitch: -1 },
      { targetId: "Main-Gate", label: "Walk to Main Gate", yaw: -110, pitch: -2 },
    ],
  },
];

const LOCATION_GROUP_DEFINITIONS: Array<Pick<LocationGroup, "label" | "type">> = [
  { label: "Key Campus Landmarks", type: "LANDMARK" },
  { label: "CSE & Academic Blocks", type: "CSE_ACADEMIC" },
  { label: "Boys Hostels", type: "BOYS_HOSTEL" },
  { label: "Girls Hostels", type: "GIRLS_HOSTEL" },
  { label: "Medical Facilities", type: "MEDICAL" },
];

export function getLocationGroups(locations: LocationItem[]): LocationGroup[] {
  return LOCATION_GROUP_DEFINITIONS.map(({ label, type }) => ({
    label,
    type,
    items: locations.filter((location) => location.type === type),
  })).filter((group) => group.items.length > 0);
}

export const LOCATION_GROUPS = getLocationGroups(LOCATIONS);
