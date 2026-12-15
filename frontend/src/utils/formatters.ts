export function formatDate(dateStr?: string | null): string {
  if (!dateStr) return 'Not recorded';
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return dateStr;
  return d.toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

export function formatComponentLabel(component: string): string {
  const map: Record<string, string> = {
    whole_blood: 'Whole Blood',
    packed_rbc: 'Packed RBC',
    platelets: 'Platelets',
    plasma: 'Plasma',
    cryoprecipitate: 'Cryoprecipitate',
  };
  return map[component] ?? component.replace(/_/g, ' ');
}

export function daysUntil(dateStr: string): number {
  const target = new Date(dateStr).getTime();
  const today = new Date().setHours(0, 0, 0, 0);
  return Math.ceil((target - today) / (1000 * 60 * 60 * 24));
}
