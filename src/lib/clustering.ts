export interface GeoPoint {
  id: string;
  name: string;
  city: string;
  lat: number;
  lng: number;
  deviceCount: number;
  estimatedValue: number;
  preferredSlot?: string;
}

export interface MarketCluster {
  clusterId: string;
  zoneName: string;
  city: string;
  centroidLat: number;
  centroidLng: number;
  vendors: GeoPoint[];
  totalDevices: number;
  totalEstimatedValue: number;
  recommendedBatchReady: boolean;
}

export function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c * 100) / 100;
}

/**
 * Practical distance-based clustering heuristic (MVP).
 * Groups nearby vendors within `maxRadiusKm` into consolidated Market Zones.
 */
export function clusterVendorsByProximity(
  points: GeoPoint[],
  maxRadiusKm = 8,
  minClusterDevices = 5
): MarketCluster[] {
  const visited = new Set<string>();
  const clusters: MarketCluster[] = [];

  const sorted = [...points].sort((a, b) => b.deviceCount - a.deviceCount);

  for (const seed of sorted) {
    if (visited.has(seed.id)) continue;
    visited.add(seed.id);

    const members: GeoPoint[] = [seed];
    for (const candidate of sorted) {
      if (visited.has(candidate.id)) continue;
      const dist = haversineKm(seed.lat, seed.lng, candidate.lat, candidate.lng);
      if (dist <= maxRadiusKm) {
        visited.add(candidate.id);
        members.push(candidate);
      }
    }

    const totalDevices = members.reduce((sum, m) => sum + m.deviceCount, 0);
    const totalEstimatedValue = members.reduce((sum, m) => sum + m.estimatedValue, 0);
    const centroidLat =
      Math.round((members.reduce((sum, m) => sum + m.lat, 0) / members.length) * 10000) / 10000;
    const centroidLng =
      Math.round((members.reduce((sum, m) => sum + m.lng, 0) / members.length) * 10000) / 10000;

    clusters.push({
      clusterId: `Z-${clusters.length + 1}`,
      zoneName: `${seed.city} Hub (${seed.name.split(" ")[0]} Cluster)`,
      city: seed.city,
      centroidLat,
      centroidLng,
      vendors: members,
      totalDevices,
      totalEstimatedValue,
      recommendedBatchReady: totalDevices >= minClusterDevices,
    });
  }

  return clusters;
}

export interface RouteStop {
  vendorId: string;
  vendorName: string;
  address?: string;
  lat: number;
  lng: number;
  deviceCount: number;
  distanceFromPrevKm: number;
  sequenceOrder: number;
  preferredSlot?: string;
}

/**
 * MVP Nearest-Neighbor Route Heuristic.
 * Clearly scoped as an operational MVP heuristic (not a global TSP solver or live traffic feed).
 */
export function buildMvpCollectionRoute(
  startLat: number,
  startLng: number,
  stops: Array<{
    vendorId: string;
    vendorName: string;
    address?: string;
    lat: number;
    lng: number;
    deviceCount: number;
    preferredSlot?: string;
  }>
): {
  orderedStops: RouteStop[];
  totalDistanceKm: number;
  estimatedDurationMin: number;
  estimatedCostInr: number;
  heuristicNote: string;
} {
  const remaining = [...stops];
  const orderedStops: RouteStop[] = [];
  let curLat = startLat;
  let curLng = startLng;
  let totalDistanceKm = 0;

  while (remaining.length > 0) {
    let bestIdx = 0;
    let bestScore = Number.POSITIVE_INFINITY;
    let bestDist = 0;

    for (let i = 0; i < remaining.length; i++) {
      const s = remaining[i];
      const dist = haversineKm(curLat, curLng, s.lat, s.lng);
      // Slight priority boost for higher volume stops
      const score = dist - Math.min(2, s.deviceCount * 0.1);
      if (score < bestScore) {
        bestScore = score;
        bestIdx = i;
        bestDist = dist;
      }
    }

    const chosen = remaining.splice(bestIdx, 1)[0];
    totalDistanceKm += bestDist;
    orderedStops.push({
      ...chosen,
      distanceFromPrevKm: Math.round(bestDist * 100) / 100,
      sequenceOrder: orderedStops.length + 1,
    });
    curLat = chosen.lat;
    curLng = chosen.lng;
  }

  totalDistanceKm = Math.round(totalDistanceKm * 100) / 100;
  const totalDevices = orderedStops.reduce((s, x) => s + x.deviceCount, 0);
  // Travel (~22 km/h urban avg) + 8 min per stop + 2.5 min per device verification
  const travelMin = Math.round((totalDistanceKm / 22) * 60);
  const handlingMin = orderedStops.length * 8 + Math.round(totalDevices * 2.5);
  const estimatedDurationMin = Math.max(20, travelMin + handlingMin);
  // Fixed visit fuel + agent time estimate (INR)
  const estimatedCostInr = Math.round(120 + totalDistanceKm * 14 + orderedStops.length * 45);

  return {
    orderedStops,
    totalDistanceKm,
    estimatedDurationMin,
    estimatedCostInr,
    heuristicNote:
      "MVP Nearest-Neighbor distance & volume heuristic (static coordinate estimates, not live traffic routing).",
  };
}
