import { type User, type InsertUser, type Vehicle, type InsertVehicle, type Trip, type InsertTrip, type Location, type InsertLocation, type Route, type InsertRoute, type CratesBalance, type InsertCratesBalance, type MonthlyDeduction, type InsertMonthlyDeduction, users, vehicles, trips, locations, routes, cratesBalance, monthlyDeductions } from "@shared/schema";
import { randomUUID } from "crypto";
import { db, initializeDatabase } from "./db";
import { eq, and, sql, desc } from "drizzle-orm";
import bcrypt from "bcrypt";
import { calculateDistanceKm, parseCoordinates } from "./utils/gps";

// modify the interface with any CRUD methods
// you might need

export interface IStorage {
  getUser(id: string): Promise<User | undefined>;
  getUsers(): Promise<User[]>;
  getDrivers(): Promise<User[]>;
  getUserByEmail(email: string): Promise<User | undefined>;
  createUser(user: InsertUser): Promise<User>;
  updateUser(id: string, updates: Partial<InsertUser>): Promise<User | undefined>;
  deleteUser(id: string): Promise<boolean>;
  // Vehicle operations
  getVehicles(): Promise<Vehicle[]>;
  getVehicle(id: string): Promise<Vehicle | undefined>;
  createVehicle(vehicle: InsertVehicle): Promise<Vehicle>;
  updateVehicle(id: string, updates: Partial<InsertVehicle>): Promise<Vehicle | undefined>;
  deleteVehicle(id: string): Promise<boolean>;
  // Trip operations
  getTrips(): Promise<Trip[]>;
  getTripsByDriver(driverId: string): Promise<Trip[]>;
  getTrip(id: string): Promise<Trip | undefined>;
  createTrip(trip: InsertTrip): Promise<Trip>;
  updateTrip(id: string, updates: Partial<InsertTrip>): Promise<Trip | undefined>;
  deleteTrip(id: string): Promise<boolean>;
  // Location operations
  getLocationsByTrip(tripId: string): Promise<Location[]>;
  createLocation(location: InsertLocation): Promise<Location>;
  deleteLocationsByTrip(tripId: string): Promise<boolean>;
  // Database statistics operations
  getDatabaseStats(): Promise<{
    tables: Array<{
      name: string;
      rowCount: number;
      sizeBytes: number;
      sizeMB: number;
      lastUpdated: string;
    }>;
    totalSize: number;
    totalSizeMB: number;
    totalRecords: number;
    memoryUsage: {
      used: number;
      total: number;
      percentage: number;
    };
    connectionCount: number;
    queryCount: number;
    healthStatus: 'healthy' | 'warning' | 'critical';
  }>;
  // Routes operations
  getRoutes(): Promise<Route[]>;
  getActiveRoutes(): Promise<Route[]>;
  getRoute(id: string): Promise<Route | undefined>;
  createRoute(route: InsertRoute): Promise<Route>;
  updateRoute(id: string, updates: Partial<InsertRoute>): Promise<Route | undefined>;
  deleteRoute(id: string): Promise<boolean>;
  // Crates balance operations
  getCratesBalances(): Promise<CratesBalance[]>;
  getCratesBalancesByRoute(routeId: string): Promise<CratesBalance[]>;
  getCratesBalancesByDriver(driverId: string): Promise<CratesBalance[]>;
  getCratesBalancesByDateRange(startDate: string, endDate: string): Promise<CratesBalance[]>;
  getCratesBalanceByRouteAndDate(routeId: string, date: string): Promise<CratesBalance | undefined>;
  createCratesBalance(cratesBalance: InsertCratesBalance): Promise<CratesBalance>;
  updateCratesBalance(id: string, updates: Partial<InsertCratesBalance>): Promise<CratesBalance | undefined>;
  deleteCratesBalance(id: string): Promise<boolean>;
  // Monthly deductions operations
  getMonthlyDeductions(): Promise<MonthlyDeduction[]>;
  getMonthlyDeductionsByRoute(routeId: string): Promise<MonthlyDeduction[]>;
  getMonthlyDeductionsByMonth(month: string): Promise<MonthlyDeduction[]>;
  createMonthlyDeduction(deduction: InsertMonthlyDeduction): Promise<MonthlyDeduction>;
  updateMonthlyDeduction(id: string, updates: Partial<InsertMonthlyDeduction>): Promise<MonthlyDeduction | undefined>;
  deleteMonthlyDeduction(id: string): Promise<boolean>;
}

export class MemStorage implements IStorage {
  private users: Map<string, User>;
  private vehicles: Map<string, Vehicle>;
  private trips: Map<string, Trip>;
  private locations: Map<string, Location>;
  private routes: Map<string, Route>;
  private cratesBalances: Map<string, CratesBalance>;
  private monthlyDeductions: Map<string, MonthlyDeduction>;

  constructor() {
    this.users = new Map();
    this.vehicles = new Map();
    this.trips = new Map();
    this.locations = new Map();
    this.routes = new Map();
    this.cratesBalances = new Map();
    this.monthlyDeductions = new Map();
    
    // Initialize with sample data for testing
    this.initSampleData();
  }

