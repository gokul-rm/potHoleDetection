export type User = {
  email: string;
  district: string | null;
  authority: string | null;
};
export type Box = {
  x: number;
  y: number;
  w: number;
  h: number;
  confidence: number;
};
export type Report = {
  id: number;
  road: string;
  area: string;
  district: string;
  authority: string;
  lat: number;
  lng: number;
  severity: number;
  detected: string;
  status: "Open" | "In Progress" | "Fixed";
  boxes: Box[];
  fixed: string | null;
  note: string | null;
};
export const statuses = ["Open", "In Progress", "Fixed"] as const;
export const priority = [
  "",
  "Very low",
  "Low",
  "Moderate",
  "High",
  "Very high",
];
