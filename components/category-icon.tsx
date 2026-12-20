import {
  Briefcase,
  Car,
  Clapperboard,
  Dumbbell,
  Gamepad2,
  Gift,
  Guitar,
  Hammer,
  Heart,
  House,
  LayoutGrid,
  Palette,
  PawPrint,
  Shirt,
  Smartphone,
  Sofa,
  Sprout,
  type LucideIcon,
} from "lucide-react";

import type { Category } from "@/lib/categories";

const ICONS: Record<Category, LucideIcon> = {
  Vehicles: Car,
  "Property Rentals": House,
  Apparel: Shirt,
  Electronics: Smartphone,
  Entertainment: Clapperboard,
  Family: Heart,
  "Free Stuff": Gift,
  "Garden & Outdoor": Sprout,
  Hobbies: Palette,
  "Home Goods": Sofa,
  "Home Improvement": Hammer,
  "Musical Instruments": Guitar,
  "Office Supplies": Briefcase,
  "Pet Supplies": PawPrint,
  "Sporting Goods": Dumbbell,
  "Toys & Games": Gamepad2,
};

export function CategoryIcon({ category, className }: { category: Category | null; className?: string }) {
  const Icon = category ? ICONS[category] : LayoutGrid;
  return <Icon aria-hidden className={className} />;
}
