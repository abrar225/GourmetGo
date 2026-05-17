import React from 'react';

interface SymbolProps {
  name: string;
  size?: number;
  className?: string;
  style?: React.CSSProperties;
}

export default function Symbol({ name, size = 20, className, style }: SymbolProps) {
  const common = {
    width: size,
    height: size,
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.9,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    className,
    style,
    'aria-hidden': true,
  };

  switch (name) {
    case 'home':
    case 'home_pin':
      return <svg {...common}><path d="M3 11.5 12 4l9 7.5" /><path d="M5 10.5V20h14v-9.5" /><path d="M9.5 20v-6h5v6" /></svg>;
    case 'search':
      return <svg {...common}><circle cx="11" cy="11" r="7" /><path d="m16.5 16.5 4 4" /></svg>;
    case 'shopping_bag':
      return <svg {...common}><path d="M6 8h12l-1 12H7L6 8Z" /><path d="M9 8a3 3 0 0 1 6 0" /></svg>;
    case 'person':
      return <svg {...common}><path d="M20 21a8 8 0 0 0-16 0" /><circle cx="12" cy="7" r="4" /></svg>;
    case 'location_on':
      return <svg {...common}><path d="M12 21s7-5.2 7-11a7 7 0 0 0-14 0c0 5.8 7 11 7 11Z" /><circle cx="12" cy="10" r="2.4" /></svg>;
    case 'tune':
    case 'filter_list':
      return <svg {...common}><path d="M4 7h10" /><path d="M18 7h2" /><circle cx="16" cy="7" r="2" /><path d="M4 17h2" /><path d="M10 17h10" /><circle cx="8" cy="17" r="2" /></svg>;
    case 'star':
      return <svg {...common} fill="currentColor" stroke="none"><path d="m12 2.5 2.9 6 6.6.95-4.75 4.65 1.12 6.55L12 17.55l-5.87 3.1 1.12-6.55L2.5 9.45 9.1 8.5 12 2.5Z" /></svg>;
    case 'restaurant':
    case 'local_dining':
    case 'room_service':
      return <svg {...common}><path d="M7 3v8" /><path d="M4.5 3v5.5A2.5 2.5 0 0 0 7 11a2.5 2.5 0 0 0 2.5-2.5V3" /><path d="M7 11v10" /><path d="M17 3c-2 2-3 4.2-3 7v2h4v9" /></svg>;
    case 'favorite':
    case 'favorite_border':
      return <svg {...common}><path d="M20.8 4.6a5.4 5.4 0 0 0-7.6 0L12 5.8l-1.2-1.2a5.4 5.4 0 1 0-7.6 7.7L12 21l8.8-8.7a5.4 5.4 0 0 0 0-7.7Z" /></svg>;
    case 'arrow_back':
      return <svg {...common}><path d="M19 12H5" /><path d="m12 19-7-7 7-7" /></svg>;
    case 'share':
      return <svg {...common}><circle cx="18" cy="5" r="3" /><circle cx="6" cy="12" r="3" /><circle cx="18" cy="19" r="3" /><path d="m8.6 10.5 6.8-4" /><path d="m8.6 13.5 6.8 4" /></svg>;
    case 'storefront':
      return <svg {...common}><path d="M4 10h16l-1-5H5l-1 5Z" /><path d="M5 10v9h14v-9" /><path d="M9 19v-5h6v5" /></svg>;
    case 'add':
      return <svg {...common}><path d="M12 5v14" /><path d="M5 12h14" /></svg>;
    case 'remove':
      return <svg {...common}><path d="M5 12h14" /></svg>;
    case 'close':
      return <svg {...common}><path d="M6 6l12 12" /><path d="M18 6 6 18" /></svg>;
    case 'local_offer':
      return <svg {...common}><path d="M20 13 11 22 2 13V4h9l9 9Z" /><circle cx="7.5" cy="9.5" r="1.5" /></svg>;
    case 'chevron_right':
    case 'arrow_forward':
      return <svg {...common}><path d="m9 18 6-6-6-6" /></svg>;
    case 'receipt_long':
      return <svg {...common}><path d="M7 3h10v18l-2-1-2 1-2-1-2 1-2-1V3Z" /><path d="M9 8h6M9 12h6M9 16h4" /></svg>;
    case 'map':
      return <svg {...common}><path d="m9 18-6 3V6l6-3 6 3 6-3v15l-6 3-6-3Z" /><path d="M9 3v15M15 6v15" /></svg>;
    case 'two_wheeler':
    case 'directions_bike':
      return <svg {...common}><circle cx="6" cy="17" r="3" /><circle cx="18" cy="17" r="3" /><path d="M8.5 17h4l2-5h-3l-2 5" /><path d="M13 12h3l2 5" /></svg>;
    case 'done':
    case 'check_circle':
      return <svg {...common}><path d="m5 12 4 4L19 6" /></svg>;
    case 'circle':
    case 'radio_button_checked':
      return <svg {...common} fill="currentColor" stroke="none"><circle cx="12" cy="12" r="5" /></svg>;
    default:
      return <svg {...common}><circle cx="12" cy="12" r="5" /></svg>;
  }
}