  private async initSampleData() {
    // Create sample admin user (password: admin123)
    const adminUser: User = {
      id: randomUUID(),
      name: "John Admin",
      email: "admin@srlogistics.com",
      password: "$2b$10$ubTkp.g4BDWCejM.hf.63.zkn1Ap73pRxNO2LQvMpO6Yy9TgC0p9a", // bcrypt hash of "admin123"
      role: "admin",
      status: "available",
      createdAt: new Date()
    };
    
    // Create sample driver user (password: driver123)
    const driverUser: User = {
      id: randomUUID(),
      name: "Mike Driver",
      email: "driver@srlogistics.com",
      password: "$2b$10$gAAttSPm6MVsQkKdlFqNUe6hRVjwuU3mqM2ens9UkyFKC7R1w3YzC", // bcrypt hash of "driver123"
      role: "driver",
      status: "available",
      createdAt: new Date()
    };
    
    this.users.set(adminUser.id, adminUser);
    this.users.set(driverUser.id, driverUser);
    
    // Create sample vehicles
    const vehicle1: Vehicle = {
      id: randomUUID(),
      numberPlate: "TRK-001",
      type: "Truck",
      status: "available",
      model: "Volvo FH16",
      year: "2023",
      fuelType: "diesel",
      capacity: "25000",
      mileage: "85000",
      createdAt: new Date()
    };
    
    const vehicle2: Vehicle = {
      id: randomUUID(),
      numberPlate: "VAN-205",
      type: "Van",
      status: "in_use",
      model: "Mercedes Sprinter",
      year: "2022",
      fuelType: "diesel",
      capacity: "3500",
      mileage: "45000",
      createdAt: new Date()
    };
    
    this.vehicles.set(vehicle1.id, vehicle1);
    this.vehicles.set(vehicle2.id, vehicle2);
    
    // Create sample trip
    const trip1: Trip = {
      id: randomUUID(),
      driverId: driverUser.id,
      vehicleId: vehicle2.id,
      route: "Warehouse A → Customer Site",
      status: "assigned",
      startLocation: "Warehouse A",
      endLocation: "Customer Site",
      distance: "45.5",
      currentSpeed: null,
      estimatedDuration: "2.5",
      fuelConsumed: null,
      driverWage: "1500.00",
      priority: "medium",
      notes: "Standard delivery",
      startTime: null,
      endTime: null,
      createdAt: new Date()
    };
    
    this.trips.set(trip1.id, trip1);

    // Create sample routes for crates management
    const route1: Route = {
      id: randomUUID(),
      name: "City Center Route",
      startLocation: "Main Warehouse",
      endLocation: "Downtown Distribution Center",
      maxCrates: "50",
      isActive: true,
      createdAt: new Date()
    };

    const route2: Route = {
      id: randomUUID(),
      name: "Suburb Delivery Route",
      startLocation: "Main Warehouse", 
      endLocation: "Suburban Hub",
      maxCrates: "30",
      isActive: true,
      createdAt: new Date()
    };

    this.routes.set(route1.id, route1);
    this.routes.set(route2.id, route2);

    // Create sample crates balance records
    const today = new Date().toISOString().split('T')[0];
    const cratesBalance1: CratesBalance = {
      id: randomUUID(),
      routeId: route1.id,
      driverId: driverUser.id,
      date: today,
      cratesCount: "45",
      notes: "Regular delivery run",
      createdAt: new Date()
    };

    this.cratesBalances.set(cratesBalance1.id, cratesBalance1);
  }

  async getUser(id: string): Promise<User | undefined> {
    return this.users.get(id);
  }

  async getUsers(): Promise<User[]> {
    return Array.from(this.users.values());
  }

  async getDrivers(): Promise<User[]> {
    return Array.from(this.users.values()).filter(user => user.role === 'driver');
  }

  async getUserByEmail(email: string): Promise<User | undefined> {
    return Array.from(this.users.values()).find(
      (user) => user.email === email,
    );
  }

  async createUser(insertUser: InsertUser): Promise<User> {
    const id = randomUUID();
    const user: User = { 
      ...insertUser, 
      id, 
      createdAt: new Date(),
      role: insertUser.role as "admin" | "driver",
      status: (insertUser.status as "available" | "on_trip") || "available"
    };
    this.users.set(id, user);
    return user;
  }

  async updateUser(id: string, updates: Partial<InsertUser>): Promise<User | undefined> {
    const user = this.users.get(id);
    if (!user) return undefined;
    
    const updatedUser: User = { 
      ...user, 
      ...updates,
      role: (updates.role || user.role) as "admin" | "driver",
      status: (updates.status as "available" | "on_trip") || user.status
    };
    this.users.set(id, updatedUser);
    return updatedUser;
  }

  async deleteUser(id: string): Promise<boolean> {
    return this.users.delete(id);
  }

  // Vehicle operations
  async getVehicles(): Promise<Vehicle[]> {
    return Array.from(this.vehicles.values());
  }

  async getVehicle(id: string): Promise<Vehicle | undefined> {
    return this.vehicles.get(id);
  }

