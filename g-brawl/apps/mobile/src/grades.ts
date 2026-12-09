import type { MaterialCommunityIcons } from '@expo/vector-icons';
import type { ComponentProps } from 'react';

type GradeIcon = ComponentProps<typeof MaterialCommunityIcons>['name'];
export const TAB_GRADES = [
  { name: 'Pigeonneau', minPoints: 0, icon: 'bird' },
  { name: 'Roucouleur', minPoints: 50, icon: 'owl' },
  { name: 'Plumeur', minPoints: 150, icon: 'feather' },
  { name: 'Voyageur', minPoints: 300, icon: 'earth' },
  { name: 'Brawler', minPoints: 500, icon: 'sword-cross' },
  { name: 'Légende', minPoints: 1000, icon: 'crown-outline' },
] as const satisfies readonly { name: string; minPoints: number; icon: GradeIcon }[];

// The Grades tab is the source of truth for every grade display in the app.
export const HOME_GRADES = TAB_GRADES;

type HomeGrade = (typeof HOME_GRADES)[number];
type TabGrade = (typeof TAB_GRADES)[number];
export function getGrade(points: number): HomeGrade {
  return HOME_GRADES.reduce((current, grade) => points >= grade.minPoints ? grade : current, HOME_GRADES[0]);
}
export function getNextGrade(grade: HomeGrade): HomeGrade | undefined {
  return HOME_GRADES[HOME_GRADES.findIndex((candidate) => candidate.name === grade.name) + 1];
}
export function getTabGrade(points: number): TabGrade {
  return TAB_GRADES.reduce((current, grade) => points >= grade.minPoints ? grade : current, TAB_GRADES[0]);
}
export function getNextTabGrade(grade: TabGrade): TabGrade | undefined {
  return TAB_GRADES[TAB_GRADES.findIndex((candidate) => candidate.name === grade.name) + 1];
}
