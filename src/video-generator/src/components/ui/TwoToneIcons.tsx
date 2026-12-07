import React from 'react';

export interface TwoToneIconProps {
  size?: number;
  className?: string;
}

export const McuBrandIcon: React.FC<TwoToneIconProps> = ({ size = 24, className = '' }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <rect x="2.5" y="2.5" width="19" height="19" rx="5" fill="var(--brand-emerald)" fillOpacity="0.22" stroke="var(--brand-emerald)" strokeWidth="1.6" />
    <path d="M7 15.5V8.5L12 12.5L17 8.5V15.5" stroke="var(--brand-emerald-bright)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

export const OverviewIcon: React.FC<TwoToneIconProps> = ({ size = 26, className = '' }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <rect x="3" y="3" width="8" height="8" rx="2" fill="var(--icon-green)" />
    <rect x="13" y="3" width="8" height="5" rx="2" fill="var(--icon-green-2)" />
    <rect x="13" y="10" width="8" height="11" rx="2" fill="var(--icon-green)" />
    <rect x="3" y="13" width="8" height="8" rx="2" fill="var(--icon-green-2)" />
  </svg>
);

export const MotionStudioIcon: React.FC<TwoToneIconProps> = ({ size = 26, className = '' }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <rect x="2.5" y="4.5" width="19" height="15" rx="3" fill="var(--icon-pink)" />
    <path d="M10 9.2L15.6 12L10 14.8V9.2Z" fill="var(--icon-pink-2)" />
    <path d="M6.5 4.5V8M17.5 4.5V8M6.5 16V19.5M17.5 16V19.5" stroke="var(--icon-pink-2)" strokeWidth="1.5" strokeLinecap="round" />
  </svg>
);

export const RasterLabIcon: React.FC<TwoToneIconProps> = ({ size = 26, className = '' }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <rect x="3" y="4" width="18" height="16" rx="3" fill="var(--icon-blue)" />
    <circle cx="8.5" cy="9.5" r="2" fill="var(--icon-blue-2)" />
    <path d="M5 17.5L10.5 12L14 15.2L16.8 12.6L19.5 17.5H5Z" fill="var(--icon-blue-2)" />
  </svg>
);

export const PatternBackdropIcon: React.FC<TwoToneIconProps> = ({ size = 26, className = '' }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <path d="M12 2.5L21 7.5L12 12.5L3 7.5L12 2.5Z" fill="var(--icon-teal-2)" />
    <path d="M3 12L12 17L21 12V16.5L12 21.5L3 16.5V12Z" fill="var(--icon-teal)" />
  </svg>
);

export const MetadataTemplatesIcon: React.FC<TwoToneIconProps> = ({ size = 26, className = '' }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <path d="M12 2.5L14.4 8.2L20.5 9.2L16 13.4L17.2 19.5L12 16.5L6.8 19.5L8 13.4L3.5 9.2L9.6 8.2L12 2.5Z" fill="var(--icon-purple)" />
    <circle cx="12" cy="11.5" r="3" fill="var(--icon-purple-2)" />
  </svg>
);

export const HistoryDownloadsIcon: React.FC<TwoToneIconProps> = ({ size = 26, className = '' }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <path d="M3 6.5C3 5.1 4.1 4 5.5 4H9.6L11.4 6.2H18.5C19.9 6.2 21 7.3 21 8.7V17.5C21 18.9 19.9 20 18.5 20H5.5C4.1 20 3 18.9 3 17.5V6.5Z" fill="var(--icon-orange)" />
    <path d="M12 10V15.5M12 15.5L9.5 13M12 15.5L14.5 13" stroke="var(--icon-orange-2)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

export const ApiVaultIcon: React.FC<TwoToneIconProps> = ({ size = 26, className = '' }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <circle cx="8.5" cy="12" r="5" fill="var(--icon-yellow)" />
    <circle cx="8.5" cy="12" r="2" fill="var(--icon-yellow-2)" />
    <path d="M13.2 12H21V15.2H18.5V13.6H16V15.5H13.2V12Z" fill="var(--icon-yellow-2)" />
  </svg>
);

export const AnalyticsAdminIcon: React.FC<TwoToneIconProps> = ({ size = 26, className = '' }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <path d="M12 2.5L20 5.8V11.8C20 16.7 16.6 20.5 12 22C7.4 20.5 4 16.7 4 11.8V5.8L12 2.5Z" fill="var(--icon-red)" />
    <path d="M9 12.2L11.2 14.4L15.4 10" stroke="var(--icon-red-2)" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

export const SettingsGearIcon: React.FC<TwoToneIconProps> = ({ size = 26, className = '' }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <path
      d="M12 2.5L14.2 4.3L17 3.8L17.9 6.5L20.5 7.9L19.8 10.7L21.5 13L19.5 15L19.8 17.8L17.1 18.6L15.6 21.1L12.8 20.3L10.4 21.8L8.4 19.7L5.6 19.9L4.9 17.1L2.5 15.5L3.5 12.8L2.1 10.3L4.2 8.4L4.2 5.6L7 5L8.6 2.6L11.3 3.6L12 2.5Z"
      fill="var(--icon-teal)"
    />
    <circle cx="12" cy="12" r="3.6" fill="var(--icon-teal-2)" />
  </svg>
);

export const VectorUploadIcon: React.FC<TwoToneIconProps> = ({ size = 28, className = '' }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <rect x="3" y="3" width="18" height="18" rx="4" fill="var(--icon-blue)" fillOpacity="0.24" stroke="var(--icon-blue)" strokeWidth="1.5" />
    <path d="M12 16V8M12 8L8.8 11.2M12 8L15.2 11.2" stroke="var(--icon-blue-2)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);

export const WandSparkIcon: React.FC<TwoToneIconProps> = ({ size = 20, className = '' }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <path d="M4 20L15 9L17.5 11.5L6.5 22.5L4 20Z" fill="var(--icon-purple)" />
    <path d="M17.5 3L18.6 5.6L21.2 6.7L18.6 7.8L17.5 10.4L16.4 7.8L13.8 6.7L16.4 5.6L17.5 3Z" fill="var(--icon-purple-2)" />
  </svg>
);

export const RenderFilmIcon: React.FC<TwoToneIconProps> = ({ size = 36, className = '' }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
    <rect x="2.5" y="4.5" width="19" height="15" rx="3" fill="var(--brand-emerald)" fillOpacity="0.2" stroke="var(--brand-emerald)" strokeWidth="1.5" />
    <path d="M10 9L16 12L10 15V9Z" fill="var(--brand-emerald-bright)" />
  </svg>
);