  async createVehicle(insertVehicle: InsertVehicle): Promise<Vehicle> {
    const id = randomUUID();
    const vehicle: Vehicle = { 
      id, 
      createdAt: new Date(),
      numberPlate: insertVehicle.numberPlate,
      type: insertVehicle.type,
      status: insertVehicle.status as "available" | "in_use" | "maintenance",
      model: insertVehicle.model || null,
      year: insertVehicle.year || null,
      fuelType: insertVehicle.fuelType as "diesel" | "petrol" | "electric" | "hybrid" | null,
      capacity: insertVehicle.capacity || null,
      mileage: insertVehicle.mileage || null
    };
    this.vehicles.set(id, vehicle);
    return vehicle;
  }

  async updateVehicle(id: string, updates: Partial<InsertVehicle>): Promise<Vehicle | undefined> {
    const vehicle = this.vehicles.get(id);
    if (!vehicle) return undefined;
    
    const updatedVehicle: Vehicle = { 
      ...vehicle, 
      ...updates,
      status: (updates.status || vehicle.status) as "available" | "in_use" | "maintenance",
      fuelType: (updates.fuelType || vehicle.fuelType) as "diesel" | "petrol" | "electric" | "hybrid" | null
    };
    this.vehicles.set(id, updatedVehicle);
    return updatedVehicle;
  }

  async deleteVehicle(id: string): Promise<boolean> {
    return this.vehicles.delete(id);
  }

  // Trip operations
  async getTrips(): Promise<Trip[]> {
    return Array.from(this.trips.values());
  }

  async getTripsByDriver(driverId: string): Promise<Trip[]> {
    return Array.from(this.trips.values()).filter(trip => trip.driverId === driverId);
  }

  async getTrip(id: string): Promise<Trip | undefined> {
    return this.trips.get(id);
  }

  async createTrip(insertTrip: InsertTrip): Promise<Trip> {
    const id = randomUUID();
    const trip: Trip = { 
      id, 
      createdAt: new Date(),
      driverId: insertTrip.driverId,
      vehicleId: insertTrip.vehicleId,
      route: insertTrip.route,
      status: insertTrip.status as "assigned" | "in_progress" | "completed" | "cancelled",
      startLocation: insertTrip.startLocation || null,
      endLocation: insertTrip.endLocation || null,
      distance: insertTrip.distance || null,
      currentSpeed: null,
      estimatedDuration: insertTrip.estimatedDuration || null,
      fuelConsumed: insertTrip.fuelConsumed || null,
      driverWage: insertTrip.driverWage || null,
      priority: (insertTrip.priority || "medium") as "low" | "medium" | "high" | "urgent",
      notes: insertTrip.notes || null,
      startTime: null,
      endTime: null
    };
    this.trips.set(id, trip);
    return trip;
  }

  async updateTrip(id: string, updates: Partial<InsertTrip & { startTime?: Date; endTime?: Date }>): Promise<Trip | undefined> {
    const trip = this.trips.get(id);
    if (!trip) return undefined;
    
    const updatedTrip: Trip = { 
      ...trip, 
      ...updates,
      status: (updates.status || trip.status) as "assigned" | "in_progress" | "completed" | "cancelled",
      priority: (updates.priority || trip.priority) as "low" | "medium" | "high" | "urgent"
    };
    this.trips.set(id, updatedTrip);
    return updatedTrip;
  }

  async deleteTrip(id: string): Promise<boolean> {
    return this.trips.delete(id);
  }

  // Location operations
  async getLocationsByTrip(tripId: string): Promise<Location[]> {
    return Array.from(this.locations.values()).filter(location => location.tripId === tripId);
  }

  async createLocation(insertLocation: InsertLocation): Promise<Location> {
    const id = randomUUID();
    const location: Location = { 
      id, 
      tripId: insertLocation.tripId,
      latitude: insertLocation.latitude,
      longitude: insertLocation.longitude,
      altitude: insertLocation.altitude || null,
      speed: insertLocation.speed || null,
      heading: insertLocation.heading || null,
      accuracy: insertLocation.accuracy || null,
      timestamp: new Date()
    };
    this.locations.set(id, location);
    
    // Update trip's current speed and distance
    const trip = this.trips.get(insertLocation.tripId);
    if (trip) {
      let updatedTrip: Trip = { ...trip };
      
      // Update current speed if provided
      if (insertLocation.speed != null) {
        updatedTrip.currentSpeed = insertLocation.speed;
      }
      
      // Calculate and update distance if this isn't the first location
      const existingLocations = Array.from(this.locations.values())
        .filter(loc => loc.tripId === insertLocation.tripId && loc.id !== id)
        .sort((a, b) => new Date(a.timestamp!).getTime() - new Date(b.timestamp!).getTime());
      
      if (existingLocations.length > 0) {
        const lastLocation = existingLocations[existingLocations.length - 1];
        const lastCoords = parseCoordinates(lastLocation.latitude, lastLocation.longitude);
        const newCoords = parseCoordinates(insertLocation.latitude, insertLocation.longitude);
        
        if (lastCoords && newCoords) {
          const segmentDistance = calculateDistanceKm(
            lastCoords.lat, lastCoords.lon,
            newCoords.lat, newCoords.lon
          );
          
          const currentDistance = parseFloat(trip.distance || "0");
          const newDistance = currentDistance + segmentDistance;
          updatedTrip.distance = newDistance.toFixed(2);
        }
      }
      
      this.trips.set(insertLocation.tripId, updatedTrip);
    }
    
    return location;
  }

