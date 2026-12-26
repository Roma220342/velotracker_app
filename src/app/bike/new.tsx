import { useRouter } from 'expo-router';
import { useState } from 'react';

import { NameForm } from '@/components/name-form';
import { BIKE_TYPES } from '@/core/format';
import { write } from '@/data/store';

export default function NewBike() {
  const router = useRouter();
  const [chosen, setChosen] = useState(BIKE_TYPES[0]);
  const [name, setName] = useState(BIKE_TYPES[0].name);
  const choose = (next: (typeof BIKE_TYPES)[number]) => {
    // Свою назву не перезаписуємо, підставлену міняємо разом із типом.
    if (name.trim() === '' || name === chosen.name) setName(next.name);
    setChosen(next);
  };
  return (
    <NameForm
      options={BIKE_TYPES.map((t) => ({ label: t.name, selected: t.type === chosen.type, onPress: () => choose(t) }))}
      label="Назва" name={name} onName={setName}
      onSave={() => { write((r) => r.addBike(name, chosen.type, Date.now())); router.back(); }}
    />
  );
}
