import { useState } from "react";
import * as React from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { 
  Dialog, 
  DialogContent, 
  DialogDescription, 
  DialogHeader, 
  DialogTitle,
  DialogTrigger 
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { 
  Package, 
  Plus, 
  Edit, 
  Trash2, 
  Search,
  Calendar,
  User,
  Route,
  Minus,
  Download,
  FileText,
  FileSpreadsheet,
  TrendingDown
} from "lucide-react";
import { motion } from "framer-motion";
import { useQuery, useMutation } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { 
  CratesBalance as CratesBalanceType, 
  Route as RouteType, 
  User as UserType, 
  MonthlyDeduction,
  InsertCratesBalance, 
  InsertRoute,
  InsertMonthlyDeduction,
  insertCratesBalanceSchema,
  insertRouteSchema,
  insertMonthlyDeductionSchema
} from "@shared/schema";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { exportCratesBalanceToPDF, exportCratesBalanceToExcel } from "@/utils/exportUtils";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";

const cratesBalanceFormSchema = insertCratesBalanceSchema.extend({
  routeId: insertCratesBalanceSchema.shape.routeId.min(1, "Route is required"),
  driverId: insertCratesBalanceSchema.shape.driverId.min(1, "Driver is required"),
  date: insertCratesBalanceSchema.shape.date.min(1, "Date is required"),
  cratesCount: insertCratesBalanceSchema.shape.cratesCount.min(1, "Crates count is required"),
});

const routeFormSchema = insertRouteSchema.extend({
  name: insertRouteSchema.shape.name.min(1, "Route name is required"),
  startLocation: insertRouteSchema.shape.startLocation.min(1, "Start location is required"),
  endLocation: insertRouteSchema.shape.endLocation.min(1, "End location is required"),
  maxCrates: insertRouteSchema.shape.maxCrates.min(1, "Maximum crates is required"),
});

const monthlyDeductionFormSchema = insertMonthlyDeductionSchema.extend({
  routeId: insertMonthlyDeductionSchema.shape.routeId.min(1, "Route is required"),
  month: insertMonthlyDeductionSchema.shape.month.min(1, "Month is required"),
  totalCratesDeducted: insertMonthlyDeductionSchema.shape.totalCratesDeducted.min(1, "Deduction amount is required"),
});

interface CratesBalanceWithDetails extends CratesBalanceType {
  routeName?: string;
  driverName?: string;
  maxCrates?: string;
}

interface MonthlyDeductionWithDetails extends MonthlyDeduction {
  routeName?: string;
}

export default function CratesBalance() {
  const [searchTerm, setSearchTerm] = useState("");
  const [routeFilter, setRouteFilter] = useState<string>("all");
  const [driverFilter, setDriverFilter] = useState<string>("all");
  const [monthFilter, setMonthFilter] = useState<string>("all");
  const [dateFromFilter, setDateFromFilter] = useState<string>("");
  const [dateToFilter, setDateToFilter] = useState<string>("");
  const [activeTab, setActiveTab] = useState<"daily" | "routes" | "deductions">("daily");
  
  // Dialog states
  const [isCratesBalanceDialogOpen, setIsCratesBalanceDialogOpen] = useState(false);
  const [isRouteDialogOpen, setIsRouteDialogOpen] = useState(false);
  const [isDeductionDialogOpen, setIsDeductionDialogOpen] = useState(false);
  const [editingCratesBalance, setEditingCratesBalance] = useState<CratesBalanceType | null>(null);
  const [editingRoute, setEditingRoute] = useState<RouteType | null>(null);
  const [editingDeduction, setEditingDeduction] = useState<MonthlyDeduction | null>(null);
  
  const { toast } = useToast();

  // Fetch data
  const { data: cratesBalances = [], isLoading: cratesBalanceLoading } = useQuery<CratesBalanceType[]>({
    queryKey: ['/api/crates-balance'],
    refetchInterval: 30000
  });

  const { data: routes = [], isLoading: routesLoading } = useQuery<RouteType[]>({
    queryKey: ['/api/routes'],
    refetchInterval: 30000
  });

  const { data: users = [] } = useQuery<UserType[]>({
    queryKey: ['/api/users']
  });

  const { data: monthlyDeductions = [], isLoading: deductionsLoading } = useQuery<MonthlyDeduction[]>({
    queryKey: ['/api/monthly-deductions'],
    refetchInterval: 30000
  });

  const drivers = users.filter(user => user.role === 'driver');
  const activeRoutes = routes.filter(route => route.isActive);

  // Forms
  const cratesBalanceForm = useForm<InsertCratesBalance>({
    resolver: zodResolver(cratesBalanceFormSchema),
    defaultValues: {
      routeId: "",
      driverId: "",
      date: new Date().toISOString().split('T')[0],
      cratesCount: "0",
      notes: ""
    },
  });

  const routeForm = useForm<InsertRoute>({
    resolver: zodResolver(routeFormSchema),
    defaultValues: {
      name: "",
      startLocation: "",
      endLocation: "",
      maxCrates: "0",
      isActive: true
    },
  });

  const deductionForm = useForm<InsertMonthlyDeduction>({
    resolver: zodResolver(monthlyDeductionFormSchema),
    defaultValues: {
      routeId: "",
      month: new Date().toISOString().slice(0, 7), // YYYY-MM format
      totalCratesDeducted: "0",
      reason: ""
    },
  });

  // Enhanced crates balances with details
  const cratesBalancesWithDetails: CratesBalanceWithDetails[] = cratesBalances.map(balance => {
    const route = routes.find(r => r.id === balance.routeId);
    const driver = users.find(u => u.id === balance.driverId);
    return {
      ...balance,
      routeName: route?.name || 'Unknown Route',
      driverName: driver?.name || 'Unknown Driver',
      maxCrates: route?.maxCrates || '0'
    };
  });

  // Enhanced monthly deductions with details
  const deductionsWithDetails: MonthlyDeductionWithDetails[] = monthlyDeductions.map(deduction => {
    const route = routes.find(r => r.id === deduction.routeId);
    return {
      ...deduction,
      routeName: route?.name || 'Unknown Route'
    };
  });

  // Mutations
  const createCratesBalanceMutation = useMutation({
    mutationFn: async (data: InsertCratesBalance) => {
      const response = await apiRequest("POST", "/api/crates-balance", data);
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/crates-balance'] });
      setIsCratesBalanceDialogOpen(false);
      cratesBalanceForm.reset();
      toast({
        title: "Crates balance recorded",
        description: "Daily crates balance has been recorded successfully."
      });
    },
    onError: (error: any) => {
      toast({
        variant: "destructive",
        title: "Error recording crates balance",
        description: error.message || "Something went wrong."
      });
    }
  });

  const updateCratesBalanceMutation = useMutation({
    mutationFn: async ({ id, data }: { id: string; data: Partial<InsertCratesBalance> }) => {
      const response = await apiRequest("PUT", `/api/crates-balance/${id}`, data);
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/crates-balance'] });
      setIsCratesBalanceDialogOpen(false);
      setEditingCratesBalance(null);
      cratesBalanceForm.reset();
      toast({
        title: "Crates balance updated",
        description: "Daily crates balance has been updated successfully."
      });
    },
    onError: (error: any) => {
      toast({
        variant: "destructive",
        title: "Error updating crates balance",
        description: error.message || "Something went wrong."
      });
    }
  });

  const createRouteMutation = useMutation({
    mutationFn: async (data: InsertRoute) => {
      const response = await apiRequest("POST", "/api/routes", data);
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/routes'] });
      setIsRouteDialogOpen(false);
      routeForm.reset();
      toast({
        title: "Route created",
        description: "New route has been added successfully."
      });
    },
    onError: (error: any) => {
      toast({
        variant: "destructive",
        title: "Error creating route",
        description: error.message || "Something went wrong."
      });
    }
  });

  const createDeductionMutation = useMutation({
    mutationFn: async (data: InsertMonthlyDeduction) => {
      const response = await apiRequest("POST", "/api/monthly-deductions", data);
      return response.json();
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['/api/monthly-deductions'] });
      setIsDeductionDialogOpen(false);
      deductionForm.reset();
      toast({
        title: "Monthly deduction recorded",
        description: "Monthly deduction has been recorded successfully."
      });
    },
    onError: (error: any) => {
      toast({
        variant: "destructive",
        title: "Error recording deduction",
        description: error.message || "Something went wrong."
      });
    }
  });

  // Filter data based on search and filters
  const filteredCratesBalances = cratesBalancesWithDetails.filter(balance => {
    const matchesSearch = balance.routeName?.toLowerCase().includes(searchTerm.toLowerCase()) ||
                         balance.driverName?.toLowerCase().includes(searchTerm.toLowerCase()) ||
                         balance.notes?.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesRoute = routeFilter === "all" || balance.routeId === routeFilter;
    const matchesDriver = driverFilter === "all" || balance.driverId === driverFilter;
    const matchesDateRange = (!dateFromFilter || balance.date >= dateFromFilter) &&
                            (!dateToFilter || balance.date <= dateToFilter);
    
    return matchesSearch && matchesRoute && matchesDriver && matchesDateRange;
  });

  const filteredDeductions = deductionsWithDetails.filter(deduction => {
    const matchesSearch = deduction.routeName?.toLowerCase().includes(searchTerm.toLowerCase()) ||
                         deduction.reason?.toLowerCase().includes(searchTerm.toLowerCase());
    const matchesRoute = routeFilter === "all" || deduction.routeId === routeFilter;
    const matchesMonth = monthFilter === "all" || deduction.month === monthFilter;
    
    return matchesSearch && matchesRoute && matchesMonth;
  });

  // Export functions
  const handleExportPDF = async () => {
    try {
      await exportCratesBalanceToPDF(filteredCratesBalances, 'Crates Balance Report');
      toast({
        title: "PDF Export Successful",
        description: "Crates balance report has been downloaded as PDF."
      });
    } catch (error) {
      toast({
        variant: "destructive",
        title: "PDF Export Failed",
        description: "There was an error exporting the PDF report."
      });
    }
  };

  const handleExportExcel = () => {
    try {
      exportCratesBalanceToExcel(filteredCratesBalances, deductionsWithDetails, 'crates_balance_report');
      toast({
        title: "Excel Export Successful",
        description: "Crates balance data has been downloaded as Excel file."
      });
    } catch (error) {
      toast({
        variant: "destructive",
        title: "Excel Export Failed",
        description: "There was an error exporting the Excel file."
      });
    }
  };

  // Form handlers
  const onCreateCratesBalance = (data: InsertCratesBalance) => {
    createCratesBalanceMutation.mutate(data);
  };

  const onUpdateCratesBalance = (data: InsertCratesBalance) => {
    if (editingCratesBalance) {
      updateCratesBalanceMutation.mutate({
        id: editingCratesBalance.id,
        data
      });
    }
  };

  const onCreateRoute = (data: InsertRoute) => {
    createRouteMutation.mutate(data);
  };

  const onCreateDeduction = (data: InsertMonthlyDeduction) => {
    createDeductionMutation.mutate(data);
  };

  const openEditCratesBalance = (balance: CratesBalanceType) => {
    setEditingCratesBalance(balance);
    cratesBalanceForm.reset({
      routeId: balance.routeId,
      driverId: balance.driverId,
      date: balance.date,
      cratesCount: balance.cratesCount,
      notes: balance.notes || ""
    });
    setIsCratesBalanceDialogOpen(true);
  };

  if (cratesBalanceLoading || routesLoading) {
    return (
      <div className="p-6 space-y-6">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {[...Array(6)].map((_, i) => (
            <Card key={i} className="animate-pulse">
              <CardContent className="p-6">
                <div className="h-4 bg-muted rounded w-3/4 mb-2"></div>
                <div className="h-8 bg-muted rounded w-1/2"></div>
              </CardContent>
            </Card>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="p-6 space-y-6" data-testid="crates-balance-dashboard">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold text-foreground">Crates Balance Management</h1>
          <p className="text-muted-foreground">Track daily crates, manage routes, and handle monthly deductions</p>
        </div>
        <div className="flex gap-2">
          <Button
            onClick={handleExportPDF}
            variant="outline"
            size="sm"
            data-testid="button-export-pdf"
          >
            <FileText className="w-4 h-4 mr-2" />
            PDF
          </Button>
          <Button
            onClick={handleExportExcel}
            variant="outline" 
            size="sm"
            data-testid="button-export-excel"
          >
            <FileSpreadsheet className="w-4 h-4 mr-2" />
            Excel
          </Button>
        </div>
      </div>

      {/* Stats Cards */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <Card>
          <CardContent className="p-6">
            <div className="flex items-center">
              <Package className="h-8 w-8 text-blue-600" />
              <div className="ml-4">
                <p className="text-sm font-medium text-muted-foreground">Total Routes</p>
                <p className="text-2xl font-bold">{routes.length}</p>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-6">
            <div className="flex items-center">
              <Route className="h-8 w-8 text-green-600" />
              <div className="ml-4">
                <p className="text-sm font-medium text-muted-foreground">Active Routes</p>
                <p className="text-2xl font-bold">{activeRoutes.length}</p>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-6">
            <div className="flex items-center">
              <Calendar className="h-8 w-8 text-purple-600" />
              <div className="ml-4">
                <p className="text-sm font-medium text-muted-foreground">Daily Records</p>
                <p className="text-2xl font-bold">{cratesBalances.length}</p>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-6">
            <div className="flex items-center">
              <TrendingDown className="h-8 w-8 text-red-600" />
              <div className="ml-4">
                <p className="text-sm font-medium text-muted-foreground">Monthly Deductions</p>
                <p className="text-2xl font-bold">{monthlyDeductions.length}</p>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Tab Navigation */}
      <div className="flex space-x-1 bg-muted p-1 rounded-lg w-fit">
        <Button
          variant={activeTab === "daily" ? "default" : "ghost"}
          size="sm"
          onClick={() => setActiveTab("daily")}
          data-testid="tab-daily"
        >
          Daily Tracking
        </Button>
        <Button
          variant={activeTab === "routes" ? "default" : "ghost"}
          size="sm"
          onClick={() => setActiveTab("routes")}
          data-testid="tab-routes"
        >
          Routes Management
        </Button>
        <Button
          variant={activeTab === "deductions" ? "default" : "ghost"}
          size="sm"
          onClick={() => setActiveTab("deductions")}
          data-testid="tab-deductions"
        >
          Monthly Deductions
        </Button>
      </div>

      {/* Filters and Search */}
      <div className="flex flex-wrap gap-4 items-center">
        <div className="flex-1 min-w-[300px]">
          <div className="relative">
            <Search className="absolute left-2 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder="Search..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="pl-8"
              data-testid="input-search"
            />
          </div>
        </div>

        <Select value={routeFilter} onValueChange={setRouteFilter}>
          <SelectTrigger className="w-48" data-testid="select-route-filter">
            <SelectValue placeholder="Filter by route" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All Routes</SelectItem>
            {routes.map((route) => (
              <SelectItem key={route.id} value={route.id}>
                {route.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        {activeTab === "daily" && (
          <Select value={driverFilter} onValueChange={setDriverFilter}>
            <SelectTrigger className="w-48" data-testid="select-driver-filter">
              <SelectValue placeholder="Filter by driver" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Drivers</SelectItem>
              {drivers.map((driver) => (
                <SelectItem key={driver.id} value={driver.id}>
                  {driver.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}

        {activeTab === "deductions" && (
          <Select value={monthFilter} onValueChange={setMonthFilter}>
            <SelectTrigger className="w-48" data-testid="select-month-filter">
              <SelectValue placeholder="Filter by month" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All Months</SelectItem>
              {Array.from(new Set(monthlyDeductions.map(d => d.month))).map((month) => (
                <SelectItem key={month} value={month}>
                  {new Date(month + "-01").toLocaleDateString('default', { month: 'long', year: 'numeric' })}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        )}

        {activeTab === "daily" && (
          <>
            <Input
              type="date"
              placeholder="From date"
              value={dateFromFilter}
              onChange={(e) => setDateFromFilter(e.target.value)}
              className="w-40"
              data-testid="input-date-from"
            />
            <Input
              type="date"
              placeholder="To date"
              value={dateToFilter}
              onChange={(e) => setDateToFilter(e.target.value)}
              className="w-40"
              data-testid="input-date-to"
            />
          </>
        )}
      </div>

      {/* Content based on active tab */}
      {activeTab === "daily" && (
        <>
          {/* Add Daily Record Button */}
          <div className="flex justify-end">
            <Dialog open={isCratesBalanceDialogOpen} onOpenChange={setIsCratesBalanceDialogOpen}>
              <DialogTrigger asChild>
                <Button data-testid="button-add-crates-balance">
                  <Plus className="w-4 h-4 mr-2" />
                  Add Daily Record
                </Button>
              </DialogTrigger>
              <DialogContent className="max-w-md">
                <DialogHeader>
                  <DialogTitle>
                    {editingCratesBalance ? "Edit Daily Crates Record" : "Add Daily Crates Record"}
                  </DialogTitle>
                  <DialogDescription>
                    Record the daily crates count for a specific route and driver
                  </DialogDescription>
                </DialogHeader>
                
                <Form {...cratesBalanceForm}>
                  <form
                    onSubmit={cratesBalanceForm.handleSubmit(
                      editingCratesBalance ? onUpdateCratesBalance : onCreateCratesBalance
                    )}
                    className="space-y-4"
                  >
                    <FormField
                      control={cratesBalanceForm.control}
                      name="routeId"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Route</FormLabel>
                          <Select onValueChange={field.onChange} value={field.value}>
                            <FormControl>
                              <SelectTrigger data-testid="select-route">
                                <SelectValue placeholder="Select a route" />
                              </SelectTrigger>
                            </FormControl>
                            <SelectContent>
                              {activeRoutes.map((route) => (
                                <SelectItem key={route.id} value={route.id}>
                                  {route.name} (Max: {route.maxCrates})
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                          <FormMessage />
                        </FormItem>
                      )}
                    />

                    <FormField
                      control={cratesBalanceForm.control}
                      name="driverId"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Driver</FormLabel>
                          <Select onValueChange={field.onChange} value={field.value}>
                            <FormControl>
                              <SelectTrigger data-testid="select-driver">
                                <SelectValue placeholder="Select a driver" />
                              </SelectTrigger>
                            </FormControl>
                            <SelectContent>
                              {drivers.map((driver) => (
                                <SelectItem key={driver.id} value={driver.id}>
                                  {driver.name}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                          <FormMessage />
                        </FormItem>
                      )}
                    />

                    <FormField
                      control={cratesBalanceForm.control}
                      name="date"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Date</FormLabel>
                          <FormControl>
                            <Input type="date" {...field} data-testid="input-date" />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />

                    <FormField
                      control={cratesBalanceForm.control}
                      name="cratesCount"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Crates Count</FormLabel>
                          <FormControl>
                            <Input
                              type="number"
                              min="0"
                              placeholder="0"
                              {...field}
                              data-testid="input-crates-count"
                            />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />

                    <FormField
                      control={cratesBalanceForm.control}
                      name="notes"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Notes (Optional)</FormLabel>
                          <FormControl>
                            <Textarea
                              placeholder="Additional notes..."
                              {...field}
                              value={field.value || ""}
                              data-testid="input-notes"
                            />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />

                    <div className="flex gap-2 pt-4">
                      <Button
                        type="submit"
                        disabled={createCratesBalanceMutation.isPending || updateCratesBalanceMutation.isPending}
                        className="flex-1"
                        data-testid="button-save-crates-balance"
                      >
                        {createCratesBalanceMutation.isPending || updateCratesBalanceMutation.isPending ? (
                          "Saving..."
                        ) : (
                          editingCratesBalance ? "Update Record" : "Add Record"
                        )}
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        onClick={() => {
                          setIsCratesBalanceDialogOpen(false);
                          setEditingCratesBalance(null);
                          cratesBalanceForm.reset();
                        }}
                        data-testid="button-cancel-crates-balance"
                      >
                        Cancel
                      </Button>
                    </div>
                  </form>
                </Form>
              </DialogContent>
            </Dialog>
          </div>

          {/* Daily Crates Balance Table */}
          <Card>
            <CardHeader>
              <CardTitle>Daily Crates Records</CardTitle>
              <CardDescription>Track daily crates count by route and driver</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Date</TableHead>
                      <TableHead>Route</TableHead>
                      <TableHead>Driver</TableHead>
                      <TableHead>Crates</TableHead>
                      <TableHead>Max Capacity</TableHead>
                      <TableHead>Utilization</TableHead>
                      <TableHead>Notes</TableHead>
                      <TableHead>Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredCratesBalances.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={8} className="text-center py-8 text-muted-foreground">
                          No daily records found. Start by adding a new record.
                        </TableCell>
                      </TableRow>
                    ) : (
                      filteredCratesBalances.map((balance) => {
                        const utilization = balance.maxCrates 
                          ? Math.round((parseInt(balance.cratesCount) / parseInt(balance.maxCrates)) * 100)
                          : 0;
                        
                        return (
                          <TableRow key={balance.id}>
                            <TableCell>
                              {new Date(balance.date).toLocaleDateString()}
                            </TableCell>
                            <TableCell className="font-medium">
                              {balance.routeName}
                            </TableCell>
                            <TableCell>{balance.driverName}</TableCell>
                            <TableCell>
                              <Badge variant="secondary">
                                {balance.cratesCount}
                              </Badge>
                            </TableCell>
                            <TableCell>{balance.maxCrates}</TableCell>
                            <TableCell>
                              <Badge 
                                variant={utilization > 90 ? "destructive" : utilization > 70 ? "default" : "secondary"}
                              >
                                {utilization}%
                              </Badge>
                            </TableCell>
                            <TableCell className="max-w-xs truncate">
                              {balance.notes || "-"}
                            </TableCell>
                            <TableCell>
                              <div className="flex gap-1">
                                <Button
                                  size="icon"
                                  variant="ghost"
                                  onClick={() => openEditCratesBalance(balance)}
                                  data-testid={`button-edit-${balance.id}`}
                                >
                                  <Edit className="w-4 h-4" />
                                </Button>
                              </div>
                            </TableCell>
                          </TableRow>
                        );
                      })
                    )}
                  </TableBody>
                </Table>
              </div>
            </CardContent>
          </Card>
        </>
      )}

      {activeTab === "routes" && (
        <>
          {/* Add Route Button */}
          <div className="flex justify-end">
            <Dialog open={isRouteDialogOpen} onOpenChange={setIsRouteDialogOpen}>
              <DialogTrigger asChild>
                <Button data-testid="button-add-route">
                  <Plus className="w-4 h-4 mr-2" />
                  Add Route
                </Button>
              </DialogTrigger>
              <DialogContent className="max-w-md">
                <DialogHeader>
                  <DialogTitle>Add New Route</DialogTitle>
                  <DialogDescription>
                    Create a new route for crates delivery
                  </DialogDescription>
                </DialogHeader>
                
                <Form {...routeForm}>
                  <form onSubmit={routeForm.handleSubmit(onCreateRoute)} className="space-y-4">
                    <FormField
                      control={routeForm.control}
                      name="name"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Route Name</FormLabel>
                          <FormControl>
                            <Input placeholder="e.g., City Center Route" {...field} data-testid="input-route-name" />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />

                    <FormField
                      control={routeForm.control}
                      name="startLocation"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Start Location</FormLabel>
                          <FormControl>
                            <Input placeholder="e.g., Main Warehouse" {...field} data-testid="input-start-location" />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />

                    <FormField
                      control={routeForm.control}
                      name="endLocation"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>End Location</FormLabel>
                          <FormControl>
                            <Input placeholder="e.g., Distribution Center" {...field} data-testid="input-end-location" />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />

                    <FormField
                      control={routeForm.control}
                      name="maxCrates"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Maximum Crates</FormLabel>
                          <FormControl>
                            <Input
                              type="number"
                              min="1"
                              placeholder="50"
                              {...field}
                              data-testid="input-max-crates"
                            />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />

                    <div className="flex gap-2 pt-4">
                      <Button
                        type="submit"
                        disabled={createRouteMutation.isPending}
                        className="flex-1"
                        data-testid="button-save-route"
                      >
                        {createRouteMutation.isPending ? "Adding..." : "Add Route"}
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        onClick={() => {
                          setIsRouteDialogOpen(false);
                          routeForm.reset();
                        }}
                        data-testid="button-cancel-route"
                      >
                        Cancel
                      </Button>
                    </div>
                  </form>
                </Form>
              </DialogContent>
            </Dialog>
          </div>

          {/* Routes Grid */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {routes.map((route) => (
              <motion.div
                key={route.id}
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.3 }}
              >
                <Card className="hover-elevate">
                  <CardHeader className="pb-3">
                    <div className="flex items-center justify-between">
                      <CardTitle className="text-lg">{route.name}</CardTitle>
                      <Badge variant={route.isActive ? "default" : "secondary"}>
                        {route.isActive ? "Active" : "Inactive"}
                      </Badge>
                    </div>
                  </CardHeader>
                  <CardContent>
                    <div className="space-y-2">
                      <div className="flex items-center text-sm text-muted-foreground">
                        <Route className="w-4 h-4 mr-2" />
                        {route.startLocation} → {route.endLocation}
                      </div>
                      <div className="flex items-center text-sm text-muted-foreground">
                        <Package className="w-4 h-4 mr-2" />
                        Max capacity: {route.maxCrates} crates
                      </div>
                      <div className="flex items-center text-sm text-muted-foreground">
                        <Calendar className="w-4 h-4 mr-2" />
                        Created: {new Date(route.createdAt!).toLocaleDateString()}
                      </div>
                    </div>
                  </CardContent>
                </Card>
              </motion.div>
            ))}
            {routes.length === 0 && (
              <div className="col-span-full text-center py-8 text-muted-foreground">
                No routes found. Start by adding a new route.
              </div>
            )}
          </div>
        </>
      )}

      {activeTab === "deductions" && (
        <>
          {/* Add Deduction Button */}
          <div className="flex justify-end">
            <Dialog open={isDeductionDialogOpen} onOpenChange={setIsDeductionDialogOpen}>
              <DialogTrigger asChild>
                <Button data-testid="button-add-deduction">
                  <Minus className="w-4 h-4 mr-2" />
                  Add Monthly Deduction
                </Button>
              </DialogTrigger>
              <DialogContent className="max-w-md">
                <DialogHeader>
                  <DialogTitle>Add Monthly Deduction</DialogTitle>
                  <DialogDescription>
                    Record monthly deductions from total crates
                  </DialogDescription>
                </DialogHeader>
                
                <Form {...deductionForm}>
                  <form onSubmit={deductionForm.handleSubmit(onCreateDeduction)} className="space-y-4">
                    <FormField
                      control={deductionForm.control}
                      name="routeId"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Route</FormLabel>
                          <Select onValueChange={field.onChange} value={field.value}>
                            <FormControl>
                              <SelectTrigger data-testid="select-deduction-route">
                                <SelectValue placeholder="Select a route" />
                              </SelectTrigger>
                            </FormControl>
                            <SelectContent>
                              {activeRoutes.map((route) => (
                                <SelectItem key={route.id} value={route.id}>
                                  {route.name}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                          <FormMessage />
                        </FormItem>
                      )}
                    />

                    <FormField
                      control={deductionForm.control}
                      name="month"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Month</FormLabel>
                          <FormControl>
                            <Input type="month" {...field} data-testid="input-deduction-month" />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />

                    <FormField
                      control={deductionForm.control}
                      name="totalCratesDeducted"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Total Crates Deducted</FormLabel>
                          <FormControl>
                            <Input
                              type="number"
                              min="1"
                              placeholder="0"
                              {...field}
                              data-testid="input-deduction-amount"
                            />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />

                    <FormField
                      control={deductionForm.control}
                      name="reason"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>Reason (Optional)</FormLabel>
                          <FormControl>
                            <Textarea
                              placeholder="Reason for deduction..."
                              {...field}
                              value={field.value || ""}
                              data-testid="input-deduction-reason"
                            />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />

                    <div className="flex gap-2 pt-4">
                      <Button
                        type="submit"
                        disabled={createDeductionMutation.isPending}
                        className="flex-1"
                        data-testid="button-save-deduction"
                      >
                        {createDeductionMutation.isPending ? "Recording..." : "Record Deduction"}
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        onClick={() => {
                          setIsDeductionDialogOpen(false);
                          deductionForm.reset();
                        }}
                        data-testid="button-cancel-deduction"
                      >
                        Cancel
                      </Button>
                    </div>
                  </form>
                </Form>
              </DialogContent>
            </Dialog>
          </div>

          {/* Monthly Deductions Table */}
          <Card>
            <CardHeader>
              <CardTitle>Monthly Deductions</CardTitle>
              <CardDescription>Track monthly deductions from total crates count</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Month</TableHead>
                      <TableHead>Route</TableHead>
                      <TableHead>Deduction Amount</TableHead>
                      <TableHead>Reason</TableHead>
                      <TableHead>Processed Date</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredDeductions.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={5} className="text-center py-8 text-muted-foreground">
                          No monthly deductions found. Add deductions as needed.
                        </TableCell>
                      </TableRow>
                    ) : (
                      filteredDeductions.map((deduction) => (
                        <TableRow key={deduction.id}>
                          <TableCell className="font-medium">
                            {new Date(deduction.month + "-01").toLocaleDateString('default', { 
                              month: 'long', 
                              year: 'numeric' 
                            })}
                          </TableCell>
                          <TableCell>{deduction.routeName}</TableCell>
                          <TableCell>
                            <Badge variant="destructive">
                              -{deduction.totalCratesDeducted}
                            </Badge>
                          </TableCell>
                          <TableCell className="max-w-xs truncate">
                            {deduction.reason || "-"}
                          </TableCell>
                          <TableCell>
                            {new Date(deduction.processedAt!).toLocaleDateString()}
                          </TableCell>
                        </TableRow>
                      ))
                    )}
                  </TableBody>
                </Table>
              </div>
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}