  async deleteLocationsByTrip(tripId: string): Promise<boolean> {
    const locationsToDelete = Array.from(this.locations.entries())
      .filter(([, location]) => location.tripId === tripId)
      .map(([id]) => id);
    
    let deletedCount = 0;
    for (const locationId of locationsToDelete) {
      if (this.locations.delete(locationId)) {
        deletedCount++;
      }
    }
    
    return deletedCount > 0;
  }

  async getDatabaseStats() {
    // Calculate mock statistics for in-memory storage
    const usersCount = this.users.size;
    const vehiclesCount = this.vehicles.size;
    const tripsCount = this.trips.size;
    const locationsCount = this.locations.size;

    const tables = [
      {
        name: 'users',
        rowCount: usersCount,
        sizeBytes: usersCount * 200, // estimated bytes per record
        sizeMB: (usersCount * 200) / (1024 * 1024),
        lastUpdated: new Date().toISOString()
      },
      {
        name: 'vehicles',
        rowCount: vehiclesCount,
        sizeBytes: vehiclesCount * 300,
        sizeMB: (vehiclesCount * 300) / (1024 * 1024),
        lastUpdated: new Date().toISOString()
      },
      {
        name: 'trips',
        rowCount: tripsCount,
        sizeBytes: tripsCount * 400,
        sizeMB: (tripsCount * 400) / (1024 * 1024),
        lastUpdated: new Date().toISOString()
      },
      {
        name: 'locations',
        rowCount: locationsCount,
        sizeBytes: locationsCount * 150,
        sizeMB: (locationsCount * 150) / (1024 * 1024),
        lastUpdated: new Date().toISOString()
      }
    ];

    const totalRecords = usersCount + vehiclesCount + tripsCount + locationsCount;
    const totalSize = tables.reduce((sum, table) => sum + table.sizeBytes, 0);
    const totalSizeMB = totalSize / (1024 * 1024);

    // Mock memory usage (for demonstration)
    const memoryUsed = totalSize;
    const memoryTotal = 50 * 1024 * 1024; // 50MB mock limit
    const memoryPercentage = Math.min((memoryUsed / memoryTotal) * 100, 100);

    let healthStatus: 'healthy' | 'warning' | 'critical' = 'healthy';
    if (memoryPercentage > 80) healthStatus = 'critical';
    else if (memoryPercentage > 60) healthStatus = 'warning';

    return {
      tables,
      totalSize,
      totalSizeMB,
      totalRecords,
      memoryUsage: {
        used: memoryUsed,
        total: memoryTotal,
        percentage: Math.round(memoryPercentage)
      },
      connectionCount: 1, // In-memory has single connection
      queryCount: totalRecords * 2, // Mock query count
      healthStatus
    };
  }

  // Routes operations
  async getRoutes(): Promise<Route[]> {
    return Array.from(this.routes.values());
  }

  async getActiveRoutes(): Promise<Route[]> {
    return Array.from(this.routes.values()).filter(route => route.isActive);
  }

  async getRoute(id: string): Promise<Route | undefined> {
    return this.routes.get(id);
  }

  async createRoute(insertRoute: InsertRoute): Promise<Route> {
    const id = randomUUID();
    const route: Route = {
      id,
      createdAt: new Date(),
      name: insertRoute.name,
      startLocation: insertRoute.startLocation,
      endLocation: insertRoute.endLocation,
      maxCrates: insertRoute.maxCrates,
      isActive: insertRoute.isActive ?? true
    };
    this.routes.set(id, route);
    return route;
  }

  async updateRoute(id: string, updates: Partial<InsertRoute>): Promise<Route | undefined> {
    const route = this.routes.get(id);
    if (!route) return undefined;

    const updatedRoute: Route = { ...route, ...updates };
    this.routes.set(id, updatedRoute);
    return updatedRoute;
  }

  async deleteRoute(id: string): Promise<boolean> {
    return this.routes.delete(id);
  }

  // Crates balance operations
  async getCratesBalances(): Promise<CratesBalance[]> {
    return Array.from(this.cratesBalances.values());
  }

  async getCratesBalancesByRoute(routeId: string): Promise<CratesBalance[]> {
    return Array.from(this.cratesBalances.values()).filter(balance => balance.routeId === routeId);
  }

  async getCratesBalancesByDriver(driverId: string): Promise<CratesBalance[]> {
    return Array.from(this.cratesBalances.values()).filter(balance => balance.driverId === driverId);
  }

  async getCratesBalancesByDateRange(startDate: string, endDate: string): Promise<CratesBalance[]> {
    return Array.from(this.cratesBalances.values()).filter(balance => 
      balance.date >= startDate && balance.date <= endDate
    );
  }

  async getCratesBalanceByRouteAndDate(routeId: string, date: string): Promise<CratesBalance | undefined> {
    return Array.from(this.cratesBalances.values()).find(balance => 
      balance.routeId === routeId && balance.date === date
    );
  }

