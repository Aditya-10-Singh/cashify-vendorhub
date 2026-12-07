"use client";

import React, { useEffect, useMemo, useState } from "react";
import { Bike, MapPin, Navigation, Layers } from "lucide-react";

export interface MapVendorNode {
  id: string;
  business_name: string;
  city: string;
  cluster_zone: string;
  latitude: number;
  longitude: number;
  eligible_devices: number;
  total_devices: number;
  collection_ready?: boolean;
  approval_status?: string;
}

export interface MapRouteStop {
  vendorId: string;
  vendorName: string;
  lat: number;
  lng: number;
  deviceCount: number;
  sequenceOrder: number;
}

export interface MapRouteOrigin {
  lat: number;
  lng: number;
  name: string;
}

interface GeoClusterMapProps {
  vendors: MapVendorNode[];
  routeStops?: MapRouteStop[];
  routeOrigin?: MapRouteOrigin;
  riderMoving?: boolean;
  riderStatus?: "assigned" | "en_route" | "arrived";
  title?: string;
  heightClass?: string;
}

export function GeoClusterMap({
  vendors,
  routeStops = [],
  routeOrigin,
  riderMoving = true,
  riderStatus = "en_route",
  title = "Geographical Market Intelligence & Cluster Zones",
  heightClass = "h-80",
}: GeoClusterMapProps) {
  const [cityFilter, setCityFilter] = useState<string>("all");
  const [selected, setSelected] = useState<MapVendorNode | null>(null);
  const [mapMode, setMapMode] = useState<"google" | "fallback" | "ride">(routeStops.length > 0 ? "ride" : "fallback");
  const [rideProgress, setRideProgress] = useState(0);

  const cities = useMemo(() => {
    const set = new Set(vendors.map((v) => v.city).filter(Boolean));
    return ["all", ...Array.from(set)];
  }, [vendors]);

  const visibleVendors = useMemo(() => {
    if (cityFilter === "all") return vendors;
    return vendors.filter((v) => v.city === cityFilter);
  }, [vendors, cityFilter]);

  // Project lat/lng onto 800x400 coordinate canvas cleanly
  const projected = useMemo(() => {
    const pts = visibleVendors.length > 0 ? visibleVendors : [];
    const routePts = routeStops;
    const allLats = [...pts.map((p) => Number(p.latitude)), ...routePts.map((r) => Number(r.lat)), ...(routeOrigin ? [Number(routeOrigin.lat)] : [])];
    const allLngs = [...pts.map((p) => Number(p.longitude)), ...routePts.map((r) => Number(r.lng)), ...(routeOrigin ? [Number(routeOrigin.lng)] : [])];

    if (allLats.length === 0) {
      return { nodes: [], stops: [], origin: null, minLat: 0, maxLat: 1, minLng: 0, maxLng: 1 };
    }

    const minLat = Math.min(...allLats) - 0.015;
    const maxLat = Math.max(...allLats) + 0.015;
    const minLng = Math.min(...allLngs) - 0.015;
    const maxLng = Math.max(...allLngs) + 0.015;

    const toXY = (lat: number, lng: number) => {
      const x = 60 + ((lng - minLng) / Math.max(0.001, maxLng - minLng)) * 680;
      const y = 350 - ((lat - minLat) / Math.max(0.001, maxLat - minLat)) * 300;
      return { x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10 };
    };

    return {
      nodes: pts.map((v) => ({ ...v, ...toXY(Number(v.latitude), Number(v.longitude)) })),
      stops: routePts.map((s) => ({ ...s, ...toXY(Number(s.lat), Number(s.lng)) })),
      origin: routeOrigin ? { ...routeOrigin, ...toXY(Number(routeOrigin.lat), Number(routeOrigin.lng)) } : null,
      minLat,
      maxLat,
      minLng,
      maxLng,
    };
  }, [visibleVendors, routeStops, routeOrigin]);

  const zoneSummary = useMemo(() => {
    const map = new Map<string, { count: number; eligible: number; ready: number }>();
    for (const v of visibleVendors) {
      const cur = map.get(v.cluster_zone) || { count: 0, eligible: 0, ready: 0 };
      cur.count += 1;
      cur.eligible += Number(v.eligible_devices || 0);
      if (v.collection_ready || Number(v.eligible_devices) >= 5) cur.ready += 1;
      map.set(v.cluster_zone, cur);
    }
    return Array.from(map.entries());
  }, [visibleVendors]);

  const sortedStops = useMemo(
    () => [...routeStops].sort((a, b) => a.sequenceOrder - b.sequenceOrder),
    [routeStops]
  );

  const rideMap = useMemo(() => {
    const points = [
      ...(routeOrigin ? [{ lat: Number(routeOrigin.lat), lng: Number(routeOrigin.lng) }] : []),
      ...sortedStops.map((stop) => ({ lat: Number(stop.lat), lng: Number(stop.lng) })),
    ];
    if (points.length === 0) return { tiles: [], stops: [], origin: null, zoom: 13 };

    const baseZoom = 17;
    const toWorld = (lat: number, lng: number, zoom: number) => {
      const size = 256 * 2 ** zoom;
      const safeLat = Math.max(-85.05112878, Math.min(85.05112878, lat));
      const sinLat = Math.sin((safeLat * Math.PI) / 180);
      return {
        x: ((lng + 180) / 360) * size,
        y: (0.5 - Math.log((1 + sinLat) / (1 - sinLat)) / (4 * Math.PI)) * size,
      };
    };
    const basePoints = points.map((point) => toWorld(point.lat, point.lng, baseZoom));
    const minX = Math.min(...basePoints.map((point) => point.x));
    const maxX = Math.max(...basePoints.map((point) => point.x));
    const minY = Math.min(...basePoints.map((point) => point.y));
    const maxY = Math.max(...basePoints.map((point) => point.y));
    const centerX = (minX + maxX) / 2;
    const centerY = (minY + maxY) / 2;
    const spanX = Math.max(maxX - minX, 1800);
    const spanY = Math.max(maxY - minY, 1200);
    const fitScale = Math.min(700 / spanX, 300 / spanY);
    const zoom = Math.max(3, Math.min(baseZoom, baseZoom + Math.floor(Math.log2(fitScale))));
    const zoomScale = 2 ** (zoom - baseZoom);
    const left = centerX * zoomScale - 400;
    const top = centerY * zoomScale - 200;
    const worldTiles = 2 ** zoom;
    const tiles = [];

    for (let tileY = Math.floor(top / 256); tileY <= Math.floor((top + 400) / 256); tileY++) {
      if (tileY < 0 || tileY >= worldTiles) continue;
      for (let tileX = Math.floor(left / 256); tileX <= Math.floor((left + 800) / 256); tileX++) {
        const wrappedX = ((tileX % worldTiles) + worldTiles) % worldTiles;
        tiles.push({
          key: `${zoom}-${tileX}-${tileY}`,
          left: tileX * 256 - left,
          top: tileY * 256 - top,
          src: `https://tile.openstreetmap.org/${zoom}/${wrappedX}/${tileY}.png`,
        });
      }
    }

    const toView = (point: { lat: number; lng: number }) => {
      const worldPoint = toWorld(point.lat, point.lng, zoom);
      return { x: worldPoint.x - left, y: worldPoint.y - top };
    };

    return {
      tiles,
      stops: sortedStops.map((stop) => ({ ...stop, ...toView({ lat: Number(stop.lat), lng: Number(stop.lng) }) })),
      origin: routeOrigin ? { ...routeOrigin, ...toView({ lat: Number(routeOrigin.lat), lng: Number(routeOrigin.lng) }) } : null,
      zoom,
    };
  }, [routeOrigin, sortedStops]);

  const ridePath = useMemo(
    () => [...(rideMap.origin ? [rideMap.origin] : []), ...rideMap.stops],
    [rideMap.origin, rideMap.stops]
  );

  useEffect(() => {
    if (mapMode !== "ride" || !riderMoving || ridePath.length < 2) {
      setRideProgress(riderStatus === "arrived" ? 1 : 0);
      return;
    }
    const timer = window.setInterval(() => {
      setRideProgress((progress) => (progress >= 1 ? 0 : progress + 0.0025));
    }, 40);
    return () => window.clearInterval(timer);
  }, [mapMode, riderMoving, riderStatus, ridePath.length]);

  const riderPosition = useMemo(() => {
    if (ridePath.length === 0) return null;
    if (ridePath.length === 1) return ridePath[0];
    const scaled = rideProgress * (ridePath.length - 1);
    const index = Math.min(ridePath.length - 2, Math.floor(scaled));
    const segmentProgress = scaled - index;
    const start = ridePath[index];
    const end = ridePath[index + 1];
    return {
      x: start.x + (end.x - start.x) * segmentProgress,
      y: start.y + (end.y - start.y) * segmentProgress,
    };
  }, [ridePath, rideProgress]);

  const googleCenter = useMemo(() => {
    const points = sortedStops.length > 0
      ? sortedStops
      : visibleVendors.map((v) => ({ lat: Number(v.latitude), lng: Number(v.longitude) }));
    if (points.length === 0) return "28.4595,77.0266";
    const lat = points.reduce((sum, p) => sum + Number(p.lat), 0) / points.length;
    const lng = points.reduce((sum, p) => sum + Number(p.lng), 0) / points.length;
    return `${lat.toFixed(6)},${lng.toFixed(6)}`;
  }, [sortedStops, visibleVendors]);

  const googleMapUrl = sortedStops.length > 0
    ? (() => {
        const origin = routeOrigin ? `${routeOrigin.lat},${routeOrigin.lng}` : `${sortedStops[0].lat},${sortedStops[0].lng}`;
        const destination = `${sortedStops[sortedStops.length - 1].lat},${sortedStops[sortedStops.length - 1].lng}`;
        const waypoints = sortedStops.slice(1, -1).map((s) => `${s.lat},${s.lng}`).join("|");
        const params = new URLSearchParams({ api: "1", origin, destination, travelmode: "driving" });
        if (waypoints) params.set("waypoints", waypoints);
        return `https://www.google.com/maps/dir/?${params.toString()}`;
      })()
    : `https://www.google.com/maps?q=${encodeURIComponent(googleCenter)}&z=14&hl=en`;

  const googleEmbedUrl = sortedStops.length > 0
    ? `${googleMapUrl}&output=embed`
    : `https://www.google.com/maps?q=${encodeURIComponent(googleCenter)}&z=14&output=embed`;

  return (
    <div className="rounded-2xl border border-gray-200 bg-white p-4 shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
        <div className="flex items-center gap-2">
          <Layers className="h-4 w-4 text-[#0f766e]" aria-hidden="true" />
          <h3 className="text-sm font-bold text-gray-900">{title}</h3>
        </div>
        <div className="flex items-center gap-2">
          <div className="inline-flex rounded-lg border border-gray-200 bg-gray-50 p-0.5">
            <button
              type="button"
              onClick={() => setMapMode("google")}
              className={`rounded-md px-2.5 py-1 text-xs font-bold ${mapMode === "google" ? "bg-[#0f766e] text-white" : "text-gray-600"
                }`}
            >
              Google Map
            </button>
            {routeStops.length > 0 && (
              <button
                type="button"
                onClick={() => setMapMode("ride")}
                className={`rounded-md px-2.5 py-1 text-xs font-bold ${mapMode === "ride" ? "bg-[#0f766e] text-white" : "text-gray-600"}`}
              >
                Ride Preview
              </button>
            )}
            <button
              type="button"
              onClick={() => setMapMode("fallback")}
              className={`rounded-md px-2.5 py-1 text-xs font-bold ${mapMode === "fallback" ? "bg-[#0f766e] text-white" : "text-gray-600"
                }`}
            >
              Coordinates
            </button>
          </div>
          <label htmlFor="geo-city-filter" className="text-xs font-medium text-gray-600">
            Market City:
          </label>
          <select
            id="geo-city-filter"
            value={cityFilter}
            onChange={(e) => {
              setCityFilter(e.target.value);
              setSelected(null);
            }}
            className="rounded-lg border border-gray-300 bg-white px-2.5 py-1 text-xs font-medium text-gray-800"
          >
            {cities.map((c) => (
              <option key={c} value={c}>
                {c === "all" ? "All Cities (Pan-India)" : c}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className={`relative w-full overflow-hidden rounded-xl border border-gray-200 bg-[#f0f7f6] ${heightClass}`}>
        {mapMode === "google" ? (
          <div className="relative h-full w-full">
            <iframe
              title="Google Maps live pickup route"
              src={googleEmbedUrl}
              className="h-full w-full border-0"
              loading="lazy"
              referrerPolicy="no-referrer-when-downgrade"
              allowFullScreen
            />
            <a
              href={googleMapUrl}
              target="_blank"
              rel="noreferrer"
              className="absolute bottom-3 right-3 inline-flex items-center gap-2 rounded-lg bg-[#0f766e] px-3 py-2 text-xs font-bold text-white shadow-md"
            >
              <Navigation className="h-3.5 w-3.5" /> Open live in Google Maps
            </a>
          </div>
        ) : (
        <svg
          viewBox="0 0 800 400"
          className="h-full w-full select-none"
          role="img"
          aria-label="Interactive Vendor Cluster Coordinate Map"
        >
          <defs>
            <pattern id="vh-grid" width="40" height="40" patternUnits="userSpaceOnUse">
              <path d="M 40 0 L 0 0 0 40" fill="none" stroke="#d1e7e4" strokeWidth="1" />
            </pattern>
          </defs>
          <rect width="800" height="400" fill={mapMode === "ride" ? "#e5e7eb" : "url(#vh-grid)"} />
          {mapMode === "ride" && rideMap.tiles.map((tile) => (
            <image
              key={tile.key}
              href={tile.src}
              x={tile.left}
              y={tile.top}
              width="256"
              height="256"
              preserveAspectRatio="none"
            />
          ))}

          {/* Route polyline when route stops are provided */}
          {((mapMode === "ride" && ridePath.length > 1) || projected.stops.length > 1) && (
            <polyline
              fill="none"
              stroke="#0f766e"
              strokeWidth={mapMode === "ride" ? "5" : "3"}
              strokeDasharray={mapMode === "ride" ? "" : "6 4"}
              strokeLinecap="round"
              strokeLinejoin="round"
              points={(mapMode === "ride" ? ridePath : projected.stops).map((s) => `${s.x},${s.y}`).join(" ")}
            />
          )}

          {mapMode === "ride" && rideMap.origin && (
            <g>
              <circle cx={rideMap.origin.x} cy={rideMap.origin.y} r="11" fill="#fff" stroke="#0f766e" strokeWidth="3" />
              <circle cx={rideMap.origin.x} cy={rideMap.origin.y} r="4" fill="#0f766e" />
              <text x={rideMap.origin.x + 14} y={rideMap.origin.y + 4} fontSize="11" fontWeight="700" fill="#115e59">
                Route start
              </text>
            </g>
          )}

          {/* Vendor nodes */}
          {mapMode !== "ride" && projected.nodes.map((node) => {
            const isReady = node.collection_ready || Number(node.eligible_devices) >= 5;
            const radius = Math.min(18, Math.max(7, 6 + Number(node.eligible_devices || 0) * 0.9));
            return (
              <g
                key={node.id}
                className="cursor-pointer"
                onClick={() => setSelected(node)}
              >
                {isReady && (
                  <circle
                    cx={node.x}
                    cy={node.y}
                    r={radius + 6}
                    fill="#42c8b7"
                    opacity="0.22"
                  />
                )}
                <circle
                  cx={node.x}
                  cy={node.y}
                  r={radius}
                  fill={isReady ? "#0f766e" : "#64748b"}
                  stroke="#ffffff"
                  strokeWidth="2"
                />
                <text
                  x={node.x}
                  y={node.y + 3}
                  textAnchor="middle"
                  fontSize="9"
                  fontWeight="700"
                  fill="#ffffff"
                >
                  {node.eligible_devices}
                </text>
              </g>
            );
          })}

          {/* Route stop badges */}
          {(mapMode === "ride" ? rideMap.stops : projected.stops).map((stop) => (
            <g key={`stop-${stop.vendorId}-${stop.sequenceOrder}`}>
              <circle cx={stop.x} cy={stop.y} r="13" fill="#0f766e" stroke="#fff" strokeWidth="2.5" />
              <text x={stop.x} y={stop.y + 4} textAnchor="middle" fontSize="11" fontWeight="700" fill="#fff">
                {stop.sequenceOrder}
              </text>
            </g>
          ))}

          {mapMode === "ride" && riderPosition && ridePath.length > 1 && (
            <g transform={`translate(${riderPosition.x} ${riderPosition.y})`}>
              <circle r="24" fill="#0f766e" opacity="0.13" className="animate-ping" />
              <circle r="17" fill="#ffffff" stroke="#0f766e" strokeWidth="3" />
              <Bike x={-12} y={-12} width={24} height={24} color="#0f766e" strokeWidth={2.2} />
              <text x="0" y="31" textAnchor="middle" fontSize="9" fontWeight="700" fill="#115e59">Rider</text>
            </g>
          )}
        </svg>
        )}

        {mapMode === "ride" && routeStops.length > 0 ? (
          <div className="absolute left-2.5 top-2.5 flex items-center gap-2 rounded-xl border border-teal-200 bg-white/95 px-3 py-2 shadow-md">
            <span className="relative flex h-3 w-3">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-70" />
              <span className="relative inline-flex h-3 w-3 rounded-full bg-emerald-600" />
            </span>
            <span className="text-xs font-bold text-gray-900">
              {riderStatus === "arrived" ? "Rider has arrived" : riderStatus === "assigned" ? "Pickup route assigned" : "Rider is on the way"}
            </span>
            <span className="hidden border-l border-gray-200 pl-2 text-[10px] text-gray-500 sm:inline">Animated route preview · no live GPS feed</span>
          </div>
        ) : (
          <div className="absolute bottom-2.5 left-2.5 flex flex-wrap items-center gap-2 rounded-lg border border-gray-200 bg-white/95 px-3 py-1.5 text-[11px] font-medium text-gray-700 shadow-xs">
            <span className="inline-flex items-center gap-1">
              <span className="h-2.5 w-2.5 rounded-full bg-[#0f766e]" /> Collection-Ready (≥ threshold)
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-2.5 w-2.5 rounded-full bg-slate-500" /> Building Supply
            </span>
            <span className="text-gray-400">·</span>
            <span>Click pin for coordinates & supply</span>
          </div>
        )}

        {mapMode === "ride" && (
          <a
            href="https://www.openstreetmap.org/copyright"
            target="_blank"
            rel="noreferrer"
            className="absolute bottom-1 right-1 rounded bg-white/90 px-1.5 py-0.5 text-[9px] text-gray-600 shadow-sm"
          >
            © OpenStreetMap contributors
          </a>
        )}

        {selected && (
          <div className="absolute top-2.5 right-2.5 max-w-xs rounded-xl border border-teal-200 bg-white p-3 shadow-md">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-xs font-bold text-gray-900">{selected.business_name}</p>
                <p className="text-[11px] text-gray-500">{selected.cluster_zone}</p>
              </div>
              <button
                type="button"
                onClick={() => setSelected(null)}
                className="text-xs font-semibold text-gray-400 hover:text-gray-700"
              >
                Close
              </button>
            </div>
            <div className="mt-2 grid grid-cols-2 gap-1.5 text-[11px]">
              <div className="rounded bg-gray-50 px-2 py-1">
                <span className="text-gray-500">Eligible:</span>{" "}
                <strong className="text-teal-700">{selected.eligible_devices}</strong>
              </div>
              <div className="rounded bg-gray-50 px-2 py-1">
                <span className="text-gray-500">Total:</span>{" "}
                <strong>{selected.total_devices}</strong>
              </div>
            </div>
            <p className="mt-1.5 flex items-center gap-1 text-[11px] text-gray-500">
              <MapPin className="h-3 w-3 text-[#0f766e]" aria-hidden="true" />
              {Number(selected.latitude).toFixed(4)}, {Number(selected.longitude).toFixed(4)}
            </p>
          </div>
        )}
      </div>

      {zoneSummary.length > 0 && (
        <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
          {zoneSummary.map(([zone, stats]) => (
            <div key={zone} className="rounded-xl border border-gray-100 bg-gray-50 px-3 py-2">
              <p className="truncate text-xs font-semibold text-gray-800">{zone}</p>
              <p className="mt-0.5 text-[11px] text-gray-500">
                {stats.count} vendors · <strong className="text-[#0f766e]">{stats.eligible}</strong> eligible · {stats.ready} ready
              </p>
            </div>
          ))}
        </div>
      )}

      {routeStops.length > 0 && (
        <div className="mt-3 flex items-center gap-2 rounded-lg bg-[#ecfdf9] px-3 py-2 text-xs text-[#0f766e]">
          <Navigation className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>
            Showing heuristic route sequence across <strong>{routeStops.length}</strong> vendor stop(s).
          </span>
        </div>
      )}
    </div>
  );
}
