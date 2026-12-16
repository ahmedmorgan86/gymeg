import MaintenanceView from '../maintenance-view';

export const metadata = {
  title: 'صيانة — GymEG',
  robots: {index: false, follow: false},
};

export default function Maintenance() {
  return <MaintenanceView />;
}