  async createCratesBalance(insertCratesBalance: InsertCratesBalance): Promise<CratesBalance> {
    const id = randomUUID();
    const cratesBalance: CratesBalance = {
      id,
      createdAt: new Date(),
      routeId: insertCratesBalance.routeId,
      driverId: insertCratesBalance.driverId,
      date: insertCratesBalance.date,
      cratesCount: insertCratesBalance.cratesCount,
      notes: insertCratesBalance.notes || null
    };
    this.cratesBalances.set(id, cratesBalance);
    return cratesBalance;
  }

  async updateCratesBalance(id: string, updates: Partial<InsertCratesBalance>): Promise<CratesBalance | undefined> {
    const cratesBalance = this.cratesBalances.get(id);
    if (!cratesBalance) return undefined;

    const updatedCratesBalance: CratesBalance = { ...cratesBalance, ...updates };
    this.cratesBalances.set(id, updatedCratesBalance);
    return updatedCratesBalance;
  }

  async deleteCratesBalance(id: string): Promise<boolean> {
    return this.cratesBalances.delete(id);
  }

  // Monthly deductions operations
  async getMonthlyDeductions(): Promise<MonthlyDeduction[]> {
    return Array.from(this.monthlyDeductions.values());
  }

  async getMonthlyDeductionsByRoute(routeId: string): Promise<MonthlyDeduction[]> {
    return Array.from(this.monthlyDeductions.values()).filter(deduction => deduction.routeId === routeId);
  }

  async getMonthlyDeductionsByMonth(month: string): Promise<MonthlyDeduction[]> {
    return Array.from(this.monthlyDeductions.values()).filter(deduction => deduction.month === month);
  }

  async createMonthlyDeduction(insertMonthlyDeduction: InsertMonthlyDeduction): Promise<MonthlyDeduction> {
    const id = randomUUID();
    const monthlyDeduction: MonthlyDeduction = {
      id,
      processedAt: new Date(),
      routeId: insertMonthlyDeduction.routeId,
      month: insertMonthlyDeduction.month,
      totalCratesDeducted: insertMonthlyDeduction.totalCratesDeducted,
      reason: insertMonthlyDeduction.reason || null
    };
    this.monthlyDeductions.set(id, monthlyDeduction);
    return monthlyDeduction;
  }

  async updateMonthlyDeduction(id: string, updates: Partial<InsertMonthlyDeduction>): Promise<MonthlyDeduction | undefined> {
    const monthlyDeduction = this.monthlyDeductions.get(id);
    if (!monthlyDeduction) return undefined;

    const updatedMonthlyDeduction: MonthlyDeduction = { ...monthlyDeduction, ...updates };
    this.monthlyDeductions.set(id, updatedMonthlyDeduction);
    return updatedMonthlyDeduction;
  }

  async deleteMonthlyDeduction(id: string): Promise<boolean> {
    return this.monthlyDeductions.delete(id);
  }
}

// Database storage implementation
export class DatabaseStorage implements IStorage {
  async getUser(id: string): Promise<User | undefined> {
    const result = await db.select().from(users).where(eq(users.id, id)).limit(1);
    return result[0];
  }

  async getUsers(): Promise<User[]> {
    return await db.select().from(users);
  }

  async getDrivers(): Promise<User[]> {
    return await db.select().from(users).where(eq(users.role, 'driver'));
  }

  async getUserByEmail(email: string): Promise<User | undefined> {
    const result = await db.select().from(users).where(eq(users.email, email)).limit(1);
    return result[0];
  }

  async createUser(insertUser: InsertUser): Promise<User> {
    const result = await db.insert(users).values([{
      ...insertUser,
      role: insertUser.role as "admin" | "driver"
    }]).returning();
    return result[0];
  }

  async updateUser(id: string, updates: Partial<InsertUser>): Promise<User | undefined> {
    const result = await db.update(users)
      .set(updates as any)
      .where(eq(users.id, id))
      .returning();
    return result[0];
  }

  async deleteUser(id: string): Promise<boolean> {
    const result = await db.delete(users).where(eq(users.id, id)).returning();
    return result.length > 0;
  }

  // Vehicle operations
  async getVehicles(): Promise<Vehicle[]> {
    return await db.select().from(vehicles);
  }

  async getVehicle(id: string): Promise<Vehicle | undefined> {
    const result = await db.select().from(vehicles).where(eq(vehicles.id, id)).limit(1);
    return result[0];
  }

  async createVehicle(insertVehicle: InsertVehicle): Promise<Vehicle> {
    const result = await db.insert(vehicles).values([{
      ...insertVehicle,
      status: insertVehicle.status as "available" | "in_use" | "maintenance"
    }]).returning();
    return result[0];
  }

  async updateVehicle(id: string, updates: Partial<InsertVehicle>): Promise<Vehicle | undefined> {
    const result = await db.update(vehicles)
      .set(updates as any)
      .where(eq(vehicles.id, id))
      .returning();
    return result[0];
  }

  async deleteVehicle(id: string): Promise<boolean> {
    const result = await db.delete(vehicles).where(eq(vehicles.id, id)).returning();
    return result.length > 0;
  }

