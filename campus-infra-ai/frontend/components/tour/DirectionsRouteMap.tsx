"use client";

import { useEffect, useRef } from "react";
import type { CircleMarker, Map as LeafletMap } from "leaflet";
import type { GeographicCoordinates, LocationItem } from "@/lib/constants";

interface DirectionsRouteMapProps {
  origin: LocationItem;
  destination: LocationItem;
  originLabel: string;
  originCoordinates: GeographicCoordinates;
  destinationCoordinates: GeographicCoordinates;
  routeGeometry: [number, number][];
  currentLocation: GeographicCoordinates | null;
}

export default function DirectionsRouteMap({
  origin,
  destination,
  originLabel,
  originCoordinates,
  destinationCoordinates,
  routeGeometry,
  currentLocation,
}: DirectionsRouteMapProps) {
  const mapElementRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<LeafletMap | null>(null);
  const currentMarkerRef = useRef<CircleMarker | null>(null);
  const currentLocationRef = useRef(currentLocation);
  currentLocationRef.current = currentLocation;

  useEffect(() => {
    let map: LeafletMap | null = null;
    let cancelled = false;

    import("leaflet").then((L) => {
      if (cancelled || !mapElementRef.current) return;

      map = L.map(mapElementRef.current, {
        scrollWheelZoom: true,
      });
      mapRef.current = map;

      L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
        attribution:
          '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>',
        maxZoom: 19,
      }).addTo(map);

      const points = routeGeometry.map(
        ([longitude, latitude]) => [latitude, longitude] as [number, number]
      );
      const routeLine = L.polyline(points, {
        color: "#f97316",
        opacity: 0.9,
        weight: 6,
      }).addTo(map);

      L.circleMarker(
        [originCoordinates.latitude, originCoordinates.longitude],
        {
          color: "#ffffff",
          fillColor: "#16a34a",
          fillOpacity: 1,
          radius: 8,
          weight: 2,
        }
      )
        .bindPopup(`Start: ${originLabel}`)
        .addTo(map);

      L.circleMarker(
        [destinationCoordinates.latitude, destinationCoordinates.longitude],
        {
          color: "#ffffff",
          fillColor: "#f97316",
          fillOpacity: 1,
          radius: 8,
          weight: 2,
        }
      )
        .bindPopup(`Destination: ${destination.name}`)
        .addTo(map);

      const liveLocation = currentLocationRef.current;
      if (liveLocation) {
        currentMarkerRef.current = L.circleMarker(
          [liveLocation.latitude, liveLocation.longitude],
          {
            color: "#ffffff",
            fillColor: "#2563eb",
            fillOpacity: 1,
            radius: 8,
            weight: 3,
          }
        )
          .bindPopup("Your live location")
          .addTo(map);
      }

      map.fitBounds(routeLine.getBounds(), { padding: [32, 32], maxZoom: 17 });
    });

    return () => {
      cancelled = true;
      mapRef.current = null;
      currentMarkerRef.current = null;
      map?.remove();
    };
  }, [
    destination.name,
    destinationCoordinates.latitude,
    destinationCoordinates.longitude,
    originLabel,
    origin.name,
    originCoordinates.latitude,
    originCoordinates.longitude,
    routeGeometry,
  ]);

  useEffect(() => {
    let cancelled = false;

    import("leaflet").then((L) => {
      const map = mapRef.current;
      if (cancelled || !map) return;

      if (!currentLocation) {
        currentMarkerRef.current?.remove();
        currentMarkerRef.current = null;
        return;
      }

      const point: [number, number] = [
        currentLocation.latitude,
        currentLocation.longitude,
      ];

      if (currentMarkerRef.current) {
        currentMarkerRef.current.setLatLng(point);
      } else {
        currentMarkerRef.current = L.circleMarker(point, {
          color: "#ffffff",
          fillColor: "#2563eb",
          fillOpacity: 1,
          radius: 8,
          weight: 3,
        })
          .bindPopup("Your live location")
          .addTo(map);
      }

      if (!map.getBounds().contains(point)) {
        map.panTo(point, { animate: false });
      }
    });

    return () => {
      cancelled = true;
    };
  }, [currentLocation?.latitude, currentLocation?.longitude]);

  return (
    <div
      ref={mapElementRef}
      className="h-full min-h-[360px] w-full rounded-xl"
      aria-label={`OpenStreetMap walking route from ${originLabel} to ${destination.name}`}
    />
  );
}
