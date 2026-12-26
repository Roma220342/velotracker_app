import { useRouter } from 'expo-router';

import { clock, day, km, rideTitle } from '@/core/format';
import type { Ride } from '@/data/repo';
import { Row } from './ui';

export function rideDistance(r: Ride): string {
  return r.distanceM === null ? 'Дистанція невідома' : `${km(r.distanceM)} км`;
}

export function RideRow({ ride }: { ride: Ride }) {
  const router = useRouter();
  const detail = [rideDistance(ride), `${day(ride.startedAt)}, ${clock(ride.startedAt)}`, ride.bikeName].filter(Boolean).join(' · ');
  return <Row title={rideTitle(ride)} detail={detail} onPress={() => router.push({ pathname: '/ride/[id]', params: { id: ride.id } })} />;
}
