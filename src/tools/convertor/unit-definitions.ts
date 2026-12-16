import { Box, Flame, Gauge, Maximize2, Ruler, Scale, type LucideIcon } from "lucide-react";

export type UnitKind = "distance" | "speed" | "weight" | "energy" | "area" | "volume";

export interface UnitOption {
  id: string;
  label: string;
  symbol: string;
  /** Value in base units (e.g. meters, m/s, kg, joules, m², liters). */
  toBase: number;
}

export interface UnitCategorySpec {
  title: string;
  description: string;
  icon: LucideIcon;
  defaultFrom: string;
  defaultTo: string;
  units: UnitOption[];
}

export const UNIT_CATEGORIES: Record<UnitKind, UnitCategorySpec> = {
  distance: {
    title: "Distance Convertor",
    description: "Convert seamlessly between kilometers, miles, meters, feet, inches, and nautical miles.",
    icon: Ruler,
    defaultFrom: "km",
    defaultTo: "mi",
    units: [
      { id: "mm", label: "Millimeter", symbol: "mm", toBase: 0.001 },
      { id: "cm", label: "Centimeter", symbol: "cm", toBase: 0.01 },
      { id: "m", label: "Meter", symbol: "m", toBase: 1 },
      { id: "km", label: "Kilometer", symbol: "km", toBase: 1000 },
      { id: "in", label: "Inch", symbol: "in", toBase: 0.0254 },
      { id: "ft", label: "Foot", symbol: "ft", toBase: 0.3048 },
      { id: "yd", label: "Yard", symbol: "yd", toBase: 0.9144 },
      { id: "mi", label: "Mile", symbol: "mi", toBase: 1609.344 },
      { id: "nmi", label: "Nautical Mile", symbol: "nmi", toBase: 1852 },
    ],
  },
  speed: {
    title: "Speed Convertor",
    description: "Convert between km/h, mph, meters per second, knots, and Mach.",
    icon: Gauge,
    defaultFrom: "kmh",
    defaultTo: "mph",
    units: [
      { id: "ms", label: "Meters / second", symbol: "m/s", toBase: 1 },
      { id: "kmh", label: "Kilometers / hour", symbol: "km/h", toBase: 1 / 3.6 },
      { id: "mph", label: "Miles / hour", symbol: "mph", toBase: 0.44704 },
      { id: "fps", label: "Feet / second", symbol: "ft/s", toBase: 0.3048 },
      { id: "kt", label: "Knot", symbol: "kn", toBase: 1852 / 3600 },
      { id: "mach", label: "Mach (sea level)", symbol: "Ma", toBase: 340.29 },
    ],
  },
  weight: {
    title: "Weight Convertor",
    description: "Convert kilograms, grams, pounds, ounces, stones, and metric tons.",
    icon: Scale,
    defaultFrom: "kg",
    defaultTo: "lb",
    units: [
      { id: "mg", label: "Milligram", symbol: "mg", toBase: 0.000001 },
      { id: "g", label: "Gram", symbol: "g", toBase: 0.001 },
      { id: "kg", label: "Kilogram", symbol: "kg", toBase: 1 },
      { id: "t", label: "Metric Ton", symbol: "t", toBase: 1000 },
      { id: "oz", label: "Ounce", symbol: "oz", toBase: 0.028349523125 },
      { id: "lb", label: "Pound", symbol: "lb", toBase: 0.45359237 },
      { id: "st", label: "Stone", symbol: "st", toBase: 6.35029318 },
    ],
  },
  energy: {
    title: "Energy Convertor",
    description: "Convert joules, kilojoules, calories, kilocalories, watt-hours, kWh, and BTU.",
    icon: Flame,
    defaultFrom: "kcal",
    defaultTo: "kj",
    units: [
      { id: "j", label: "Joule", symbol: "J", toBase: 1 },
      { id: "kj", label: "Kilojoule", symbol: "kJ", toBase: 1000 },
      { id: "cal", label: "Calorie (small)", symbol: "cal", toBase: 4.184 },
      { id: "kcal", label: "Kilocalorie (food)", symbol: "kcal", toBase: 4184 },
      { id: "wh", label: "Watt-hour", symbol: "Wh", toBase: 3600 },
      { id: "kwh", label: "Kilowatt-hour", symbol: "kWh", toBase: 3_600_000 },
      { id: "btu", label: "British Thermal Unit", symbol: "BTU", toBase: 1055.05585262 },
    ],
  },
  area: {
    title: "Area Convertor",
    description: "Convert square meters, square feet, acres, hectares, square kilometers, and square miles.",
    icon: Maximize2,
    defaultFrom: "sqm",
    defaultTo: "sqft",
    units: [
      { id: "sqcm", label: "Square Centimeter", symbol: "cm²", toBase: 0.0001 },
      { id: "sqm", label: "Square Meter", symbol: "m²", toBase: 1 },
      { id: "sqkm", label: "Square Kilometer", symbol: "km²", toBase: 1_000_000 },
      { id: "sqin", label: "Square Inch", symbol: "in²", toBase: 0.00064516 },
      { id: "sqft", label: "Square Foot", symbol: "ft²", toBase: 0.09290304 },
      { id: "sqyd", label: "Square Yard", symbol: "yd²", toBase: 0.83612736 },
      { id: "acre", label: "Acre", symbol: "ac", toBase: 4046.8564224 },
      { id: "ha", label: "Hectare", symbol: "ha", toBase: 10_000 },
      { id: "sqmi", label: "Square Mile", symbol: "mi²", toBase: 2_589_988.110336 },
    ],
  },
  volume: {
    title: "Volume Convertor",
    description: "Convert liters, milliliters, cubic meters, US gallons, quarts, pints, cups, and fluid ounces.",
    icon: Box,
    defaultFrom: "l",
    defaultTo: "gal",
    units: [
      { id: "ml", label: "Milliliter", symbol: "mL", toBase: 0.001 },
      { id: "l", label: "Liter", symbol: "L", toBase: 1 },
      { id: "m3", label: "Cubic Meter", symbol: "m³", toBase: 1000 },
      { id: "tsp", label: "US Teaspoon", symbol: "tsp", toBase: 0.00492892159375 },
      { id: "tbsp", label: "US Tablespoon", symbol: "tbsp", toBase: 0.01478676478125 },
      { id: "floz", label: "US Fluid Ounce", symbol: "fl oz", toBase: 0.0295735295625 },
      { id: "cup", label: "US Cup", symbol: "cup", toBase: 0.2365882365 },
      { id: "pt", label: "US Pint", symbol: "pt", toBase: 0.473176473 },
      { id: "qt", label: "US Quart", symbol: "qt", toBase: 0.946352946 },
      { id: "gal", label: "US Gallon", symbol: "gal", toBase: 3.785411784 },
    ],
  },
};