  // Trip operations
  async getTrips(): Promise<Trip[]> {
    return await db.select().from(trips);
  }

  async getTripsByDriver(driverId: string): Promise<Trip[]> {
    return await db.select().from(trips).where(eq(trips.driverId, driverId));
  }

  async getTrip(id: string): Promise<Trip | undefined> {
    const result = await db.select().from(trips).where(eq(trips.id, id)).limit(1);
    return result[0];
  }

  async createTrip(insertTrip: InsertTrip): Promise<Trip> {
    const result = await db.insert(trips).values([{
      ...insertTrip,
      status: insertTrip.status as "assigned" | "in_progress" | "completed" | "cancelled"
    }]).returning();
    return result[0];
  }

  async updateTrip(id: string, updates: Partial<InsertTrip & { startTime?: Date; endTime?: Date }>): Promise<Trip | undefined> {
    const result = await db.update(trips)
      .set(updates as any)
      .where(eq(trips.id, id))
      .returning();
    return result[0];
  }

  async deleteTrip(id: string): Promise<boolean> {
    try {
      // First delete all locations associated with this trip
      await db.delete(locations).where(eq(locations.tripId, id));
      
      // Then delete the trip itself
      const result = await db.delete(trips).where(eq(trips.id, id)).returning();
      return result.length > 0;
    } catch (error) {
      console.error('Error deleting trip:', error);
      throw error;
    }
  }

  // Location operations
  async getLocationsByTrip(tripId: string): Promise<Location[]> {
    return await db.select().from(locations).where(eq(locations.tripId, tripId));
  }

  async createLocation(insertLocation: InsertLocation): Promise<Location> {
    const result = await db.insert(locations).values([insertLocation]).returning();
    
    // Get trip and existing locations for distance calculation
    const trip = await db.select().from(trips).where(eq(trips.id, insertLocation.tripId)).limit(1);
    if (trip.length > 0) {
      const currentTrip = trip[0];
      const updates: Partial<Trip> = {};
      
      // Update current speed if provided
      if (insertLocation.speed != null) {
        updates.currentSpeed = insertLocation.speed;
      }
      
      // Calculate and update distance if this isn't the first location
      const existingLocations = await db.select()
        .from(locations)
        .where(eq(locations.tripId, insertLocation.tripId));
      
      if (existingLocations.length > 1) { // More than 1 because we just inserted one
        // Sort by timestamp to get the previous location
        const sortedLocations = existingLocations.sort((a: Location, b: Location) => 
          new Date(a.timestamp!).getTime() - new Date(b.timestamp!).getTime()
        );
        
        // Get the second-to-last location (the one before this new one)
        const lastLocation = sortedLocations[sortedLocations.length - 2];
        const lastCoords = parseCoordinates(lastLocation.latitude, lastLocation.longitude);
        const newCoords = parseCoordinates(insertLocation.latitude, insertLocation.longitude);
        
        if (lastCoords && newCoords) {
          const segmentDistance = calculateDistanceKm(
            lastCoords.lat, lastCoords.lon,
            newCoords.lat, newCoords.lon
          );
          
          const currentDistance = parseFloat(currentTrip.distance || "0");
          const newDistance = currentDistance + segmentDistance;
          updates.distance = newDistance.toFixed(2);
        }
      }
      
      // Update trip with new speed and/or distance
      if (Object.keys(updates).length > 0) {
        await db.update(trips)
          .set(updates as any)
          .where(eq(trips.id, insertLocation.tripId));
      }
    }
    
    return result[0];
  }

  async deleteLocationsByTrip(tripId: string): Promise<boolean> {
    try {
      const result = await db.delete(locations).where(eq(locations.tripId, tripId)).returning();
      return result.length > 0;
    } catch (error) {
      console.error('Error deleting locations by trip:', error);
      throw error;
    }
  }

