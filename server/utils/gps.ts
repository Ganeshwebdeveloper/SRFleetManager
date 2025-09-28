/**
 * GPS utility functions for distance and location calculations
 */

/**
 * Calculate the distance between two GPS coordinates using the Haversine formula
 * @param lat1 Latitude of the first point
 * @param lon1 Longitude of the first point  
 * @param lat2 Latitude of the second point
 * @param lon2 Longitude of the second point
 * @returns Distance in kilometers
 */
export function calculateDistanceKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  // Radius of the Earth in kilometers
  const R = 6371;
  
  // Convert latitude and longitude from degrees to radians
  const lat1Rad = (lat1 * Math.PI) / 180;
  const lon1Rad = (lon1 * Math.PI) / 180;
  const lat2Rad = (lat2 * Math.PI) / 180;
  const lon2Rad = (lon2 * Math.PI) / 180;
  
  // Haversine formula
  const dLat = lat2Rad - lat1Rad;
  const dLon = lon2Rad - lon1Rad;
  
  const a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
            Math.cos(lat1Rad) * Math.cos(lat2Rad) *
            Math.sin(dLon / 2) * Math.sin(dLon / 2);
  
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  
  // Distance in kilometers
  const distance = R * c;
  
  return distance;
}

/**
 * Calculate cumulative distance traveled for a trip based on GPS coordinate history
 * @param coordinates Array of GPS coordinates with lat, lon, and timestamp
 * @returns Total distance traveled in kilometers
 */
export function calculateTripDistance(coordinates: Array<{ lat: number; lon: number; timestamp?: Date }>): number {
  if (coordinates.length < 2) {
    return 0;
  }
  
  let totalDistance = 0;
  
  for (let i = 1; i < coordinates.length; i++) {
    const prevCoord = coordinates[i - 1];
    const currentCoord = coordinates[i];
    
    const segmentDistance = calculateDistanceKm(
      prevCoord.lat,
      prevCoord.lon,
      currentCoord.lat,
      currentCoord.lon
    );
    
    totalDistance += segmentDistance;
  }
  
  return totalDistance;
}

/**
 * Convert string coordinates to numbers for calculation
 * @param lat Latitude as string
 * @param lon Longitude as string
 * @returns Object with numeric lat and lon, or null if invalid
 */
export function parseCoordinates(lat: string, lon: string): { lat: number; lon: number } | null {
  const latNum = parseFloat(lat);
  const lonNum = parseFloat(lon);
  
  if (isNaN(latNum) || isNaN(lonNum)) {
    return null;
  }
  
  // Basic validation for reasonable GPS coordinates
  if (latNum < -90 || latNum > 90 || lonNum < -180 || lonNum > 180) {
    return null;
  }
  
  return { lat: latNum, lon: lonNum };
}