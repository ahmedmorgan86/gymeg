import MaintenanceView from '../maintenance-view';

// The page is a fixed notice with no data behind it. Left dynamic, every hit runs a
// serverless function: an outside uptime probe pointed at /maintenance was paying
// that cost every few minutes for a page that never changes. Static means the CDN
// answers it and the probe costs nothing.
export const dynamic = 'force-static';

export const metadata = {
  title: 'صيانة — GymEG',
  robots: {index: false, follow: false},
};

export default function Maintenance() {
  return <MaintenanceView />;
}
