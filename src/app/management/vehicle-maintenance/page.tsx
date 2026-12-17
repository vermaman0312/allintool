import type { Metadata } from "next";
import { VehicleMaintenanceTool } from "@/tools/management/vehicle-maintenance-tool";

export const metadata: Metadata = {
  title: "Vehicle Maintenance Manager",
  description: "Service history log, insurance/PUC/RC expiry reminders, fuel mileage calculator and repair expense tracker.",
};

export default function Page() {
  return <VehicleMaintenanceTool />;
}