  async getDatabaseStats() {
    try {
      // Get row counts for each table
      const usersCount = await db.select({ count: sql`count(*)` }).from(users);
      const vehiclesCount = await db.select({ count: sql`count(*)` }).from(vehicles);
      const tripsCount = await db.select({ count: sql`count(*)` }).from(trips);
      const locationsCount = await db.select({ count: sql`count(*)` }).from(locations);

      // PostgreSQL table size queries - using a safer approach
      let tableSizeData: any[] = [];
      try {
        const tableSizes = await db.execute(sql`
          SELECT 
            schemaname as schema_name,
            tablename as table_name,
            pg_total_relation_size(schemaname||'.'||tablename) as size_bytes,
            pg_total_relation_size(schemaname||'.'||tablename)/(1024*1024) as size_mb
          FROM pg_tables 
          WHERE schemaname = 'public'
          AND tablename IN ('users', 'vehicles', 'trips', 'locations')
        `);
        
        // Handle different result structures (rows property vs direct array)
        tableSizeData = tableSizes.rows || tableSizes || [];
      } catch (error) {
        console.error('Error getting table sizes:', error);
        tableSizeData = [];
      }

      const findTableSize = (tableName: string) => {
        const tableData = tableSizeData.find((t: any) => t.table_name === tableName);
        return {
          sizeBytes: Number(tableData?.size_bytes || 0),
          sizeMB: Number(tableData?.size_mb || 0)
        };
      };

      const tables = [
        {
          name: 'users',
          rowCount: Number(usersCount[0]?.count || 0),
          ...findTableSize('users'),
          lastUpdated: new Date().toISOString()
        },
        {
          name: 'vehicles',
          rowCount: Number(vehiclesCount[0]?.count || 0),
          ...findTableSize('vehicles'),
          lastUpdated: new Date().toISOString()
        },
        {
          name: 'trips',
          rowCount: Number(tripsCount[0]?.count || 0),
          ...findTableSize('trips'),
          lastUpdated: new Date().toISOString()
        },
        {
          name: 'locations',
          rowCount: Number(locationsCount[0]?.count || 0),
          ...findTableSize('locations'),
          lastUpdated: new Date().toISOString()
        }
      ];

      const totalRecords = tables.reduce((sum, table) => sum + table.rowCount, 0);
      const totalSize = tables.reduce((sum, table) => sum + table.sizeBytes, 0);
      const totalSizeMB = totalSize / (1024 * 1024);

      // Get database connection and activity stats
      let connectionCount = 1;
      try {
        const dbStats = await db.execute(sql`
          SELECT 
            (SELECT count(*) FROM pg_stat_activity WHERE state = 'active') as active_connections,
            (SELECT sum(numbackends) FROM pg_stat_database) as total_connections
        `);
        
        // Handle different result structures (rows property vs direct array)
        const statsData = dbStats.rows || dbStats || [];
        connectionCount = Number(statsData[0]?.active_connections || 1);
      } catch (error) {
        console.error('Error getting connection stats:', error);
        connectionCount = 1;
      }
      
      // Memory usage (mock for demonstration - real implementation would need system queries)
      const memoryUsed = totalSize;
      const memoryTotal = 100 * 1024 * 1024; // 100MB mock limit
      const memoryPercentage = Math.min((memoryUsed / memoryTotal) * 100, 100);

      let healthStatus: 'healthy' | 'warning' | 'critical' = 'healthy';
      if (memoryPercentage > 80) healthStatus = 'critical';
      else if (memoryPercentage > 60) healthStatus = 'warning';

      return {
        tables,
        totalSize,
        totalSizeMB,
        totalRecords,
        memoryUsage: {
          used: memoryUsed,
          total: memoryTotal,
          percentage: Math.round(memoryPercentage)
        },
        connectionCount,
        queryCount: totalRecords * 3, // Mock query count
        healthStatus
      };
    } catch (error) {
      console.error('Error getting database stats:', error);
      // Return fallback stats if database queries fail
      return {
        tables: [],
        totalSize: 0,
        totalSizeMB: 0,
        totalRecords: 0,
        memoryUsage: {
          used: 0,
          total: 100 * 1024 * 1024,
          percentage: 0
        },
        connectionCount: 0,
        queryCount: 0,
        healthStatus: 'critical' as const
      };
    }
  }

  // Routes operations
  async getRoutes(): Promise<Route[]> {
    return await db.select().from(routes);
  }

  async getActiveRoutes(): Promise<Route[]> {
    return await db.select().from(routes).where(eq(routes.isActive, true));
  }

  async getRoute(id: string): Promise<Route | undefined> {
    const result = await db.select().from(routes).where(eq(routes.id, id)).limit(1);
    return result[0];
  }

  async createRoute(insertRoute: InsertRoute): Promise<Route> {
    const result = await db.insert(routes).values([insertRoute]).returning();
    return result[0];
  }

  async updateRoute(id: string, updates: Partial<InsertRoute>): Promise<Route | undefined> {
    const result = await db.update(routes)
      .set(updates as any)
      .where(eq(routes.id, id))
      .returning();
    return result[0];
  }

  async deleteRoute(id: string): Promise<boolean> {
    const result = await db.delete(routes).where(eq(routes.id, id)).returning();
    return result.length > 0;
  }

  // Crates balance operations
  async getCratesBalances(): Promise<CratesBalance[]> {
    return await db.select().from(cratesBalance).orderBy(desc(cratesBalance.date));
  }

  async getCratesBalancesByRoute(routeId: string): Promise<CratesBalance[]> {
    return await db.select().from(cratesBalance)
      .where(eq(cratesBalance.routeId, routeId))
      .orderBy(desc(cratesBalance.date));
  }

  async getCratesBalancesByDriver(driverId: string): Promise<CratesBalance[]> {
    return await db.select().from(cratesBalance)
      .where(eq(cratesBalance.driverId, driverId))
      .orderBy(desc(cratesBalance.date));
  }

  async getCratesBalancesByDateRange(startDate: string, endDate: string): Promise<CratesBalance[]> {
    return await db.select().from(cratesBalance)
      .where(and(
        sql`${cratesBalance.date} >= ${startDate}`,
        sql`${cratesBalance.date} <= ${endDate}`
      ))
      .orderBy(desc(cratesBalance.date));
  }

