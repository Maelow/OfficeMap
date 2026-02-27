export interface Floor {
  id: number;
  name: string;
  sort_order: number;
  background_url?: string;
  background_x?: number;
  background_y?: number;
  background_scale?: number;
  is_published?: number; // 0 or 1
}

export interface MapElement {
  id: string;
  floor_id: number;
  type: 'line' | 'wall' | 'window' | 'furniture' | 'object' | 'image' | 'text';
  data: any; // Coordinates, size, etc.
}

export interface MappingField {
  id: string;
  name: string;
  source: string; // Column for sheet, path for json
}

export interface Mapping {
  id: string;
  // For sheet
  sheetId?: string;
  sheetName?: string;
  column?: string;
  // For json
  jsonUrl?: string;
  
  fields: MappingField[];
}

export interface ObjectConfig {
  id: number;
  name: string;
  type: 'sheet' | 'json';
  enabled: boolean;
  mappings: Mapping[];
}

export interface UserAccount {
  id: number;
  email: string;
  isAdmin: boolean;
  isUser: boolean;
  lastLogin?: string;
}

export interface SystemSettings {
  systemEnabled: boolean;
  ipWhitelistEnabled: boolean;
  ipWhitelist: string[];
  ipBlacklist: string[];
  isPrivate: boolean;
  logoUrl?: string;
  siteTitle: string;
  siteSubtitle: string;
  themeColors: {
    primary: string;
    text: string;
    secondaryText: string;
    icon: string;
    background: string;
    menuItem: string;
  };
  googleApiKey?: string;
  googleOauthClientId?: string;
  googleOauthClientSecret?: string;
}

export interface User {
  isAdmin: boolean;
  isUser: boolean;
  email?: string;
}
