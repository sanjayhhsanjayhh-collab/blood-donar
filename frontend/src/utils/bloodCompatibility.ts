import { BloodComponent, BloodGroup } from '@/types';

export const BLOOD_GROUPS: BloodGroup[] = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];

export const BLOOD_COMPONENTS: { value: BloodComponent; label: string; shelfLifeDays: number; storage: string }[] = [
  { value: 'whole_blood', label: 'Whole Blood', shelfLifeDays: 35, storage: '2°C–6°C Refrigerated' },
  { value: 'packed_rbc', label: 'Packed Red Blood Cells', shelfLifeDays: 42, storage: '2°C–6°C Additive' },
  { value: 'platelets', label: 'Platelets', shelfLifeDays: 5, storage: '20°C–24°C Agitated' },
  { value: 'plasma', label: 'Fresh Frozen Plasma', shelfLifeDays: 365, storage: '-18°C or colder' },
  { value: 'cryoprecipitate', label: 'Cryoprecipitate', shelfLifeDays: 365, storage: '-18°C or colder' },
];

export const BLOOD_GROUP_INFO: Record<
  BloodGroup,
  { canDonateRbcTo: BloodGroup[]; canReceiveRbcFrom: BloodGroup[]; clinicalNote: string }
> = {
  'O-': {
    canDonateRbcTo: ['O-', 'O+', 'A-', 'A+', 'B-', 'B+', 'AB-', 'AB+'],
    canReceiveRbcFrom: ['O-'],
    clinicalNote: 'Universal red cell donor used frequently in verified emergency trauma support.',
  },
  'O+': {
    canDonateRbcTo: ['O+', 'A+', 'B+', 'AB+'],
    canReceiveRbcFrom: ['O-', 'O+'],
    clinicalNote: 'Compatible with all Rh-positive red blood cell recipients.',
  },
  'A-': {
    canDonateRbcTo: ['A-', 'A+', 'AB-', 'AB+'],
    canReceiveRbcFrom: ['O-', 'A-'],
    clinicalNote: 'Critical Rh-negative group for A and AB recipients.',
  },
  'A+': {
    canDonateRbcTo: ['A+', 'AB+'],
    canReceiveRbcFrom: ['O-', 'O+', 'A-', 'A+'],
    clinicalNote: 'Commonly needed for surgical, trauma, and oncology support.',
  },
  'B-': {
    canDonateRbcTo: ['B-', 'B+', 'AB-', 'AB+'],
    canReceiveRbcFrom: ['O-', 'B-'],
    clinicalNote: 'Less common Rh-negative type requiring steady donor availability.',
  },
  'B+': {
    canDonateRbcTo: ['B+', 'AB+'],
    canReceiveRbcFrom: ['O-', 'O+', 'B-', 'B+'],
    clinicalNote: 'Supports B+ and AB+ red blood cell transfusions.',
  },
  'AB-': {
    canDonateRbcTo: ['AB-', 'AB+'],
    canReceiveRbcFrom: ['O-', 'A-', 'B-', 'AB-'],
    clinicalNote: 'Rare blood type; universal plasma donor compatibility.',
  },
  'AB+': {
    canDonateRbcTo: ['AB+'],
    canReceiveRbcFrom: ['O-', 'O+', 'A-', 'A+', 'B-', 'B+', 'AB-', 'AB+'],
    clinicalNote: 'Universal red cell recipient; plasma is universally compatible.',
  },
};

export function isDonorCompatibleWithRequest(
  donorBloodGroup: string | undefined,
  requestBloodGroup: string
): boolean {
  if (!donorBloodGroup) return false;
  const info = BLOOD_GROUP_INFO[requestBloodGroup as BloodGroup];
  if (!info) return false;
  return info.canReceiveRbcFrom.includes(donorBloodGroup as BloodGroup);
}
