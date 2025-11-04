export interface Pothole {
  id: number;
  roadName: string; 
  area: string; 
  district: string;
  lat: number;
  lng: number;
  danger_level: number;
  image: string;
  fixed_image?: string;
  status: 'Open' | 'In Progress' | 'Fixed';
  detected_date: string;
  fixed_date?: string;
  reported_by?: string;
  authority: 'nationalHighways' | 'stateAndDistrictRoads' | 'urbanRoads' | 'ruralRoads';
  fixed_by?: string;
}

export enum UserRole {
  CITIZEN = 'citizen',
  AUTHORITY = 'authority',
}