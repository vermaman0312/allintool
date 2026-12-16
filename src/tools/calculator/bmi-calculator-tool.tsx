"use client";

import { useState } from "react";
import { Activity } from "lucide-react";
import { cn } from "@/lib/utils";
import { CopyButton, toolInputClass } from "../shared/copy-button";
import { OptionGroup, Panel, ToolHeader } from "../shared/ui";

function bmiCategory(bmi: number) {
  if (bmi < 18.5) return { label: "Underweight", tone: "text-warn bg-warn-soft" };
  if (bmi < 25) return { label: "Normal weight", tone: "text-success bg-success-soft" };
  if (bmi < 30) return { label: "Overweight", tone: "text-warn bg-warn-soft" };
  return { label: "Obesity", tone: "text-danger bg-danger-soft" };
}

export function BmiCalculatorTool() {
  const [unit, setUnit] = useState<"metric" | "imperial">("metric");
  const [cm, setCm] = useState(172);
  const [kg, setKg] = useState(68);
  const [ft, setFt] = useState(5);
  const [inches, setInches] = useState(8);
  const [lbs, setLbs] = useState(150);

  const heightMeters = unit === "metric" ? cm / 100 : (ft * 12 + inches) * 0.0254;
  const weightKg = unit === "metric" ? kg : lbs * 0.45359237;
  const valid = heightMeters > 0 && weightKg > 0;
  const bmi = valid ? weightKg / (heightMeters * heightMeters) : 0;
  const category = bmiCategory(bmi);

  const minHealthyKg = heightMeters > 0 ? 18.5 * heightMeters * heightMeters : 0;
  const maxHealthyKg = heightMeters > 0 ? 24.9 * heightMeters * heightMeters : 0;
  const healthyRange =
    unit === "metric"
      ? `${minHealthyKg.toFixed(1)} – ${maxHealthyKg.toFixed(1)} kg`
      : `${(minHealthyKg / 0.45359237).toFixed(0)} – ${(maxHealthyKg / 0.45359237).toFixed(0)} lbs`;

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6">
      <ToolHeader
        icon={Activity}
        tone="calculator"
        title="BMI Calculator"
        description="Calculate your Body Mass Index and healthy weight range using metric or imperial units."
        privacyNote={null}
      />

      <Panel className="flex flex-col gap-5">
        <OptionGroup
          label="Units"
          value={unit}
          onChange={setUnit}
          options={[
            { value: "metric", label: "Metric (cm, kg)" },
            { value: "imperial", label: "Imperial (ft/in, lbs)" },
          ]}
        />

        {unit === "metric" ? (
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="flex flex-col gap-1.5 text-sm font-medium text-sidebar-fg-strong">
              Height (cm)
              <input
                type="number"
                min={50}
                max={260}
                value={cm}
                onChange={(e) => setCm(Number(e.target.value) || 0)}
                className={toolInputClass}
              />
            </label>
            <label className="flex flex-col gap-1.5 text-sm font-medium text-sidebar-fg-strong">
              Weight (kg)
              <input
                type="number"
                min={10}
                max={400}
                value={kg}
                onChange={(e) => setKg(Number(e.target.value) || 0)}
                className={toolInputClass}
              />
            </label>
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-3">
            <label className="flex flex-col gap-1.5 text-sm font-medium text-sidebar-fg-strong">
              Height (feet)
              <input
                type="number"
                min={1}
                max={9}
                value={ft}
                onChange={(e) => setFt(Number(e.target.value) || 0)}
                className={toolInputClass}
              />
            </label>
            <label className="flex flex-col gap-1.5 text-sm font-medium text-sidebar-fg-strong">
              Height (inches)
              <input
                type="number"
                min={0}
                max={11}
                value={inches}
                onChange={(e) => setInches(Number(e.target.value) || 0)}
                className={toolInputClass}
              />
            </label>
            <label className="flex flex-col gap-1.5 text-sm font-medium text-sidebar-fg-strong">
              Weight (lbs)
              <input
                type="number"
                min={20}
                max={900}
                value={lbs}
                onChange={(e) => setLbs(Number(e.target.value) || 0)}
                className={toolInputClass}
              />
            </label>
          </div>
        )}
      </Panel>

      {valid && (
        <Panel className="flex flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div>
                <p className="text-xs font-semibold tracking-wider text-sidebar-label uppercase">Your BMI</p>
                <p className="mt-1 text-4xl font-semibold text-sidebar-fg-strong tabular-nums">
                  {bmi.toFixed(1)}
                </p>
              </div>
              <span className={cn("rounded-full px-3 py-1 text-sm font-semibold", category.tone)}>
                {category.label}
              </span>
            </div>
            <CopyButton text={`BMI: ${bmi.toFixed(1)} (${category.label})`} label="Copy BMI" />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="rounded-2xl border border-sidebar-border bg-sidebar-accent/60 p-3.5">
              <p className="text-xs text-sidebar-fg">Healthy weight range (BMI 18.5 – 24.9)</p>
              <p className="mt-1 text-lg font-semibold text-sidebar-fg-strong">{healthyRange}</p>
            </div>
            <div className="rounded-2xl border border-sidebar-border bg-sidebar-accent/60 p-3.5">
              <p className="text-xs text-sidebar-fg">BMI scale</p>
              <p className="mt-1 text-xs text-sidebar-fg-strong">
                &lt; 18.5 Underweight · 18.5–24.9 Normal · 25–29.9 Overweight · 30+ Obesity
              </p>
            </div>
          </div>
        </Panel>
      )}
    </div>
  );
}
