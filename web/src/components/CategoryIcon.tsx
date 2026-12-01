import React from "react";
import {
  GraduationCap,
  House,
  ShoppingBasket,
  Siren,
  Stethoscope,
} from "lucide-react";

export function CategoryIcon({
  category,
  className = "w-[22px] h-[22px]",
}: {
  category?: string;
  className?: string;
}) {
  switch ((category || "").toLowerCase()) {
    case "rent":
      return <House className={className} aria-hidden="true" />;
    case "medical":
      return <Stethoscope className={className} aria-hidden="true" />;
    case "school fees":
      return <GraduationCap className={className} aria-hidden="true" />;
    case "emergency":
      return <Siren className={className} aria-hidden="true" />;
    case "household":
      return <ShoppingBasket className={className} aria-hidden="true" />;
    default:
      return <House className={className} aria-hidden="true" />;
  }
}
