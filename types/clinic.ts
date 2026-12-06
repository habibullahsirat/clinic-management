export interface ClinicOwnerSummary {
  clinicId?: string;
  name: string;
  email: string;
  status: string;
}

export interface ClinicInvitationSummary {
  id?: string;
  clinicId?: string;
  email: string;
  status: string;
  deliveryStatus: string;
  expiresAt: string;
}

export interface ClinicListItem {
  id: string;
  name: string;
  slug: string;
  email: string;
  isActive: boolean;
  createdAt: string;
  owner: ClinicOwnerSummary | null;
  invitation: ClinicInvitationSummary | null;
}

export interface ClinicDetail extends ClinicListItem {
  phone: string;
  logo?: string;
  address: {
    line1: string;
    line2?: string;
    city: string;
    region?: string;
    postalCode: string;
    country: string;
  };
  timezone: string;
  currency: string;
  settings: {
    locale?: string;
    dateFormat?: string;
    timeFormat?: "12h" | "24h";
  };
}