  async getCratesBalanceByRouteAndDate(routeId: string, date: string): Promise<CratesBalance | undefined> {
    const result = await db.select().from(cratesBalance)
      .where(and(
        eq(cratesBalance.routeId, routeId),
        eq(cratesBalance.date, date)
      ))
      .limit(1);
    return result[0];
  }

  async createCratesBalance(insertCratesBalance: InsertCratesBalance): Promise<CratesBalance> {
    const result = await db.insert(cratesBalance).values([insertCratesBalance]).returning();
    return result[0];
  }

  async updateCratesBalance(id: string, updates: Partial<InsertCratesBalance>): Promise<CratesBalance | undefined> {
    const result = await db.update(cratesBalance)
      .set(updates as any)
      .where(eq(cratesBalance.id, id))
      .returning();
    return result[0];
  }

  async deleteCratesBalance(id: string): Promise<boolean> {
    const result = await db.delete(cratesBalance).where(eq(cratesBalance.id, id)).returning();
    return result.length > 0;
  }

  // Monthly deductions operations
  async getMonthlyDeductions(): Promise<MonthlyDeduction[]> {
    return await db.select().from(monthlyDeductions).orderBy(desc(monthlyDeductions.processedAt));
  }

  async getMonthlyDeductionsByRoute(routeId: string): Promise<MonthlyDeduction[]> {
    return await db.select().from(monthlyDeductions)
      .where(eq(monthlyDeductions.routeId, routeId))
      .orderBy(desc(monthlyDeductions.processedAt));
  }

  async getMonthlyDeductionsByMonth(month: string): Promise<MonthlyDeduction[]> {
    return await db.select().from(monthlyDeductions)
      .where(eq(monthlyDeductions.month, month))
      .orderBy(desc(monthlyDeductions.processedAt));
  }

  async createMonthlyDeduction(insertMonthlyDeduction: InsertMonthlyDeduction): Promise<MonthlyDeduction> {
    const result = await db.insert(monthlyDeductions).values([insertMonthlyDeduction]).returning();
    return result[0];
  }

  async updateMonthlyDeduction(id: string, updates: Partial<InsertMonthlyDeduction>): Promise<MonthlyDeduction | undefined> {
    const result = await db.update(monthlyDeductions)
      .set(updates as any)
      .where(eq(monthlyDeductions.id, id))
      .returning();
    return result[0];
  }

  async deleteMonthlyDeduction(id: string): Promise<boolean> {
    const result = await db.delete(monthlyDeductions).where(eq(monthlyDeductions.id, id)).returning();
    return result.length > 0;
  }
}

// Initialize sample data for demonstration
async function initSampleData() {
  try {
    // Check if data already exists
    const existingUsers = await db.select().from(users).limit(1);
    if (existingUsers.length > 0) {
      console.log("Sample data already exists, skipping initialization");
      return;
    }

    console.log("Initializing sample data...");

    // Create sample admin user (password: admin123)
    const adminUser = await db.insert(users).values([{
      name: "John Admin",
      email: "admin@srlogistics.com",
      password: "$2b$10$ubTkp.g4BDWCejM.hf.63.zkn1Ap73pRxNO2LQvMpO6Yy9TgC0p9a", // bcrypt hash of "admin123"
      role: "admin" as const
    }]).returning();
    
    // Create sample driver user (password: driver123)
    const driverUser = await db.insert(users).values([{
      name: "Mike Driver",
      email: "driver@srlogistics.com",
      password: "$2b$10$gAAttSPm6MVsQkKdlFqNUe6hRVjwuU3mqM2ens9UkyFKC7R1w3YzC", // bcrypt hash of "driver123"
      role: "driver" as const
    }]).returning();
    
    // Create sample vehicles
    const vehicle1 = await db.insert(vehicles).values([{
      numberPlate: "TRK-001",
      type: "Truck",
      status: "available" as const
    }]).returning();
    
    const vehicle2 = await db.insert(vehicles).values([{
      numberPlate: "VAN-205",
      type: "Van",
      status: "in_use" as const
    }]).returning();
    
    // Create sample trip
    await db.insert(trips).values([{
      driverId: driverUser[0].id,
      vehicleId: vehicle2[0].id,
      route: "Warehouse A → Customer Site",
      status: "assigned" as const
    }]);

    console.log("Sample data initialized successfully");
  } catch (error) {
    console.error("Error initializing sample data:", error);
  }
}

// Initialize storage with proper database connectivity check
let storage: IStorage;

async function initializeStorage(): Promise<IStorage> {
  const dbConnection = await initializeDatabase();
  
  if (dbConnection) {
    console.log("Using database storage");
    storage = new DatabaseStorage();
    // Initialize sample data for database
    try {
      await initSampleData();
    } catch (error) {
      console.error("Failed to initialize sample data, falling back to in-memory storage:", error);
      storage = new MemStorage();
    }
  } else {
    console.log("Using in-memory storage");
    storage = new MemStorage();
  }
  
  return storage;
}

// Initialize storage asynchronously but export synchronously for compatibility
storage = new MemStorage(); // Default fallback

initializeStorage().then((initializedStorage) => {
  storage = initializedStorage;
}).catch((error) => {
  console.error("Storage initialization failed, using in-memory storage:", error);
  storage = new MemStorage();
});

export { storage };
